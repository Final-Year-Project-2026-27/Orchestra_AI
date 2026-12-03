"""Runs the agent graph in a background thread, independent of any browser connection.

The browser only starts a run and then polls the run store, so switching pages or
refreshing cannot stop it. Every finished stage, the current stage, and the stage
where a failure happened are written to the run store.
"""
import sqlite3
import threading
import time
import traceback

from langgraph.checkpoint.sqlite import SqliteSaver

from app.agents.graph import build_graph
from app.core import run_store as store
from app.core.config import BACKEND_DIR

CHECKPOINT_PATH = BACKEND_DIR / "data" / "checkpoints.db"

# Execution order of the graph, with the names people see in the UI.
STAGES = [
    ("planner", "Planner"),
    ("researcher", "Researcher"),
    ("fact_checker", "Fact-checker"),
    ("contradiction_checker", "Contradiction checker"),
    ("summarizer", "Summarizer"),
    ("writer", "Writer"),
    ("groundedness_checker", "Groundedness checker"),
]
STAGE_TOTAL = len(STAGES)
STAGE_KEYS = [key for key, _ in STAGES]
STAGE_LABEL = dict(STAGES)
STAGE_INDEX = {key: position for position, key in enumerate(STAGE_KEYS, start=1)}
PAUSE_BEFORE = {"researcher"}  # the graph waits here for the user's approval

STEP_TEXT = {
    "planner": ("Planning the research", "PLANNER", "Planned",
                "Wrote a short research plan for your question."),
    "researcher": ("Gathering research", "RESEARCHER", "Searched",
                   "Queried live web sources and the local document store for relevant information."),
    "fact_checker": ("Verifying claims", "FACT-CHECKER", "Verified",
                     "Cross-checked research notes and filtered out weak or unsupported claims."),
    "summarizer": ("Summarizing findings", "SUMMARIZER", "Condensed",
                   "Organized verified facts into a clear, structured set of key points."),
    "writer": ("Writing final report", "WRITER", "Drafted",
               "Composed the final structured report from the summary."),
}

_graph = None
_graph_lock = threading.Lock()


def get_graph():
    """Builds the graph once, with a checkpointer that is saved to disk, so a paused or
    failed run can be continued even after the server restarts."""
    global _graph
    with _graph_lock:
        if _graph is None:
            CHECKPOINT_PATH.parent.mkdir(parents=True, exist_ok=True)
            connection = sqlite3.connect(CHECKPOINT_PATH, check_same_thread=False)
            _graph = build_graph(SqliteSaver(connection))
        return _graph


def initial_state(query: str) -> dict:
    return {
        "query": query, "plan": [], "research_notes": [], "verified_facts": [],
        "contradictions": [], "summary": "", "final_report": "",
        "flagged_report": "", "has_unverified_claims": False,
    }


def friendly_error(error: Exception) -> str:
    text = f"{type(error).__name__}: {error}"
    lowered = text.lower()
    if any(word in lowered for word in ("504", "deadline", "timed out", "timeout")):
        return f"Gemini took too long to answer (timeout). Try again in a moment. [{type(error).__name__}]"
    if any(word in lowered for word in ("429", "toomanyrequests", "resource exhausted", "quota")):
        return f"Gemini rate limit reached. Wait a minute, then retry. [{type(error).__name__}]"
    if any(word in lowered for word in ("api key", "api_key", "permission denied", "401", "403")):
        return f"Gemini or Tavily rejected the API key. Check backend/.env. [{type(error).__name__}]"
    return text[:300]


def _stage_fields(stage: str) -> dict:
    return {
        "stage": stage,
        "stage_label": STAGE_LABEL[stage],
        "stage_index": STAGE_INDEX[stage],
        "stage_total": STAGE_TOTAL,
    }


def _next_stage(stage: str):
    position = STAGE_KEYS.index(stage) + 1
    return STAGE_KEYS[position] if position < len(STAGE_KEYS) else None


