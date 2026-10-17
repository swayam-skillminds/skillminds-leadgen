"""UI-1: what the web UI's foundation needed from the backend (UI-BUILD-PROMPT Phase UI-1)."""

from __future__ import annotations

import os
import stat

import pytest
from fastapi.testclient import TestClient

from leadscraper import paths
from leadscraper.api import create_app
from leadscraper.api import schemas as s


@pytest.mark.skipif(os.name == "nt" or os.geteuid() == 0, reason="POSIX permissions, not root")
def test_a_checkout_the_process_cannot_write_to_keeps_legacy_paths_in_the_data_folder(tmp_path, monkeypatch):
    # The Docker image: /app has pyproject.toml but belongs to root, so the shipped presets'
    # relative runtime paths (logs/failures.jsonl) must land in the data volume instead.
    monkeypatch.setenv(paths.DATA_DIR_ENV, str(tmp_path / "data"))
    checkout = tmp_path / "app"
    checkout.mkdir()
    (checkout / "pyproject.toml").write_text("[project]\n")
    assert paths._project_root(checkout) == checkout
    checkout.chmod(stat.S_IRUSR | stat.S_IXUSR)
    try:
        assert paths._project_root(checkout) == tmp_path / "data"
    finally:
        checkout.chmod(stat.S_IRWXU)
    # No checkout at all (an installed package): the data folder, as before.
    assert paths._project_root(tmp_path / "site-packages") == tmp_path / "data"


def test_the_grid_descriptor_and_post_progress_are_typed_in_the_openapi_document():
    # The UI's client is generated from the document, so these must be real types, not dicts.
    schema = create_app().openapi()["components"]["schemas"]
    grid = schema["LeadTypeInfo"]["properties"]["grid"]
    assert grid == {"$ref": "#/components/schemas/GridDescriptor"}
    assert set(schema["GridDescriptor"]["required"]) == {
        "axes", "rows", "columns", "switcher", "post_band", "post_only"}
    assert schema["GridAxisOut"]["properties"]["option"]["anyOf"][0]["enum"] == ["areas", "categories"]
    items = schema["Run"]["properties"]["post_progress"]["items"]
    assert items == {"$ref": "#/components/schemas/PostProgressOut"}


def test_every_lead_types_grid_validates_as_the_typed_descriptor():
    with TestClient(create_app()) as client:
        for item in client.get("/api/v1/catalog/lead-types").json():
            s.GridDescriptor.model_validate(item["grid"])
