"""SQLAlchemy models for the A.6 domain (APP-BUILD-PROMPT Section A.6).

Workspace -> Project -> Run, and the organisation-centric lead database:

* ``organizations`` -- one deduplicated organisation per row. ``record`` holds
  the full merged record (today: the local_business ``Lead``); the columns
  beside it are what queries, sorting and identity lookups need.
* ``identity_keys`` -- every phone, Maps place, domain and registry ID an
  organisation has carried, in claim order (``id``): "first claimant" is the
  lowest key id for a value, exactly as the original phone/place indexes.
* ``contacts`` / ``people`` / ``signals`` / ``evidence`` -- the facts, each
  with its source; ``evidence`` records every write: source, URL, fields, when.
* ``runs`` / ``run_organizations`` / ``work_units`` / ``failures`` /
  ``ai_usage`` -- run history; ``run_organizations`` powers "new since last run".
* ``run_events`` -- every run's typed progress stream (Phase 2), persisted so
  history can replay it; ``workers`` -- the worker processes taking runs off
  the DB-backed queue (process infrastructure, so not workspace-owned).
* ``suppression_*``, ``schedules`` and ``notification_targets`` (Phase 3):
  lists of organisations to exclude or flag, recurring runs of a saved
  config, and where to tell our own users that a run finished.
* ``org_attributes``, ``candidate_sources``, ``selector_sets`` (Phase 5): AI
  attributes (always labelled), proposed sources awaiting approval, and the
  self-healing selectors of the generic extractor.

Every user-owned table carries ``workspace_id`` (A.2.2): one default
workspace for now, so authentication can arrive later without a migration
of the data model.

Timestamps are timezone-aware UTC. The operational tables carried over from
the original store (seen URLs, dead domains, unit stats, enrichment marks)
keep epoch seconds, as they always had.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    JSON, Boolean, DateTime, Float, ForeignKey, Index, Integer, MetaData, String, Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

#: Stable constraint names, so Alembic can alter them on every backend.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

JSONType = JSON().with_variant(JSONB(), "postgresql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def _workspace_fk() -> Mapped[int]:
    return mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)


def _created() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


# --- tenancy and projects ------------------------------------------------------

class Workspace(Base):
    __tablename__ = "workspaces"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True)
    created_at: Mapped[datetime] = _created()
    #: Workspace settings (Phase 3): retention, keep-awake, robots.txt. Never secrets.
    settings: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)


class Project(Base):
    """A long-lived lead database; repeated runs merge into it."""

    __tablename__ = "projects"
    __table_args__ = (UniqueConstraint("workspace_id", "slug"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    name: Mapped[str] = mapped_column(String(200))
    slug: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = _created()
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow,
                                                 onupdate=utcnow)
    #: Organisations not seen again for this many days are purged; None = keep.
    retention_days: Mapped[int | None] = mapped_column(Integer, nullable=True)


class SavedConfig(Base):
    """A named, versioned run config; a new version never overwrites an old one."""

    __tablename__ = "saved_configs"
    __table_args__ = (UniqueConstraint("workspace_id", "name", "version"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    project_id: Mapped[int | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(200))
    version: Mapped[int] = mapped_column(Integer, default=1)
    schema_version: Mapped[int] = mapped_column(Integer, default=1)
    document: Mapped[dict[str, Any]] = mapped_column(JSONType)
    created_at: Mapped[datetime] = _created()
    #: What changed in this version (free text).
    description: Mapped[str] = mapped_column(Text, default="")


class Run(Base):
    __tablename__ = "runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"),
                                            index=True)
    saved_config_id: Mapped[int | None] = mapped_column(
        ForeignKey("saved_configs.id", ondelete="SET NULL"), nullable=True)
    #: queued | running | pausing | paused | stopping | completed | failed | cancelled
    status: Mapped[str] = mapped_column(String(20), default="queued", index=True)
    #: Immutable copy of the config the run used.
    config_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    kind: Mapped[str] = mapped_column(String(20), default="run")   # run | import | preview
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    stats: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    error: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = _created()
    #: What to run beyond the config: area/category/source restrictions, flags.
    request: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    #: The estimator's answer when the run was planned (estimate vs. actual).
    estimate: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    #: Where a resumed run picks up: {"phase": "discovery" | "post" | "finalise"}.
    checkpoint: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    #: "worker:<name>" or "cli:<host>:<pid>" -- who is executing it now.
    worker_id: Mapped[str | None] = mapped_column(String(200), nullable=True)
    heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True),
                                                          nullable=True)
    #: Seconds spent running, across pauses and resumes (the time budget's clock).
    active_seconds: Mapped[float] = mapped_column(Float, default=0.0)
    #: How many times execution started (1 + resumes).
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    #: Files the run generated: [{"kind", "path", "rows", "at"}].
    files: Mapped[list[dict[str, Any]]] = mapped_column(JSONType, default=list)


class RunEvent(Base):
    """One typed progress event (engine/events.py), in emission order."""

    __tablename__ = "run_events"
    __table_args__ = (UniqueConstraint("run_id", "seq"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"))
    seq: Mapped[int] = mapped_column(Integer)
    type: Mapped[str] = mapped_column(String(40))
    payload: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    created_at: Mapped[datetime] = _created()


class Worker(Base):
    """A worker process. Not workspace-owned: one worker serves every workspace."""

    __tablename__ = "workers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True)
    hostname: Mapped[str] = mapped_column(String(200), default="")
    pid: Mapped[int] = mapped_column(Integer, default=0)
    #: idle | busy | stopping | stopped
    status: Mapped[str] = mapped_column(String(20), default="idle")
    current_run_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    #: Set by `leadscraper worker stop`: a graceful stop that needs no signals.
    stop_requested: Mapped[bool] = mapped_column(Boolean, default=False)
    started_at: Mapped[datetime] = _created()
    heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True),
                                                          nullable=True)


# --- organisations and their facts ----------------------------------------------

class Organization(Base):
    __tablename__ = "organizations"
    __table_args__ = (
        Index("ix_org_project_name_key", "project_id", "name_key"),
        # (locality, category, score desc) is the order the fuzzy-name rule
        # walks a locality in -- the original store's index order.
        Index("ix_org_project_locality", "project_id", "locality", "category", "score"),
        Index("ix_org_project_lat", "project_id", "latitude"),
        Index("ix_org_project_legacy", "project_id", "legacy_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"),
                                            index=True)
    name: Mapped[str] = mapped_column(String(500))
    name_key: Mapped[str] = mapped_column(String(500), default="")
    locality: Mapped[str] = mapped_column(String(200), default="")
    category: Mapped[str] = mapped_column(String(200), default="")
    country: Mapped[str] = mapped_column(String(2), default="")
    domain: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    #: Lead types that found or enriched it, e.g. ["local_business"].
    lead_types: Mapped[list[str]] = mapped_column(JSONType, default=list)
    #: The merged record itself (core.lead.Lead as a dict).
    record: Mapped[dict[str, Any]] = mapped_column(JSONType)
    score: Mapped[float] = mapped_column(Float, default=0.0)
    fit: Mapped[float | None] = mapped_column(Float, nullable=True)
    intent: Mapped[float | None] = mapped_column(Float, nullable=True)
    reach: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_reasons: Mapped[list[str]] = mapped_column(JSONType, default=list)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    #: Row id in the legacy SQLite store this organisation was imported from.
    legacy_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = _created()
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class IdentityKey(Base):
    __tablename__ = "identity_keys"
    __table_args__ = (
        UniqueConstraint("organization_id", "kind", "value"),
        Index("ix_identity_lookup", "project_id", "kind", "value", "id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    #: phone | place | domain | registry
    kind: Mapped[str] = mapped_column(String(20))
    value: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = _created()


class Contact(Base):
    """A phone, email, website, social link or address -- with where it came from."""

    __tablename__ = "contacts"
    __table_args__ = (UniqueConstraint("organization_id", "channel", "value"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    #: phone | email | website | instagram | facebook | linkedin | whatsapp | address
    channel: Mapped[str] = mapped_column(String(20))
    value: Mapped[str] = mapped_column(String(1000))
    #: published (seen on a page) | inferred (Phase 6 email pattern; always labelled)
    kind: Mapped[str] = mapped_column(String(20), default="published")
    source: Mapped[str] = mapped_column(String(100), default="")
    confidence: Mapped[float] = mapped_column(Float, default=1.0)
    created_at: Mapped[datetime] = _created()
    #: Phase 6: whose address an inferred contact is (the person's name), "" otherwise.
    person: Mapped[str] = mapped_column(String(300), default="")


class Person(Base):
    """A decision-maker: a named person, their title and public profile, and where seen."""

    __tablename__ = "people"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(300))
    title: Mapped[str] = mapped_column(String(300), default="")
    profile_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    source: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[datetime] = _created()
    #: Phase 6: the lead type that recorded the person ("" before Phase 6).
    lead_type: Mapped[str] = mapped_column(String(50), default="")
    #: Phase 6: the page the person was read from (a team page, a registry record).
    source_url: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    #: Phase 6: an address published for this person on that page (never inferred).
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Signal(Base):
    """Dated evidence of buying intent or fit, from one lead type."""

    __tablename__ = "signals"
    __table_args__ = (Index("ix_signals_lookup", "organization_id", "lead_type", "type", "key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    run_id: Mapped[int | None] = mapped_column(ForeignKey("runs.id", ondelete="SET NULL"),
                                               nullable=True)
    type: Mapped[str] = mapped_column(String(50))
    lead_type: Mapped[str] = mapped_column(String(50))
    #: What makes it the same signal when seen again (a job posting's URL, an
    #: audit check's name); a re-find updates the row rather than adding one.
    key: Mapped[str] = mapped_column(String(300), default="")
    title: Mapped[str] = mapped_column(String(500), default="")
    payload: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    observed_at: Mapped[datetime] = _created()
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    strength: Mapped[float] = mapped_column(Float, default=0.5)
    source_url: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    #: UI-0: the run that first recorded it (a refresh keeps it), so "a new signal on a
    #: known organisation" can be told from a re-found one. None before UI-0.
    first_run_id: Mapped[int | None] = mapped_column(
        ForeignKey("runs.id", ondelete="SET NULL"), nullable=True, index=True)


class Evidence(Base):
    """Provenance: which source wrote which fields, from which URL, when."""

    __tablename__ = "evidence"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    run_id: Mapped[int | None] = mapped_column(ForeignKey("runs.id", ondelete="SET NULL"),
                                               nullable=True)
    lead_type: Mapped[str] = mapped_column(String(50), default="")
    source: Mapped[str] = mapped_column(String(100))
    url: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    fields: Mapped[list[str]] = mapped_column(JSONType, default=list)
    fetched_at: Mapped[datetime] = _created()


class RunOrganization(Base):
    """Which organisations a run created or updated."""

    __tablename__ = "run_organizations"
    __table_args__ = (UniqueConstraint("run_id", "organization_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"), index=True)
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    #: new | updated | unchanged -- what the run did to it: "new" stays new
    #: however often it merges later; "unchanged" (found again, nothing to add)
    #: becomes "updated" if a later write in the run changes it.
    action: Mapped[str] = mapped_column(String(20))
    lead_type: Mapped[str] = mapped_column(String(50), default="")


class WorkUnitRow(Base):
    """One planned unit of a run, and what became of it: the run's checkpoint."""

    __tablename__ = "work_units"
    __table_args__ = (Index("ix_work_units_run_key", "run_id", "unit_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"), index=True)
    lead_type: Mapped[str] = mapped_column(String(50))
    source: Mapped[str] = mapped_column(String(100))
    area: Mapped[str | None] = mapped_column(String(200), nullable=True)
    category: Mapped[str | None] = mapped_column(String(200), nullable=True)
    scope: Mapped[str] = mapped_column(String(20), default="combo")
    #: pending | running | done | failed | skipped
    status: Mapped[str] = mapped_column(String(20), default="pending")
    found: Mapped[int] = mapped_column(Integer, default=0)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    error: Mapped[str] = mapped_column(Text, default="")
    #: WorkUnit.key: "lead_type|source|area|category".
    unit_key: Mapped[str] = mapped_column(String(700), default="")
    new: Mapped[int] = mapped_column(Integer, default=0)
    merged: Mapped[int] = mapped_column(Integer, default=0)
    seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    #: The scheduler's view when it was planned: cost, yield, priority.
    expected_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    expected_new: Mapped[float | None] = mapped_column(Float, nullable=True)
    priority: Mapped[float | None] = mapped_column(Float, nullable=True)
    #: Why a unit was skipped (time budget, stop) -- the run report lists them.
    skip_reason: Mapped[str] = mapped_column(Text, default="")


