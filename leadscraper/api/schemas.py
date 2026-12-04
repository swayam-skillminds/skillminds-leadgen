"""Request and response models of the HTTP API, each with an example.

The OpenAPI document is generated from these, so a UI (or its generated
client) gets field names, types, enums and an example for every endpoint.
``tests/test_api.py::test_openapi_covers_every_endpoint_with_examples``
fails if an endpoint is added without one.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")

NOW = "2026-10-07T09:30:00Z"
EXAMPLE_CONFIG = {
    "schema_version": 1, "name": "Pune dentists", "project": "Pune dentists",
    "geography": {"country": "IN", "places": ["Pune"], "areas": [{"name": "Baner"}]},
    "lead_types": {"local_business": {"categories": [{"name": "Dentists"}]}},
    "fields": {"include": ["phones", "emails", "website"]},
    "depth": "quick", "time_budget_minutes": 30,
}


def examples(*items: Any, **config: Any) -> ConfigDict:
    return ConfigDict(json_schema_extra={"examples": list(items)}, **config)


def _page_example(schema: dict[str, Any], model: type[BaseModel]) -> None:
    """A page's example: one item (the item model's own example) and the paging fields."""
    from typing import get_args

    item_type = (get_args(model.model_fields["items"].annotation) or (None,))[0]
    extra = (getattr(item_type, "model_config", {}) or {}).get("json_schema_extra") or {}
    items = (extra.get("examples") or [])[:1] if isinstance(extra, dict) else []
    schema["examples"] = [{"items": items, "total": 1, "limit": 50, "offset": 0}]


class Page(BaseModel, Generic[T]):
    """One page of a list. ``total`` counts every match, not just this page."""

    model_config = ConfigDict(json_schema_extra=_page_example)

    items: list[T]
    total: int
    limit: int
    offset: int


class Message(BaseModel):
    model_config = examples({"detail": "no run 42", "errors": []})

    detail: str
    errors: list[dict[str, Any]] = Field(default_factory=list)


# --- system -------------------------------------------------------------------------------------

class Check(BaseModel):
    model_config = ConfigDict(extra="allow")

    status: Literal["ok", "warn", "fail"]
    detail: str


class Health(BaseModel):
    model_config = examples({
        "status": "degraded", "version": "0.3.0", "time": NOW, "mode": "local",
        "checks": {"database": {"status": "ok", "detail": "sqlite, schema 0003"},
                   "browser": {"status": "ok", "detail": "Playwright 1.63.0, chromium-1200"},
                   "disk": {"status": "ok", "detail": "120.4 GB free at /data"},
                   "keys": {"status": "ok", "detail": "none configured (all optional)"},
                   "worker": {"status": "warn", "detail": "no worker is running"}}})

    status: Literal["ok", "degraded", "down"]
    version: str
    time: datetime
    mode: str
    checks: dict[str, Check]


class RunConfigSchema(BaseModel):
    model_config = examples({
        "schema": {"title": "Run config", "type": "object"},
        "ui": {"geography.country": {"label": "Country", "help": "Drives phone parsing...",
                                     "widget": "text", "default": None, "enum": None,
                                     "required": True, "step": "where", "advanced": False}},
        "example": EXAMPLE_CONFIG,
        "applicability": {"country": "US", "verticals": [],
                          "lead_types": [{"key": "local_business", "applicable": True,
                                          "reason": None}],
                          "sources": [{"name": "justdial", "kind": "discovery", "pack": "in",
                                       "applicable": False,
                                       "reason": "pack 'in' covers IN; this run is in US"}]},
        "events": {"oneOf": []}}, populate_by_name=True, serialize_by_alias=True)

    json_schema: dict[str, Any] = Field(..., alias="schema")
    ui: dict[str, dict[str, Any]]
    example: dict[str, Any]
    applicability: dict[str, Any]
    events: dict[str, Any]


class GridAxisOut(BaseModel):
    """One axis of the territory grid (``leadtypes.base.GridAxis``; UI-1 types it)."""

    label: str
    #: ``WorkUnit`` fields that place a unit on this axis; the first non-empty one wins.
    fields: list[Literal["area", "category", "source"]]
    #: Label for units with none of ``fields`` ("Whole {place}", "All categories"), or None.
    margin: str | None
    #: The run option a selection of whole rows/columns maps to (``areas`` /
    #: ``categories``), or None: read-only along this axis.
    option: Literal["areas", "categories"] | None


class GridDescriptor(BaseModel):
    """How a lead type's units lay out on the territory grid (``leadtypes.base.GridAxes``)."""

    axes: Literal[1, 2]
    rows: GridAxisOut | None
    columns: GridAxisOut
    switcher: Literal["source"] | None
    post_band: str | None
    post_only: bool


class LeadTypeInfo(BaseModel):
    model_config = examples({
        "key": "local_business", "title": "Local businesses",
        "description": "Businesses by category and location...", "applicable_countries": None,
        "applicable": True, "reason": None, "signals": [],
        "columns": [{"key": "phones", "header": "Phones", "kind": "phone", "field": "phones"}],
        "config_schema": {"title": "LocalBusinessConfig"},
        "grid": {"axes": 2,
                 "rows": {"label": "Areas", "fields": ["area"], "margin": "Whole {place}",
                          "option": "areas"},
                 "columns": {"label": "Categories", "fields": ["category"],
                             "margin": "All categories", "option": "categories"},
                 "switcher": "source", "post_band": "Enrichment", "post_only": False},
        "options": {}})

    key: str
    title: str
    description: str
    applicable_countries: list[str] | None
    applicable: bool
    reason: str | None
    signals: list[dict[str, Any]]
    columns: list[dict[str, Any]]
    config_schema: dict[str, Any]
    #: UI-0: how its work units lay out on the territory grid. ``axes`` 2 (``rows`` x
    #: ``columns``) or 1 (a row of ``columns`` cells); each axis names the unit fields
    #: giving a unit its place on it (first non-empty: area, category, source), the
    #: ``margin`` for units with none ("Whole {place}": the run's first place), and the
    #: run ``option`` a selection of whole rows/columns maps to (None: read-only).
    #: ``switcher``: the unit field the source chips filter by; ``post_band``: the label
    #: of the post-discovery progress band (``post_progress`` events); ``post_only``: it
    #: only assesses organisations other lead types found.
    grid: GridDescriptor
    #: UI-0: option lists for its settings form (technologies and version thresholds,
    #: ATS kinds, tender code presets, SIC divisions ...).
    options: dict[str, Any] = Field(default_factory=dict)


class SourceInfo(BaseModel):
    model_config = examples({
        "name": "justdial", "kind": "discovery", "pack": "in", "lead_type": "local_business",
        "applicable": False, "reason": "pack 'in' covers IN; this run is in US",
        "applicable_countries": ["IN"], "applicable_verticals": None, "scope": "combo",
        "priority": 30, "uses_browser": True, "fills": None,
        "defaults": {"enabled": True, "min_delay": 10.0, "max_delay": 22.0, "max_pages": 1},
        "endpoint": "https://www.justdial.com/{City}/{query}-in-{locality}",
        "method": "Playwright", "terms": "Blocks automated clients...", "review": False,
        "last_verified": "2026-10-06 (blocked)",
        "health": {"status": "degraded", "runs": 3, "units": 12, "productive": 2, "empty": 4,
                   "failed": 0, "failures": {"blocked": 8}, "blocks": 8, "success_rate": 0.167,
                   "failure_rate": 0.0, "block_rate": 0.4}})

    name: str
    kind: Literal["discovery", "enrichment"]
    pack: str
    lead_type: str
    applicable: bool
    reason: str | None
    applicable_countries: list[str] | None
    applicable_verticals: list[str] | None
    scope: str
    priority: int
    uses_browser: bool
    fills: list[str] | None
    defaults: dict[str, Any]
    endpoint: str
    method: str
    terms: str
    review: bool
    last_verified: str | None
    health: dict[str, Any]
    #: Phase 7: for a source that only answers with an API key -- whether one is configured
    #: (never the key) and where to get one. ``health.status`` is ``key_not_configured``
    #: while none is and the source has no history.
    key: "SourceKey | None" = None


