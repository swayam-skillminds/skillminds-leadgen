"""UI-5 (operations and administration) backend additions.

* Suppression lists say which saved searches use them (``used_by``, each search at its
  latest version), their entries per kind, and whether they apply everywhere (the
  workspace's erasure list).
* ``GET /catalog/sources?health_days=7``: health over the runs that ended in the last
  seven days, not the last twenty runs.
* ``GET /runs?finished_after=``: Home's "finished since you last looked".
* ``GET /ai/usage?since=``: this month's spend.
* ``POST /schedules/preview``: the next three firings of a cron before saving, or why not.
* Workspace AI defaults (``ai.allow_billed_api``, ``ai.run_budget_usd``) fill a run
  config that leaves them unset, and never override one that sets them.
* ``POST /bundle/preview``: what an import would add, replace or skip, writing nothing.
"""

from __future__ import annotations

import io
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent))

from leadscraper.api import create_app  # noqa: E402
from test_api import PREFIX, config_document  # noqa: E402


@pytest.fixture
def engine():
    from app_db import fresh_application_db

    engine = fresh_application_db()
    yield engine
    engine.dispose()


@pytest.fixture
def client(engine):
    with TestClient(create_app(engine)) as client:
        yield client


def _finished_run(engine, document, *, finished_at=None, source="google_maps", found=1):
    """A finished run with one unit of `source`, ended at `finished_at` (default now)."""
    from leadscraper.db.models import Run, WorkUnitRow
    from leadscraper.db.runs import finish_run, start_run
    from leadscraper.db.store import LeadStore
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)
    store = LeadStore(engine, project=document["project"], country="IN")
    run_id = start_run(engine, ws.id, store.project_id, config_snapshot=document)
    store.close()
    with engine.begin() as conn:
        conn.execute(WorkUnitRow.__table__.insert().values(
            workspace_id=ws.id, run_id=run_id, unit_key=f"{source}:1", lead_type="local_business",
            source=source, status="done", found=found))
    finish_run(engine, run_id, stats={"engine": {}})
    if finished_at is not None:
        with engine.begin() as conn:
            conn.execute(Run.__table__.update().where(Run.__table__.c.id == run_id)
                         .values(finished_at=finished_at))
    return run_id


# --- lists ----------------------------------------------------------------------------------

def test_lists_say_which_searches_use_them_and_count_their_kinds(client):
    customers = client.post(f"{PREFIX}/suppression-lists", json={
        "name": "Customers", "entries": [{"value": "acme-dental-fictional.in"}, {"value": "+919820000001"},
                                         {"value": "Beta Dental"}, {"value": "gamma-dental-fictional.in"}]}
    ).json()
    assert customers["kinds"] == {"name": 1, "domain": 2, "phone": 1}
    assert customers["used_by"] == [] and customers["applies_everywhere"] is False

    document = config_document("Uses lists")
    document["filters"] = {"suppression_lists": ["Customers"]}
    saved = client.post(f"{PREFIX}/configs", json={"document": document}).json()
    other = config_document("Other search")
    client.post(f"{PREFIX}/configs", json={"document": other})
    listed = {i["name"]: i for i in client.get(f"{PREFIX}/suppression-lists").json()["items"]}
    assert listed["Customers"]["used_by"] == [{"id": saved["id"], "name": "Uses lists"}]

    # A search is judged by its latest version: dropping the list drops the use.
    document["filters"] = {"suppression_lists": []}
    client.post(f"{PREFIX}/configs/{saved['id']}/versions", json={"document": document})
    assert client.get(f"{PREFIX}/suppression-lists/{customers['id']}").json()["used_by"] == []

    # The erasure list applies to every export, whatever a search names.
    client.post(f"{PREFIX}/organizations/erase", json={"domain": "gone-fictional.in"})
    erasure = [i for i in client.get(f"{PREFIX}/suppression-lists").json()["items"]
               if i["name"] == "Erasure requests"]
    assert erasure and erasure[0]["applies_everywhere"] is True
    assert erasure[0]["kinds"]["domain"] == 1


# --- sources ------------------------------------------------------------------------------

