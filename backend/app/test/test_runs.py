import asyncio
from app.core import run_store as store
from app.core.runner import run_planner, run_rest


async def main():
    run = store.create_run("test-user", "What is retrieval augmented generation?", [])
    rid = run["id"]
    await run_planner(rid, run["query"])
    r = store.get_run(rid, "test-user")
    print("after planner:", r["status"], "| stage", r["current_stage"], "| plan items:", len(r["plan"]))

    print("first approve:", store.approve_run(rid, "test-user"))
    print("second approve (must be False):", store.approve_run(rid, "test-user"))
    print("wrong user approve (must be False):", store.approve_run(rid, "someone-else"))

    await run_rest(rid)
    r = store.get_run(rid, "test-user")
    print("final:", r["status"], "| failed_stage:", r["failed_stage"], "| error:", r["error"])
    print("steps:", [(s["role"], s["duration_ms"]) for s in r["steps"]])
    print("report length:", len(r["report"] or ""))
    print("list (1 day):", len(store.list_runs("test-user", 1)), "run(s)")


asyncio.run(main())