class SourceKey(BaseModel):
    model_config = examples({"secret_name": "sam-gov-api-key", "configured": False,
                             "register_url": "https://sam.gov (sign in, then Account Details → "
                                             "Public API Key)"})

    secret_name: str
    configured: bool
    register_url: str = ""
    #: UI-0: False for a key that only improves a source which also runs without it
    #: (PageSpeed's keyless quota, GitHub's unauthenticated limit).
    required: bool = True


SourceInfo.model_rebuild()


class RunOptions(BaseModel):
    """What to run beyond the config: a slice, a depth, a time budget."""

    model_config = examples({"depth": "quick", "time_budget_minutes": 15, "areas": ["Baner"],
                             "sources": ["google_maps"]}, extra="forbid")

    depth: Literal["quick", "balanced", "deep"] | None = None
    time_budget_minutes: float | None = Field(None, gt=0)
    areas: list[str] | None = Field(None, description="Only these areas (default: all).")
    categories: list[str] | None = None
    sources: list[str] | None = Field(None, description="Discovery sources; [] = none.")
    enrichers: list[str] | None = Field(None, description="Enrichers; [] = no enrichment.")
    lead_types: list[str] | None = None
    force_enrich: bool | None = None
    discovery_workers: int | None = Field(None, ge=1, le=16)


class EstimateRequest(BaseModel):
    model_config = examples({"config": EXAMPLE_CONFIG, "options": {"time_budget_minutes": 15}},
                            {"saved_config_id": 7}, extra="forbid")

    config: dict[str, Any] | None = None
    saved_config_id: int | None = None
    version: int | None = None
    options: RunOptions = Field(default_factory=RunOptions)


class EstimateUnit(BaseModel):
    """One unit of the per-unit plan (UI-0): where it sits on the grid and whether it fits."""

    model_config = examples({
        "key": "local_business|google_maps|Baner|Dentists", "lead_type": "local_business",
        "source": "google_maps", "area": "Baner", "category": "Dentists", "scope": "combo",
        "stage": 0, "order": 0, "expected_seconds": 146.5, "expected_new": 4.2,
        "basis": "prior", "fits": True, "skipped_reason": None, "skip_class": None,
        "unavailable": None})

    key: str
    lead_type: str
    source: str
    area: str | None
    category: str | None
    #: run (once) | locality (per area) | combo (per area x category).
    scope: str
    #: Discovery stage: it starts only after every unit of a lower stage.
    stage: int
    #: Its position in the schedule (priority order under a budget); None if not run.
    order: int | None
    expected_seconds: float
    expected_new: float
    #: learned (this unit's history) | source (its source's) | prior (cold start).
    basis: str
    #: It runs: inside the time budget, and able to run (its key is configured).
    fits: bool
    skipped_reason: str | None
    skip_class: Literal["budget", "key", "stop"] | None
    #: Why it can't run at all (a key not configured), or None.
    unavailable: str | None


class Estimate(BaseModel):
    """The engine's estimate; ``docs/engine.md`` explains every field."""

    model_config = examples({
        "units_queued": 8, "per_lead_type": {"local_business": {"google_maps": 4,
                                                                "google_search": 4}},
        "p50_seconds": 912.4, "p90_seconds": 1388.0, "expected_new": 41.2,
        "finalise_seconds": 15.0, "basis": {"prior": 8},
        "budget": {"seconds": 900, "units_fit": 6, "units_skipped": 2, "p50_seconds": 885.0,
                   "p90_seconds": 990.0}, "ai": None,
        "units": EstimateUnit.model_config["json_schema_extra"]["examples"]}, extra="allow")

    p50_seconds: float | None = None
    p90_seconds: float | None = None
    #: UI-0: the per-unit plan, in plan order (the territory grid forming).
    units: list[EstimateUnit] = Field(default_factory=list)


class PreviewRequest(BaseModel):
    model_config = examples({"config": EXAMPLE_CONFIG, "seconds": 120, "area": "Baner"},
                            extra="forbid")

    config: dict[str, Any] | None = None
    saved_config_id: int | None = None
    version: int | None = None
    seconds: float = Field(120, ge=10, le=900)
    area: str | None = None
    category: str | None = None


# --- projects -------------------------------------------------------------------------------------

class Project(BaseModel):
    model_config = examples({
        "id": 3, "name": "Pune dentists", "slug": "pune-dentists",
        "description": "Clinics for the dental-software pitch", "retention_days": 365,
        "organizations": 412, "runs": 5, "last_run_at": NOW, "created_at": NOW,
        "updated_at": NOW})

    id: int
    name: str
    slug: str
    description: str
    retention_days: int | None
    organizations: int
    runs: int
    last_run_at: datetime | None
    created_at: datetime
    updated_at: datetime | None


class ProjectCreate(BaseModel):
    model_config = examples({"name": "Pune dentists",
                             "description": "Clinics for the dental-software pitch",
                             "retention_days": 365}, extra="forbid")

    name: str = Field(..., min_length=1, max_length=200)
    description: str = ""
    retention_days: int | None = Field(None, ge=1)


class ProjectUpdate(BaseModel):
    model_config = examples({"description": "Renamed after the campaign",
                             "retention_days": None}, extra="forbid")

    name: str | None = Field(None, min_length=1, max_length=200)
    description: str | None = None
    retention_days: int | None = Field(None, ge=1)


# --- saved configs ----------------------------------------------------------------------------------

CONFIG_SUMMARY = {
    "id": 7, "name": "Pune dentists", "version": 3, "version_id": 19, "latest_version": 3,
    "versions": 3, "project": "Pune dentists", "project_id": 3, "schema_version": 1,
    "description": "added Kothrud", "created_at": NOW, "updated_at": NOW}


class SavedConfigSummary(BaseModel):
    model_config = examples(CONFIG_SUMMARY)

    id: int
    name: str
    version: int
    version_id: int
    latest_version: int
    versions: int
    project: str | None
    project_id: int | None
    schema_version: int
    description: str
    created_at: datetime
    updated_at: datetime


class SavedConfig(SavedConfigSummary):
    model_config = examples({**CONFIG_SUMMARY, "document": EXAMPLE_CONFIG})

    document: dict[str, Any]


class ConfigVersion(BaseModel):
    model_config = examples({"version": 2, "version_id": 12, "description": "deeper",
                             "created_at": NOW, "project": "Pune dentists"})

    version: int
    version_id: int
    description: str
    created_at: datetime
    project: str | None


class ConfigCreate(BaseModel):
    model_config = examples({"document": EXAMPLE_CONFIG, "description": "first draft"},
                            extra="forbid")

    document: dict[str, Any]
    name: str | None = Field(None, description="Default: the document's name.")
    description: str = ""


class ConfigVersionCreate(BaseModel):
    model_config = examples({"document": EXAMPLE_CONFIG, "description": "added Kothrud"},
                            extra="forbid")

    document: dict[str, Any]
    description: str = ""


class ConfigRename(BaseModel):
    model_config = examples({"name": "Pune dentists (2027)"}, extra="forbid")

    name: str = Field(..., min_length=1)


class ConfigClone(BaseModel):
    model_config = examples({"name": "Nashik dentists", "version": 2}, extra="forbid")

    name: str = Field(..., min_length=1)
    version: int | None = None


