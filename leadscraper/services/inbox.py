"""The workspace inbox (UI-0): what happened that someone should look at.

Items are written by the system, never by users:

* ``run_completed`` / ``run_failed`` / ``needs_attention`` -- a run ended
  (``record_run``, after every ordinary run; the same rules as notifications:
  ``notifications.run_events``);
* ``post_skipped`` -- a run's post-discovery work for some lead type never ran
  (the deadline, or a stop);
* ``key_missing`` -- a source was skipped because its API key isn't configured
  (one unread item per secret, however many runs hit it);
* ``candidates_proposed`` -- source discovery proposed directories to approve;
* ``schedule_fired`` -- a schedule queued its run.

The read state belongs to the workspace (``read_at``): one person marking an
item read marks it read for everyone. Writing an item never raises into the
caller: the inbox is a convenience, never a reason for a run to fail.
"""

from __future__ import annotations

import logging
import re
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.engine import Engine

from ..db.models import InboxItem, Project, Run, WorkUnitRow
from .errors import Invalid, NotFound
from .query import Page, aware, clamp, fetch_page, utcnow
from .workspace import Workspace

log = logging.getLogger(__name__)

ITEMS = InboxItem.__table__
RUNS = Run.__table__
PROJECTS = Project.__table__
UNITS = WorkUnitRow.__table__

KINDS = ("run_completed", "run_failed", "needs_attention", "post_skipped", "key_missing",
         "candidates_proposed", "schedule_fired")
#: "… (leadscraper secrets set sam-gov-api-key) …" in a key-not-configured skip reason.
_SECRET_IN_REASON = re.compile(r"secrets set ([A-Za-z0-9][A-Za-z0-9_.-]*)\)")


def add(engine: Engine, workspace_id: int, kind: str, title: str, *, body: str = "",
        run_id: int | None = None, project_id: int | None = None,
        link: dict[str, Any] | None = None, dedup_key: str = "") -> int | None:
    """Write one item; with ``dedup_key``, an unread item with the same key is kept
    instead (and returned). Never raises: returns None when it could not write."""
    if kind not in KINDS:
        raise ValueError(f"unknown inbox kind {kind!r}")
    try:
        with engine.begin() as conn:
            if dedup_key:
                held = conn.execute(select(ITEMS.c.id).where(
                    ITEMS.c.workspace_id == workspace_id, ITEMS.c.dedup_key == dedup_key,
                    ITEMS.c.read_at.is_(None))).first()
                if held is not None:
                    return int(held[0])
            return int(conn.execute(ITEMS.insert().values(
                workspace_id=workspace_id, kind=kind, title=title[:300], body=body or "",
                run_id=run_id, project_id=project_id, link=dict(link or {}),
                dedup_key=dedup_key[:300], created_at=utcnow())).inserted_primary_key[0])
    except Exception as exc:
        log.warning("inbox: could not record %s (%s): %s", kind, title, exc)
        return None


# --- what feeds it -----------------------------------------------------------------------------

def record_run(engine: Engine, run_id: int) -> list[int]:
    """Items for an ordinary run that ended: completed / failed / needs attention, its
    skipped post-discovery work, and missing keys. Never raises."""
    try:
        return _record_run(engine, run_id)
    except Exception as exc:
        log.warning("inbox: run %s not recorded: %s", run_id, exc)
        return []


def _record_run(engine: Engine, run_id: int) -> list[int]:
    from .notifications import run_events

    with engine.connect() as conn:
        run = conn.execute(select(RUNS).where(RUNS.c.id == run_id)).mappings().first()
        if run is None or run["kind"] != "run":
            return []
        run = dict(run)
        project = conn.execute(select(PROJECTS.c.name).where(
            PROJECTS.c.id == run["project_id"])).scalar() or ""
        skipped = [r[0] for r in conn.execute(select(UNITS.c.skip_reason).where(
            UNITS.c.run_id == run_id, UNITS.c.status == "skipped",
            UNITS.c.skip_reason.like("key not configured%")))]
    ws_id, project_id = int(run["workspace_id"]), int(run["project_id"])
    stats = run.get("stats") or {}
    engine_stats = stats.get("engine") or {}
    link = {"run_id": run_id, "project_id": project_id}
    written: list[int] = []

    def put(*args: Any, **kwargs: Any) -> None:
        item = add(engine, ws_id, *args, run_id=run_id, project_id=project_id, **kwargs)
        if item is not None:
            written.append(item)

    events, reasons = run_events(engine, run)
    label = f"Run {run_id} ({project})" if project else f"Run {run_id}"
    counts = (f"{int(engine_stats.get('new') or 0)} new, "
              f"{int(engine_stats.get('merged') or 0)} updated")
    if "run_failed" in events:
        put("run_failed", f"{label} failed", body="; ".join(reasons), link=link)
    elif "needs_attention" in events:
        put("needs_attention", f"{label} finished and needs attention: {counts}",
            body="; ".join(reasons), link=link)
    elif "run_completed" in events:
        put("run_completed", f"{label} finished: {counts}", link=link)

    post = [(key, str(value.get("post_discovery"))[len("not run: "):])
            for key, value in stats.items()
            if isinstance(value, dict) and str(value.get("post_discovery") or "")
            .startswith("not run")]
    if post:
        put("post_skipped", f"{label}: post-discovery work did not run for "
                            f"{', '.join(k for k, _ in post)}",
            body="; ".join(f"{k}: {why}" for k, why in post), link=link)

    secrets: dict[str, str] = {}
    for reason in skipped:
        match = _SECRET_IN_REASON.search(reason or "")
        if match:
            secrets.setdefault(match.group(1), reason)
    for name, reason in sorted(secrets.items()):
        put("key_missing", f"A source was skipped: the key {name} isn't configured",
            body=reason, link={"setting": "keys", "secret": name, "run_id": run_id},
            dedup_key=f"key_missing:{name}")
    return written


