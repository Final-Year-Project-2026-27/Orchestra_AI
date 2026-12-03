from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.core import run_store as store
from app.core import runner
from app.core.firebase_auth import require_firebase_user

router = APIRouter(prefix="/api/runs", tags=["runs"])


class StartRequest(BaseModel):
    query: str = Field(min_length=3, max_length=2000)

    @field_validator("query")
    @classmethod
    def clean_query(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise ValueError("The question is too short.")
        return value


def _get_or_404(run_id: str, user: dict) -> dict:
    run = store.get_run(run_id, user["uid"])
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found.")
    return run


@router.post("", status_code=201)
def create_run(payload: StartRequest, user: dict = Depends(require_firebase_user)):
    return runner.start_run(user["uid"], payload.query)


@router.get("")
def list_runs(user: dict = Depends(require_firebase_user)):
    return {"runs": store.list_runs(user["uid"])}


@router.get("/{run_id}")
def get_run(run_id: str, user: dict = Depends(require_firebase_user)):
    return _get_or_404(run_id, user)


@router.post("/{run_id}/approve")
def approve_run(run_id: str, user: dict = Depends(require_firebase_user)):
    _get_or_404(run_id, user)
    return runner.approve_run(run_id, user["uid"])


@router.post("/{run_id}/retry")
def retry_run(run_id: str, user: dict = Depends(require_firebase_user)):
    _get_or_404(run_id, user)
    return runner.retry_run(run_id, user["uid"])
