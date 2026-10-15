"""UI-0: the backend prerequisites of the web UI (UI-BUILD-PROMPT.md, Phase UI-0).

One section per item of the phase; ``docs/ui-0-report.md`` maps each item to
its tests here. All offline: fixture sources, a fake keychain, a real worker.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent))

from leadscraper.api import create_app  # noqa: E402
from leadscraper.leadtypes.local_business import pipeline as pipeline_mod  # noqa: E402
from test_api import PREFIX, clocked_source, config_document, run_worker  # noqa: E402


@pytest.fixture
def engine():
    from app_db import fresh_application_db

    engine = fresh_application_db()
    yield engine
    engine.dispose()


@pytest.fixture
def fixture_sources(monkeypatch):
    from leadscraper.sources import registry as source_registry

    def install(registry: dict) -> dict:
        monkeypatch.setattr(pipeline_mod, "DISCOVERY_SOURCES", registry)
        monkeypatch.setattr(pipeline_mod, "ENRICHMENT_SOURCES", {})
        monkeypatch.setattr(source_registry, "DISCOVERY_SOURCES", registry)
        return registry
    return install


@pytest.fixture
def client(engine):
    with TestClient(create_app(engine)) as client:
        yield client


class FakeKeychain:
    """An in-memory stand-in for the ``keyring`` module."""

    def __init__(self):
        self.values: dict[tuple[str, str], str] = {}

    def get_keyring(self):
        return type("MemoryBackend", (), {"priority": 1})()

    def get_password(self, service, name):
        return self.values.get((service, name))

    def set_password(self, service, name, value):
        self.values[(service, name)] = value

    def delete_password(self, service, name):
        if (service, name) not in self.values:
            raise KeyError(name)
        del self.values[(service, name)]


@pytest.fixture
def keychain(monkeypatch):
    from leadscraper.core import secrets

    fake = FakeKeychain()
    monkeypatch.setattr(secrets, "_keyring", lambda: fake)
    return fake


# --- 1. Secrets API ------------------------------------------------------------------------------

def test_secrets_inventory_lists_every_known_key_and_never_a_value(client, monkeypatch):
    monkeypatch.setenv("LEADSCRAPER_SECRET_SAM_GOV_API_KEY", "sam-SECRET-value")
    body = client.get(f"{PREFIX}/secrets").json()
    by_name = {item["name"]: item for item in body["items"]}
    # Every keyed catalog source, PageSpeed and GitHub included, and the AI providers.
    for name in ("sam-gov-api-key", "companies-house-api-key", "opencorporates-api-token",
                 "pagespeed-api-key", "github-token", "anthropic-api-key", "openai-api-key",
                 "gemini-api-key"):
        assert name in by_name, name
    sam = by_name["sam-gov-api-key"]
    assert sam["configured"] is True and sam["source"] == "env"
    assert sam["used_by"] == [{"kind": "source", "name": "sam_gov", "lead_type": "tenders",
                               "title": "sam gov"}]
    assert sam["env_var"] == "LEADSCRAPER_SECRET_SAM_GOV_API_KEY"
    assert sam["secret_file"].endswith("/sam-gov-api-key") and sam["register_url"]
    assert by_name["github-token"]["required"] is False
    assert by_name["pagespeed-api-key"]["required"] is False
    assert by_name["companies-house-api-key"]["required"] is True
    assert {u["lead_type"] for u in by_name["companies-house-api-key"]["used_by"]} == \
        {"registrations", "decision_makers"}
    assert by_name["anthropic-api-key"]["standard_env"] == ["ANTHROPIC_API_KEY"]
    assert "sam-SECRET-value" not in client.get(f"{PREFIX}/secrets").text


def test_a_key_is_written_to_the_keychain_and_never_returned(client, keychain):
    put = client.put(f"{PREFIX}/secrets/sam-gov-api-key", json={"value": " k-123 "})
    assert put.status_code == 200, put.text
    assert put.json()["configured"] is True and put.json()["source"] == "keyring"
    assert "k-123" not in put.text
    assert keychain.values[("leadscraper", "sam-gov-api-key")] == "k-123"
    # Pattern names: a workspace's own AI provider, a notification target.
    assert client.put(f"{PREFIX}/secrets/ai-groq-key", json={"value": "g"}).status_code == 200
    assert client.put(f"{PREFIX}/secrets/notify-smtp-password",
                      json={"value": "p"}).status_code == 200
    # Anything else is refused, as is an empty or multi-line value.
    assert client.put(f"{PREFIX}/secrets/database-password",
                      json={"value": "x"}).status_code == 422
    assert client.put(f"{PREFIX}/secrets/ai-groq", json={"value": "x"}).status_code == 422
    assert client.put(f"{PREFIX}/secrets/sam-gov-api-key",
                      json={"value": "a\nb"}).status_code == 422
    deleted = client.delete(f"{PREFIX}/secrets/sam-gov-api-key")
    assert deleted.status_code == 200 and deleted.json()["configured"] is False
    assert client.delete(f"{PREFIX}/secrets/sam-gov-api-key").status_code == 404


def test_server_mode_refuses_writes_and_says_what_to_set(client, keychain, monkeypatch):
    monkeypatch.setenv("LEADSCRAPER_MODE", "server")
    listed = client.get(f"{PREFIX}/secrets").json()
    assert listed["mode"] == "server" and listed["writable"] is False
    assert all(item["writable"] is False for item in listed["items"])
    refused = client.put(f"{PREFIX}/secrets/sam-gov-api-key", json={"value": "k"})
    assert refused.status_code == 409
    assert "LEADSCRAPER_SECRET_SAM_GOV_API_KEY" in refused.json()["detail"]
    assert "sam-gov-api-key" in refused.json()["detail"]
    assert keychain.values == {}
    assert client.delete(f"{PREFIX}/secrets/sam-gov-api-key").status_code == 409


def test_no_keychain_refuses_writes(client):
    # The test suite runs with LEADSCRAPER_NO_KEYRING=1: there is no keychain.
    refused = client.put(f"{PREFIX}/secrets/sam-gov-api-key", json={"value": "k"})
    assert refused.status_code == 409 and "no OS keychain" in refused.json()["detail"]


def test_health_key_list_comes_from_the_catalog(client, monkeypatch):
    monkeypatch.setenv("LEADSCRAPER_SECRET_GITHUB_TOKEN", "t")
    configured = client.get(f"{PREFIX}/health").json()["checks"]["keys"]["configured"]
    for name in ("companies_house_api_key", "sam_gov_api_key", "opencorporates_api_token",
                 "pagespeed_api_key", "github_token"):
        assert name in configured, name
    assert configured["github_token"] is True and configured["sam_gov_api_key"] is False


def test_catalog_sources_carry_pagespeed_and_github_keys(client):
    sources = {s["name"]: s for s in client.get(f"{PREFIX}/catalog/sources").json()}
    assert sources["pagespeed"]["key"]["secret_name"] == "pagespeed-api-key"
    assert sources["github"]["key"]["secret_name"] == "github-token"
    assert sources["github"]["key"]["required"] is False
    # An optional key that isn't set is not "key_not_configured": the source still runs.
    assert sources["github"]["health"]["status"] != "key_not_configured"
    assert sources["sam_gov"]["health"]["status"] == "key_not_configured"


# --- 2. Inbox ------------------------------------------------------------------------------------

def test_a_finished_run_lands_in_the_inbox_and_read_state_is_shared(client, engine,
                                                                    fixture_sources):
    fixture_sources({"google_maps": clocked_source("google_maps", 2, "www.google.com")})
    run = client.post(f"{PREFIX}/runs", json={"config": config_document("Inbox")}).json()
    run_worker(engine)
    page = client.get(f"{PREFIX}/inbox").json()
    assert page["unread"] == 1 and page["total"] == 1
    item = page["items"][0]
    assert item["kind"] == "run_completed" and item["run_id"] == run["id"]
    assert item["title"] == f"Run {run['id']} (Inbox) finished: 4 new, 0 updated"
    assert item["link"] == {"run_id": run["id"], "project_id": run["project_id"]}
    read = client.post(f"{PREFIX}/inbox/{item['id']}/read").json()
    assert read["read"] is True and read["read_at"]
    # Another viewer (a new app on the same database) sees it read too.
    with TestClient(create_app(engine)) as other:
        assert other.get(f"{PREFIX}/inbox").json()["unread"] == 0
    assert client.get(f"{PREFIX}/inbox", params={"unread": True}).json()["total"] == 0
    assert client.post(f"{PREFIX}/inbox/999/read").status_code == 404


def test_inbox_items_from_failures_skips_keys_candidates_and_schedules(client, engine):
    from sqlalchemy import update

    from leadscraper.db.models import Run, WorkUnitRow
    from leadscraper.db.runs import plan_units, start_run
    from leadscraper.services import inbox
    from leadscraper.services.projects import ensure_project
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)
    project = ensure_project(engine, ws, "Signals")
    run_id = start_run(engine, ws.id, project["id"], status="completed")
    reason = ("key not configured: SAM.gov needs the secret sam-gov-api-key "
              "(leadscraper secrets set sam-gov-api-key); get one at https://sam.gov")
    plan_units(engine, ws.id, run_id, [
        {"lead_type": "tenders", "source": "sam_gov", "scope": "run",
         "unit_key": "tenders|sam_gov|*|*"}])
    with engine.begin() as conn:
        conn.execute(update(WorkUnitRow.__table__).values(status="skipped", skip_reason=reason))
        conn.execute(update(Run.__table__).where(Run.__table__.c.id == run_id).values(stats={
            "engine": {"new": 0, "merged": 0},
            "digital_audit": {"post_discovery": "not run: time budget spent"}}))
    assert inbox.list_items(engine, ws).items == []
    inbox.record_run(engine, run_id)
    inbox.record_run(engine, run_id)                 # the missing key is not repeated
    items = client.get(f"{PREFIX}/inbox").json()["items"]
    by_kind: dict[str, list] = {}
    for item in items:
        by_kind.setdefault(item["kind"], []).append(item)
    assert len(by_kind["key_missing"]) == 1
    assert by_kind["key_missing"][0]["link"]["secret"] == "sam-gov-api-key"
    assert "digital_audit: time budget spent" in by_kind["post_skipped"][0]["body"]
    assert by_kind["run_completed"]

    inbox.record_candidates(engine, ws, 3, country="IN",
                            discovered_by={"config_name": "Pune dentists"})
    inbox.record_schedule(engine, ws, schedule_id=4, name="Monthly", run_id=run_id)
    kinds = [i["kind"] for i in client.get(f"{PREFIX}/inbox").json()["items"]]
    assert kinds[:2] == ["schedule_fired", "candidates_proposed"]
    marked = client.post(f"{PREFIX}/inbox/read-all").json()
    assert marked["marked"] == len(kinds) and marked["unread"] == 0
    # Once read, the key condition can be raised again by a later run.
    inbox.record_run(engine, run_id)
    unread = client.get(f"{PREFIX}/inbox", params={"unread": True}).json()["items"]
    assert [i["kind"] for i in unread if i["kind"] == "key_missing"] == ["key_missing"]
    assert client.get(f"{PREFIX}/inbox", params={"kind": "nope"}).status_code == 422


# --- 5. Catalog for forms ------------------------------------------------------------------------

def test_every_lead_type_has_a_grid_descriptor(client):
    lead_types = {lt["key"]: lt for lt in client.get(f"{PREFIX}/catalog/lead-types").json()}
    grids = {key: lt["grid"] for key, lt in lead_types.items()}
    local = grids["local_business"]
    assert local["axes"] == 2 and local["switcher"] == "source"
    assert local["rows"] == {"label": "Areas", "fields": ["area"], "margin": "Whole {place}",
                             "option": "areas"}
    assert local["columns"]["option"] == "categories"
    assert local["columns"]["margin"] == "All categories"
    # Two-axis lead types, one-axis lead types, post-discovery-only ones.
    assert {k for k, g in grids.items() if g["axes"] == 2} == \
        {"local_business", "registrations", "funding_news", "tech_stack"}
    assert {k for k, g in grids.items() if g["axes"] == 1} == \
        {"tenders", "hiring", "app_store", "digital_audit", "decision_makers"}
    assert {k for k, g in grids.items() if g["post_only"]} == {"digital_audit", "decision_makers"}
    assert grids["hiring"]["columns"]["fields"] == ["category", "source"]
    assert grids["tenders"]["columns"]["label"] == "Portals"
    for key in ("digital_audit", "decision_makers", "hiring", "tech_stack", "app_store"):
        assert grids[key]["post_band"], key
    # Only local_business's axes map to run options (selection); the rest are read-only.
    selectable = {k for k, g in grids.items()
                  if (g["rows"] or {}).get("option") or g["columns"]["option"]}
    assert selectable == {"local_business"}


def test_unit_fields_named_by_the_descriptor_exist(engine):
    """Every axis field is a WorkUnit attribute, so the UI can place every planned unit."""
    from leadscraper.leadtypes import registry
    from leadscraper.leadtypes.base import WorkUnit

    unit = WorkUnit("x", "s", "a", "c")
    for lead_type in registry.all_lead_types():
        grid = lead_type.grid
        for axis in (grid.rows, grid.columns):
            for field in (axis.fields if axis else ()):
                assert hasattr(unit, field), (lead_type.key, field)


def test_form_option_lists(client):
    options = {lt["key"]: lt["options"]
               for lt in client.get(f"{PREFIX}/catalog/lead-types").json()}
    technologies = {t["name"]: t for t in options["tech_stack"]["technologies"]}
    assert technologies["WordPress"]["outdated_below"] == "6.4"
    assert technologies["Magento 1"]["outdated"] is True
    assert options["digital_audit"]["technologies"] == options["tech_stack"]["technologies"]
    assert [k["value"] for k in options["hiring"]["ats_kinds"]] == \
        ["greenhouse", "lever", "ashby", "workable", "smartrecruiters"]
    presets = {p["key"]: p for p in options["tenders"]["code_presets"]}
    assert presets["it"]["cpv"] == ["72000000", "48000000", "30200000", "80533000"]
    assert presets["it"]["naics"] == ["5415", "518210", "611420"]
    divisions = {d["code"]: d["label"] for d in options["registrations"]["sic_divisions"]}
    assert divisions["62"] == "computer programming and consultancy"
    # Every preset is a valid tenders config.
    from leadscraper.leadtypes.tenders.config import TendersConfig

    for preset in presets.values():
        TendersConfig(cpv=preset["cpv"], naics=preset["naics"])


def test_every_lead_type_field_has_help_and_targets_file_is_hidden(client):
    ui = client.get(f"{PREFIX}/schema/run-config").json()["ui"]
    missing = [path for path, hint in ui.items()
               if path.startswith("lead_types.") and not hint["help"]]
    assert missing == []
    hidden = sorted(path for path, hint in ui.items() if hint["hidden"])
    assert hidden == ["lead_types.digital_audit.targets_file",
                      "lead_types.tech_stack.targets_file"]


def test_sources_expose_their_terms_review_flag(client):
    sources = client.get(f"{PREFIX}/catalog/sources").json()
    for source in sources:
        assert isinstance(source["review"], bool) and "terms" in source, source["name"]
    by_name = {s["name"]: s for s in sources}
    # Final audit H2: the inherited Google SERP riders and Justdial are flagged.
    for name in ("google_search", "facebook", "linkedin_serp", "justdial", "google_maps"):
        assert by_name[name]["review"] is True, name
    assert "robots.txt" in by_name["linkedin_serp"]["terms"]


def _serp_ctx(google, ddg):
    from types import SimpleNamespace

    class Http:
        def get(self, url, **kwargs):
            outcome = google if "google.com" in url else ddg
            if isinstance(outcome, Exception):
                raise outcome
            return SimpleNamespace(text=outcome)

        def soup(self, markup):
            from bs4 import BeautifulSoup

            return BeautifulSoup(markup, "html.parser")

    class Limiter:
        pass

    return SimpleNamespace(config=None, http=Http(), limiter=Limiter(), browser=None)


def test_a_blocked_serp_is_recorded_as_blocked_not_as_no_results():
    from leadscraper.net.ratelimit import BlockedError
    from leadscraper.sources.google_search import SerpClient

    blocked = SerpClient(_serp_ctx(BlockedError("429"), BlockedError("202")))
    assert blocked.search("dentists pune") == [] and blocked.empty_reason == "blocked"
    # Google refused us, DuckDuckGo answered with nothing: a real empty result.
    empty = SerpClient(_serp_ctx(BlockedError("captcha"), "<html></html>"))
    assert empty.search("dentists pune") == [] and empty.empty_reason == "no_results"
    # Google answered with nothing, DuckDuckGo throttled: blocked.
    throttled = SerpClient(_serp_ctx("<html></html>", BlockedError("202")))
    assert throttled.search("q") == [] and throttled.empty_reason == "blocked"
    # Three failed searches open the run's breaker: later ones say blocked too.
    ctx = _serp_ctx(BlockedError("429"), BlockedError("202"))
    client = SerpClient(ctx)
    for _ in range(4):
        client.search("q")
    assert client.blocked is True


def test_blocked_serp_failures_make_source_health_honest(engine):
    from leadscraper.db.runs import record_failure, start_run
    from leadscraper.services.catalog import source_health
    from leadscraper.services.projects import ensure_project
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)
    project = ensure_project(engine, ws, "SERP")
    run_id = start_run(engine, ws.id, project["id"], status="completed")
    for _ in range(3):
        record_failure(engine, ws.id, {"source": "google_search", "reason": "blocked"},
                       project_id=project["id"], run_id=run_id)
    health = source_health(engine, ws)["google_search"]
    assert health["blocks"] == 3 and health["status"] == "degraded"


# --- 4. Estimate and progress --------------------------------------------------------------------

class _Costs:
    """A cost model with fixed costs per source: (seconds, new)."""

    def __init__(self, table):
        self.table = table

    def cost(self, unit):
        from leadscraper.engine.costs import UnitCost

        seconds, new = self.table[unit.source]
        return UnitCost(seconds=seconds, new=new, sd=0.0, basis="learned", runs=3)


class _Session:
    def __init__(self, key, stage=0, post_per_org=0.0):
        self.lead_type, self.discovery_stage = key, stage
        self.post_per_org = post_per_org

    def post_estimate(self, expected_new):
        return expected_new * self.post_per_org, 0.0


def _planned(specs):
    from leadscraper.engine.scheduler import Planned
    from leadscraper.leadtypes.base import WorkUnit

    out = []
    for index, (lead_type, source, stage, host) in enumerate(specs):
        out.append(Planned(unit=WorkUnit(lead_type, source, f"A{index}", None, "combo"),
                           session=_Session(lead_type, stage), index=index,
                           hosts=frozenset({host}), stage=stage))
    return out


def test_the_estimator_honours_discovery_stages():
    """M7: a stage-1 unit starts only after every stage-0 unit, as the scheduler runs it."""
    from leadscraper.engine.estimator import simulate

    costs = _Costs({"maps": (60.0, 3.0), "board": (60.0, 1.0)})
    planned = _planned([("local_business", "maps", 0, "google"),
                        ("local_business", "maps", 0, "google"),
                        ("hiring", "board", 1, "greenhouse")])
    sim = simulate(planned, costs, workers=2, window=None)
    assert sim.makespan == 180.0                    # not 120: the board waits for stage 0
    assert [p.unit.source for p in sim.fit] == ["maps", "maps", "board"]


def test_the_estimator_keeps_time_promised_to_outranking_later_stages():
    from leadscraper.engine.estimator import simulate

    # A slow, low-yield stage-0 unit would leave no time for a stage-1 unit that yields far
    # more per second; under a 100 s window the scheduler skips it, and so does the estimate.
    costs = _Costs({"serp": (60.0, 0.1), "news": (50.0, 10.0)})
    planned = _planned([("local_business", "serp", 0, "google"),
                        ("funding_news", "news", 1, "gdelt")])
    sim = simulate(planned, costs, workers=2, window=100.0)
    assert [p.unit.source for p in sim.skipped] == ["serp"]
    assert [p.unit.source for p in sim.fit] == ["news"]


def test_post_discovery_is_sized_by_work_already_done_on_resume():
    from leadscraper.engine.estimator import estimate

    costs = _Costs({"maps": (60.0, 5.0)})
    planned = _planned([("local_business", "maps", 0, "google")])
    sessions = {"local_business": _Session("local_business", post_per_org=2.0)}
    fresh = estimate(planned, costs, sessions)
    resumed = estimate(planned, costs, sessions, done_units=4,
                       done_new={"local_business": 20.0})
    assert fresh["post"]["p50_seconds"] == 10.0     # 5 expected new x 2 s
    assert resumed["post"]["p50_seconds"] == 50.0   # + the 20 already found
    assert resumed["units_total"] == 5


def test_the_estimate_returns_the_per_unit_plan(client):
    document = config_document("Plan")
    response = client.post(f"{PREFIX}/estimate", json={"config": document})
    assert response.status_code == 200, response.text
    units = response.json()["units"]
    assert [(u["source"], u["area"], u["category"]) for u in units] == [
        ("google_maps", "Baner", "Dentists"), ("google_maps", "Kothrud", "Dentists")]
    first = units[0]
    assert first["key"] == "local_business|google_maps|Baner|Dentists"
    assert first["scope"] == "combo" and first["stage"] == 0 and first["fits"] is True
    assert first["expected_seconds"] > 0 and first["skip_class"] is None
    # A budget too small for both: the one that doesn't fit says why.
    seconds = first["expected_seconds"]
    tight = client.post(f"{PREFIX}/estimate", json={
        "config": {**document, "runtime": {**document["runtime"], "tail_seconds": 0}},
        "options": {"time_budget_minutes": (seconds * 1.5 + 1) / 60}}).json()
    skipped = [u for u in tight["units"] if not u["fits"]]
    assert len(skipped) == 1 and skipped[0]["skip_class"] == "budget"
    assert skipped[0]["skipped_reason"] == "would not finish inside the time budget"


def us_tenders_document(name="US tenders"):
    return {"schema_version": 1, "name": name, "project": name,
            "geography": {"country": "US", "places": ["Austin"], "center": [30.27, -97.74],
                          "admin_area": "Texas"},
            "lead_types": {"local_business": {"enabled": False},
                           "tenders": {"enabled": True}},
            "runtime": {"heartbeat_seconds": 0.05}}


def test_a_unit_without_its_key_is_unavailable_and_skipped_as_key(client, engine):
    estimate = client.post(f"{PREFIX}/estimate", json={"config": us_tenders_document()})
    assert estimate.status_code == 200, estimate.text
    sam = next(u for u in estimate.json()["units"] if u["source"] == "sam_gov")
    assert sam["fits"] is False and sam["skip_class"] == "key"
    assert sam["unavailable"].startswith("key not configured")
    run = client.post(f"{PREFIX}/runs", json={"config": us_tenders_document()}).json()
    run_worker(engine)
    units = client.get(f"{PREFIX}/runs/{run['id']}/units").json()["items"]
    skipped = [u for u in units if u["source"] == "sam_gov"]
    assert skipped[0]["status"] == "skipped" and skipped[0]["skip_class"] == "key"
    events = client.get(f"{PREFIX}/runs/{run['id']}/events/history").json()
    assert any(e["type"] == "unit_skipped" and e["skip_class"] == "key" for e in events)
    # ... and the inbox says which key is missing.
    kinds = {i["kind"]: i for i in client.get(f"{PREFIX}/inbox").json()["items"]}
    assert kinds["key_missing"]["link"]["secret"] == "sam-gov-api-key"


def test_post_discovery_progress_is_structured(client, engine, fixture_sources):
    fixture_sources({"google_maps": clocked_source("google_maps", 2, "www.google.com")})
    run = client.post(f"{PREFIX}/runs", json={"config": config_document("Post")}).json()
    run_worker(engine)
    events = client.get(f"{PREFIX}/runs/{run['id']}/events/history").json()
    progress = [e for e in events if e["type"] == "post_progress"]
    assert progress[0]["lead_type"] == "local_business" and progress[0]["status"] == "running"
    assert progress[-1]["status"] == "done"
    detail = client.get(f"{PREFIX}/runs/{run['id']}").json()
    assert detail["post_progress"] == [{"lead_type": "local_business", "done": 0,
                                        "total": None, "status": "done", "step": ""}]
    stats = detail["lead_types"]
    assert "local_business" in stats


def test_skip_classes():
    from leadscraper.engine.scheduler import SKIP_BUDGET, skip_class

    assert skip_class(SKIP_BUDGET) == "budget"
    assert skip_class("time budget spent") == "budget"
    assert skip_class("key not configured: SAM.gov needs the secret x") == "key"
    assert skip_class("run cancelled") == "stop"
    assert skip_class("") is None


def test_resumed_stats_add_up_across_attempts():
    from leadscraper.engine.runner import accumulate_stats

    first = {"new": 3, "merged": 1, "postings_seen": 299, "units_planned": 5, "failed": False,
             "boards": {"greenhouse": 2}, "only_before": 7}
    second = {"new": 2, "merged": 0, "postings_seen": 17, "units_planned": 5, "failed": False,
              "boards": {"greenhouse": 1, "lever": 4}}
    total = accumulate_stats(first, second)
    assert total["new"] == 5 and total["merged"] == 1 and total["postings_seen"] == 316
    assert total["units_planned"] == 5 and total["failed"] is False
    assert total["boards"] == {"greenhouse": 3, "lever": 4} and total["only_before"] == 7


# --- 6. Records and comparison -------------------------------------------------------------------

def test_records_equal_the_workbook(client, engine, fixture_sources):
    import io

    from openpyxl import load_workbook

    fixture_sources({"google_maps": clocked_source("google_maps", 3, "www.google.com")})
    run = client.post(f"{PREFIX}/runs", json={"config": config_document("Recs")}).json()
    run_worker(engine)
    page = client.get(f"{PREFIX}/runs/{run['id']}/records", params={"limit": 500}).json()
    assert page["total"] == 6 and page["counts"] == {"new": 6, "updated": 0, "unchanged": 0}
    assert [i["position"] for i in page["items"]] == list(range(1, 7))
    first = page["items"][0]
    assert first["phone"].startswith("+91") and first["change"] == "new"
    assert first["lead_types"] == ["local_business"] and first["area"] in ("Baner", "Kothrud")
    # The workbook generated for the same moment has exactly these rows and scores.
    book = client.get(f"{PREFIX}/runs/{run['id']}/export.xlsx",
                      params={"as_of": page["generated_at"]})
    sheet = load_workbook(io.BytesIO(book.content))["Records"]
    header = [c.value for c in sheet[1]]
    rows = [dict(zip(header, [c.value for c in row])) for row in sheet.iter_rows(min_row=2)]
    assert [r["Name"] for r in rows] == [i["name"] for i in page["items"]]
    assert [r["Score"] for r in rows] == [i["score"] for i in page["items"]]
    assert [r["Org ID"] for r in rows] == [i["id"] for i in page["items"]]
    assert [r["Primary Phone"] for r in rows] == [i["phone"] for i in page["items"]]
    assert [c["header"] for c in page["columns"]] == header
    # The same records as the project's.
    project = client.get(f"{PREFIX}/projects/{run['project_id']}/records").json()
    assert {i["id"] for i in project["items"]} == {i["id"] for i in page["items"]}
    assert all(i["change"] is None for i in project["items"])


def test_records_page_sort_and_filter(client, engine, fixture_sources):
    fixture_sources({"google_maps": clocked_source("google_maps", 3, "www.google.com")})
    run = client.post(f"{PREFIX}/runs", json={"config": config_document("Sorts")}).json()
    run_worker(engine)
    url = f"{PREFIX}/runs/{run['id']}/records"
    names = [i["name"] for i in client.get(url, params={"sort": "name"}).json()["items"]]
    assert names == sorted(names, key=str.casefold)
    by_area = client.get(url, params={"sort": "-area,name"}).json()["items"]
    assert [i["area"] for i in by_area][:3] == ["Kothrud"] * 3
    paged = client.get(url, params={"limit": 2, "offset": 2}).json()
    assert paged["total"] == 6 and [i["position"] for i in paged["items"]] == [3, 4]
    assert client.get(url, params={"q": "kothrud 1"}).json()["total"] == 1
    assert client.get(url, params={"has": "email"}).json()["total"] == 0
    assert client.get(url, params={"change": "updated"}).json()["total"] == 0
    assert client.get(url, params={"sort": "nope"}).status_code == 422


def test_a_new_signal_on_a_known_organisation_counts_as_updated(client, engine):
    """M4: next month's "what's new" keeps known organisations with fresh buying signals."""
    from leadscraper.core.lead import Lead
    from leadscraper.db.runs import finish_run, start_run
    from leadscraper.db.store import LeadStore
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)
    document = config_document("Signals")

    def run(leads, signal_on=(), refresh=()):
        store = LeadStore(engine, project="Signals", country="IN")
        run_id = start_run(engine, ws.id, store.project_id, config_snapshot=document)
        store.run_id = run_id
        ids = [store.upsert(lead)[0] for lead in leads]
        store.tag_thread("hiring")
        for index, key in [*signal_on, *refresh]:
            store.add_signal(ids[index], "hiring", key=key, title=f"Hiring: {key}")
        store.close()
        finish_run(engine, run_id, stats={"engine": {}})
        return run_id, ids

    acme = Lead(business_name="Acme Dental", locality="Baner", category="Dentists",
                phones=["+919820000001"], sources=["google_maps"])
    beta = Lead(business_name="Beta Dental", locality="Baner", category="Dentists",
                phones=["+919820000002"], sources=["google_maps"])
    first, _ = run([acme, beta], signal_on=[(1, "old-posting")])
    # Next run: both found again; Acme has a new posting, Beta's old one is only refreshed.
    second, _ = run([acme, beta], signal_on=[(0, "react-dev")], refresh=[(1, "old-posting")])
    diff = client.get(f"{PREFIX}/runs/{second}/diff").json()
    by_name = {i["name"]: i for i in diff["items"]}
    assert diff["against"] == first
    assert by_name["Acme Dental"]["change"] == "updated"
    assert by_name["Acme Dental"]["reason"] == "new signal: Hiring: react-dev"
    assert by_name["Beta Dental"]["reason"] is None          # a refresh is not news
    new_only = client.get(f"{PREFIX}/runs/{second}/export.json", params={"scope": "new"}).json()
    assert [r["values"]["name"] for r in new_only["records"]] == ["Acme Dental"]
    assert new_only["records"][0]["change"] == "updated"
    records = client.get(f"{PREFIX}/runs/{second}/records", params={"scope": "new"}).json()
    assert [i["name"] for i in records["items"]] == ["Acme Dental"]