class ConfigImport(BaseModel):
    model_config = examples({"text": "schema_version: 1\nname: Pune dentists\n...",
                             "filename": "pune.yaml"}, extra="forbid")

    text: str = Field(..., description="YAML or JSON; a legacy config.yaml is converted.")
    filename: str | None = None
    name: str | None = None


class ConfigValidation(BaseModel):
    model_config = examples({"valid": True, "document": EXAMPLE_CONFIG, "errors": [],
                             "unapplied": ["icp is recorded with the run but does not steer "
                                           "it yet"]})

    valid: bool
    document: dict[str, Any] | None
    errors: list[dict[str, Any]]
    unapplied: list[str]


# --- runs ---------------------------------------------------------------------------------------------

RUN_EXAMPLE = {
    "id": 42, "project_id": 3, "project": "Pune dentists", "saved_config_id": 19,
    "config_name": "Pune dentists", "kind": "run", "status": "completed", "error": "",
    "created_at": NOW, "started_at": NOW, "finished_at": NOW, "heartbeat_at": NOW,
    "worker": None, "attempts": 1, "active_seconds": 842.6, "new": 37, "updated": 12,
    "units_done": 8, "units_total": 8, "estimate_p50_seconds": 912.4,
    "estimate_p90_seconds": 1388.0}

RunStatus = Literal["queued", "running", "pausing", "paused", "stopping", "completed", "failed",
                    "cancelled"]


class RunSummary(BaseModel):
    model_config = examples(RUN_EXAMPLE)

    id: int
    project_id: int
    project: str | None
    saved_config_id: int | None
    config_name: str | None
    kind: str
    status: RunStatus
    error: str
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
    heartbeat_at: datetime | None
    worker: str | None
    attempts: int
    active_seconds: float
    new: int
    updated: int
    units_done: int | None
    units_total: int | None
    estimate_p50_seconds: float | None
    estimate_p90_seconds: float | None


class PostProgressOut(BaseModel):
    """One lead type's post-discovery progress (the ``post_progress`` event; UI-1 types it)."""

    lead_type: str
    done: int = 0
    #: None until the lead type knows how much there is.
    total: int | None = None
    status: Literal["running", "done", "skipped", "failed"]
    #: What it is doing ("website enrichment"); the reason when skipped.
    step: str = ""


class Run(RunSummary):
    """Everything history keeps about a run."""

    model_config = examples({
        **RUN_EXAMPLE, "config": EXAMPLE_CONFIG,
        "request": {"localities": None, "depth": "quick", "time_budget_minutes": 15},
        "checkpoint": {"phase": "finalise"}, "units": {"done": 8},
        "lead_types": {"local_business": {"new": 37, "merged": 12, "units_done": 8}},
        "per_source": [{"lead_type": "local_business", "source": "google_maps", "units": 4,
                        "done": 4, "failed": 0, "skipped": 0, "found": 60, "new": 30,
                        "merged": 10, "seconds": 520.1, "expected_seconds": 586.0}],
        "failures": {"total": 3, "by_reason": {"blocked": 3},
                     "by_source": {"google_search": {"blocked": 3}}},
        "organizations": {"new": 37, "updated": 12, "unchanged": 5},
        "estimate": {"p50_seconds": 912.4, "p90_seconds": 1388.0},
        "actual": {"elapsed_seconds": 842.6, "new": 37, "merged": 12, "units_done": 8,
                   "units_skipped": 0, "skipped_units": [], "deadline_reached": False},
        "ai_usage": {"cost_usd": 0.0, "calls": 0, "rows": []},
        "files": [{"kind": "csv", "path": "/data/projects/pune-dentists/export.csv",
                   "rows": 412, "at": NOW}],
        "preview": None,
        "post_progress": [{"lead_type": "local_business", "done": 40, "total": 310,
                           "status": "running", "step": "website enrichment"}]})

    config: dict[str, Any]
    request: dict[str, Any]
    checkpoint: dict[str, Any]
    units: dict[str, int]
    lead_types: dict[str, Any]
    per_source: list[dict[str, Any]]
    failures: dict[str, Any]
    organizations: dict[str, int]
    estimate: dict[str, Any]
    actual: dict[str, Any]
    ai_usage: dict[str, Any]
    files: list[dict[str, Any]]
    preview: dict[str, Any] | None
    #: UI-0: each lead type's post-discovery progress (the latest ``post_progress``
    #: event): done / total, status running | done | skipped | failed, the step.
    post_progress: list[PostProgressOut] = Field(default_factory=list)


class RunCreate(BaseModel):
    model_config = examples({"config": EXAMPLE_CONFIG, "options": {"time_budget_minutes": 30}},
                            {"saved_config_id": 7, "version": 3, "options": {"depth": "deep"}},
                            extra="forbid")

    config: dict[str, Any] | None = Field(None, description="A run-config document, or ...")
    saved_config_id: int | None = Field(None, description="... a saved config (its latest "
                                                          "version unless `version` is given).")
    version: int | None = None
    project_id: int | None = Field(None, description="Run into this project instead of the "
                                                     "config's.")
    options: RunOptions = Field(default_factory=RunOptions)


class RerunRequest(BaseModel):
    model_config = examples({"options": {"depth": "deep"}}, extra="forbid")

    options: RunOptions = Field(default_factory=RunOptions)


class Failure(BaseModel):
    model_config = examples({
        "id": 9, "source": "justdial", "reason": "blocked",
        "url": "https://www.justdial.com/Pune/dentists-in-baner", "query": "dentists",
        "locality": "Baner", "category": "Dentists", "business": None,
        "detail": "HTTP 403", "created_at": NOW})

    id: int
    source: str
    reason: str
    url: str | None
    query: str | None
    locality: str | None
    category: str | None
    business: str | None
    detail: str
    created_at: datetime


class WorkUnit(BaseModel):
    model_config = examples({
        "key": "local_business|google_maps|Baner|Dentists", "lead_type": "local_business",
        "source": "google_maps", "area": "Baner", "category": "Dentists", "scope": "combo",
        "status": "done", "found": 18, "new": 12, "merged": 3, "seconds": 131.2,
        "expected_seconds": 146.5, "priority": 0.033, "skip_reason": "", "skip_class": None,
        "error": "", "started_at": NOW, "finished_at": NOW})

    key: str
    lead_type: str
    source: str
    area: str | None
    category: str | None
    scope: str
    #: pending | running | done | failed | skipped | partial. **partial**: cut short (it
    #: overran its estimate into time promised to other work, or was abandoned at a
    #: stop) -- what it found is kept, and it runs again on resume.
    status: Literal["pending", "running", "done", "failed", "skipped", "partial"]
    found: int
    new: int
    merged: int
    seconds: float | None
    expected_seconds: float | None
    priority: float | None
    skip_reason: str
    #: UI-0, for a skipped unit: budget (didn't fit the time budget) | key (its API key
    #: isn't configured: not run) | stop (a cancel or stop request).
    skip_class: Literal["budget", "key", "stop"] | None = None
    error: str
    started_at: datetime | None
    finished_at: datetime | None


class DiffItem(BaseModel):
    organization_id: int
    name: str
    locality: str | None
    category: str | None
    score: float | None
    change: Literal["new", "updated", "unchanged", "only_in_against"]
    #: UI-0: why an organisation the project already held counts as news -- a buying
    #: signal first recorded since ``against`` ("new signal: <title>"). None otherwise.
    reason: str | None = None


class RunDiff(BaseModel):
    model_config = examples({
        "run_id": 42, "against": 37,
        "counts": {"new": 12, "updated": 30, "unchanged": 55, "only_in_against": 4},
        "total": 101, "limit": 50, "offset": 0,
        "items": [{"organization_id": 901, "name": "Smile Dental", "locality": "Baner",
                   "category": "Dentists", "score": 78.5, "change": "new"}]})

    run_id: int
    against: int | None
    counts: dict[str, int]
    total: int
    limit: int
    offset: int
    items: list[DiffItem]


