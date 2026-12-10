"""UI-2 (New search) backend changes.

* A lead type's validation errors keep the lead type's key in their location, so the
  config editor can mark the right line (``lead_types.hiring.roles``).
* ``GET /ai/providers`` lists the AI features a config can name (the AI step's toggles).
* The e2e backend's offline guard (``tests/e2e_plugin.py``) refuses the web.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from fastapi.testclient import TestClient

from leadscraper.ai.catalog import CONFIG_TIME, FEATURES

HERE = Path(__file__).resolve().parent

BASE = {"schema_version": 1, "name": "ui2", "project": "ui2",
        "geography": {"country": "IN", "places": ["Pune"]}}


def client() -> TestClient:
    from leadscraper.api.app import create_app

    return TestClient(create_app())


def test_lead_type_errors_carry_the_lead_types_key():
    with client() as api:
        body = api.post("/api/v1/configs/validate", json={
            **BASE, "lead_types": {"hiring": {"roles": "not a list"},
                                   "local_business": {"categories": [{"nam": "Dentists"}]}},
        }).json()
    assert body["valid"] is False
    locs = [error["loc"] for error in body["errors"]]
    assert ["lead_types", "hiring", "roles"] in locs
    assert ["lead_types", "local_business", "categories", 0, "name"] in locs


def test_a_value_error_inside_a_lead_type_keeps_its_message():
    with client() as api:
        body = api.post("/api/v1/configs/validate", json={
            **BASE, "lead_types": {"local_business": {"categories": [{"name": "Dentists"}],
                                                      "surprise": 1}}}).json()
    assert body["valid"] is False
    error = next(e for e in body["errors"] if e["loc"][:2] == ["lead_types", "local_business"])
    assert error["loc"] == ["lead_types", "local_business", "surprise"]
    assert error["msg"]


def test_ai_providers_lists_every_feature_with_when_it_runs():
    with client() as api:
        body = api.get("/api/v1/ai/providers").json()
    features = {f["name"]: f for f in body["features"]}
    assert set(features) == set(FEATURES)
    for name, feature in features.items():
        assert feature["description"] == FEATURES[name]
        assert feature["when"] == ("setup" if name in CONFIG_TIME else "run")


def test_the_e2e_plugin_refuses_the_web_and_registers_its_lead_type():
    script = (
        "import socket, e2e_plugin\n"
        "from leadscraper.leadtypes import registry\n"
        "assert registry.get('demo_finds').grid.rows is not None\n"
        "for call in (lambda: socket.getaddrinfo('example.com', 80),\n"
        "             lambda: socket.create_connection(('93.184.215.14', 80), timeout=2)):\n"
        "    try:\n"
        "        call()\n"
        "    except OSError:\n"
        "        pass\n"
        "    else:\n"
        "        raise SystemExit('reached the web')\n"
        "socket.getaddrinfo('localhost', 80)\n"
        "print('offline')\n")
    env = {"PYTHONPATH": str(HERE), "LEADSCRAPER_PLUGINS": "e2e_plugin", "PATH": ""}
    if sys.platform == "win32":  # Winsock can't start without it (WinError 10106)
        env["SYSTEMROOT"] = os.environ["SYSTEMROOT"]
    result = subprocess.run([sys.executable, "-c", script], env=env, cwd=HERE.parent,
                            capture_output=True, text=True, timeout=60)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "offline"