# --- 7. Configs and lists ------------------------------------------------------------------------

def test_tech_stack_on_a_list_needs_no_places_but_its_search_does():
    from leadscraper.config.schema import RunConfig

    document = {"schema_version": 1, "name": "Stacks", "project": "Stacks",
                "geography": {"country": "GB"},
                "lead_types": {"tech_stack": {"check": "targets",
                                              "targets": [{"website": "shop.example"}]}}}
    assert RunConfig.model_validate(document).geography.places == []
    searching = {**document, "lead_types": {"tech_stack": {
        "check": "targets", "technologies": ["WordPress"],
        "sources": {"footprints": {"enabled": True}}}}}
    with pytest.raises(ValueError, match="geography.places is required: tech_stack"):
        RunConfig.model_validate(searching)


def test_the_api_validates_a_list_only_config(client):
    document = {"schema_version": 1, "name": "Audit list", "project": "Audit list",
                "geography": {"country": "IN"},
                "lead_types": {"digital_audit": {"audit": "targets",
                                                 "targets": [{"website": "a.example"}]}}}
    checked = client.post(f"{PREFIX}/configs/validate", json=document).json()
    assert checked["valid"] is True, checked["errors"]
    estimate = client.post(f"{PREFIX}/estimate", json={"config": document})
    assert estimate.status_code == 200, estimate.text
    assert [u["source"] for u in estimate.json()["units"]] == ["upload"]
    schema = client.get(f"{PREFIX}/schema/run-config").json()
    assert schema["ui"]["geography.places"]["required"] is False
    assert schema["ui"]["geography.country"]["required"] is True


