import asyncio
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.core import run_store as store
from app.core.firebase_auth import require_firebase_user
from app.core.runner import run_planner, run_rest, spawn

router = APIRouter(prefix="/api/runs", tags=["runs"])


class RunCreate(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    document_ids: list[str] = []

class PlanUpdate(BaseModel):
    plan: list[str] = Field(min_length=1, max_length=15)


@router.post("")
async def create_run(body: RunCreate, user: dict = Depends(require_firebase_user)):
    query = body.query.strip()
    if not query:
        raise HTTPException(status_code=422, detail="Query cannot be empty.")
    run = await asyncio.to_thread(store.create_run, user["uid"], query, body.document_ids)
    spawn(run_planner(run["id"], query))
    return run


@router.post("/{run_id}/approve")
async def approve_run(run_id: uuid.UUID, user: dict = Depends(require_firebase_user)):
    rid = str(run_id)
    ok = await asyncio.to_thread(store.approve_run, rid, user["uid"])
    if not ok:
        raise HTTPException(status_code=409, detail="This run is not waiting for approval.")
    spawn(run_rest(rid))
    return {"id": rid, "status": "running"}

@router.patch("/{run_id}/plan")
async def update_plan(run_id: uuid.UUID, body: PlanUpdate, user: dict = Depends(require_firebase_user)):
    plan = [s.strip() for s in body.plan if s.strip()]
    if not plan:
        raise HTTPException(status_code=422, detail="The plan needs at least one step.")
    ok = await asyncio.to_thread(store.update_plan, str(run_id), user["uid"], plan)
    if not ok:
        raise HTTPException(status_code=409, detail="This plan can no longer be edited.")
    return {"id": str(run_id), "plan": plan}


@router.get("")
async def list_runs(days: int = Query(7, ge=1, le=3650), user: dict = Depends(require_firebase_user)):
    runs = await asyncio.to_thread(store.list_runs, user["uid"], days)
    return {"runs": runs}


@router.get("/{run_id}")
async def get_run(run_id: uuid.UUID, user: dict = Depends(require_firebase_user)):
    run = await asyncio.to_thread(store.get_run, str(run_id), user["uid"])
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found.")
    return run

class ReportUpdate(BaseModel):
    report: str = Field(min_length=1, max_length=200000)


@router.patch("/{run_id}/report")
async def update_report(run_id: uuid.UUID, body: ReportUpdate, user: dict = Depends(require_firebase_user)):
    ok = await asyncio.to_thread(store.update_report, str(run_id), user["uid"], body.report)
    if not ok:
        raise HTTPException(status_code=404, detail="Completed run not found.")
    return {"saved": True}