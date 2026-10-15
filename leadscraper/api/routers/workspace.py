"""Keys and the inbox (UI-0): what the workspace has configured, and what happened."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.engine import Engine

from ...services import inbox, secrets
from ...services.workspace import Workspace
from .. import schemas as s
from ..deps import current_workspace, get_engine

router = APIRouter()

REFUSED = {409: {"model": s.Message, "description": "Server mode, or no OS keychain: the "
                                                     "message names the env variable or secret "
                                                     "file to set instead."}}


# --- secrets -------------------------------------------------------------------------------------

@router.get("/secrets", response_model=s.SecretsOut, tags=["secrets"],
            summary="Every key the installation can use: status, where set, how to get one "
                    "(never values)")
def list_secrets(engine: Engine = Depends(get_engine), ws: Workspace = Depends(current_workspace)):
    return secrets.summary(engine, ws)


@router.put("/secrets/{name}", response_model=s.SecretOut, tags=["secrets"], responses=REFUSED,
            summary="Store a key in the OS keychain (local mode only; write-only)")
def put_secret(name: str, body: s.SecretValue, engine: Engine = Depends(get_engine),
               ws: Workspace = Depends(current_workspace)):
    return secrets.set_secret(engine, ws, name, body.value)


@router.delete("/secrets/{name}", response_model=s.SecretOut, tags=["secrets"],
               responses=REFUSED, summary="Remove a key from the OS keychain (local mode only)")
def delete_secret(name: str, engine: Engine = Depends(get_engine),
                  ws: Workspace = Depends(current_workspace)):
    return secrets.delete_secret(engine, ws, name)


# --- inbox ---------------------------------------------------------------------------------------

@router.get("/inbox", response_model=s.InboxPage, tags=["inbox"],
            summary="The workspace inbox, newest first, with the unread count")
def list_inbox(unread: bool | None = None, kind: s.InboxKind | None = None,
               limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
               engine: Engine = Depends(get_engine), ws: Workspace = Depends(current_workspace)):
    return inbox.list_items(engine, ws, unread=unread, kind=kind, limit=limit,
                            offset=offset).to_dict()


@router.post("/inbox/read-all", response_model=s.InboxReadAll, tags=["inbox"],
             summary="Mark every item read (for everyone: the read state is shared)")
def read_all(engine: Engine = Depends(get_engine), ws: Workspace = Depends(current_workspace)):
    return inbox.mark_all_read(engine, ws)


@router.post("/inbox/{item_id}/read", response_model=s.InboxItemOut, tags=["inbox"],
             summary="Mark one item read (for everyone)")
def read_one(item_id: int, engine: Engine = Depends(get_engine),
             ws: Workspace = Depends(current_workspace)):
    return inbox.mark_read(engine, ws, item_id)
