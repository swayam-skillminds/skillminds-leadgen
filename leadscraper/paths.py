"""Where things live on disk.

Two roots, kept apart on purpose:

* ``PROJECT_ROOT`` -- the source checkout. Legacy config paths ("data/leads.csv")
  are relative to it, so existing runs keep writing where they always did. An
  installed package without a checkout, or a checkout it can't write to (the Docker
  image), uses ``data_dir()`` instead.
* ``PRESETS_DIR`` -- the shipped presets, inside the package (package data).
* ``data_dir()`` -- per-user application state (the lead database, caches),
  from ``platformdirs`` so it lands in the right place on macOS, Windows and
  Linux. ``LEADSCRAPER_DATA_DIR`` overrides it, e.g. for a server volume.
"""

from __future__ import annotations

import os
from pathlib import Path

_PACKAGE = Path(__file__).resolve().parent
_CHECKOUT = _PACKAGE.parent
#: The shipped presets: package data, so a plain ``pip install`` has them (audit M5).
PRESETS_DIR = _PACKAGE / "presets"

APP_NAME = "leadscraper"
APP_AUTHOR = "Skillminds"

DATA_DIR_ENV = "LEADSCRAPER_DATA_DIR"
DB_URL_ENV = "LEADSCRAPER_DB_URL"


def _project_root(checkout: Path = _CHECKOUT) -> Path:
    """The source checkout; an installed package (no checkout around it) uses the data
    folder instead, so a legacy relative path never lands inside site-packages. So does
    a checkout the process can't write to (UI-1): the Docker image's ``/app`` belongs to
    root, and the shipped presets' ``logs/…`` paths would fail there."""
    if (checkout / "pyproject.toml").is_file() and os.access(checkout, os.W_OK):
        return checkout
    return data_dir()


def resolve_config_path(path: str | Path) -> Path:
    """A config path as given, or -- for ``presets/<name>.yaml`` that doesn't exist where
    it is run from (an installed package, or another directory) -- the shipped preset."""
    given = Path(path)
    if given.exists() or given.is_absolute():
        return given
    parts = given.parts
    if len(parts) >= 2 and parts[0] == "presets":
        shipped = PRESETS_DIR.joinpath(*parts[1:])
        if shipped.exists():
            return shipped
    return given


def data_dir() -> Path:
    override = os.environ.get(DATA_DIR_ENV)
    if override:
        path = Path(override).expanduser()
    else:
        from platformdirs import user_data_dir

        path = Path(user_data_dir(APP_NAME, APP_AUTHOR))
    path.mkdir(parents=True, exist_ok=True)
    return path


PROJECT_ROOT = _project_root()


def cache_dir() -> Path:
    path = data_dir() / "cache"
    path.mkdir(parents=True, exist_ok=True)
    return path


def default_db_url() -> str:
    """The application database: ``LEADSCRAPER_DB_URL``, else SQLite in data_dir()."""
    url = os.environ.get(DB_URL_ENV)
    if url:
        return url
    return f"sqlite:///{(data_dir() / 'leadscraper.sqlite3').as_posix()}"