class FailureRow(Base):
    __tablename__ = "failures"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    project_id: Mapped[int | None] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=True, index=True)
    run_id: Mapped[int | None] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"),
                                               nullable=True, index=True)
    source: Mapped[str] = mapped_column(String(100))
    reason: Mapped[str] = mapped_column(String(100), index=True)
    url: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    query: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    locality: Mapped[str | None] = mapped_column(String(200), nullable=True)
    category: Mapped[str | None] = mapped_column(String(200), nullable=True)
    business: Mapped[str | None] = mapped_column(String(500), nullable=True)
    detail: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = _created()


class AIUsage(Base):
    __tablename__ = "ai_usage"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    run_id: Mapped[int | None] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"),
                                               nullable=True, index=True)
    provider: Mapped[str] = mapped_column(String(50))
    model: Mapped[str] = mapped_column(String(100), default="")
    feature: Mapped[str] = mapped_column(String(50), default="")
    calls: Mapped[int] = mapped_column(Integer, default=0)
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = _created()
    #: Phase 5: answers served from the response cache (cost nothing).
    cache_hits: Mapped[int] = mapped_column(Integer, default=0)
    #: Phase 5: calls that failed, were refused, or gave invalid output.
    failures: Mapped[int] = mapped_column(Integer, default=0)
    #: Phase 5: provider web searches (billed per search).
    searches: Mapped[int] = mapped_column(Integer, default=0)


