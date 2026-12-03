"""The web UI's e2e backend (UI-2): a fictional lead type and an offline guard.

``web/e2e/serve.sh`` loads this module into the API and the worker with
``LEADSCRAPER_PLUGINS=e2e_plugin`` (``tests/`` on ``PYTHONPATH``), so the
Playwright suite can preview and run real searches on a real worker without
the web:

* ``demo_finds``: the engine tests' synthetic lead type, laid out like a map
  (areas x kinds of business) with a source switcher. Its units sleep a little
  and write fictional organisations (``+9198…`` numbers, invented names). From
  each name's hash, a new find may get a ``.example`` website and email, an open
  call for suppliers (some already closed), a named person and an inferred
  address, and every one a different fit, so the records page has something to
  show (UI-4). A unit with ``fresh_call: true`` gives its finds a new call.
* An offline guard: every socket to a non-loopback address, and every DNS
  lookup of a name that is not local, is refused in the process. A search
  that reaches for the web (a list of sites to audit, say) records failures
  instead of fetching anything.

Never loaded outside the e2e suite.
"""

from __future__ import annotations

import ipaddress
import re
import socket
import threading
import zlib
from datetime import datetime, timedelta, timezone

from engine_fixtures import SyntheticLeadType, SyntheticSession

from leadscraper.core.scoring import ScoreParts
from leadscraper.leadtypes.base import GridAxes, GridAxis, SignalSpec

_LOCAL_NAMES = {"localhost", "127.0.0.1", "::1", ""}


class OfflineError(OSError):
    pass


def _is_local(host) -> bool:
    if host is None:
        return True
    host = host.decode() if isinstance(host, bytes) else str(host)
    if host in _LOCAL_NAMES or host.endswith(".localhost"):
        return True
    try:
        address = ipaddress.ip_address(host.split("%", 1)[0])
    except ValueError:
        return False
    return address.is_loopback or address.is_unspecified


def _install_guard() -> None:
    if getattr(socket, "_e2e_offline", False):
        return
    real_getaddrinfo = socket.getaddrinfo
    real_connect = socket.socket.connect
    real_connect_ex = socket.socket.connect_ex

    def getaddrinfo(host, *args, **kwargs):
        if not _is_local(host):
            raise socket.gaierror(socket.EAI_NONAME, f"e2e is offline: {host}")
        return real_getaddrinfo(host, *args, **kwargs)

    def target(address) -> object:
        return address[0] if isinstance(address, tuple) else None

    def connect(self, address):
        if self.family in (socket.AF_INET, socket.AF_INET6) and not _is_local(target(address)):
            raise OfflineError(f"e2e is offline: {address!r}")
        return real_connect(self, address)

    def connect_ex(self, address):
        if self.family in (socket.AF_INET, socket.AF_INET6) and not _is_local(target(address)):
            return 111  # ECONNREFUSED
        return real_connect_ex(self, address)

    socket.getaddrinfo = getaddrinfo
    socket.socket.connect = connect
    socket.socket.connect_ex = connect_ex
    socket._e2e_offline = True


_install_guard()


def _hash(name: str) -> int:
    return zlib.crc32(name.lower().encode("utf-8"))


def _slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def _aware(value) -> datetime | None:
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value)
        except ValueError:
            return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    return None


class _DetailedStore:
    """The session's view of the store: a new find gains its name's fictional details.

    Only this session's writes go through it, and only finds that are new get details,
    so a re-found business stays "found again" (refreshing a signal or a person would
    count it as updated). A unit whose spec says ``fresh_call: true`` gives everything
    it finds a new open call: a known business then counts as updated, for a new signal.
    Counts (found / new / merged) are the synthetic loop's own, so the UI-2 and UI-3
    specs see the same numbers.
    """

    def __init__(self, store):
        self._store = store
        self._unit = threading.local()

    def __getattr__(self, name):
        return getattr(self._store, name)

    def for_unit(self, spec: dict) -> None:
        self._unit.spec = spec

    def upsert(self, lead, *args, **kwargs):
        h = _hash(lead.business_name)
        slug = _slug(lead.business_name)
        if h % 3:  # two in three publish a website, one in two of those an email
            lead.website = f"https://{slug}.example"
            if (h >> 4) % 2:
                lead.emails = [f"hello@{slug}.example"]
        result = self._store.upsert(lead, *args, **kwargs)
        org_id, action = result[0], result[1]
        if org_id is None:
            return result
        now = datetime.now(timezone.utc).replace(microsecond=0)
        if action == "new" and h % 4 == 0:
            self._store.add_signal(
                org_id, "open_call", key=f"call-{slug}",
                title=f"Open call for suppliers: {lead.locality or 'every area'}",
                strength=0.4 + (h % 6) / 10, expires_at=now + timedelta(days=h % 40 - 8),
                source_url=f"https://{slug}.example/calls", source="demo_calls")
        if action == "new" and h % 5 == 0:
            person = f"Asha {lead.locality or 'Demo'}".strip()
            self._store.add_person(org_id, person, title="Owner", source="demo_team_page",
                                   source_url=f"https://{slug}.example/team")
            if lead.website and not lead.emails:
                first = person.split()[0].lower()
                self._store.set_inferred_contacts(
                    org_id, "demo_pattern", [("email", f"{first}@{slug}.example", person, 0.6)])
        if (getattr(self._unit, "spec", None) or {}).get("fresh_call"):
            self._store.add_signal(
                org_id, "open_call", key=f"call-{slug}-fresh",
                title=f"New call for suppliers: {lead.category or 'anything'}",
                strength=0.9, expires_at=now + timedelta(days=21),
                source_url=f"https://{slug}.example/calls/new", source="demo_calls")
        return result


class DemoSession(SyntheticSession):
    lead_type = "demo_finds"

    def __init__(self, context):
        super().__init__(context)
        self.store = _DetailedStore(context.store)

    def run_unit(self, unit):
        self.store.for_unit(self._specs[unit.key])
        return super().run_unit(unit)


class DemoLeadType(SyntheticLeadType):
    key = "demo_finds"
    title = "Demo finds"
    description = "Fictional businesses for the UI's end-to-end tests. Nothing is fetched."
    grid = GridAxes(rows=GridAxis("Areas", ("area",)),
                    columns=GridAxis("Kinds of business", ("category",)),
                    switcher="source")

    def signal_specs(self):
        return [SignalSpec("open_call", "Open call for suppliers", default_strength=0.6,
                           description="A fictional business asking for quotes, with a closing date.")]

    def score(self, org, signals, cfg, now: datetime | None = None) -> ScoreParts:
        """Fit from the name's hash (a spread from 0.2 to 0.89); intent from its strongest
        open call, nothing once the call has closed."""
        now = now or datetime.now(timezone.utc)
        fit = round(0.2 + (_hash(org.business_name or "") % 70) / 100, 2)
        reasons = [f"demo fit {fit:.2f} (fictional)"]
        open_calls = [s for s in signals if s.get("type") == "open_call"
                      and (_aware(s.get("expires_at")) or now) >= now]
        intent = 0.0
        if open_calls:
            best = max(open_calls, key=lambda s: float(s.get("strength") or 0))
            intent = round(float(best.get("strength") or 0.5), 2)
            closes = _aware(best.get("expires_at"))
            reasons.append(f"open call: {best.get('title') or ''}"
                           + (f" (closes {closes:%Y-%m-%d})" if closes else ""))
        return ScoreParts(self.key, fit=fit, intent=intent, reasons=reasons)

    def open(self, context):
        return DemoSession(context)


LEAD_TYPES = [DemoLeadType()]
