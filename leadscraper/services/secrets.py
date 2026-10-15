"""Keys the installation knows about (UI-0): status, where each is set, how to set one.

``inventory`` lists every secret the code can use, with what uses it -- the
sources whose catalog entry names a key (``key{}``: SAM.gov, Companies House,
OpenCorporates, PageSpeed, GitHub), the AI providers (the built-in kinds and
the workspace's own ``ai-<site>-…`` entries) and the email notification targets
(``notify-…``) -- whether it is configured and where (env / file / keyring),
the page to register for one, and the exact environment variable or secret
file a server takes it from. **Never a value.**

Writing is local-only: ``set_secret`` / ``delete_secret`` go to the OS keychain,
and are refused in server mode (``LEADSCRAPER_MODE=server``: a server takes
keys from its environment or mounted secret files) or where no keychain exists.
A name must be a known one, or follow the ``ai-<site>-…`` or ``notify-…``
patterns that configs and notification targets refer to.
"""

from __future__ import annotations

import os
import re
from typing import Any

from sqlalchemy.engine import Engine

from ..core import secrets as store
from .errors import Conflict, Invalid, NotFound
from .workspace import Workspace

#: A secret a workspace's own AI provider entry names (``key_secret_name: ai-groq-key``).
AI_NAME = re.compile(r"^ai-[a-z0-9]+(?:-[a-z0-9]+)+$")
#: A secret an email notification target names (``password_secret_name``).
NOTIFY_NAME = re.compile(r"^notify-[a-z0-9]+(?:-[a-z0-9]+)*$")
MAX_VALUE = 8192

#: Labels and register pages for the AI providers' default secrets.
AI_KEYS = {
    "anthropic": ("Anthropic API key", "https://console.anthropic.com/settings/keys"),
    "openai": ("OpenAI API key", "https://platform.openai.com/api-keys"),
    "gemini": ("Google Gemini API key", "https://aistudio.google.com/apikey"),
}


def server_mode() -> bool:
    return os.environ.get("LEADSCRAPER_MODE", "local") == "server"


def _where(name: str) -> dict[str, Any]:
    folder = os.environ.get(store.SECRETS_DIR_ENV) or "/run/secrets"
    return {"env_var": store.env_name(name), "secret_file": f"{folder.rstrip('/')}/{name}"}


def _entry(entries: dict[str, dict[str, Any]], name: str, *, label: str = "",
           register_url: str = "") -> dict[str, Any]:
    entry = entries.get(name)
    if entry is None:
        entry = entries[name] = {"name": name, "label": label or name, "used_by": [],
                                 "required": False, "register_url": register_url,
                                 "standard_env": []}
    if register_url and not entry["register_url"]:
        entry["register_url"] = register_url
    if label and entry["label"] == name:
        entry["label"] = label
    return entry


def _source_keys(entries: dict[str, dict[str, Any]]) -> None:
    from ..leadtypes import registry
    from ..sources.notes import note

    for lead_type in registry.all_lead_types():
        try:
            sources = lead_type.catalog_sources()
        except Exception:
            continue
        for source in sources:
            key = source.get("key") or {}
            name = key.get("secret_name")
            if not name:
                continue
            title = note(source["name"]).get("title") or source["name"].replace("_", " ")
            entry = _entry(entries, name, register_url=key.get("register_url") or "")
            entry["used_by"].append({"kind": "source", "name": source["name"],
                                     "lead_type": lead_type.key, "title": title})
            entry["required"] = entry["required"] or bool(key.get("required", True))


def _ai_keys(entries: dict[str, dict[str, Any]], engine: Engine | None,
             ws: Workspace | None) -> None:
    from ..ai.providers.registry import build, make_spec

    specs = []
    for kind in AI_KEYS:
        try:
            specs.append(make_spec(kind))
        except Exception:
            continue
    if engine is not None and ws is not None:
        try:
            from .settings import ai_settings

            for item in (ai_settings(engine, ws.id) or {}).get("providers") or []:
                if isinstance(item, dict) and item.get("key_secret_name"):
                    try:
                        specs.append(make_spec(item))
                    except Exception:
                        continue
        except Exception:
            pass
    for spec in specs:
        name = spec.key_secret_name
        if not name:
            continue
        label, url = AI_KEYS.get(spec.name, (f"{spec.name} API key", ""))
        entry = _entry(entries, name, label=label, register_url=url)
        entry["used_by"].append({"kind": "ai_provider", "name": spec.name,
                                 "lead_type": None, "title": spec.name})
        entry["standard_env"] = sorted(set(entry["standard_env"]) | set(spec.key_env or []))
        try:
            entry["_provider"] = build(spec)
        except Exception:
            pass


