"""The web UI's e2e backend (UI-2): a fictional lead type and an offline guard.

``web/e2e/serve.sh`` loads this module into the API and the worker with
``LEADSCRAPER_PLUGINS=e2e_plugin`` (``tests/`` on ``PYTHONPATH``), so the
Playwright suite can preview and run real searches on a real worker without
the web:

* ``demo_finds``: the engine tests' synthetic lead type, laid out like a map
  (areas x kinds of business) with a source switcher. Its units sleep a little
  and write fictional organisations (``+9198…`` numbers, invented names).
* An offline guard: every socket to a non-loopback address, and every DNS
  lookup of a name that is not local, is refused in the process. A search
  that reaches for the web (a list of sites to audit, say) records failures
  instead of fetching anything.

Never loaded outside the e2e suite.
"""

from __future__ import annotations

import ipaddress
import socket

from engine_fixtures import SyntheticLeadType, SyntheticSession

from leadscraper.leadtypes.base import GridAxes, GridAxis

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


class DemoSession(SyntheticSession):
    lead_type = "demo_finds"


class DemoLeadType(SyntheticLeadType):
    key = "demo_finds"
    title = "Demo finds"
    description = "Fictional businesses for the UI's end-to-end tests. Nothing is fetched."
    grid = GridAxes(rows=GridAxis("Areas", ("area",)),
                    columns=GridAxis("Kinds of business", ("category",)),
                    switcher="source")

    def open(self, context):
        return DemoSession(context)


LEAD_TYPES = [DemoLeadType()]
