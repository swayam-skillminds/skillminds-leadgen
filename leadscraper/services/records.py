"""Records in the app, equal to the workbook (UI-0; audit M3).

``GET /runs/{id}/records`` and ``GET /projects/{id}/records`` page through the
*same* ``ExportTable`` the workbook renders (``services/exports.build_table``):
the same records, scores (every lead type's parts with the run's weights, not
``organizations.score``), values and order. Default order is the workbook's row
order (``position``); a sort re-orders by short-set fields, blanks last, ties
kept in workbook order.

Each record carries the short set a table shows -- score, name, category, area,
place, primary phone and email, website, fit / intent / reach (the workbook's
0-100 columns), the top signal with its deadline (``expires_at``), the lead
types and the run's change -- plus every column value of the workbook row.

Building the table reads the whole run (or project), so it is cached briefly:
a page turn within ``TTL_SECONDS`` reuses it unless the data changed (a cheap
fingerprint of the project's organisations, signals, run membership, people,
attributes and suppression lists). ``as_of`` pins the moment signals fade to,
so a workbook exported with the same ``as_of`` has exactly these scores.
"""

from __future__ import annotations

import threading
import time
from collections import OrderedDict
from datetime import datetime
from functools import cmp_to_key
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.engine import Engine

from ..db.models import (
    Organization, OrgAttribute, Person, Run, RunOrganization, Signal, SuppressionEntry,
)
from .errors import Invalid
from .query import aware, clamp
from .workspace import Workspace

TTL_SECONDS = 30.0
CACHE_SIZE = 8
SORTABLE = ("position", "score", "name", "category", "area", "place", "fit", "intent",
            "reach", "change", "top_signal_expires")
HAS = ("phone", "email", "website")
CHANGE_ORDER = {"new": 0, "updated": 1, "unchanged": 2}

_cache: "OrderedDict[tuple, tuple[float, tuple, Any]]" = OrderedDict()
_lock = threading.Lock()


def _fingerprint(engine: Engine, ws: Workspace, project_id: int,
                 run_id: int | None) -> tuple:
    orgs = Organization.__table__
    signals = Signal.__table__
    members = RunOrganization.__table__
    entries = SuppressionEntry.__table__
    attrs = OrgAttribute.__table__
    people = Person.__table__
    runs = Run.__table__

    def scalar(query):
        return query.scalar_subquery()

    with engine.connect() as conn:
        org = conn.execute(select(func.count(), func.max(orgs.c.updated_at)).where(
            orgs.c.project_id == project_id)).first()
        rest = conn.execute(select(
            scalar(select(func.max(signals.c.id)).where(signals.c.workspace_id == ws.id)),
            scalar(select(func.max(signals.c.observed_at))
                   .where(signals.c.workspace_id == ws.id)),
            scalar(select(func.max(members.c.id)).where(members.c.workspace_id == ws.id)),
            scalar(select(func.count()).select_from(entries)
                   .where(entries.c.workspace_id == ws.id)),
            scalar(select(func.max(entries.c.id)).where(entries.c.workspace_id == ws.id)),
            scalar(select(func.max(attrs.c.updated_at)).where(attrs.c.workspace_id == ws.id)),
            scalar(select(func.max(people.c.id)).where(people.c.workspace_id == ws.id)),
            scalar(select(runs.c.status).where(runs.c.id == (run_id or -1))),
        )).first()
    return tuple(org) + tuple(rest)