def _notify_keys(entries: dict[str, dict[str, Any]], engine: Engine | None,
                 ws: Workspace | None) -> None:
    if engine is None or ws is None:
        return
    from sqlalchemy import select

    from ..db.models import NotificationTarget

    table = NotificationTarget.__table__
    with engine.connect() as conn:
        rows = conn.execute(select(table.c.name, table.c.config).where(
            table.c.workspace_id == ws.id, table.c.kind == "email")).all()
    for target, config in rows:
        name = (config or {}).get("password_secret_name")
        if name:
            entry = _entry(entries, str(name), label=f"SMTP password ({target})")
            entry["used_by"].append({"kind": "notification", "name": target,
                                     "lead_type": None, "title": target})
            entry["required"] = True


def _status(entry: dict[str, Any]) -> dict[str, Any]:
    name = entry["name"]
    provider = entry.pop("_provider", None)
    source = store.secret_source(name)
    if source is None:
        for env in entry["standard_env"]:
            if os.environ.get(env):
                source = f"env:{env}"
                break
    if source is None and provider is not None:
        try:
            source = provider.key_source()
        except Exception:
            source = None
    return {**entry, "configured": source is not None, "source": source, **_where(name),
            "writable": can_write()}


def can_write() -> bool:
    return not server_mode() and store.keychain_available()


def write_refusal(name: str) -> str | None:
    """Why `name` cannot be written here, with what to do instead; None when it can."""
    where = _where(name)
    instead = (f"set the environment variable {where['env_var']} or the secret file "
               f"{where['secret_file']} on the server, then restart it")
    if server_mode():
        return f"keys can't be entered in server mode: {instead}"
    if not store.keychain_available():
        return f"this machine has no OS keychain to store keys in: {instead}"
    return None


def inventory(engine: Engine | None = None, ws: Workspace | None = None) -> list[dict[str, Any]]:
    """Every secret the installation can use, with its status; never a value."""
    entries: dict[str, dict[str, Any]] = {}
    _source_keys(entries)
    _ai_keys(entries, engine, ws)
    _notify_keys(entries, engine, ws)
    return [_status(entries[name]) for name in sorted(entries)]


def summary(engine: Engine | None = None, ws: Workspace | None = None) -> dict[str, Any]:
    items = inventory(engine, ws)
    return {"items": items, "mode": "server" if server_mode() else "local",
            "writable": can_write(),
            "note": "Keys are write-only: their values are never shown."
                    + ("" if can_write() else " " + (write_refusal("<name>") or ""))}


def _known(engine: Engine | None, ws: Workspace | None, name: str) -> dict[str, Any] | None:
    return next((e for e in inventory(engine, ws) if e["name"] == name), None)


def validate_name(engine: Engine | None, ws: Workspace | None, name: str) -> dict[str, Any]:
    """The inventory entry for `name` (a pattern-named secret gets a fresh one)."""
    known = _known(engine, ws, name)
    if known is not None:
        return known
    if AI_NAME.match(name) or NOTIFY_NAME.match(name):
        entry = _entry({}, name, label=name)
        return _status(entry)
    raise Invalid(f"unknown secret {name!r}: use a name GET /secrets lists, or one that "
                  "starts with ai-<site>- (an AI provider) or notify- (a notification target)")


def set_secret(engine: Engine | None, ws: Workspace | None, name: str,
               value: str) -> dict[str, Any]:
    """Store `value` under `name` in the OS keychain (local mode only)."""
    validate_name(engine, ws, name)
    value = (value or "").strip()
    if not value:
        raise Invalid("the key is empty")
    if len(value) > MAX_VALUE or any(ch in value for ch in "\r\n\x00"):
        raise Invalid("that doesn't look like a key (too long, or several lines)")
    refusal = write_refusal(name)
    if refusal:
        raise Conflict(refusal)
    try:
        store.set_secret(name, value)
    except Exception as exc:
        raise Conflict(f"the OS keychain refused it: {type(exc).__name__}") from None
    return validate_name(engine, ws, name)


def delete_secret(engine: Engine | None, ws: Workspace | None, name: str) -> dict[str, Any]:
    """Remove `name` from the OS keychain (local mode only). Env / file copies stay."""
    validate_name(engine, ws, name)
    refusal = write_refusal(name)
    if refusal:
        raise Conflict(refusal)
    if not store.delete_secret(name):
        raise NotFound(f"{name} is not in the OS keychain")
    return validate_name(engine, ws, name)
