from datetime import datetime, timedelta, timezone

from app.core.db import get_db


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_run(user_id: str, query: str, document_ids: list[str]) -> dict:
    res = get_db().table("runs").insert({
        "user_id": user_id,
        "query": query,
        "document_ids": document_ids,
    }).execute()
    return res.data[0]


def update_run(run_id: str, **fields) -> None:
    fields["updated_at"] = _now()
    get_db().table("runs").update(fields).eq("id", run_id).execute()


def approve_run(run_id: str, user_id: str) -> bool:
    """Atomic: only one caller can move awaiting_approval -> running."""
    res = (
        get_db().table("runs")
        .update({
            "status": "running",
            "current_stage": "researcher",
            "stage_index": 2,
            "updated_at": _now(),
        })
        .eq("id", run_id)
        .eq("user_id", user_id)
        .eq("status", "awaiting_approval")
        .execute()
    )
    return bool(res.data)


def add_step(run_id: str, position: int, step: dict, duration_ms: int) -> None:
    get_db().table("run_steps").insert({
        "run_id": run_id,
        "position": position,
        "role": step["role"],
        "title": step["title"],
        "tag": step["tag"],
        "tag_type": step["tag_type"],
        "status": step["status"],
        "description": step["description"],
        "duration_ms": duration_ms,
    }).execute()


def get_run(run_id: str, user_id: str) -> dict | None:
    res = (
        get_db().table("runs").select("*")
        .eq("id", run_id).eq("user_id", user_id).limit(1).execute()
    )
    if not res.data:
        return None
    run = res.data[0]
    steps = get_db().table("run_steps").select("*").eq("run_id", run_id).order("position").execute()
    run["steps"] = steps.data
    return run


def list_runs(user_id: str, days: int) -> list[dict]:
    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    res = (
        get_db().table("runs")
        .select("id,query,status,current_stage,stage_index,failed_stage,error,created_at,updated_at,finished_at")
        .eq("user_id", user_id)
        .gte("created_at", since)
        .order("created_at", desc=True)
        .execute()
    )
    return res.data


def mark_interrupted() -> None:
    """Called at server start. Any unfinished run lost its in-memory checkpoint."""
    get_db().table("runs").update({
        "status": "interrupted",
        "error": "The server restarted while this run was in progress.",
        "updated_at": _now(),
        "finished_at": _now(),
    }).in_("status", ["planning", "awaiting_approval", "running"]).execute()

def delete_run(run_id: str, user_id: str) -> bool:
    res = get_db().table("runs").delete().eq("id", run_id).eq("user_id", user_id).execute()
    return bool(res.data)


def record_export(user_id: str, run_id: str, kind: str, file_name: str) -> None:
    get_db().table("exports").insert({
        "user_id": user_id,
        "run_id": run_id,
        "kind": kind,
        "file_path": file_name,
    }).execute()


def list_exports(user_id: str) -> list[dict]:
    res = (
        get_db().table("exports")
        .select("id,run_id,kind,file_path,created_at")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .limit(500)
        .execute()
    )
    return res.data

def update_report(run_id: str, user_id: str, report: str) -> bool:
    res = (
        get_db().table("runs")
        .update({"report": report, "updated_at": _now()})
        .eq("id", run_id).eq("user_id", user_id).eq("status", "completed")
        .execute()
    )
    return bool(res.data)

def update_plan(run_id: str, user_id: str, plan: list[str]) -> bool:
    """Only allowed while the run is waiting for approval."""
    res = (
        get_db().table("runs")
        .update({"plan": plan, "updated_at": _now()})
        .eq("id", run_id)
        .eq("user_id", user_id)
        .eq("status", "awaiting_approval")
        .execute()
    )
    return bool(res.data)


def get_plan(run_id: str) -> list[str]:
    res = get_db().table("runs").select("plan").eq("id", run_id).limit(1).execute()
    return (res.data[0].get("plan") or []) if res.data else []