def _describe_step(node: str, output: dict) -> dict:
    if node == "contradiction_checker":
        found = output.get("contradictions", [])
        conflicts = len(found) > 0
        return {
            "status": "warning" if conflicts else "success",
            "title": "Checking for contradictions", "role": "CONTRADICTION-CHECKER",
            "tag": f"{len(found)} Conflict(s) Resolved" if conflicts else "No Conflicts",
            "tagType": "warning" if conflicts else "success",
            "description": (
                "Found facts that disagree with each other and removed the weaker or unresolvable ones: "
                + " | ".join(found)
                if conflicts else "No direct contradictions found between verified facts."
            ),
        }
    if node == "groundedness_checker":
        warning = output.get("has_unverified_claims", False)
        return {
            "status": "warning" if warning else "success",
            "title": "Checking groundedness", "role": "GROUNDEDNESS-CHECKER",
            "tag": "Unverified Claims Found" if warning else "All Claims Verified",
            "tagType": "warning" if warning else "success",
            "description": (
                "Some claims in the report could not be traced to a verified source, flagged inline."
                if warning else "Every claim in the report traces back to a verified source."
            ),
        }
    title, role, tag, description = STEP_TEXT[node]
    return {"status": "success", "title": title, "role": role, "tag": tag,
            "tagType": "success", "description": description}


def _execute(run_id: str, graph_input) -> None:
    graph = get_graph()
    config = {"configurable": {"thread_id": run_id}}
    run = store.get_run(run_id)
    current = run["stage"] if run and run["stage"] in STAGE_INDEX else "planner"
    started = time.time()

    try:
        for update in graph.stream(graph_input, config=config, stream_mode="updates"):
            for node, output in update.items():
                if node not in STAGE_INDEX:
                    continue  # internal LangGraph markers such as __interrupt__
                step = _describe_step(node, output)
                step["duration_s"] = round(time.time() - started, 1)
                extra = {"plan": output.get("plan", [])} if node == "planner" else {}
                following = _next_stage(node)
                if following:
                    extra.update(_stage_fields(following))
                    current = following
                else:
                    current = node
                store.append_step(run_id, step, **extra)
                started = time.time()

        snapshot = graph.get_state(config)
        if snapshot.next and snapshot.next[0] in PAUSE_BEFORE:
            store.update_run(run_id, status="awaiting_approval", **_stage_fields(snapshot.next[0]))
        elif snapshot.next:
            raise RuntimeError(f"The run stopped unexpectedly before '{snapshot.next[0]}'.")
        else:
            values = snapshot.values or {}
            report = values.get("flagged_report") or values.get("final_report", "")
            store.update_run(
                run_id, status="completed", report=report,
                stage=None, stage_label=None, stage_index=STAGE_TOTAL,
            )
    except Exception as error:  # noqa: BLE001 - every failure must be recorded, never lost
        print(f"[ERROR] run {run_id} failed at '{current}' -> {type(error).__name__}: {error}", flush=True)
        traceback.print_exc()
        store.update_run(
            run_id, status="failed", error=friendly_error(error),
            error_stage=current, error_stage_label=STAGE_LABEL.get(current, current),
            **_stage_fields(current),
        )


def _spawn(run_id: str, graph_input) -> None:
    threading.Thread(
        target=_execute, args=(run_id, graph_input), name=f"run-{run_id[:8]}", daemon=True
    ).start()


def start_run(uid: str, query: str) -> dict:
    run = store.create_run(uid, query, "planner", STAGE_LABEL["planner"], STAGE_TOTAL)
    _spawn(run["id"], initial_state(query))
    return run


def approve_run(run_id: str, uid: str):
    """Starts the research. Safe to call twice: only the first call can start it."""
    first = STAGE_KEYS[1]  # researcher
    if store.claim_for_approval(run_id, uid, first, STAGE_LABEL[first], STAGE_INDEX[first]):
        _spawn(run_id, None)
    return store.get_run(run_id, uid)


def retry_run(run_id: str, uid: str):
    """Continues a failed/interrupted run from the stage that failed (earlier stages are
    NOT repeated, so no tokens are wasted)."""
    run = store.get_run(run_id, uid)
    if run is None or run["status"] not in ("failed", "interrupted"):
        return run
    stage = run["error_stage"] if run["error_stage"] in STAGE_INDEX else (run["stage"] or "planner")
    status = "planning" if stage == "planner" else "running"
    if not store.claim_for_retry(
        run_id, uid, status, stage, STAGE_LABEL[stage], STAGE_INDEX[stage]
    ):
        return store.get_run(run_id, uid)

    snapshot = get_graph().get_state({"configurable": {"thread_id": run_id}})
    graph_input = None
    if not snapshot.values and not snapshot.next:
        graph_input = initial_state(run["query"])  # no saved checkpoint: start from scratch
    _spawn(run_id, graph_input)
    return store.get_run(run_id, uid)