def table_for(engine: Engine, ws: Workspace, *, run_id: int | None = None,
              project_id: int | None = None, scope: str | None = None,
              against: int | None = None, as_of: datetime | None = None):
    """The export table for a run or a project, from the short-lived cache when current."""
    from .exports import build_table
    from .runs import run_row

    if run_id is not None:
        project_id = int(run_row(engine, ws, run_id)["project_id"])
    elif project_id is None:
        raise Invalid("give a run or a project")
    key = (ws.id, run_id, project_id, scope, against, as_of.isoformat() if as_of else None)
    fingerprint = _fingerprint(engine, ws, project_id, run_id)
    now = time.monotonic()
    with _lock:
        held = _cache.get(key)
        if held is not None and held[1] == fingerprint and (as_of is not None
                                                            or now - held[0] < TTL_SECONDS):
            _cache.move_to_end(key)
            return held[2]
    table = build_table(engine, ws, run_id=run_id, project_id=project_id,
                        scope=scope if run_id is not None else "project", against=against,
                        generated_at=as_of)
    with _lock:
        _cache[key] = (now, fingerprint, table)
        _cache.move_to_end(key)
        while len(_cache) > CACHE_SIZE:
            _cache.popitem(last=False)
    return table


def clear_cache() -> None:
    with _lock:
        _cache.clear()


def _signal(signal: dict[str, Any] | None, titles: dict[str, str]) -> Any:
    if not signal:
        return None
    return {"type": signal.get("type"), "lead_type": signal.get("lead_type"),
            "type_title": titles.get(f"{signal.get('lead_type')}:{signal.get('type')}"),
            "title": signal.get("title") or "",
            "published_at": aware(signal.get("published_at")),
            "observed_at": aware(signal.get("observed_at")),
            "expires_at": aware(signal.get("expires_at")),
            "strength": signal.get("effective_strength", signal.get("strength")),
            "source_url": signal.get("source_url")}


def _item(table, record, position: int, keys: set[str],
          titles: dict[str, str]) -> dict[str, Any]:
    values = {c.key: table.typed(c.value(record)) for c in table.columns}
    signals = record.values.get("_signals") or []
    return {
        "id": record.id, "position": position,
        "score": values.get("score"), "name": values.get("name") or "",
        "category": values.get("category") if "category" in keys
        else (record.lead.category or None),
        "area": record.lead.locality or None, "place": record.place or None,
        "phone": values.get("primary_phone"), "email": values.get("primary_email"),
        "website": values.get("website"),
        "fit": values.get("fit"), "intent": values.get("intent"), "reach": values.get("reach"),
        "top_signal": _signal(signals[0] if signals else None, titles),
        "signals": len(signals),
        "lead_types": list(record.lead_types), "change": record.change,
        "change_reason": record.change_reason,
        "suppressed": list(record.flags), "values": values,
    }


def _sortable(item: dict[str, Any], name: str) -> Any:
    """An item's value for a sort, or None when blank (blanks sort last)."""
    if name == "change":
        return CHANGE_ORDER.get(item["change"])
    if name == "top_signal_expires":
        signal = item["top_signal"]
        return signal["expires_at"].timestamp() if signal and signal["expires_at"] else None
    value = item[name]
    if value in (None, ""):
        return None
    return str(value).casefold() if isinstance(value, str) else value


def _comparator(sorts: list[tuple[str, bool]]):
    def compare(a: dict[str, Any], b: dict[str, Any]) -> int:
        for name, descending in sorts:
            x, y = _sortable(a, name), _sortable(b, name)
            if x is None and y is None:
                continue
            if x is None or y is None:
                return 1 if x is None else -1           # blanks last, either direction
            if x != y:
                return (-1 if x > y else 1) if descending else (-1 if x < y else 1)
        return a["position"] - b["position"]           # ties: the workbook's order
    return compare


