"""UI-6 (phone, first run, polish) backend addition.

* The first-run setup is recorded per installation in the workspace settings
  (``setup.finished_at`` / ``setup.skipped_at``): null on a fresh data directory, set by
  the setup's Finish or Skip, cleared to offer it again, and validated as ISO 8601.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent))

from leadscraper.api import create_app  # noqa: E402
from test_api import PREFIX  # noqa: E402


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


def test_a_fresh_installation_has_not_been_set_up(client):
    setup = client.get(f"{PREFIX}/settings").json()["setup"]
    assert setup == {"finished_at": None, "skipped_at": None}


def test_finishing_skipping_and_reopening_the_setup(client):
    done = client.patch(f"{PREFIX}/settings",
                        json={"setup": {"finished_at": "2026-12-04T09:30:00+00:00"}})
    assert done.status_code == 200, done.text
    assert done.json()["setup"] == {"finished_at": "2026-12-04T09:30:00+00:00",
                                    "skipped_at": None}
    # Other settings are untouched, and a later patch of something else keeps it.
    assert client.patch(f"{PREFIX}/settings", json={"robots_txt": False}).status_code == 200
    after = client.get(f"{PREFIX}/settings").json()
    assert after["robots_txt"] is False
    assert after["setup"]["finished_at"] == "2026-12-04T09:30:00+00:00"
    # Opened again from Settings: null clears it, so the setup is offered once more.
    cleared = client.patch(f"{PREFIX}/settings",
                           json={"setup": {"finished_at": None, "skipped_at": None}})
    assert cleared.json()["setup"] == {"finished_at": None, "skipped_at": None}
    skipped = client.patch(f"{PREFIX}/settings",
                           json={"setup": {"skipped_at": "2026-12-04T10:00:00Z"}})
    assert skipped.json()["setup"] == {"finished_at": None, "skipped_at": "2026-12-04T10:00:00Z"}


@pytest.mark.parametrize("bad", [{"finished_at": "yesterday"}, {"done": "2026-12-04T09:30:00Z"}])
def test_the_setup_record_is_validated(client, bad):
    response = client.patch(f"{PREFIX}/settings", json={"setup": bad})
    assert response.status_code == 422, response.text
    assert client.get(f"{PREFIX}/settings").json()["setup"]["finished_at"] is None