class Event(BaseModel):
    """One run event; ``type`` says which (schemas: ``GET /schema/run-config``, ``events``)."""

    model_config = examples({
        "type": "unit_finished", "seq": 5, "run_id": 42, "at": NOW,
        "unit": "local_business|google_maps|Baner|Dentists", "lead_type": "local_business",
        "source": "google_maps", "status": "done", "found": 18, "new": 12, "merged": 3,
        "seconds": 131.2, "error": ""}, extra="allow")

    type: str
    seq: int
    run_id: int | None
    at: datetime


class SheetsResult(BaseModel):
    model_config = examples({"url": "https://docs.google.com/spreadsheets/d/abc", "rows": 37,
                             "scope": "run"})

    url: str | None
    rows: int
    scope: str


# --- organisations ------------------------------------------------------------------------------------

ORG_EXAMPLE = {
    "id": 901, "project_id": 3, "name": "Smile Dental", "locality": "Baner",
    "category": "Dentists", "country": "IN", "domain": "smiledental.in",
    "lead_types": ["local_business"], "score": 78.5, "fit": 0.74, "intent": None,
    "reach": 0.8, "score_reasons": ["Google rating 4.6 from 210 reviews"],
    "phones": ["+919820012345"], "emails": ["hello@smiledental.in"],
    "website": "https://smiledental.in", "gmaps_url": "https://www.google.com/maps/place/...",
    "sources": ["google_maps", "website"], "latitude": 18.559, "longitude": 73.786,
    "created_at": NOW, "updated_at": NOW}


class OrganizationSummary(BaseModel):
    model_config = examples(ORG_EXAMPLE)

    id: int
    project_id: int
    name: str
    locality: str | None
    category: str | None
    country: str | None
    domain: str | None
    lead_types: list[str]
    score: float
    fit: float | None
    intent: float | None
    reach: float | None
    score_reasons: list[str]
    phones: list[str]
    emails: list[str]
    website: str | None
    gmaps_url: str | None
    sources: list[str]
    latitude: float | None
    longitude: float | None
    created_at: datetime
    updated_at: datetime | None


class Organization(OrganizationSummary):
    model_config = examples({
        **ORG_EXAMPLE, "record": {"business_name": "Smile Dental", "phones": ["+919820012345"]},
        "contacts": [{"channel": "phone", "value": "+919820012345", "kind": "published",
                      "source": "google_maps", "confidence": 1.0, "first_seen": NOW}],
        "people": [{"name": "Dr. Rao", "title": "", "profile_url": None,
                    "source": "google_maps", "first_seen": NOW}],
        "signals": [],
        "evidence": [{"source": "website", "url": "https://smiledental.in/contact",
                      "fields": ["emails"], "lead_type": "local_business", "run_id": 42,
                      "fetched_at": NOW}],
        "identity_keys": [{"kind": "phone", "value": "+919820012345"}],
        "attributes": [{"key": "company_size", "value": "11-50", "origin": "ai",
                        "estimated": True, "producer": "anthropic/claude-haiku-4-5",
                        "updated_at": NOW}],
        "runs": [{"run_id": 42, "action": "new", "lead_type": "local_business", "at": NOW}]})

    record: dict[str, Any]
    contacts: list[dict[str, Any]]
    people: list[dict[str, Any]]
    signals: list[dict[str, Any]]
    evidence: list[dict[str, Any]]
    identity_keys: list[dict[str, Any]]
    #: AI attributes (industry, company-size estimate, summary): never published facts.
    attributes: list[dict[str, Any]] = []
    runs: list[dict[str, Any]]


class EraseRequest(BaseModel):
    model_config = examples({"domain": "smiledental.in", "dry_run": True},
                            {"phone": "+91 98200 12345", "suppress": True}, extra="forbid")

    domain: str | None = None
    phone: str | None = Field(None, description="With the country code, or give `region`.")
    region: str | None = Field(None, description="ISO country for a phone without +code.")
    project_id: int | None = Field(None, description="Only in this project (default: all).")
    dry_run: bool = False
    suppress: bool = Field(True, description="Also put the value on the 'Erasure requests' "
                                             "list so it never reappears in an export.")


class EraseResult(BaseModel):
    model_config = examples({"erased": [{"id": 901, "project_id": 3, "name": "Smile Dental"}],
                             "count": 1, "dry_run": False,
                             "suppression_list": "Erasure requests"})

    erased: list[dict[str, Any]]
    count: int
    dry_run: bool
    suppression_list: str | None
    failures_removed: int = 0


# --- suppression -----------------------------------------------------------------------------------

class SuppressionEntryIn(BaseModel):
    kind: Literal["name", "domain", "phone"] | None = Field(
        None, description="Guessed from the value when left out.")
    value: str = Field(..., min_length=1)


class SearchRef(BaseModel):
    id: int
    name: str


class SuppressionListOut(BaseModel):
    model_config = examples({"id": 2, "name": "Existing customers", "mode": "exclude",
                             "entries": 140, "created_at": NOW,
                             "kinds": {"name": 20, "domain": 100, "phone": 20},
                             "used_by": [{"id": 4, "name": "Pune ERP prospects"}],
                             "applies_everywhere": False})

    id: int
    name: str
    mode: Literal["exclude", "flag"]
    entries: int
    created_at: datetime
    kinds: dict[str, int] = Field(
        default_factory=dict, description="Entries per kind: name, domain, phone (UI-5).")
    used_by: list[SearchRef] = Field(
        default_factory=list, description="Saved searches whose latest version names this list "
                                          "in filters.suppression_lists (UI-5).")
    applies_everywhere: bool = Field(
        False, description="The workspace's erasure list: every export applies it, whatever "
                           "the search names (UI-5).")


class SuppressionListCreate(BaseModel):
    model_config = examples({"name": "Existing customers", "mode": "exclude",
                             "entries": [{"kind": "domain", "value": "smiledental.in"},
                                         {"value": "+919820012345"}]}, extra="forbid")

    name: str = Field(..., min_length=1)
    mode: Literal["exclude", "flag"] = "exclude"
    entries: list[SuppressionEntryIn] = Field(default_factory=list)


class SuppressionListUpdate(BaseModel):
    model_config = examples({"mode": "flag"}, extra="forbid")

    name: str | None = None
    mode: Literal["exclude", "flag"] | None = None


class SuppressionEntryOut(BaseModel):
    model_config = examples({"id": 5, "kind": "domain", "value": "smiledental.in",
                             "created_at": NOW})

    id: int
    kind: str
    value: str
    created_at: datetime


class EntriesAdd(BaseModel):
    model_config = examples({"entries": [{"kind": "name", "value": "Smile Dental"}]},
                            extra="forbid")

    entries: list[SuppressionEntryIn]


class EntriesResult(BaseModel):
    model_config = examples(
        {"added": 138, "skipped": 2, "read": 140},
        {"dry_run": True, "read": 3, "added": 2, "skipped": 1, "by_header": True,
         "columns": [{"index": 0, "header": "Company", "kind": "name"},
                     {"index": 1, "header": "Website", "kind": "domain"},
                     {"index": 2, "header": "Notes", "kind": None}],
         "counts": {"name": 1, "domain": 1, "phone": 0}, "duplicates": 0,
         "unclassified": [{"row": 4, "values": ["call back later"],
                           "reason": "no usable name, domain or phone"}],
         "unclassified_count": 1})

    #: Entries added (with ``dry_run``: that would be added).
    added: int
    skipped: int
    read: int | None = None
    #: UI-0, ``dry_run`` only: nothing was written.
    dry_run: bool = False
    #: The columns detected from the header (kind None = not read); [] when the file has
    #: no header and each value is classified on its own (``by_header`` False).
    columns: list[dict[str, Any]] | None = None
    by_header: bool | None = None
    #: Entries that would be added, per kind (name / domain / phone).
    counts: dict[str, int] | None = None
    #: Already on the list (or repeated in the file).
    duplicates: int | None = None
    #: Rows nothing usable could be read from (the first 50), and how many in all.
    unclassified: list[dict[str, Any]] | None = None
    unclassified_count: int | None = None
    #: UI-4, adding entries through the API: the entries added, with their ids (so one
    #: can be taken back). Not filled by an import.
    entries: list["SuppressionEntryOut"] | None = None