def test_suppression_import_dry_run_says_what_would_happen(client):
    created = client.post(f"{PREFIX}/suppression-lists", json={
        "name": "Customers", "entries": [{"kind": "domain", "value": "known-co.in"}]}).json()
    csv = ("Company,Website,Phone,Notes\n"
           "Acme Dental,acme-dental.in,+91 98200 11111,vip\n"
           "Known Co,known-co.in,,\n"
           ",,,call back later\n"
           "Beta Clinic,,,\n").encode()
    url = f"{PREFIX}/suppression-lists/{created['id']}/import"
    preview = client.post(url, params={"dry_run": True},
                          files={"file": ("list.csv", csv, "text/csv")}).json()
    assert preview["dry_run"] is True and preview["by_header"] is True
    assert [(c["header"], c["kind"]) for c in preview["columns"]] == [
        ("Company", "name"), ("Website", "domain"), ("Phone", "phone"), ("Notes", None)]
    assert preview["counts"] == {"name": 3, "domain": 1, "phone": 1}
    assert preview["duplicates"] == 1 and preview["read"] == 4
    assert preview["unclassified_count"] == 1
    assert preview["unclassified"] == [{"row": 4, "values": ["call back later"],
                                        "reason": "no column this import reads"}]
    assert client.get(f"{PREFIX}/suppression-lists/{created['id']}").json()["entries"] == 1
    done = client.post(url, files={"file": ("list.csv", csv, "text/csv")}).json()
    assert done["added"] == preview["added"] == 5 and done["dry_run"] is False
    # A file without a header is classified value by value.
    bare = client.post(url, params={"dry_run": True}, files={"file": (
        "bare.csv", b"new-clinic.in\n+91 98200 22222\nGamma Labs\n!!!\n", "text/csv")}).json()
    assert bare["by_header"] is False and bare["columns"] == []
    assert bare["counts"] == {"name": 1, "domain": 1, "phone": 1}
    assert bare["unclassified_count"] == 1


