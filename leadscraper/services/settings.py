"""Workspace settings (Phase 3.1): retention, keep-awake, robots.txt (UI-6: first-run setup).

Stored as JSON on the workspace row, merged over :data:`DEFAULTS`, validated
by :class:`WorkspaceSettings`. They are defaults for runs: a run config that
sets ``runtime.keep_awake`` or ``runtime.robots_txt`` itself wins.

The data directory and database are process settings (``LEADSCRAPER_DATA_DIR``,
``LEADSCRAPER_DB_URL``): shown here, changed by restarting with another value.
"""

from __future__ import annotations

import copy
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select, update
from sqlalchemy.engine import Engine

from ..core.secrets import mask_db_url
from ..db.models import Workspace as WorkspaceRow
from .errors import Invalid, validation_errors
from .workspace import Workspace

WORKSPACES = WorkspaceRow.__table__


class Retention(BaseModel):
    model_config = ConfigDict(extra="forbid")

    logs_days: int | None = Field(
        30, ge=1, description="Delete run logs and failure logs (files) older than this.")
    events_days: int | None = Field(
        90, ge=1, description="Delete the progress events of finished runs older than this.")
    seen_urls_days: int | None = Field(
        90, ge=1, description="Forget fetched-URL memos older than this (pages are re-fetched).")


class WorkspaceAI(BaseModel):
    """The workspace's AI providers (Phase 5): defaults for runs, and for config assist."""

    model_config = ConfigDict(extra="forbid")

    providers: list[Any] = Field(
        default_factory=list,
        description="The fallback chain runs use when their config names none, first "
                    "preferred: names (\"anthropic\") or entries ({name, kind, base_url, "
                    "worker_model, judge_model, key_secret_name, ...}). Keys are secrets, "
                    "referred to by name only.")
    prices: dict[str, dict[str, Any]] = Field(
        default_factory=dict, description="Price overrides, USD per million tokens: "
                                          "{provider: {model: {input, output}}}.")
    assist_budget_usd: float = Field(
        0.50, ge=0, description="Cap per ICP-builder / planner / source-discovery request.")
    assist_features: list[str] = Field(
        default_factory=lambda: ["icp_builder", "planner", "source_discovery"],
        description="Which config-assist features may call AI.")
    allow_billed_api: bool | None = Field(
        None, description="UI-5: the default for runs whose config leaves ai.allow_billed_api "
                          "unset. false: never use a provider that bills separately; true: "
                          "the Anthropic API may lead the default chain. None: no default.")
    run_budget_usd: float | None = Field(
        None, ge=0, description="UI-5: the AI cap per run (USD) for runs whose config leaves "
                                "ai.budget_usd unset. None: the schema's default (2.0).")

    @field_validator("providers")
    @classmethod
    def _valid_providers(cls, value: list[Any]) -> list[Any]:
        from ..ai.providers.registry import make_spec
        from ..core.secrets import is_secret_key

        for entry in value:
            if isinstance(entry, dict) and any(is_secret_key(k) for k in entry):
                raise ValueError("provider entries name their key's secret "
                                 "(key_secret_name); they never hold a key")
            make_spec(entry)                    # raises ValueError for an unknown kind
        return value


class Setup(BaseModel):
    """UI-6: the first-run setup, once per installation (not per browser): when it was
    finished or skipped. Both null on a fresh data directory; the UI offers the setup
    until one is set, and Settings can open it again at any time."""

    model_config = ConfigDict(extra="forbid")

    finished_at: str | None = Field(
        None, description="When the first-run setup was finished (ISO 8601), or null.")
    skipped_at: str | None = Field(
        None, description="When the first-run setup was skipped (ISO 8601), or null.")

    @field_validator("finished_at", "skipped_at")
    @classmethod
    def _iso(cls, value: str | None) -> str | None:
        if value is None:
            return None
        from datetime import datetime

        try:
            datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            raise ValueError("an ISO 8601 date and time, or null") from None
        return value


class WorkspaceSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    retention: Retention = Field(default_factory=Retention)
    ai: WorkspaceAI = Field(default_factory=WorkspaceAI)
    keep_awake: bool = Field(True, description="Hold a keep-awake lock while a run is active "
                                               "(local mode).")
    robots_txt: bool = Field(True, description="Honour robots.txt when crawling businesses' own "
                                               "websites.")
    setup: Setup = Field(default_factory=Setup)


DEFAULTS: dict[str, Any] = WorkspaceSettings().model_dump()


def _merge(base: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    out = copy.deepcopy(base)
    for key, value in (patch or {}).items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = _merge(out[key], value)
        else:
            out[key] = value
    return out


def stored(engine: Engine, workspace_id: int) -> dict[str, Any]:
    with engine.connect() as conn:
        row = conn.execute(select(WORKSPACES.c.settings).where(
            WORKSPACES.c.id == workspace_id)).first()
    return dict(row[0] or {}) if row else {}


def effective(engine: Engine, workspace_id: int) -> WorkspaceSettings:
    merged = _merge(DEFAULTS, stored(engine, workspace_id))
    try:
        return WorkspaceSettings.model_validate(merged)
    except ValueError:
        return WorkspaceSettings()


def process_info() -> dict[str, Any]:
    import os

    from ..paths import data_dir, default_db_url

    return {"data_dir": str(data_dir()), "database": mask_db_url(default_db_url()),
            "mode": os.environ.get("LEADSCRAPER_MODE", "local")}


def get_settings(engine: Engine, ws: Workspace) -> dict[str, Any]:
    return {**effective(engine, ws.id).model_dump(), **process_info()}


def update_settings(engine: Engine, ws: Workspace, patch: dict[str, Any]) -> dict[str, Any]:
    """Merge `patch` into the workspace's settings (nested keys merge, not replace)."""
    readonly = {"data_dir", "database", "mode"} & set(patch or {})
    if readonly:
        raise Invalid(f"{', '.join(sorted(readonly))} cannot be changed here: set "
                      "LEADSCRAPER_DATA_DIR / LEADSCRAPER_DB_URL / LEADSCRAPER_MODE and restart")
    merged = _merge(_merge(DEFAULTS, stored(engine, ws.id)), patch or {})
    try:
        valid = WorkspaceSettings.model_validate(merged)
    except ValueError as exc:
        raise Invalid("invalid settings", errors=validation_errors(exc)) from None
    with engine.begin() as conn:
        conn.execute(update(WORKSPACES).where(WORKSPACES.c.id == ws.id)
                     .values(settings=valid.model_dump()))
    return get_settings(engine, ws)


def apply_to_config(engine: Engine, workspace_id: int, config: Any) -> None:
    """Fill ``runtime.keep_awake`` / ``runtime.robots_txt`` a run config leaves unset, and
    (UI-5) the AI defaults: ``ai.allow_billed_api`` and the per-run cap."""
    settings = effective(engine, workspace_id)
    for key, value in (("keep_awake", settings.keep_awake), ("robots_txt", settings.robots_txt)):
        if config.get(f"runtime.{key}") is None:
            config.set(f"runtime.{key}", value, record=False)
    ai = settings.ai
    if ai.allow_billed_api is not None and config.get("ai.allow_billed_api") is None:
        config.set("ai.allow_billed_api", ai.allow_billed_api, record=False)
    if (ai.run_budget_usd is not None and config.get("ai.max_cost_usd") is None
            and config.get("ai.budget_usd") is None):
        config.set("ai.max_cost_usd", ai.run_budget_usd, record=False)


def ai_settings(engine: Engine, workspace_id: int) -> dict[str, Any]:
    """The workspace's AI section (providers, prices, assist budget) as a plain dict."""
    try:
        return effective(engine, workspace_id).ai.model_dump()
    except Exception:                       # settings never stop a run
        return WorkspaceAI().model_dump()