class AuditTargetsOut(BaseModel):
    model_config = examples({
        "targets": [{"name": "Brightwater Dental Studio", "website": "brightwater-dental.example",
                     "category": "Dentists", "place": "Pune"},
                    {"website": "oldmill-bistro.example"}],
        "read": 3, "skipped": 1})

    #: Ready for ``lead_types.digital_audit.targets`` in a run config.
    targets: list[dict[str, Any]]
    read: int
    skipped: int


# --- schedules -----------------------------------------------------------------------------------

class SchedulePreviewIn(BaseModel):
    model_config = examples({"cron": "0 6 * * 1", "timezone": "Asia/Kolkata"})

    cron: str = Field(..., description="Five fields: minute hour day month weekday.")
    timezone: str = "UTC"


class SchedulePreviewOut(BaseModel):
    model_config = examples({"cron": "0 6 * * 1", "timezone": "Asia/Kolkata", "valid": True,
                             "error": None, "next_runs": [NOW, NOW, NOW]})

    cron: str
    timezone: str
    valid: bool
    error: str | None = None
    next_runs: list[datetime] = Field(default_factory=list,
                                      description="The next three firings, UTC.")


class ScheduleOut(BaseModel):
    model_config = examples({
        "id": 1, "name": "Monthly Pune dentists", "saved_config_id": 7,
        "config_name": "Pune dentists", "cron": "0 6 1 * *", "timezone": "Asia/Kolkata",
        "enabled": True, "only_new": True, "overrides": {"time_budget_minutes": 120},
        "next_run_at": NOW, "last_run_at": None, "last_run_id": None, "created_at": NOW,
        "next_runs": ["2026-11-01T00:30:00Z", "2026-12-01T00:30:00Z", "2027-01-01T00:30:00Z"]})

    id: int
    name: str
    saved_config_id: int
    config_name: str | None
    cron: str
    timezone: str
    enabled: bool
    only_new: bool
    overrides: dict[str, Any]
    next_run_at: datetime | None
    last_run_at: datetime | None
    last_run_id: int | None
    created_at: datetime
    #: UI-0: the next three firings (UTC; the cron is read in ``timezone``); [] when
    #: disabled.
    next_runs: list[datetime] = Field(default_factory=list)


class ScheduleCreate(BaseModel):
    model_config = examples({"saved_config_id": 7, "cron": "0 6 1 * *",
                             "timezone": "Asia/Kolkata", "only_new": True,
                             "name": "Monthly Pune dentists",
                             "overrides": {"time_budget_minutes": 120}}, extra="forbid")

    saved_config_id: int
    cron: str = Field(..., description="5-field cron, or @daily / @weekly / @monthly.")
    timezone: str = "UTC"
    name: str = ""
    only_new: bool = Field(False, description="Exports of its runs default to what is new "
                                              "since the schedule's previous run.")
    enabled: bool = True
    overrides: dict[str, Any] = Field(default_factory=dict,
                                      description="depth and/or time_budget_minutes.")


class ScheduleUpdate(BaseModel):
    model_config = examples({"enabled": False}, {"cron": "0 6 * * mon"}, extra="forbid")

    cron: str | None = None
    timezone: str | None = None
    name: str | None = None
    only_new: bool | None = None
    enabled: bool | None = None
    overrides: dict[str, Any] | None = None


class QueuedRun(BaseModel):
    model_config = examples({"run_id": 57})

    run_id: int


# --- notifications -----------------------------------------------------------------------------------

class NotificationOut(BaseModel):
    model_config = examples({
        "id": 1, "name": "Sales channel", "kind": "webhook",
        "config": {"url": "https://hooks.slack.com/***"},
        "events": ["run_completed", "run_failed", "needs_attention"], "enabled": True,
        "created_at": NOW, "last_sent_at": NOW, "last_error": "", "secret_configured": None})

    id: int
    name: str
    kind: Literal["desktop", "webhook", "email"]
    config: dict[str, Any]
    events: list[str]
    enabled: bool
    created_at: datetime
    last_sent_at: datetime | None
    last_error: str
    secret_configured: bool | None


NotificationEvent = Literal["run_completed", "run_failed", "needs_attention"]


class NotificationCreate(BaseModel):
    model_config = examples(
        {"name": "Sales channel", "kind": "webhook",
         "config": {"url": "https://hooks.slack.com/services/T000/B000/XXXX"},
         "events": ["run_completed", "needs_attention"]},
        {"name": "Ops mail", "kind": "email",
         "config": {"host": "smtp.example.com", "port": 587, "username": "leads",
                    "password_secret_name": "notify-smtp-password", "from": "leads@example.com",
                    "to": ["ops@example.com"]}}, extra="forbid")

    name: str = Field(..., min_length=1)
    kind: Literal["desktop", "webhook", "email"]
    config: dict[str, Any] = Field(default_factory=dict)
    events: list[NotificationEvent] | None = None
    enabled: bool = True


class NotificationUpdate(BaseModel):
    model_config = examples({"enabled": False}, extra="forbid")

    name: str | None = None
    config: dict[str, Any] | None = None
    events: list[NotificationEvent] | None = None
    enabled: bool | None = None


class TestResult(BaseModel):
    model_config = examples({"ok": False, "error": "RuntimeError: webhook answered HTTP 404"})

    ok: bool
    error: str


# --- settings, bundles ---------------------------------------------------------------------------

class SettingsOut(BaseModel):
    model_config = examples({
        "retention": {"logs_days": 30, "events_days": 90, "seen_urls_days": 90},
        "keep_awake": True, "robots_txt": True,
        "ai": {"providers": ["anthropic", {"name": "groq", "kind": "openai_compatible",
                                           "base_url": "https://api.groq.com/openai/v1",
                                           "worker_model": "llama-4-scout",
                                           "key_secret_name": "ai-groq-key"}],
               "prices": {}, "assist_budget_usd": 0.5,
               "assist_features": ["icp_builder", "planner", "source_discovery"]},
        "setup": {"finished_at": "2026-12-04T09:30:00+00:00", "skipped_at": None},
        "data_dir": "/data",
        "database": "postgresql+psycopg://leads:***@db:5432/leads", "mode": "server"})

    retention: dict[str, Any]
    keep_awake: bool
    robots_txt: bool
    #: AI providers (fallback chain), price overrides, config-assist budget (Phase 5).
    ai: dict[str, Any] = {}
    #: UI-6: the first-run setup's {finished_at, skipped_at}; both null until one happens.
    setup: dict[str, Any] = {}
    data_dir: str
    database: str
    mode: str


class SettingsUpdate(BaseModel):
    model_config = examples({"retention": {"logs_days": 14}, "robots_txt": True},
                            {"ai": {"providers": ["anthropic", "claude_code_cli"]}},
                            {"setup": {"finished_at": "2026-12-04T09:30:00+00:00"}},
                            extra="forbid")

    retention: dict[str, int | None] | None = None
    keep_awake: bool | None = None
    robots_txt: bool | None = None
    ai: dict[str, Any] | None = None
    #: UI-6: record the first-run setup as finished or skipped ({finished_at, skipped_at};
    #: null clears one, so Settings can offer it again).
    setup: dict[str, str | None] | None = None