# --- 8. Small items ------------------------------------------------------------------------------

def test_schedules_show_their_next_three_firings(client):
    saved = client.post(f"{PREFIX}/configs", json={"document": config_document("Sched")}).json()
    created = client.post(f"{PREFIX}/schedules", json={
        "saved_config_id": saved["id"], "cron": "30 6 1 * *",
        "timezone": "Asia/Kolkata"}).json()
    runs = created["next_runs"]
    assert len(runs) == 3 and runs[0] == created["next_run_at"]
    from datetime import datetime
    from zoneinfo import ZoneInfo

    local = [datetime.fromisoformat(r.replace("Z", "+00:00")).astimezone(
        ZoneInfo("Asia/Kolkata")) for r in runs]
    assert {(d.day, d.hour, d.minute) for d in local} == {(1, 6, 30)}
    assert len({(d.year, d.month) for d in local}) == 3
    disabled = client.patch(f"{PREFIX}/schedules/{created['id']}",
                            json={"enabled": False}).json()
    assert disabled["next_runs"] == []


def test_candidate_sources_say_what_discovered_them_and_travel_in_bundles(client, engine,
                                                                           tmp_path):
    import io
    import json as _json
    import zipfile

    from leadscraper.services import ai
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)
    saved = client.post(f"{PREFIX}/configs", json={"document": config_document("Disc")}).json()
    origin = ai.discovered_by(engine, ws, saved_config_id=saved["id"])
    assert origin["config_name"] == "Disc" and origin["saved_config_id"] == saved["id"]
    row = ai._store_candidate(engine, ws, {"url": "https://dentists-directory.example/pune",
                                           "name": "Pune dentists"},
                              country="IN", proposed_by="ai", discovered_by=origin)
    assert row.pop("_new") is True
    listed = client.get(f"{PREFIX}/ai/candidate-sources").json()["items"]
    assert listed[0]["discovered_by"]["config_name"] == "Disc"
    client.post(f"{PREFIX}/ai/candidate-sources/{row['id']}/decision",
                json={"status": "approved"})
    bundle = client.get(f"{PREFIX}/bundle/export").content
    with zipfile.ZipFile(io.BytesIO(bundle)) as zf:
        carried = _json.loads(zf.read("candidate_sources.json"))
    assert carried[0]["status"] == "approved"
    assert carried[0]["discovered_by"] == {"config_name": "Disc"}       # names, not ids
    # Into another installation: the candidate arrives approved, re-linked by name.
    from leadscraper.db.engine import open_database

    other = open_database(f"sqlite:///{(tmp_path / 'other.sqlite3').as_posix()}")
    try:
        with TestClient(create_app(other)) as second:
            second.post(f"{PREFIX}/configs", json={"document": config_document("Disc")})
            report = second.post(f"{PREFIX}/bundle/import",
                                 files={"file": ("b.zip", bundle, "application/zip")}).json()
            assert report["candidate_sources"] == {"added": 1, "skipped": 0}
            got = second.get(f"{PREFIX}/ai/candidate-sources").json()["items"][0]
            assert got["status"] == "approved"
            assert got["discovered_by"]["config_name"] == "Disc"
            assert got["discovered_by"]["saved_config_id"]
            again = second.post(f"{PREFIX}/bundle/import",
                                files={"file": ("b.zip", bundle, "application/zip")}).json()
            assert again["candidate_sources"] == {"added": 0, "skipped": 1}
    finally:
        other.dispose()