class OrgAttribute(Base):
    """An attribute of an organisation that is not a published fact (Phase 5).

    Industry tags, a company-size *estimate*, a one-line summary: written by an
    AI feature (``origin = "ai"``, ``estimated`` when it is a guess) and always
    shown labelled as such. Never a contact detail: those are ``contacts``,
    and only ever published or (Phase 6) explicitly inferred.
    """

    __tablename__ = "org_attributes"
    __table_args__ = (UniqueConstraint("organization_id", "key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    #: industry | company_size | summary
    key: Mapped[str] = mapped_column(String(50))
    value: Mapped[Any] = mapped_column(JSONType)
    #: ai | rule
    origin: Mapped[str] = mapped_column(String(20), default="ai")
    #: True for a guess (company size); the workbook says "estimate".
    estimated: Mapped[bool] = mapped_column(Boolean, default=False)
    #: "provider/model" that produced it.
    producer: Mapped[str] = mapped_column(String(160), default="")
    lead_type: Mapped[str] = mapped_column(String(50), default="")
    run_id: Mapped[int | None] = mapped_column(ForeignKey("runs.id", ondelete="SET NULL"),
                                               nullable=True)
    created_at: Mapped[datetime] = _created()
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CandidateSource(Base):
    """A directory or feed proposed by ``source_discovery`` (Phase 5), awaiting approval.

    Approved candidates are scraped by the generic AI-assisted extractor
    (``ai_directory``) in runs whose country (and place / category, when the
    candidate names one) matches.
    """

    __tablename__ = "candidate_sources"
    __table_args__ = (UniqueConstraint("workspace_id", "url"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    name: Mapped[str] = mapped_column(String(300))
    #: A listing page (or feed) URL.
    url: Mapped[str] = mapped_column(String(2000))
    host: Mapped[str] = mapped_column(String(255), index=True)
    country: Mapped[str] = mapped_column(String(2), default="")
    place: Mapped[str] = mapped_column(String(200), default="")
    category: Mapped[str] = mapped_column(String(200), default="")
    #: directory | feed
    kind: Mapped[str] = mapped_column(String(30), default="directory")
    page_type: Mapped[str] = mapped_column(String(50), default="listing")
    rationale: Mapped[str] = mapped_column(Text, default="")
    #: proposed | approved | rejected
    status: Mapped[str] = mapped_column(String(20), default="proposed", index=True)
    #: "provider/model" that proposed it (or "user").
    proposed_by: Mapped[str] = mapped_column(String(160), default="")
    terms_note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = _created()
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: UI-0: what the discovery was asked for: {"saved_config_id", "config_name",
    #: "project_id", "project"} (any may be missing); {} when added by hand.
    discovered_by: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)


class SelectorSetRow(Base):
    """Self-healing selectors (Phase 5): one versioned set per (host, page type)."""

    __tablename__ = "selector_sets"
    __table_args__ = (Index("ix_selector_sets_lookup", "workspace_id", "host", "page_type"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"))
    host: Mapped[str] = mapped_column(String(255))
    page_type: Mapped[str] = mapped_column(String(50))
    version: Mapped[int] = mapped_column(Integer, default=1)
    selectors: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    #: active | stale
    status: Mapped[str] = mapped_column(String(20), default="active")
    sample_url: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = _created()
    validated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SuppressionList(Base):
    __tablename__ = "suppression_lists"
    __table_args__ = (UniqueConstraint("workspace_id", "name"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    name: Mapped[str] = mapped_column(String(200))
    #: exclude | flag
    mode: Mapped[str] = mapped_column(String(20), default="exclude")
    created_at: Mapped[datetime] = _created()


class SuppressionEntry(Base):
    __tablename__ = "suppression_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    list_id: Mapped[int] = mapped_column(ForeignKey("suppression_lists.id", ondelete="CASCADE"),
                                         index=True)
    #: name | domain | phone
    kind: Mapped[str] = mapped_column(String(20))
    value: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = _created()


class Schedule(Base):
    """A recurring run of a saved config (the latest version at each firing)."""

    __tablename__ = "schedules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    saved_config_id: Mapped[int] = mapped_column(
        ForeignKey("saved_configs.id", ondelete="CASCADE"), index=True)
    cron: Mapped[str] = mapped_column(String(100))
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    only_new: Mapped[bool] = mapped_column(Boolean, default=False)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    next_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = _created()
    name: Mapped[str] = mapped_column(String(200), default="")
    #: IANA zone the cron expression is read in.
    timezone: Mapped[str] = mapped_column(String(64), default="UTC")
    #: Run overrides each firing applies: depth, time_budget_minutes.
    overrides: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    last_run_id: Mapped[int | None] = mapped_column(Integer, nullable=True)


class NotificationTarget(Base):
    """Where to tell our own users about a run: desktop, webhook or email.

    Secrets (an SMTP password) are never stored here: ``config`` names a
    secret (``password_secret``) that ``core.secrets`` resolves from the OS
    keychain, an environment variable or a mounted secret file.
    """

    __tablename__ = "notification_targets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    name: Mapped[str] = mapped_column(String(200))
    #: desktop | webhook | email
    kind: Mapped[str] = mapped_column(String(20))
    config: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    #: run_completed | run_failed | needs_attention
    events: Mapped[list[str]] = mapped_column(JSONType, default=list)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = _created()
    last_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[str] = mapped_column(Text, default="")


class InboxItem(Base):
    """Something the workspace should know about (UI-0): a run finished or needs
    attention, a key is missing, sources were proposed, a schedule fired.

    The read state is the workspace's, shared by everyone who opens it (``read_at``).
    ``dedup_key`` keeps a recurring condition (the same missing key, run after run)
    to one unread item.
    """

    __tablename__ = "inbox_items"
    __table_args__ = (Index("ix_inbox_workspace_created", "workspace_id", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    #: run_completed | run_failed | needs_attention | post_skipped | key_missing |
    #: candidates_proposed | schedule_fired
    kind: Mapped[str] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(300))
    body: Mapped[str] = mapped_column(Text, default="")
    run_id: Mapped[int | None] = mapped_column(ForeignKey("runs.id", ondelete="SET NULL"),
                                               nullable=True)
    project_id: Mapped[int | None] = mapped_column(
        ForeignKey("projects.id", ondelete="SET NULL"), nullable=True)
    #: Where the item leads: {"run_id": 42} / {"setting": "keys", "secret": "…"} / ….
    link: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    dedup_key: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = _created()
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# --- operational state carried over from the original store ----------------------

class SeenUrl(Base):
    __tablename__ = "seen_urls"

    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"),
                                            primary_key=True)
    url: Mapped[str] = mapped_column(String(2000), primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    source: Mapped[str] = mapped_column(String(100))
    fetched_at: Mapped[float] = mapped_column(Float)


class DeadDomain(Base):
    """A host proved dead (DNS failure, loopback-only); shared by every project."""

    __tablename__ = "dead_domains"

    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"),
                                              primary_key=True)
    host: Mapped[str] = mapped_column(String(255), primary_key=True)
    reason: Mapped[str] = mapped_column(String(200))
    first_seen: Mapped[float] = mapped_column(Float)
    hits: Mapped[int] = mapped_column(Integer, default=1)


class UnitStat(Base):
    __tablename__ = "unit_stats"

    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"),
                                              primary_key=True)
    source: Mapped[str] = mapped_column(String(100), primary_key=True)
    area: Mapped[str] = mapped_column(String(200), primary_key=True)
    category: Mapped[str] = mapped_column(String(200), primary_key=True)
    runs: Mapped[int] = mapped_column(Integer, default=0)
    total_seconds: Mapped[float] = mapped_column(Float, default=0.0)
    total_new_leads: Mapped[int] = mapped_column(Integer, default=0)
    last_run: Mapped[float] = mapped_column(Float)
    #: Sum of squared durations: with ``runs`` and ``total_seconds``, the variance
    #: the estimator's p90 needs.
    total_sq_seconds: Mapped[float] = mapped_column(Float, default=0.0)


class EnrichmentMark(Base):
    __tablename__ = "enrichment_marks"

    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), primary_key=True)
    enricher: Mapped[str] = mapped_column(String(100), primary_key=True)
    workspace_id: Mapped[int] = _workspace_fk()
    done_at: Mapped[float] = mapped_column(Float)