class PurgeResult(BaseModel):
    model_config = examples({"dry_run": True, "events": 1200, "seen_urls": 300,
                             "log_files": 4, "organizations": {"Pune dentists": 12}})

    dry_run: bool
    events: int
    seen_urls: int
    log_files: int
    organizations: dict[str, int]


class BundlePreviewList(BaseModel):
    name: str
    exists: bool
    entries: int


class BundlePreviewOrgs(BaseModel):
    project: str
    mode: Literal["verbatim", "merged"]
    rows: int


class BundlePreview(BaseModel):
    """What importing a bundle would do (UI-5); nothing is written."""

    model_config = examples({
        "manifest": {"format": "leadscraper-bundle", "format_version": 1,
                     "app_version": "0.3.0", "schema_revision": "0008"},
        "saved_configs": {"added": ["Pune dentists"], "new_version": ["Austin agencies"],
                          "skipped": [], "invalid": []},
        "presets": {"added": [], "renamed": [], "skipped": ["mumbai-event-vendors.yaml"]},
        "suppression_lists": [{"name": "Existing customers", "exists": True, "entries": 140}],
        "projects": {"created": ["Pune dentists"], "existing": []},
        "schedules": {"added": ["Monthly Pune"], "skipped": []},
        "candidate_sources": {"added": 2, "skipped": 0},
        "organizations": [{"project": "Pune dentists", "mode": "verbatim", "rows": 412}],
        "runs": {"added": 5, "skipped": 0}, "settings_applied": False,
        "leads": True, "history": True})

    manifest: dict[str, Any]
    saved_configs: dict[str, list[Any]] = Field(
        ..., description="Names by outcome: added (a new saved search), new_version (it "
                         "replaces the latest version), skipped (identical), invalid.")
    presets: dict[str, list[str]]
    suppression_lists: list[BundlePreviewList] = Field(
        ..., description="Lists by name; an existing one has the entries merged in.")
    projects: dict[str, list[str]]
    schedules: dict[str, list[str]] = Field(..., description="Schedules arrive disabled.")
    candidate_sources: dict[str, int]
    organizations: list[BundlePreviewOrgs] = Field(
        ..., description="verbatim: into a new or empty project; merged: through the "
                         "identity rules, as a run would (outcomes known once merged).")
    runs: dict[str, int]
    settings_applied: bool = Field(
        ..., description="The bundle's settings fill a workspace that has none of its own.")
    leads: bool
    history: bool


class BundleImportResult(BaseModel):
    model_config = examples({
        "manifest": {"format": "leadscraper-bundle", "format_version": 1,
                     "app_version": "0.3.0", "schema_revision": "0003",
                     "created_on": {"os": "Windows"}},
        "saved_configs": {"added": 3, "skipped": 0, "invalid": []},
        "presets": {"added": 0, "skipped": 2}, "suppression_lists": {"lists": 1, "entries": 140},
        "projects": {"created": 1, "existing": 0}, "schedules": {"added": 1, "skipped": 0},
        "candidate_sources": {"added": 2, "skipped": 0},
        "organizations": {"pune-dentists": {"mode": "verbatim", "imported": 412}}, "runs": 5})

    manifest: dict[str, Any]
    saved_configs: dict[str, Any]
    presets: dict[str, int]
    suppression_lists: dict[str, int]
    projects: dict[str, int]
    schedules: dict[str, int]
    #: UI-0: candidate sources by URL (one already here keeps its own decision).
    candidate_sources: dict[str, int] = Field(default_factory=dict)
    organizations: dict[str, Any]
    runs: int


class Preset(BaseModel):
    model_config = examples({"file": "nashik-venues.yaml", "source": "shipped",
                             "name": "Nashik venues", "project": "Nashik venues",
                             "country": "IN", "places": ["Nashik"],
                             "document": {"schema_version": 1, "name": "Nashik venues"}})

    file: str
    source: Literal["shipped", "user"]
    name: str | None
    project: str | None
    country: str | None
    places: list[str]
    document: dict[str, Any]


# --- AI (Phase 5) ----------------------------------------------------------------------------

AI_SPEND = {"cost_usd": 0.0042, "calls": 2, "cache_hits": 0, "providers": ["anthropic"],
            "stopped": None}


class AIProvider(BaseModel):
    model_config = examples({
        "name": "anthropic", "kind": "anthropic", "worker_model": "claude-haiku-4-5",
        "judge_model": "claude-opus-5-5", "base_url": None,
        "key_secret_name": "anthropic-api-key", "enabled": True,
        "capabilities": {"structured_output": True, "tool_use": True, "web_search": True,
                         "context_tokens": 200000},
        "key_configured": True, "key_source": "keyring", "needs_key": True, "usable": True,
        "problem": None, "bills_separately": True, "in_workspace_chain": True},
        extra="allow")

    name: str
    kind: str | None = None
    usable: bool
    problem: str | None = None
    key_configured: bool | None = Field(None, description="Whether a key is configured -- "
                                                          "never the key itself.")


class AIFeature(BaseModel):
    name: str
    description: str
    when: Literal["run", "setup"] = Field(..., description="run: during a run (`ai.features`); "
                                                          "setup: config assist (ICP builder, "
                                                          "planner, source discovery).")


class AIProvidersOut(BaseModel):
    model_config = examples({
        "providers": AIProvider.model_config["json_schema_extra"]["examples"],
        "chain": ["anthropic"], "assist_budget_usd": 0.5,
        "features": [{"name": "lead_summary", "when": "run",
                      "description": "One line on what the organisation does and why it "
                                     "matched."}],
        "note": "Keys are never shown."})

    providers: list[AIProvider]
    chain: list[str]
    assist_budget_usd: float | None = None
    #: UI-2: every feature a config can name in ``ai.features``.
    features: list[AIFeature] = Field(default_factory=list)
    note: str = ""


class ProviderTestOut(BaseModel):
    model_config = examples({"provider": "anthropic", "ok": True, "error": None,
                             "model": "claude-haiku-4-5", "latency_ms": 840,
                             "cost_usd": 0.00003})

    provider: str
    ok: bool
    error: str | None = None
    model: str | None = None
    latency_ms: int | None = None
    cost_usd: float = 0.0


class Offering(BaseModel):
    model_config = examples({
        "key": "erp", "title": "ERP implementation",
        "description": "ERP for operations, inventory, accounting and manufacturing.",
        "categories": ["manufacturing companies", "distributors"],
        "roles": ["Managing Director", "CFO"], "signals": ["expansion"],
        "industries": ["manufacturing"], "lead_types": ["local_business", "hiring"],
        "must_have": ["phone"]}, extra="allow")

    key: str
    title: str


class OfferingsOut(BaseModel):
    model_config = examples({"items": Offering.model_config["json_schema_extra"]["examples"]})

    items: list[Offering]


class ICPRequest(BaseModel):
    model_config = examples({"brief": "We sell ERP to mid-size manufacturers in Pune and "
                                      "Nashik that are expanding.", "offering": "erp"},
                            {"brief": "Websites for dental clinics in Austin", "country": "US",
                             "places": ["Austin"]}, extra="forbid")

    brief: str = Field(..., min_length=1, description="What you sell and to whom.")
    offering: str | None = Field(None, description="A Skillminds offering key (GET "
                                                   "/ai/offerings) to start from.")
    country: str | None = None
    places: list[str] | None = None


