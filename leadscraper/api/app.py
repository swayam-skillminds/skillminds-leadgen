"""The FastAPI application: ``create_app()``; served by ``leadscraper api``.

Everything lives under ``/api/v1`` (OpenAPI at ``/api/v1/openapi.json``,
interactive docs at ``/api/v1/docs``). The API process never scrapes: it
reads and writes the database, and a worker (``leadscraper worker``) executes
the runs it queues.

**No authentication yet** (A.2.2). Serve it on localhost (the default) or on
a private network; ``docs/deploy.md`` covers putting it behind a reverse
proxy with access control on a server. When login arrives it goes into
``api/deps.py: current_workspace``.

Because there is no login, two browser attacks are closed off here:

* **DNS rebinding** -- only ``Host`` headers in ``LEADSCRAPER_ALLOWED_HOSTS``
  (default: localhost names; ``*`` allows any) are served;
* **cross-site requests** -- a POST / PATCH / DELETE carrying an ``Origin``
  header is refused unless that origin is a configured CORS origin or an
  allowed host, so a web page cannot cancel runs or purge data through the
  user's browser.

Errors are JSON ``{"detail": str, "errors": [...]}``: 404 not found, 409 a
conflict with the current state (a duplicate name, a run that cannot be
paused), 422 invalid input (a config that fails the schema, with the
schema's error list).
"""

from __future__ import annotations

import mimetypes
import os
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from sqlalchemy.engine import Engine

from .. import __version__
from ..services.errors import ServiceError
from . import schemas as s
from .routers import ai, configs, operations, projects, runs, system, workspace

# The web UI's file types, registered explicitly: on Windows `mimetypes` reads the registry,
# which can say application/javascript for .js or text/plain for .css (the latter breaks the
# page). FileResponse guesses through the same table, so this covers every asset response.
for _type, _suffixes in (("text/javascript", (".js", ".mjs")), ("text/css", (".css",)),
                         ("image/svg+xml", (".svg",)), ("font/woff2", (".woff2",)),
                         ("application/json", (".json",))):
    for _suffix in _suffixes:
        mimetypes.add_type(_type, _suffix)

PREFIX = "/api/v1"
CORS_ENV = "LEADSCRAPER_CORS_ORIGINS"
HOSTS_ENV = "LEADSCRAPER_ALLOWED_HOSTS"
DEFAULT_HOSTS = "localhost,127.0.0.1,::1,testserver"
UNSAFE = frozenset({"POST", "PUT", "PATCH", "DELETE"})


def _env_list(name: str, default: str = "") -> list[str]:
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]

TAGS = [
    {"name": "system", "description": "Health and the run-config schema with UI hints."},
    {"name": "catalog", "description": "Lead types and sources: where they apply, health."},
    {"name": "projects", "description": "Long-lived lead databases runs merge into."},
    {"name": "configs", "description": "Saved, versioned run configs; presets."},
    {"name": "runs", "description": "Estimate, preview, run, control, history, events, diff."},
    {"name": "organizations", "description": "The leads: filter, inspect, erase."},
    {"name": "exports", "description": "XLSX / CSV / JSON / Google Sheets, from the database."},
    {"name": "suppression", "description": "Organisations to exclude or flag."},
    {"name": "lead types", "description": "Lead-type helpers: uploaded audit targets."},
    {"name": "schedules", "description": "Recurring runs of saved configs."},
    {"name": "notifications", "description": "Telling our own users that a run finished."},
    {"name": "settings", "description": "Retention, keep-awake, robots.txt."},
    {"name": "bundles", "description": "Move configs, projects and leads between machines."},
    {"name": "secrets", "description": "Keys: status and where each is set; write-only, local "
                                       "mode only. Values are never returned."},
    {"name": "inbox", "description": "What happened: runs ended, keys missing, sources "
                                     "proposed, schedules fired. Read state is shared."},
]

ERRORS = {404: {"model": s.Message, "description": "Not found."},
          409: {"model": s.Message, "description": "Conflicts with the current state."}}