def test_webhook_urls_are_masked_everywhere_the_api_shows_them(client, engine):
    from sqlalchemy import update

    from leadscraper.db.models import NotificationTarget

    secret = "https://hooks.slack.com/services/T000/B000/SECRETPATH"
    created = client.post(f"{PREFIX}/notifications", json={
        "name": "Sales", "kind": "webhook", "config": {"url": secret}})
    assert created.status_code == 201, created.text
    target = created.json()
    assert target["config"]["url"] == "https://hooks.slack.com/***"
    # An HTTP library's error repeats the URL and its path; neither is shown.
    with engine.begin() as conn:
        conn.execute(update(NotificationTarget.__table__).values(last_error=(
            "ConnectionError: HTTPSConnectionPool(host='hooks.slack.com', port=443): Max "
            f"retries exceeded with url: /services/T000/B000/SECRETPATH ({secret})")))
    shown = client.get(f"{PREFIX}/notifications/{target['id']}").text
    listed = client.get(f"{PREFIX}/notifications").text
    for text in (shown, listed):
        assert "SECRETPATH" not in text and "T000" not in text
    assert "/***" in client.get(f"{PREFIX}/notifications/{target['id']}").json()["last_error"]


# --- 9. Serving ----------------------------------------------------------------------------------

def test_the_built_web_ui_is_served_at_the_root_with_client_routes(engine, tmp_path,
                                                                   monkeypatch):
    build = tmp_path / "webui"
    (build / "assets").mkdir(parents=True)
    (build / "index.html").write_text("<!doctype html><title>Fieldbook</title>")
    (build / "assets" / "app-1a2b.js").write_text("console.log(1)")
    (build / "favicon.svg").write_text("<svg/>")
    (tmp_path / "secret.txt").write_text("outside the build")
    monkeypatch.setenv("LEADSCRAPER_WEB_DIR", str(build))
    with TestClient(create_app(engine)) as client:
        root = client.get("/")
        assert root.status_code == 200 and "Fieldbook" in root.text
        assert root.headers["cache-control"] == "no-cache"
        deep = client.get("/runs/42/units")                 # a client route
        assert deep.status_code == 200 and "Fieldbook" in deep.text
        asset = client.get("/assets/app-1a2b.js")
        assert asset.text == "console.log(1)" and "immutable" in asset.headers["cache-control"]
        assert client.get("/favicon.svg").text == "<svg/>"
        assert client.get("/missing.png").status_code == 404
        assert client.get("/../secret.txt").status_code == 404
        assert client.get("/assets/../../secret.txt").status_code in (404, 200)
        assert "outside the build" not in client.get("/assets/../../secret.txt").text
        # The API, its docs and the health alias keep their own routes.
        assert client.get(f"{PREFIX}/docs").status_code == 200
        assert client.get(f"{PREFIX}/health").json()["status"] in ("ok", "degraded")
        assert client.get("/health").status_code in (200, 503)
        missing = client.get(f"{PREFIX}/no-such-route")
        assert missing.status_code == 404 and missing.headers["content-type"].startswith(
            "application/json")


