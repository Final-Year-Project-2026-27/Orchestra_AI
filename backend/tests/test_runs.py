from app.core import run_store
from tests.conftest import wait_for


def start(client, query="What is RAG?"):
    response = client.post("/api/runs", json={"query": query})
    assert response.status_code == 201
    return response.json()["id"]


def test_planning_then_waits_for_approval(client):
    run_id = start(client)
    run = wait_for(client, run_id, {"awaiting_approval"})
    assert run["plan"] == ["1. Search", "2. Write"]
    assert run["stage"] == "researcher" and run["stage_index"] == 2 and run["stage_total"] == 7
    assert [step["role"] for step in run["steps"]] == ["PLANNER"]


def test_approve_runs_to_completion(client):
    run_id = start(client)
    wait_for(client, run_id, {"awaiting_approval"})
    client.post(f"/api/runs/{run_id}/approve")
    run = wait_for(client, run_id, {"completed"})
    assert run["report"] == "# Report"
    assert len(run["steps"]) == 7
    assert all("duration_s" in step for step in run["steps"])


def test_double_approve_starts_only_one_run(client, fake_agents):
    fake_agents.delay["researcher"] = 0.4
    run_id = start(client)
    wait_for(client, run_id, {"awaiting_approval"})
    first = client.post(f"/api/runs/{run_id}/approve").json()
    second = client.post(f"/api/runs/{run_id}/approve").json()
    assert first["status"] == "running" and second["status"] == "running"
    wait_for(client, run_id, {"completed"})
    assert fake_agents.calls["researcher"] == 1


def test_running_shows_the_current_stage(client, fake_agents):
    fake_agents.delay["fact_checker"] = 0.6
    run_id = start(client)
    wait_for(client, run_id, {"awaiting_approval"})
    client.post(f"/api/runs/{run_id}/approve")
    seen = None
    for _ in range(100):
        run = client.get(f"/api/runs/{run_id}").json()
        if run["stage"] == "fact_checker" and run["status"] == "running":
            seen = run
            break
        import time; time.sleep(0.02)
    assert seen and seen["stage_label"] == "Fact-checker" and seen["stage_index"] == 3
    wait_for(client, run_id, {"completed"})


def test_failure_records_the_stage_and_retry_continues_from_it(client, fake_agents):
    fake_agents.fail_once["fact_checker"] = "504 Deadline Exceeded"
    run_id = start(client)
    wait_for(client, run_id, {"awaiting_approval"})
    client.post(f"/api/runs/{run_id}/approve")
    failed = wait_for(client, run_id, {"failed"})
    assert failed["error_stage"] == "fact_checker"
    assert failed["error_stage_label"] == "Fact-checker"
    assert "too long" in failed["error"]
    assert len(failed["steps"]) == 2  # planner + researcher finished

    client.post(f"/api/runs/{run_id}/retry")
    done = wait_for(client, run_id, {"completed"})
    assert done["error"] is None
    assert fake_agents.calls["planner"] == 1      # earlier stages were NOT repeated
    assert fake_agents.calls["researcher"] == 1
    assert fake_agents.calls["fact_checker"] == 2


def test_failure_in_planner_can_be_retried(client, fake_agents):
    fake_agents.fail_once["planner"] = "429 Too Many Requests"
    run_id = start(client)
    failed = wait_for(client, run_id, {"failed"})
    assert failed["error_stage"] == "planner" and "rate limit" in failed["error"]
    client.post(f"/api/runs/{run_id}/retry")
    wait_for(client, run_id, {"awaiting_approval"})


def test_failure_in_researcher_retry_does_not_ask_for_approval_again(client, fake_agents):
    fake_agents.fail_once["researcher"] = "network down"
    run_id = start(client)
    wait_for(client, run_id, {"awaiting_approval"})
    client.post(f"/api/runs/{run_id}/approve")
    failed = wait_for(client, run_id, {"failed"})
    assert failed["error_stage"] == "researcher"
    client.post(f"/api/runs/{run_id}/retry")
    wait_for(client, run_id, {"completed"})


def test_server_restart_marks_unfinished_runs_interrupted_and_retry_works(client):
    stuck = run_store.create_run("user-a", "stuck question", "researcher", "Researcher", 7)
    run_store.update_run(stuck["id"], status="running")
    assert run_store.mark_interrupted_on_startup() == 1
    run = client.get(f"/api/runs/{stuck['id']}").json()
    assert run["status"] == "interrupted" and run["error_stage"] == "researcher"
    client.post(f"/api/runs/{stuck['id']}/retry")
    wait_for(client, stuck["id"], {"awaiting_approval", "completed"})


def test_runs_are_private_per_user(client):
    run_id = start(client)
    client.as_user("user-b")
    assert client.get(f"/api/runs/{run_id}").status_code == 404
    assert client.post(f"/api/runs/{run_id}/approve").status_code == 404
    assert client.get("/api/runs").json()["runs"] == []
    client.as_user("user-a")
    assert len(client.get("/api/runs").json()["runs"]) == 1


def test_bad_questions_are_rejected(client):
    assert client.post("/api/runs", json={"query": "  "}).status_code == 422
    assert client.post("/api/runs", json={"query": "x" * 2001}).status_code == 422
    assert client.post("/api/runs", json={}).status_code == 422


def test_failed_run_can_be_continued_after_a_real_server_restart(client, fake_agents):
    from app.core import runner
    fake_agents.fail_once["summarizer"] = "boom"
    run_id = start(client)
    wait_for(client, run_id, {"awaiting_approval"})
    client.post(f"/api/runs/{run_id}/approve")
    wait_for(client, run_id, {"failed"})

    runner._graph = None  # a new server process has no graph in memory, only the files on disk
    client.post(f"/api/runs/{run_id}/retry")
    wait_for(client, run_id, {"completed"})
    assert fake_agents.calls["planner"] == 1 and fake_agents.calls["fact_checker"] == 1