def test_source_health_over_the_last_seven_days(client, engine):
    document = config_document("Health window")
    _finished_run(engine, document, source="justdial", found=0,
                  finished_at=datetime.now(timezone.utc) - timedelta(days=10))
    _finished_run(engine, document, source="google_maps", found=3)

    def health(**params):
        rows = client.get(f"{PREFIX}/catalog/sources", params=params).json()
        return {r["name"]: r["health"] for r in rows}

    everything = health()
    assert everything["justdial"]["units"] == 1 and everything["google_maps"]["units"] == 1
    week = health(health_days=7)
    assert week["justdial"] == {"status": "unknown"}           # ended ten days ago
    assert week["google_maps"]["units"] == 1 and week["google_maps"]["productive"] == 1
    assert client.get(f"{PREFIX}/catalog/sources", params={"health_days": 0}).status_code == 422


# --- Home ---------------------------------------------------------------------------------

def test_runs_finished_after_a_moment(client, engine):
    document = config_document("Since you looked")
    old = _finished_run(engine, document,
                        finished_at=datetime.now(timezone.utc) - timedelta(days=2))
    new = _finished_run(engine, document)
    looked = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    page = client.get(f"{PREFIX}/runs", params={"finished_after": looked}).json()
    assert [r["id"] for r in page["items"]] == [new] and page["total"] == 1
    everything = client.get(f"{PREFIX}/runs").json()
    assert {r["id"] for r in everything["items"]} == {old, new}


# --- AI -----------------------------------------------------------------------------------

def test_ai_usage_since_a_moment(client, engine):
    from leadscraper.db.models import AIUsage
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)
    now = datetime.now(timezone.utc)
    with engine.begin() as conn:
        for when, cost in ((now - timedelta(days=40), 1.25), (now, 0.5)):
            conn.execute(AIUsage.__table__.insert().values(
                workspace_id=ws.id, run_id=None, provider="anthropic", model="m",
                feature="planner", calls=1, cost_usd=cost, created_at=when))
    assert client.get(f"{PREFIX}/ai/usage").json()["cost_usd"] == pytest.approx(1.75)
    month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    recent = client.get(f"{PREFIX}/ai/usage", params={"since": month.isoformat()}).json()
    assert recent["cost_usd"] == pytest.approx(0.5) and recent["calls"] == 1
    assert recent["since"] is not None


def test_workspace_ai_defaults_fill_what_a_run_leaves_unset(client, engine):
    from leadscraper.config.legacy import Config
    from leadscraper.services.settings import apply_to_config
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)
    assert client.patch(f"{PREFIX}/settings", json={"ai": {
        "allow_billed_api": False, "run_budget_usd": 0.75}}).status_code == 200
    settings = client.get(f"{PREFIX}/settings").json()
    assert settings["ai"]["allow_billed_api"] is False
    assert settings["ai"]["run_budget_usd"] == 0.75

    bare = Config({"ai": {"enabled": True}})
    apply_to_config(engine, ws.id, bare)
    assert bare.get("ai.allow_billed_api") is False and bare.get("ai.max_cost_usd") == 0.75
    assert "ai.max_cost_usd" not in bare.overrides       # derived, not a user override

    own = Config({"ai": {"enabled": True, "allow_billed_api": True, "max_cost_usd": 3.0}})
    apply_to_config(engine, ws.id, own)
    assert own.get("ai.allow_billed_api") is True and own.get("ai.max_cost_usd") == 3.0
    assert client.patch(f"{PREFIX}/settings",
                        json={"ai": {"run_budget_usd": -1}}).status_code == 422


# --- schedules ----------------------------------------------------------------------------