def test_without_a_built_ui_the_root_leads_to_the_api_docs(engine, monkeypatch, tmp_path):
    monkeypatch.setenv("LEADSCRAPER_WEB_DIR", str(tmp_path / "not-built"))
    with TestClient(create_app(engine)) as client:
        response = client.get("/", follow_redirects=False)
        assert response.status_code == 307
        assert response.headers["location"] == f"{PREFIX}/docs"


def test_presets_ship_as_package_data(client, monkeypatch, tmp_path):
    """M5: the presets live in the package, so a plain pip install has them."""
    import tomllib

    import leadscraper
    from leadscraper import paths
    from leadscraper.config import Config

    assert paths.PRESETS_DIR.parent == Path(leadscraper.__file__).resolve().parent
    shipped = sorted(p.name for p in paths.PRESETS_DIR.glob("*.yaml"))
    assert shipped == ["mumbai-event-vendors.yaml", "nashik-venues.yaml"]
    pyproject = tomllib.loads((Path(__file__).resolve().parent.parent / "pyproject.toml")
                              .read_text())
    assert "presets/*.yaml" in pyproject["tool"]["setuptools"]["package-data"]["leadscraper"]
    # GET /presets and the old relative path work from anywhere.
    monkeypatch.chdir(tmp_path)
    listed = {p["file"] for p in client.get(f"{PREFIX}/presets").json()
              if p["source"] == "shipped"}
    assert listed == set(shipped)
    assert Config.load("presets/nashik-venues.yaml").get("project") == "Nashik venues"