class ICPDraftOut(BaseModel):
    model_config = examples({
        "config": EXAMPLE_CONFIG, "valid": True, "errors": [],
        "notes": ["decision-maker roles to look for: Managing Director, CFO"],
        "offering": "erp", "source": "ai",
        "confirm": "This is a draft. Review it, save it as a config, then run it.",
        "ai": AI_SPEND})

    config: dict[str, Any]
    valid: bool
    errors: list[Any]
    notes: list[str]
    offering: str | None = None
    source: str
    confirm: str = ""
    ai: dict[str, Any]


class PlanRequest(BaseModel):
    model_config = examples({"config": EXAMPLE_CONFIG, "roles": ["CTO"]}, extra="forbid")

    config: dict[str, Any]
    roles: list[str] | None = None


class PlanOut(BaseModel):
    model_config = examples({
        "config": EXAMPLE_CONFIG, "valid": True, "errors": [],
        "changes": ["category Dentists: + queries dental clinic, orthodontist"],
        "suggestions": {"areas": [{"place": "Pune", "areas": ["Baner", "Kothrud"]}],
                        "category_queries": [{"category": "Dentists",
                                              "queries": ["dental clinic", "orthodontist"]}],
                        "role_titles": [{"role": "CTO",
                                         "titles": ["Chief Technology Officer"]}],
                        "lead_types": ["local_business"], "notes": []},
        "applicable": {"packs": [{"key": "in", "title": "India", "applies": True,
                                  "why_not": None}],
                       "lead_types": [{"key": "local_business", "title": "Local businesses"}]},
        "source": "ai", "confirm": "Suggestions only: review the changes, then save the config.",
        "ai": AI_SPEND}, extra="allow")

    config: dict[str, Any]
    valid: bool
    changes: list[str]
    source: str
    ai: dict[str, Any]


class CandidateSourceOut(BaseModel):
    model_config = examples({
        "id": 3, "name": "Pune Dental Association member list",
        "url": "https://dentists-directory.example/pune", "host": "dentists-directory.example",
        "country": "IN", "place": "Pune", "category": "Dentists", "kind": "directory",
        "page_type": "listing", "rationale": "Lists member clinics with phone numbers.",
        "terms_note": "", "status": "proposed", "proposed_by": "anthropic/claude-haiku-4-5",
        "created_at": NOW, "decided_at": None, "last_run_at": None,
        "discovered_by": {"saved_config_id": 7, "config_name": "Pune dentists",
                          "project_id": 3, "project": "Pune dentists"}})

    id: int
    name: str
    url: str
    host: str
    country: str | None = None
    place: str | None = None
    category: str | None = None
    kind: str
    page_type: str
    rationale: str
    terms_note: str
    status: Literal["proposed", "approved", "rejected"]
    proposed_by: str
    created_at: datetime | None = None
    decided_at: datetime | None = None
    last_run_at: datetime | None = None
    #: UI-0: the saved config and/or project the discovery was run for ({} = added by hand).
    discovered_by: dict[str, Any] = Field(default_factory=dict)


class SourceDiscoveryRequest(BaseModel):
    model_config = examples({"country": "IN", "categories": ["Dentists"], "places": ["Pune"]},
                            extra="forbid")

    country: str
    categories: list[str] = Field(default_factory=list)
    places: list[str] | None = None
    industry: str | None = None
    limit: int = Field(10, ge=1, le=25)
    saved_config_id: int | None = Field(None, description="The saved config this discovery "
                                                          "is for (recorded on each candidate).")
    project_id: int | None = Field(None, description="The project it is for.")


class SourceDiscoveryOut(BaseModel):
    model_config = examples({
        "candidates": CandidateSourceOut.model_config["json_schema_extra"]["examples"],
        "rejected": [{"name": "Some job board", "url": "https://www.indeed.com/",
                      "reason": "excluded by policy (A.2.4)"}],
        "searched": True, "note": None, "ai": AI_SPEND})

    candidates: list[CandidateSourceOut]
    rejected: list[dict[str, Any]]
    searched: bool
    note: str | None = None
    ai: dict[str, Any]


class CandidateCreate(BaseModel):
    model_config = examples({"url": "https://dentists-directory.example/pune",
                             "name": "Pune dentists directory", "country": "IN",
                             "place": "Pune", "category": "Dentists"}, extra="forbid")

    url: str
    name: str | None = None
    country: str
    place: str | None = None
    category: str | None = None
    rationale: str = ""


class CandidateDecision(BaseModel):
    model_config = examples({"status": "approved"}, extra="forbid")

    status: Literal["approved", "rejected", "proposed"]


class AIUsageOut(BaseModel):
    model_config = examples({
        "run_id": 42, "cost_usd": 0.0315, "calls": 14,
        "by_provider": {"anthropic": 0.0315}, "by_feature": {"normalisation": 0.012,
                                                             "extraction_fallback": 0.0195},
        "rows": [{"provider": "anthropic", "model": "claude-haiku-4-5",
                  "feature": "extraction_fallback", "calls": 6, "cache_hits": 2,
                  "failures": 0, "input_tokens": 18000, "output_tokens": 1500,
                  "searches": 0, "cost_usd": 0.0255}]})

    run_id: int | None = None
    since: datetime | None = Field(None, description="The `since` asked for, if any (UI-5).")
    cost_usd: float
    calls: int
    by_provider: dict[str, float]
    by_feature: dict[str, float]
    rows: list[dict[str, Any]]


# --- secrets (UI-0) ---------------------------------------------------------------------------

SECRET_EXAMPLE = {
    "name": "sam-gov-api-key", "label": "sam-gov-api-key",
    "used_by": [{"kind": "source", "name": "sam_gov", "lead_type": "tenders",
                 "title": "sam gov"}],
    "required": True, "configured": False, "source": None,
    "register_url": "https://sam.gov (sign in, then Account Details → Public API Key)",
    "standard_env": [], "env_var": "LEADSCRAPER_SECRET_SAM_GOV_API_KEY",
    "secret_file": "/run/secrets/sam-gov-api-key", "writable": True}


class SecretOut(BaseModel):
    """A key the installation can use: its status and how to set it. Never its value."""

    model_config = examples(SECRET_EXAMPLE)

    name: str
    label: str
    #: What uses it: sources (by lead type), AI providers, notification targets.
    used_by: list[dict[str, Any]]
    #: A source that needs it is skipped without it (False: it only helps).
    required: bool
    configured: bool
    #: env / file / keyring / env:ANTHROPIC_API_KEY -- where it is set, or None.
    source: str | None
    register_url: str
    #: Standard variables the provider also reads (ANTHROPIC_API_KEY).
    standard_env: list[str]
    #: Server mode: set this environment variable ...
    env_var: str
    #: ... or this mounted secret file.
    secret_file: str
    #: Can it be entered here (local mode with an OS keychain)?
    writable: bool


class SecretsOut(BaseModel):
    model_config = examples({"items": [SECRET_EXAMPLE], "mode": "local", "writable": True,
                             "note": "Keys are write-only: their values are never shown."})

    items: list[SecretOut]
    mode: Literal["local", "server"]
    writable: bool
    note: str


class SecretValue(BaseModel):
    model_config = examples({"value": "<your key>"}, extra="forbid")

    value: str = Field(..., min_length=1, max_length=8192,
                       description="The key. Stored in the OS keychain; never returned.")


# --- inbox (UI-0) -----------------------------------------------------------------------------

InboxKind = Literal["run_completed", "run_failed", "needs_attention", "post_skipped",
                    "key_missing", "candidates_proposed", "schedule_fired"]


class InboxItemOut(BaseModel):
    model_config = examples({
        "id": 12, "kind": "run_completed", "title": "Run 42 (Pune dentists) finished: 37 new, "
                                                    "12 updated",
        "body": "", "run_id": 42, "project_id": 3, "link": {"run_id": 42, "project_id": 3},
        "created_at": NOW, "read_at": None, "read": False})

    id: int
    kind: InboxKind
    title: str
    body: str
    run_id: int | None
    project_id: int | None
    #: Where it leads: {"run_id"} / {"setting": "keys", "secret"} / {"page": "sources", …}.
    link: dict[str, Any]
    created_at: datetime
    read_at: datetime | None
    read: bool


