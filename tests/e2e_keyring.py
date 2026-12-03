"""An in-memory OS keychain for the web UI's e2e suite (UI-5).

``web/e2e/serve.sh`` selects it with ``PYTHON_KEYRING_BACKEND=e2e_keyring.MemoryKeyring``
(``tests/`` on ``PYTHONPATH``), so the Keys screen can store and replace a key through
the real API without ever touching the machine's own keychain. Values live in the API
process and vanish with it. Never used outside the e2e suite.
"""

from __future__ import annotations

from keyring.backend import KeyringBackend
from keyring.errors import PasswordDeleteError


class MemoryKeyring(KeyringBackend):
    priority = 1  # a usable backend (keychain_available() checks it is positive)

    def __init__(self) -> None:
        super().__init__()
        self._values: dict[tuple[str, str], str] = {}

    def get_password(self, service: str, username: str) -> str | None:
        return self._values.get((service, username))

    def set_password(self, service: str, username: str, password: str) -> None:
        self._values[(service, username)] = password

    def delete_password(self, service: str, username: str) -> None:
        if self._values.pop((service, username), None) is None:
            raise PasswordDeleteError(username)
