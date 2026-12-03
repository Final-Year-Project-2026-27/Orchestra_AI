"""Test setup: no real Gemini/Tavily/Firebase calls, everything runs in a temp folder."""
import os
import time

import chromadb
import pytest

os.environ.setdefault("GEMINI_API_KEY", "test-key")
os.environ.setdefault("TAVILY_API_KEY", "test-key")

# The retrieval module opens a vector DB when imported; use an in-memory one in tests.
chromadb.PersistentClient = lambda *args, **kwargs: chromadb.EphemeralClient()

from fastapi.testclient import TestClient  # noqa: E402

import app.agents.graph as graph_module  # noqa: E402
from app.core import run_store, runner  # noqa: E402
from app.core.firebase_auth import require_firebase_user  # noqa: E402
from app.main import app  # noqa: E402


class FakeAgents:
    """Stand-ins for the 7 LLM agents. Counts calls; can be told to fail or be slow."""

    def __init__(self):
        self.calls = {}
        self.fail_once = {}   # node name -> error message to raise on the first call
        self.delay = {}       # node name -> seconds to sleep

    def make(self, name, update):
        def node(state):
            self.calls[name] = self.calls.get(name, 0) + 1
            time.sleep(self.delay.get(name, 0))
            message = self.fail_once.pop(name, None)
            if message:
                raise RuntimeError(message)
            return {**state, **(update(state) if callable(update) else update)}
        return node


@pytest.fixture
def fake_agents(monkeypatch):
    fake = FakeAgents()
    monkeypatch.setattr(graph_module, "planner_node", fake.make("planner", {"plan": ["1. Search", "2. Write"]}))
    monkeypatch.setattr(graph_module, "researcher_node", fake.make("researcher", {"research_notes": ["note"]}))
    monkeypatch.setattr(graph_module, "fact_checker_node", fake.make("fact_checker", {"verified_facts": ["fact"]}))
    monkeypatch.setattr(graph_module, "contradiction_node", fake.make("contradiction_checker", {"contradictions": []}))
    monkeypatch.setattr(graph_module, "summarizer_node", fake.make("summarizer", {"summary": "summary"}))
    monkeypatch.setattr(graph_module, "writer_node", fake.make("writer", {"final_report": "# Report"}))
    monkeypatch.setattr(
        graph_module, "groundedness_node",
        fake.make("groundedness_checker", {"flagged_report": "# Report", "has_unverified_claims": False}),
    )
    return fake


@pytest.fixture
def client(tmp_path, monkeypatch, fake_agents):
    monkeypatch.setattr(run_store, "DB_PATH", tmp_path / "runs.db")
    monkeypatch.setattr(runner, "CHECKPOINT_PATH", tmp_path / "checkpoints.db")
    monkeypatch.setattr(runner, "_graph", None)
    state = {"uid": "user-a"}
    app.dependency_overrides[require_firebase_user] = lambda: {"uid": state["uid"]}
    with TestClient(app) as test_client:
        test_client.as_user = lambda uid: state.update(uid=uid)
        yield test_client
    app.dependency_overrides.clear()


def wait_for(client, run_id, statuses, timeout=15):
    deadline = time.time() + timeout
    while time.time() < deadline:
        run = client.get(f"/api/runs/{run_id}").json()
        if run["status"] in statuses:
            return run
        time.sleep(0.05)
    raise AssertionError(f"Run never reached {statuses}; last state: {run}")
