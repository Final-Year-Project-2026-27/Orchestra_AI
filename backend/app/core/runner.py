import asyncio
import time
from datetime import datetime, timezone

from app.agents.graph import build_graph
from app.api.orchestrate import NODE_DISPLAY
from app.core import run_store as store

STAGES = [
    "planner", "researcher", "fact_checker", "contradiction_checker",
    "summarizer", "writer", "groundedness_checker",
]

graph = build_graph()
_tasks: set = set()


def spawn(coro) -> None:
    """Start a background task and keep a reference so it is not garbage collected."""
    task = asyncio.create_task(coro)
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)


def _err(e: Exception) -> str:
    return f"{type(e).__name__}: {str(e)[:300]}"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def _db(fn, *args, **kwargs):
    # supabase client is synchronous, so run it off the event loop
    return await asyncio.to_thread(fn, *args, **kwargs)


def build_step(node: str, out: dict) -> dict | None:
    if node == "contradiction_checker":
        found = out.get("contradictions", [])
        has = len(found) > 0
        return {
            "status": "warning" if has else "success",
            "title": "Checking for contradictions",
            "role": "CONTRADICTION-CHECKER",
            "tag": f"{len(found)} Conflict(s) Resolved" if has else "No Conflicts",
            "tag_type": "warning" if has else "success",
            "description": (
                "Found facts that disagree with each other and removed the weaker or unresolvable ones: "
                + " | ".join(found)
                if has else "No direct contradictions found between verified facts."
            ),
        }

    if node == "groundedness_checker":
        claims = out.get("unverified_claims", [])
        if not out.get("groundedness_ok", True):
            return {
                "status": "warning",
                "title": "Checking groundedness",
                "role": "GROUNDEDNESS-CHECKER",
                "tag": "Check Incomplete",
                "tag_type": "warning",
                "description": "The groundedness check could not finish, so this report is NOT verified. Treat every claim with care.",
            }
        if claims:
            return {
                "status": "warning",
                "title": "Checking groundedness",
                "role": "GROUNDEDNESS-CHECKER",
                "tag": f"{len(claims)} Unverified Claim(s)",
                "tag_type": "warning",
                "description": "Flagged in the report: " + " | ".join(c["reason"] for c in claims[:5]),
            }
        return {
            "status": "success",
            "title": "Checking groundedness",
            "role": "GROUNDEDNESS-CHECKER",
            "tag": "All Claims Verified",
            "tag_type": "success",
            "description": "Every claim in the report traces back to a verified fact.",
        }

    info = NODE_DISPLAY.get(node)
    if info:
        return {
            "status": "success", "title": info["title"], "role": info["role"],
            "tag": info["tag"], "tag_type": info["tagType"], "description": info["description"],
        }
    return None


async def run_planner(run_id: str, query: str) -> None:
    config = {"configurable": {"thread_id": run_id}}
    state = {
        "query": query, "plan": [], "research_notes": [],
        "verified_facts": [], "summary": "", "final_report": "",
    }
    try:
        await _db(store.update_run, run_id, status="planning", current_stage="planner", stage_index=1)
        plan: list = []
        async for update in graph.astream(state, config=config, stream_mode="updates"):
            for node, out in update.items():
                if node == "planner":
                    plan = out.get("plan", [])
        await _db(
            store.update_run, run_id, plan=plan, status="awaiting_approval",
            current_stage="researcher", stage_index=2,
        )
    except Exception as e:
        print(f"[ERROR] run {run_id} planner failed -> {_err(e)}", flush=True)
        await _db(
            store.update_run, run_id, status="failed", failed_stage="planner",
            error=_err(e), finished_at=_now(),
        )


async def run_rest(run_id: str) -> None:
    config = {"configurable": {"thread_id": run_id}}
    current = "researcher"
    position = 0
    final = None
    t0 = time.time()
    try:
        snapshot = await graph.aget_state(config)
        if not snapshot.next:
            raise RuntimeError("This session is no longer available. Please start a new run.")
        plan = await _db(store.get_plan, run_id)
        if plan:
            await graph.aupdate_state(config, {"plan": plan})

        async for update in graph.astream(None, config=config, stream_mode="updates"):
            for node, out in update.items():
                if node.startswith("__"):
                    continue
                step = build_step(node, out)
                duration = int((time.time() - t0) * 1000)
                t0 = time.time()
                if step:
                    position += 1
                    await _db(store.add_step, run_id, position, step, duration)
                final = out
                if node in STAGES:
                    nxt = STAGES.index(node) + 1
                    if nxt < len(STAGES):
                        current = STAGES[nxt]
                        await _db(store.update_run, run_id, current_stage=current, stage_index=nxt + 1)

        report = ""
        if final:
            report = final.get("flagged_report") or final.get("final_report", "")
        await _db(
            store.update_run, run_id, status="completed", report=report,
            unverified_claims=(final or {}).get("unverified_claims", []),
            groundedness_ok=(final or {}).get("groundedness_ok"),
            current_stage="done", stage_index=len(STAGES), finished_at=_now(),
        )
    except Exception as e:
        print(f"[ERROR] run {run_id} failed at {current} -> {_err(e)}", flush=True)
        await _db(
            store.update_run, run_id, status="failed", failed_stage=current,
            error=_err(e), finished_at=_now(),
        )