class InboxPage(Page[InboxItemOut]):
    """Newest first; ``unread`` counts every unread item in the workspace (the bell)."""

    model_config = ConfigDict(json_schema_extra=lambda schema, model: schema.update(
        examples=[{"items": InboxItemOut.model_config["json_schema_extra"]["examples"],
                   "total": 1, "limit": 50, "offset": 0, "unread": 1}]))

    unread: int


class InboxReadAll(BaseModel):
    model_config = examples({"marked": 3, "unread": 0})

    marked: int
    unread: int


# --- records (UI-0) ---------------------------------------------------------------------------

RECORD_EXAMPLE = {
    "id": 901, "position": 1, "score": 78.5, "name": "Smile Dental", "category": "Dentists",
    "area": "Baner", "place": "Pune", "phone": "+91 98200 12345",
    "email": "hello@smiledental.in", "website": "https://smiledental.in",
    "fit": 79.0, "intent": None, "reach": 78.0,
    "top_signal": {"type": "tender", "lead_type": "tenders", "type_title": "Open tender",
                   "title": "Website redesign", "published_at": NOW, "observed_at": NOW,
                   "expires_at": NOW, "strength": 0.8,
                   "source_url": "https://ted.europa.eu/notice/1"},
    "signals": 1, "lead_types": ["local_business"], "change": "new", "suppressed": [],
    "values": {"score": 78.5, "name": "Smile Dental", "primary_phone": "+91 98200 12345"}}


class RecordOut(BaseModel):
    """One workbook row: the short set, then every column value (``values``)."""

    model_config = examples(RECORD_EXAMPLE)

    id: int
    #: Its row in the workbook's Records tab (1 = the first record).
    position: int
    score: float | None
    name: str
    category: str | None
    area: str | None
    place: str | None
    phone: str | None
    email: str | None
    website: str | None
    #: The workbook's Fit / Intent / Reach columns, 0-100.
    fit: float | None
    intent: float | None
    reach: float | None
    #: The strongest unexpired signal, with its deadline (``expires_at``, UTC).
    top_signal: dict[str, Any] | None
    signals: int
    lead_types: list[str]
    #: What the run did to it: new | updated | unchanged (None for a project). With
    #: ``against`` (or ``scope=new``): what changed since that run ended, as the diff says.
    change: str | None
    #: Why a known organisation counts as updated against that run, e.g.
    #: "new signal: Website redesign" (UI-4); None otherwise.
    change_reason: str | None = None
    #: Names of "flag" suppression lists it is on.
    suppressed: list[str]
    #: Every column of its workbook row, by column key (``columns``).
    values: dict[str, Any]


class RecordsPage(BaseModel):
    model_config = examples({
        "items": [RECORD_EXAMPLE], "total": 1, "limit": 50, "offset": 0,
        "counts": {"new": 1, "updated": 0, "unchanged": 0},
        "columns": [{"key": "score", "header": "Score", "kind": "score", "group": "core",
                     "description": None}],
        "scope": "run", "run_id": 42, "project_id": 3, "against": None,
        "sorted_by": "score (highest first)", "generated_at": NOW, "excluded": 0})

    items: list[RecordOut]
    total: int
    limit: int
    offset: int
    #: Records by change before filtering (the run's new / updated / unchanged).
    counts: dict[str, int]
    #: The workbook's columns for this run, in order.
    columns: list[dict[str, Any]]
    scope: str
    run_id: int | None
    project_id: int
    against: int | None
    #: The workbook's row order, in words; ``position`` follows it.
    sorted_by: str
    #: The moment scores were computed for: pass it as ``as_of`` to an export to get a
    #: workbook with exactly these scores.
    generated_at: datetime
    #: Records left out by exclude suppression lists.
    excluded: int


# --- UI-3: the run report and the queue ---------------------------------------------------------

class OverviewRow(BaseModel):
    label: str
    value: str


class OverviewTotals(BaseModel):
    records: int
    new: int
    updated: int
    unchanged: int
    excluded_by_suppression: int
    left_out_by_filters: int
    avg_score: float | None
    with_phone: int
    with_email: int
    with_website: int
    with_signal: int


class BreakdownRow(BaseModel):
    label: str
    records: int
    #: Of all the export's records (0-1); a list label counts a record under each item.
    share: float
    avg_score: float | None
    with_phone: int


class Breakdown(BaseModel):
    title: str
    rows: list[BreakdownRow]


class CoverageRow(BaseModel):
    field: str
    filled: int
    #: 0-1; None for an empty export.
    coverage: float | None
    note: str


class TopRow(BaseModel):
    rank: int
    id: int
    name: str | None
    score: float
    where: str
    #: The header of the "what" column (Category, Role, ...) for this run, if any.
    what_header: str | None
    what: Any = None
    phone: str | None
    website: str | None
    signal: str | None


class LegendRow(BaseModel):
    header: str
    description: str


class Overview(BaseModel):
    """The workbook's Overview tab as data: the same numbers, from the same table."""

    model_config = examples({
        "scope": "run", "run_id": 42, "project_id": 3, "project": "Pune dentists",
        "against": None, "generated_at": NOW, "timezone": "Asia/Kolkata", "currency": "INR",
        "country": "IN", "sorted_by": "score (highest first)",
        "run_summary": [{"label": "Project", "value": "Pune dentists"},
                        {"label": "Run", "value": "#42 · completed"}],
        "totals": {"records": 37, "new": 30, "updated": 7, "unchanged": 0,
                   "excluded_by_suppression": 0, "left_out_by_filters": 0, "avg_score": 54.2,
                   "with_phone": 35, "with_email": 12, "with_website": 22, "with_signal": 0},
        "breakdowns": [{"title": "By score band", "rows": [
            {"label": "High (70+)", "records": 9, "share": 0.2432, "avg_score": 78.1,
             "with_phone": 9}]}],
        "coverage": [{"field": "Phone", "filled": 35, "coverage": 0.9459,
                      "note": "Published numbers only."}],
        "top": [{"rank": 1, "id": 12, "name": "Smile Dental", "score": 88.5,
                 "where": "Baner, Pune", "what_header": "Category", "what": "Dentists",
                 "phone": "+91 98200 12345", "website": "https://smiledental.example",
                 "signal": None}],
        "legend": [{"header": "Score", "description": "0-100: fit, intent and reach."}],
        "empty_reasons": []})

    scope: str
    run_id: int | None
    project_id: int
    project: str
    against: int | None
    #: The moment scores were computed for (pass as ``as_of`` to an export).
    generated_at: datetime
    #: The run's zone and money, for formatting like the workbook.
    timezone: str
    currency: str
    #: The run's country as an ISO code ("IN"), for number formatting.
    country: str | None
    sorted_by: str
    #: The Overview's "Run summary" lines, in order (label, value), in the workbook's words.
    run_summary: list[OverviewRow]
    totals: OverviewTotals
    breakdowns: list[Breakdown]
    coverage: list[CoverageRow]
    #: The ten best-scored records.
    top: list[TopRow]
    legend: list[LegendRow]
    #: Why an empty export is empty ([] when it has records).
    empty_reasons: list[str]


class Queue(BaseModel):
    """The worker's one lane: what runs now and what waits, in pick-up order."""

    model_config = examples({"active": [RUN_EXAMPLE], "queued": []})

    #: Running, pausing or stopping (one, with one worker).
    active: list[RunSummary]
    #: Waiting, in the order the worker takes them: previews first, then oldest first.
    queued: list[RunSummary]