def records(engine: Engine, ws: Workspace, *, run_id: int | None = None,
            project_id: int | None = None, scope: str | None = None,
            against: int | None = None, sort: str | None = None, change: str | None = None,
            lead_type: str | None = None, q: str | None = None, has: list[str] | None = None,
            min_score: float | None = None, max_score: float | None = None,
            as_of: datetime | None = None, limit: int | None = None,
            offset: int | None = None) -> dict[str, Any]:
    """One page of the workbook's records, filtered and sorted (see the module docstring)."""
    limit, offset = clamp(limit, offset)
    for wanted in has or []:
        if wanted not in HAS:
            raise Invalid(f"has must be one of {', '.join(HAS)}")
    sorts: list[tuple[str, bool]] = []
    for part in [p.strip() for p in (sort or "position").split(",") if p.strip()]:
        name = part.lstrip("-+")
        if name not in SORTABLE:
            raise Invalid(f"cannot sort by {name!r}; sortable: {', '.join(SORTABLE)}")
        sorts.append((name, part.startswith("-")))
    if change is not None and change not in ("new", "updated", "unchanged"):
        raise Invalid("change must be new, updated or unchanged")

    table = table_for(engine, ws, run_id=run_id, project_id=project_id, scope=scope,
                      against=against, as_of=as_of)
    keys = {c.key for c in table.columns}
    titles = {f"{k[0]}:{k[1]}": v
              for k, v in (table.context.get("signal_types") or {}).items()}
    items = [_item(table, record, n + 1, keys, titles)
             for n, record in enumerate(table.records)]
    counts = {c: sum(1 for i in items if i["change"] == c)
              for c in ("new", "updated", "unchanged")}
    if change:
        items = [i for i in items if i["change"] == change]
    if lead_type:
        items = [i for i in items if lead_type in i["lead_types"]]
    if q:
        needle = q.casefold()
        items = [i for i in items if needle in (i["name"] or "").casefold()]
    for wanted in has or []:
        items = [i for i in items if i[wanted]]
    if min_score is not None:
        items = [i for i in items if (i["score"] or 0) >= min_score]
    if max_score is not None:
        items = [i for i in items if (i["score"] or 0) <= max_score]
    items.sort(key=cmp_to_key(_comparator(sorts)))
    return {
        "items": items[offset:offset + limit], "total": len(items), "limit": limit,
        "offset": offset, "counts": counts,
        "columns": [{"key": c.key, "header": c.header, "kind": c.kind, "group": c.group,
                     "description": c.description or None} for c in table.columns],
        "scope": table.scope, "run_id": table.run["id"] if table.run else None,
        "project_id": int(table.project["id"]), "against": table.against,
        "sorted_by": table.sort_label, "generated_at": table.generated_at,
        "excluded": table.excluded,
    }


def _plain(value: Any) -> Any:
    """A breakdown or top-10 value as text a table cell shows (lists joined)."""
    if isinstance(value, (list, tuple)):
        return ", ".join(str(v) for v in value if v not in (None, "")) or None
    if isinstance(value, datetime):
        return aware(value).isoformat()
    return value


def overview(engine: Engine, ws: Workspace, *, run_id: int | None = None,
             project_id: int | None = None, scope: str | None = None,
             against: int | None = None, as_of: datetime | None = None) -> dict[str, Any]:
    """The workbook's Overview tab as data (UI-3: the run report's mirror).

    The same ``summarise`` the workbook and the JSON export's ``summary`` use, over
    the same cached ``ExportTable`` as the records pages, so the app's report and the
    downloaded workbook carry the same numbers. Labels stay the workbook's words.
    """
    from ..export.summary import summarise

    table = table_for(engine, ws, run_id=run_id, project_id=project_id, scope=scope,
                      against=against, as_of=as_of)
    summary = summarise(table)
    context = table.context
    return {
        "scope": table.scope, "run_id": table.run["id"] if table.run else None,
        "project_id": int(table.project["id"]), "project": table.project.get("name") or "",
        "against": table.against, "generated_at": table.generated_at,
        "timezone": table.timezone, "currency": table.currency,
        "country": context.get("country_code") or None,
        "sorted_by": table.sort_label,
        "run_summary": [{"label": label, "value": value}
                        for label, value in summary["run_summary"]],
        "totals": summary["totals"],
        "breakdowns": summary["breakdowns"],
        "coverage": summary["coverage"],
        "top": [{**row, "what": _plain(row.get("what")), "phone": _plain(row.get("phone"))}
                for row in summary["top"]],
        "legend": [{"header": header, "description": description}
                   for header, description in summary["legend"]],
        "empty_reasons": summary["empty_reasons"],
    }
