import asyncio
import uuid
from typing import Literal
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core import run_store as store
from app.core.firebase_auth import require_firebase_user

router = APIRouter(prefix="/api/exports", tags=["exports"])


class ExportCreate(BaseModel):
    run_id: uuid.UUID
    kind: Literal["pdf", "md"]
    file_name: str = Field(min_length=1, max_length=200)


@router.post("")
async def create_export(body: ExportCreate, user: dict = Depends(require_firebase_user)):
    await asyncio.to_thread(
        store.record_export, user["uid"], str(body.run_id), body.kind, body.file_name
    )
    return {"ok": True}


@router.get("")
async def list_exports(user: dict = Depends(require_firebase_user)):
    return {"exports": await asyncio.to_thread(store.list_exports, user["uid"])}