def create_app(engine: Engine | None = None, *, db_url: str | None = None) -> FastAPI:
    if engine is None:
        from ..db.engine import open_database
        from ..paths import default_db_url

        engine = open_database(db_url or default_db_url())
    app = FastAPI(
        title="Skillminds lead generator",
        version=__version__,
        summary="Generate B2B leads from free public sources; never contacts them.",
        description=__doc__,
        openapi_tags=TAGS,
        openapi_url=f"{PREFIX}/openapi.json",
        docs_url=f"{PREFIX}/docs",
        redoc_url=f"{PREFIX}/redoc",
    )
    app.state.engine = engine

    @app.exception_handler(ServiceError)
    async def service_error(_request: Request, exc: ServiceError) -> JSONResponse:
        return JSONResponse(status_code=exc.status,
                            content={"detail": exc.detail, "errors": exc.errors})

    origins = _env_list(CORS_ENV)
    hosts = _env_list(HOSTS_ENV, DEFAULT_HOSTS)

    @app.middleware("http")
    async def refuse_cross_site_writes(request: Request, call_next):
        origin = request.headers.get("origin")
        if request.method in UNSAFE and origin and "*" not in hosts:
            origin_host = (urlsplit(origin).hostname or "").lower()
            if origin not in origins and origin_host not in hosts:
                return JSONResponse(status_code=403, content={
                    "detail": f"cross-site request from {origin} refused; add it to "
                              f"{CORS_ENV} to allow it", "errors": []})
        return await call_next(request)

    if origins:
        app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"],
                           allow_headers=["*"], expose_headers=["Content-Disposition"])
    if "*" not in hosts:
        app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)

    for module in (system, projects, configs, runs, operations, ai, workspace):
        app.include_router(module.router, prefix=PREFIX, responses=ERRORS)

    @app.get("/health", include_in_schema=False)
    def health_alias(request: Request):
        """For container health checks that cannot follow the prefix."""
        return system.get_health(request.app.state.engine)

    _serve_web_ui(app, web_dir())
    return app


WEB_DIR_ENV = "LEADSCRAPER_WEB_DIR"
#: The built web UI inside the package (UI-1 builds it there; package data).
PACKAGED_WEB_DIR = Path(__file__).resolve().parent.parent / "webui"


def web_dir() -> Path | None:
    """Where the built web UI is (``LEADSCRAPER_WEB_DIR``, else the package's ``webui``),
    or None when it has not been built: then ``/`` leads to the API docs."""
    override = os.environ.get(WEB_DIR_ENV)
    path = Path(override).expanduser() if override else PACKAGED_WEB_DIR
    return path.resolve() if (path / "index.html").is_file() else None


def _accepted_encodings(header: str) -> set[str]:
    """The content codings an ``Accept-Encoding`` header allows (``q=0`` refuses one)."""
    accepted = set()
    for part in header.split(","):
        name, _, params = part.strip().partition(";")
        if name and "q=0" not in params.replace(" ", "").replace("q=0.", "q=x"):
            accepted.add(name.strip().lower())
    return accepted


def _serve_web_ui(app: FastAPI, root: Path | None) -> None:
    """``GET /`` and every client route serve the single-page app (UI-0).

    A file that exists under the build is served as it is (``assets/`` are
    content-hashed: cached for a year); any other path without a file extension
    is a client route and gets ``index.html``, so a deep link (``/runs/42``)
    opens the app there. ``/api/...``, ``/health`` and ``/api/v1/docs`` keep
    their own routes; an unknown ``/api/...`` path stays a JSON 404.

    R-1: the build writes Brotli and gzip copies beside each asset (``app.js.br``,
    ``app.js.gz``); a browser that accepts one gets it with ``Content-Encoding``.
    Precompressed files, not a compression middleware: that would buffer the SSE
    run stream.
    """
    if root is None:
        @app.get("/", include_in_schema=False)
        def root_redirect() -> RedirectResponse:
            return RedirectResponse(f"{PREFIX}/docs")
        return

    index = root / "index.html"
    no_cache = {"Cache-Control": "no-cache"}

    @app.get("/", include_in_schema=False)
    def spa_index() -> FileResponse:
        return FileResponse(index, headers=no_cache)

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str, request: Request):
        if path == "api" or path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Not Found", "errors": []})
        target = (root / path).resolve()
        if target.is_relative_to(root) and target.is_file():
            cache = ({"Cache-Control": "public, max-age=31536000, immutable"}
                     if path.startswith("assets/") else no_cache)
            accepted = _accepted_encodings(request.headers.get("accept-encoding", ""))
            for encoding, suffix in (("br", ".br"), ("gzip", ".gz")):
                packed = target.with_name(target.name + suffix)
                if encoding in accepted and packed.is_file():
                    media_type = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
                    return FileResponse(packed, media_type=media_type, headers={
                        **cache, "Content-Encoding": encoding, "Vary": "Accept-Encoding"})
            return FileResponse(target, headers=cache)
        if "." in path.rsplit("/", 1)[-1]:
            return JSONResponse(status_code=404, content={"detail": "Not Found", "errors": []})
        return FileResponse(index, headers=no_cache)
