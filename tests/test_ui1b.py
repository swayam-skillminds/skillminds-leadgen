"""R-1: what the playful redesign needed from the backend (UI-REDESIGN-PROMPT Phase R-1)."""

from __future__ import annotations

import gzip

import pytest
from fastapi.testclient import TestClient

from leadscraper.api import create_app
from leadscraper.api.app import _accepted_encodings


def test_precompressed_assets_are_served_to_browsers_that_accept_them(tmp_path, monkeypatch):
    build = tmp_path / "webui"
    (build / "assets").mkdir(parents=True)
    (build / "index.html").write_text("<!doctype html><title>Fieldbook</title>")
    source = b"console.log('the map');" * 50
    (build / "assets" / "app-1a2b.js").write_bytes(source)
    (build / "assets" / "app-1a2b.js.gz").write_bytes(gzip.compress(source))
    brotli = pytest.importorskip("brotli")  # the test client decodes Brotli with it
    (build / "assets" / "app-1a2b.js.br").write_bytes(brotli.compress(source))
    (build / "assets" / "plain-9z.css").write_text("body{}")
    monkeypatch.setenv("LEADSCRAPER_WEB_DIR", str(build))
    with TestClient(create_app()) as client:
        br = client.get("/assets/app-1a2b.js", headers={"Accept-Encoding": "gzip, br"})
        assert br.headers["content-encoding"] == "br" and br.content == source
        assert br.headers["vary"] == "Accept-Encoding"
        assert br.headers["content-type"].startswith("text/javascript")
        assert "immutable" in br.headers["cache-control"]
        gz = client.get("/assets/app-1a2b.js", headers={"Accept-Encoding": "gzip"})
        assert gz.headers["content-encoding"] == "gzip" and gz.content == source  # decoded by httpx
        raw = client.get("/assets/app-1a2b.js", headers={"Accept-Encoding": "identity"})
        assert "content-encoding" not in raw.headers and raw.content == source
        # An asset without a compressed copy is served as it is.
        css = client.get("/assets/plain-9z.css", headers={"Accept-Encoding": "gzip, br"})
        assert "content-encoding" not in css.headers and css.text == "body{}"
        # The index stays uncached and uncompressed (it is tiny and must always be fresh).
        assert client.get("/").headers["cache-control"] == "no-cache"


def test_accept_encoding_honours_q_zero():
    assert _accepted_encodings("gzip, deflate, br") == {"gzip", "deflate", "br"}
    assert _accepted_encodings("br;q=0, gzip;q=0.8") == {"gzip"}
    assert _accepted_encodings("br;q=0.5") == {"br"}
    assert _accepted_encodings("") == set()
