"""UI-3 (the live run and its report) backend additions.

* ``GET /runs/{id}/overview`` and ``GET /projects/{id}/overview``: the workbook's
  Overview tab as data, equal to the JSON export's ``summary`` (the same table).
* ``GET /queue``: the worker's one lane, previews first.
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


def test_the_run_overview_equals_the_json_exports_summary(client, engine, fixture_sources):
    fixture_sources({"google_maps": clocked_source("google_maps", 3, "www.google.com")})
    run = client.post(f"{PREFIX}/runs", json={"config": config_document("Report")}).json()
    run_worker(engine)
    overview = client.get(f"{PREFIX}/runs/{run['id']}/overview").json()
    assert overview["run_id"] == run["id"] and overview["scope"] == "run"
    assert overview["country"] == "IN" and overview["currency"] == "INR"
    totals = overview["totals"]
    assert totals["records"] == 6 and totals["new"] == 6 and totals["updated"] == 0
    assert overview["empty_reasons"] == []
    assert [row["rank"] for row in overview["top"]] == list(range(1, 7))
    assert any(b["title"] == "By score band" for b in overview["breakdowns"])
    assert overview["coverage"][0]["field"] == "Any contact"
    labels = [row["label"] for row in overview["run_summary"]]
    assert labels[0] == "Project" and "Run" in labels and "Sorted by" in labels

    # The JSON export carries the same summary for the same moment.
    export = client.get(f"{PREFIX}/runs/{run['id']}/export.json",
                        params={"as_of": overview["generated_at"]}).json()["summary"]
    assert export["totals"] == totals
    assert export["breakdowns"] == overview["breakdowns"]
    assert export["coverage"] == overview["coverage"]
    assert [r["id"] for r in export["top"]] == [r["id"] for r in overview["top"]]
    assert [r["score"] for r in export["top"]] == [r["score"] for r in overview["top"]]
    assert [[label, value] for label, value in export["run_summary"]
            if label != "Generated"] == [[r["label"], r["value"]] for r in overview["run_summary"]
                                         if r["label"] != "Generated"]

    project = client.get(f"{PREFIX}/projects/{run['project_id']}/overview").json()
    assert project["scope"] == "project" and project["run_id"] is None
    assert project["totals"]["records"] == 6


def test_an_empty_run_says_why(client, engine, fixture_sources):
    fixture_sources({"google_maps": clocked_source("google_maps", 0, "www.google.com")})
    run = client.post(f"{PREFIX}/runs", json={"config": config_document("Nothing")}).json()
    run_worker(engine)
    overview = client.get(f"{PREFIX}/runs/{run['id']}/overview").json()
    assert overview["totals"]["records"] == 0 and overview["top"] == []
    assert overview["empty_reasons"]


def test_overview_of_an_unknown_run_is_404(client):
    assert client.get(f"{PREFIX}/runs/999/overview").status_code == 404
    assert client.get(f"{PREFIX}/projects/999/overview").status_code == 404


def test_the_queue_lists_previews_first_then_oldest(client, engine):
    from sqlalchemy import update

    from leadscraper.db.models import Run

    first = client.post(f"{PREFIX}/runs", json={"config": config_document("Q1")}).json()
    second = client.post(f"{PREFIX}/runs", json={"config": config_document("Q2")}).json()
    preview = client.post(f"{PREFIX}/preview", json={"config": config_document("Q3")}).json()
    queue = client.get(f"{PREFIX}/queue").json()
    assert queue["active"] == []
    assert [r["id"] for r in queue["queued"]] == [preview["id"], first["id"], second["id"]]
    assert queue["queued"][0]["kind"] == "preview"

    with engine.begin() as conn:
        conn.execute(update(Run.__table__).where(Run.__table__.c.id == first["id"])
                     .values(status="running"))
    queue = client.get(f"{PREFIX}/queue").json()
    assert [r["id"] for r in queue["active"]] == [first["id"]]
    assert [r["id"] for r in queue["queued"]] == [preview["id"], second["id"]]

    client.post(f"{PREFIX}/runs/{second['id']}/cancel")
    queue = client.get(f"{PREFIX}/queue").json()
    assert [r["id"] for r in queue["queued"]] == [preview["id"]]