# --- 3. Queue and preview ------------------------------------------------------------------------

def slow_source(name: str, leads: int, seconds: float, host: str):
    """A discovery source that takes real time (the heartbeat that notices a waiting
    preview runs on the wall clock)."""
    import time as _time

    from leadscraper.core.lead import Lead  # noqa: F401
    from leadscraper.sources.base import Source

    def discover(self, locality, category):
        for i in range(leads):
            _time.sleep(seconds)
            digits = sum(ord(c) for c in f"{locality.name}{category.name}") * 100 + i
            yield self.make_lead(business_name=f"{category.name} Hall {locality.name} {i}",
                                 locality=locality.name, category=category.name,
                                 phones=[f"+9197{digits % 10**8:08d}"])

    return type(f"Slow_{name}", (Source,), {
        "name": name, "discover": discover, "rate_keys": lambda self: [host]})


def three_areas(name: str) -> dict:
    document = config_document(name)
    document["geography"]["areas"] = [{"name": "Baner"}, {"name": "Kothrud"},
                                      {"name": "Aundh"}]
    return document


def test_previews_jump_the_queue(engine):
    from leadscraper.db.runs import next_queued, preview_waiting, start_run
    from leadscraper.services.projects import ensure_project
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)
    project = ensure_project(engine, ws, "Queue")
    older = start_run(engine, ws.id, project["id"], status="queued")
    assert not preview_waiting(engine)
    preview = start_run(engine, ws.id, project["id"], status="queued", kind="preview")
    newer = start_run(engine, ws.id, project["id"], status="queued")
    assert next_queued(engine) == [preview, older, newer]
    assert preview_waiting(engine)