def test_schedule_preview_before_saving(client):
    ok = client.post(f"{PREFIX}/schedules/preview",
                     json={"cron": "30 6 * * 1", "timezone": "Asia/Kolkata"}).json()
    assert ok["valid"] is True and ok["error"] is None and len(ok["next_runs"]) == 3
    firings = [datetime.fromisoformat(t.replace("Z", "+00:00")) for t in ok["next_runs"]]
    assert firings == sorted(firings) and firings[0] > datetime.now(timezone.utc)
    # 06:30 in Kolkata is 01:00 UTC, on a Monday.
    assert all((f.hour, f.minute, f.weekday()) == (1, 0, 0) for f in firings)
    assert firings[1] - firings[0] == timedelta(days=7)

    bad = client.post(f"{PREFIX}/schedules/preview", json={"cron": "every day"}).json()
    assert bad["valid"] is False and "5 fields" in bad["error"] and bad["next_runs"] == []
    zone = client.post(f"{PREFIX}/schedules/preview",
                       json={"cron": "0 6 * * *", "timezone": "Mars/Base"}).json()
    assert zone["valid"] is False and "timezone" in zone["error"]


# --- bundles ------------------------------------------------------------------------------

def test_bundle_preview_says_what_an_import_would_do_and_writes_nothing(engine, tmp_path,
                                                                        monkeypatch):
    from leadscraper.db.engine import open_database
    from leadscraper.services import bundle, configs, projects, schedules, suppression
    from leadscraper.services.workspace import default_workspace

    ws = default_workspace(engine)
    document = config_document("Bundle preview")
    _finished_run(engine, document)
    saved = configs.create_config(engine, ws, document)
    schedules.create_schedule(engine, ws, saved_config_id=saved["id"], cron="@weekly")
    suppression.create_list(engine, ws, name="Customers", entries=[{"value": "acme-dental-fictional.in"}])
    data = bundle.export_bundle(engine, ws, include_history=True)

    monkeypatch.setenv("LEADSCRAPER_DATA_DIR", str(tmp_path / "other"))
    other = open_database(f"sqlite:///{(tmp_path / 'other.sqlite3').as_posix()}")
    try:
        other_ws = default_workspace(other)
        with TestClient(create_app(other)) as client:
            def preview():
                response = client.post(f"{PREFIX}/bundle/preview", files={
                    "file": ("b.zip", io.BytesIO(data), "application/zip")})
                assert response.status_code == 200, response.text
                return response.json()

            first = preview()
            assert first["saved_configs"]["added"] == ["Bundle preview"]
            assert first["projects"]["created"] == ["Bundle preview"]
            assert first["suppression_lists"] == [{"name": "Customers", "exists": False,
                                                   "entries": 1}]
            assert first["schedules"]["added"] and first["runs"] == {"added": 1, "skipped": 0}
            assert "mumbai-event-vendors.yaml" in first["presets"]["skipped"]   # shipped
            # Nothing was written.
            assert configs.list_configs(other, other_ws).total == 0
            assert projects.find_project(other, other_ws, "Bundle preview") is None
            assert suppression.find_list(other, other_ws, "Customers") is None

            client.post(f"{PREFIX}/bundle/import", files={
                "file": ("b.zip", io.BytesIO(data), "application/zip")})
            again = preview()
            assert again["saved_configs"]["skipped"] == ["Bundle preview"]
            assert again["saved_configs"]["added"] == []
            assert again["projects"]["existing"] == ["Bundle preview"]
            assert again["suppression_lists"][0]["exists"] is True
            assert again["schedules"]["skipped"] and again["runs"] == {"added": 0, "skipped": 1}

            refused = client.post(f"{PREFIX}/bundle/preview", files={
                "file": ("b.zip", io.BytesIO(b"not a zip"), "application/zip")})
            assert refused.status_code == 422
    finally:
        other.dispose()


def test_the_e2e_memory_keychain_stores_keys_without_the_real_one(monkeypatch):
    import keyring

    from e2e_keyring import MemoryKeyring
    from leadscraper.core import secrets as store

    monkeypatch.delenv("LEADSCRAPER_NO_KEYRING", raising=False)
    previous = keyring.get_keyring()
    keyring.set_keyring(MemoryKeyring())
    try:
        assert store.keychain_available()
        store.set_secret("sam-gov-api-key", "fictional-value")
        assert store.secret_source("sam-gov-api-key") == "keyring"
        assert store.delete_secret("sam-gov-api-key")
        assert store.secret_source("sam-gov-api-key") is None
    finally:
        keyring.set_keyring(previous)