def record_candidates(engine: Engine, ws: Workspace, count: int, *, country: str,
                      discovered_by: dict[str, Any] | None = None) -> int | None:
    if count <= 0:
        return None
    what = (discovered_by or {}).get("config_name") or (discovered_by or {}).get("project")
    title = (f"{count} candidate source{'s' if count != 1 else ''} proposed for {country}"
             + (f" ({what})" if what else "") + ": approve or reject them")
    return add(engine, ws.id, "candidates_proposed", title,
               project_id=(discovered_by or {}).get("project_id"),
               link={"page": "sources", "tab": "candidates", "status": "proposed"})


def record_schedule(engine: Engine, ws: Workspace, *, schedule_id: int, name: str,
                    run_id: int) -> int | None:
    with engine.connect() as conn:
        project_id = conn.execute(select(RUNS.c.project_id).where(RUNS.c.id == run_id)).scalar()
    return add(engine, ws.id, "schedule_fired", f"Schedule {name!r} started run {run_id}",
               run_id=run_id, project_id=project_id,
               link={"run_id": run_id, "schedule_id": schedule_id})


# --- reading and marking -----------------------------------------------------------------------

def _shape(row: dict[str, Any]) -> dict[str, Any]:
    return {"id": int(row["id"]), "kind": row["kind"], "title": row["title"],
            "body": row["body"] or "", "run_id": row["run_id"], "project_id": row["project_id"],
            "link": dict(row["link"] or {}), "created_at": aware(row["created_at"]),
            "read_at": aware(row["read_at"]), "read": row["read_at"] is not None}


def unread_count(engine: Engine, ws: Workspace) -> int:
    with engine.connect() as conn:
        return int(conn.execute(select(func.count()).select_from(ITEMS).where(
            ITEMS.c.workspace_id == ws.id, ITEMS.c.read_at.is_(None))).scalar_one())


def list_items(engine: Engine, ws: Workspace, *, unread: bool | None = None,
               kind: str | None = None, limit: int | None = None,
               offset: int | None = None) -> Page[dict[str, Any]]:
    """Newest first; ``extra.unread`` counts every unread item (the bell)."""
    limit, offset = clamp(limit, offset)
    if kind is not None and kind not in KINDS:
        raise Invalid(f"kind must be one of {', '.join(KINDS)}")
    query = select(ITEMS).where(ITEMS.c.workspace_id == ws.id)
    if unread is True:
        query = query.where(ITEMS.c.read_at.is_(None))
    elif unread is False:
        query = query.where(ITEMS.c.read_at.is_not(None))
    if kind:
        query = query.where(ITEMS.c.kind == kind)
    query = query.order_by(ITEMS.c.created_at.desc(), ITEMS.c.id.desc())
    with engine.connect() as conn:
        rows, total = fetch_page(conn, query, limit=limit, offset=offset)
    return Page([_shape(r) for r in rows], total, limit, offset,
                extra={"unread": unread_count(engine, ws)})


def mark_read(engine: Engine, ws: Workspace, item_id: int) -> dict[str, Any]:
    with engine.begin() as conn:
        row = conn.execute(select(ITEMS).where(ITEMS.c.id == item_id,
                                               ITEMS.c.workspace_id == ws.id)).mappings().first()
        if row is None:
            raise NotFound(f"no inbox item {item_id}")
        if row["read_at"] is None:
            conn.execute(update(ITEMS).where(ITEMS.c.id == item_id).values(read_at=utcnow()))
        row = conn.execute(select(ITEMS).where(ITEMS.c.id == item_id)).mappings().one()
    return _shape(dict(row))


def mark_all_read(engine: Engine, ws: Workspace) -> dict[str, int]:
    with engine.begin() as conn:
        count = conn.execute(update(ITEMS).where(
            ITEMS.c.workspace_id == ws.id, ITEMS.c.read_at.is_(None)).values(
            read_at=utcnow())).rowcount
    return {"marked": int(count or 0), "unread": 0}