def test_a_preview_pauses_the_active_run_and_the_run_resumes_after_it(client, engine,
                                                                      fixture_sources):
    import threading
    import time as _time

    from leadscraper.engine.runner import YIELD_REASON

    fixture_sources({"google_maps": slow_source("google_maps", 4, 0.25, "www.google.com")})
    run = client.post(f"{PREFIX}/runs", json={"config": three_areas("Busy")}).json()
    worker = threading.Thread(target=run_worker, args=(engine,))
    worker.start()
    deadline = _time.monotonic() + 30
    while client.get(f"{PREFIX}/runs/{run['id']}").json()["status"] != "running":
        assert _time.monotonic() < deadline
        _time.sleep(0.02)
    preview = client.post(f"{PREFIX}/preview", json={"config": three_areas("Busy"),
                                                     "seconds": 60})
    assert preview.status_code == 202, preview.text
    worker.join(timeout=120)
    assert not worker.is_alive()

    done = client.get(f"{PREFIX}/runs/{run['id']}").json()
    sample = client.get(f"{PREFIX}/runs/{preview.json()['id']}").json()
    assert sample["status"] == "completed" and sample["preview"]["sample"]
    assert done["status"] == "completed", done["error"]
    assert done["attempts"] == 2                          # it yielded once, then resumed
    assert done["organizations"] == {"new": 12}          # nothing lost, nothing twice
    states = [(e["status"], e.get("reason"))
              for e in client.get(f"{PREFIX}/runs/{run['id']}/events/history").json()
              if e["type"] == "run_state"]
    assert ("queued", YIELD_REASON) in states and states[-1][0] == "completed"
    # The preview ran while the run was back in the queue: between its two attempts.
    assert sample["started_at"] < done["finished_at"]
    assert sample["finished_at"] <= done["finished_at"]


def gb_signals_document(name="GB signals"):
    return {"schema_version": 1, "name": name, "project": name,
            "geography": {"country": "GB", "places": ["Leeds"], "center": [53.8, -1.55],
                          "admin_area": "England"},
            "lead_types": {"local_business": {"enabled": False},
                           "tenders": {"enabled": True}, "registrations": {"enabled": True},
                           "digital_audit": {"audit": "targets",
                                             "targets": [{"website": f"s{i}.example"}
                                                         for i in range(8)]}},
            "runtime": {"heartbeat_seconds": 0.05}}


def test_a_preview_samples_every_lead_type(client, engine):
    """M2: no local_business needed; each other lead type gets its first unit, a list its
    first rows."""
    from leadscraper.engine.preview import PREVIEW_LIST_ROWS, plan_preview
    from leadscraper.engine.runner import RunRequest, execute
    from leadscraper.services.runs import build_request

    config = build_request(gb_signals_document()).config
    plan = plan_preview(config)
    assert plan.localities == [] and plan.categories == [] and plan.sources == []
    assert plan.unit_caps == {"tenders": 1, "registrations": 1, "digital_audit": 1}
    targets = plan.scratch.run_config.lead_type("digital_audit").targets
    assert len(targets) == PREVIEW_LIST_ROWS
    request = plan.request(dry_run=True, print_plan=False, engine=engine)
    assert isinstance(request, RunRequest) and request.localities is None
    estimate = execute(request).estimate
    planned = {}
    for unit in estimate["units"]:
        planned[unit["lead_type"]] = planned.get(unit["lead_type"], 0) + 1
    assert all(count == 1 for count in planned.values()), planned
    # Through the API: queued (it used to be refused without an area x category).
    queued = client.post(f"{PREFIX}/preview", json={"config": gb_signals_document()})
    assert queued.status_code == 202, queued.text
    assert queued.json()["request"]["unit_caps"] == {"tenders": 1, "registrations": 1,
                                                     "digital_audit": 1}


def test_deploy_docs_recommend_one_worker():
    text = (Path(__file__).resolve().parent.parent / "docs" / "deploy.md").read_text()
    assert "one worker" in text.lower()
    assert "RateLimiter" in text


def test_a_firing_schedule_lands_in_the_inbox(client, engine):
    from datetime import timedelta

    from sqlalchemy import update

    from leadscraper.db.models import Schedule
    from leadscraper.services.query import utcnow
    from leadscraper.services.schedules import fire_due

    saved = client.post(f"{PREFIX}/configs", json={"document": config_document("Fire")}).json()
    schedule = client.post(f"{PREFIX}/schedules", json={
        "saved_config_id": saved["id"], "cron": "@daily", "name": "Daily Fire"}).json()
    with engine.begin() as conn:
        conn.execute(update(Schedule.__table__).values(next_run_at=utcnow() - timedelta(1)))
    [run_id] = fire_due(engine)
    item = client.get(f"{PREFIX}/inbox").json()["items"][0]
    assert item["kind"] == "schedule_fired" and item["run_id"] == run_id
    assert item["link"] == {"run_id": run_id, "schedule_id": schedule["id"]}
    assert item["title"] == f"Schedule 'Daily Fire' started run {run_id}"


def test_the_committed_openapi_document_is_current(engine):
    """The web UI's client is generated from docs/openapi.json (UI-1); it must match the
    API. Regenerate: python -m leadscraper api --openapi docs/openapi.json"""
    import json as _json

    committed = (Path(__file__).resolve().parent.parent / "docs" / "openapi.json").read_text(
        encoding="utf-8")
    current = _json.dumps(create_app(engine).openapi(), indent=1) + "\n"
    assert committed == current, "docs/openapi.json is stale: regenerate it"
