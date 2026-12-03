"""Server-side storage for research runs (SQLite, standard library only).

Every run belongs to one Firebase user (uid). The browser never owns the run:
it only asks the server "what is the state of run X?", so switching pages,
refreshing, or closing the tab cannot lose or stop a run.
"""
import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone

from app.core.config import BACKEND_DIR

DB_PATH = BACKEND_DIR / "data" / "runs.db"

ACTIVE_STATUSES = ("planning", "running")
JSON_FIELDS = ("plan", "steps")
SUMMARY_COLUMNS = (
    "id, query, status, stage, stage_label, stage_index, stage_total, "
    "error, error_stage, error_stage_label, created_at, updated_at"
)

_SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    query TEXT NOT NULL,
    status TEXT NOT NULL,
    stage TEXT,
    stage_label TEXT,
    stage_index INTEGER NOT NULL DEFAULT 0,
    stage_total INTEGER NOT NULL DEFAULT 7,
    plan TEXT NOT NULL DEFAULT '[]',
    steps TEXT NOT NULL DEFAULT '[]',
    report TEXT NOT NULL DEFAULT '',
    error TEXT,
    error_stage TEXT,
    error_stage_label TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_runs_uid_created ON runs (uid, created_at DESC);
"""

_write_lock = threading.Lock()


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


@contextmanager
def _db():
    """Opens a short-lived connection, commits on success, always closes it."""
    conn = _connect()
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def init_db() -> None:
    with _write_lock, _db() as conn:
        conn.executescript(_SCHEMA)


def _to_dict(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    data = dict(row)
    for field in JSON_FIELDS:
        if field in data:
            data[field] = json.loads(data[field] or "[]")
    return data


def create_run(uid: str, query: str, stage: str, stage_label: str, stage_total: int) -> dict:
    run_id = str(uuid.uuid4())
    now = now_iso()
    with _write_lock, _db() as conn:
        conn.execute(
            "INSERT INTO runs (id, uid, query, status, stage, stage_label, stage_index, "
            "stage_total, created_at, updated_at) VALUES (?, ?, ?, 'planning', ?, ?, 1, ?, ?, ?)",
            (run_id, uid, query, stage, stage_label, stage_total, now, now),
        )
    return get_run(run_id)


def get_run(run_id: str, uid: str | None = None) -> dict | None:
    with _db() as conn:
        if uid is None:
            row = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
        else:
            row = conn.execute(
                "SELECT * FROM runs WHERE id = ? AND uid = ?", (run_id, uid)
            ).fetchone()
    return _to_dict(row)


def list_runs(uid: str, limit: int = 20) -> list[dict]:
    with _db() as conn:
        rows = conn.execute(
            f"SELECT {SUMMARY_COLUMNS} FROM runs WHERE uid = ? ORDER BY created_at DESC LIMIT ?",
            (uid, limit),
        ).fetchall()
    return [_to_dict(row) for row in rows]


def update_run(run_id: str, **fields) -> None:
    if not fields:
        return
    for field in JSON_FIELDS:
        if field in fields:
            fields[field] = json.dumps(fields[field])
    fields["updated_at"] = now_iso()
    assignments = ", ".join(f"{name} = ?" for name in fields)
    with _write_lock, _db() as conn:
        conn.execute(f"UPDATE runs SET {assignments} WHERE id = ?", (*fields.values(), run_id))


def append_step(run_id: str, step: dict, **extra_fields) -> None:
    """Adds one finished stage to the run's trace (and optionally updates other fields)."""
    with _write_lock, _db() as conn:
        row = conn.execute("SELECT steps FROM runs WHERE id = ?", (run_id,)).fetchone()
        steps = json.loads(row["steps"] or "[]") if row else []
        steps.append(step)
        extra_fields["steps"] = json.dumps(steps)
        for field in JSON_FIELDS:
            if field in extra_fields and not isinstance(extra_fields[field], str):
                extra_fields[field] = json.dumps(extra_fields[field])
        extra_fields["updated_at"] = now_iso()
        assignments = ", ".join(f"{name} = ?" for name in extra_fields)
        conn.execute(
            f"UPDATE runs SET {assignments} WHERE id = ?", (*extra_fields.values(), run_id)
        )


def claim_for_approval(run_id: str, uid: str, stage: str, stage_label: str, stage_index: int) -> bool:
    """Atomically moves awaiting_approval -> running. Returns False if it was not waiting
    (already running, finished, or someone clicked Approve twice)."""
    with _write_lock, _db() as conn:
        cursor = conn.execute(
            "UPDATE runs SET status = 'running', stage = ?, stage_label = ?, stage_index = ?, "
            "error = NULL, error_stage = NULL, error_stage_label = NULL, updated_at = ? "
            "WHERE id = ? AND uid = ? AND status = 'awaiting_approval'",
            (stage, stage_label, stage_index, now_iso(), run_id, uid),
        )
        return cursor.rowcount == 1


def claim_for_retry(
    run_id: str, uid: str, status: str, stage: str, stage_label: str, stage_index: int
) -> bool:
    with _write_lock, _db() as conn:
        cursor = conn.execute(
            "UPDATE runs SET status = ?, stage = ?, stage_label = ?, stage_index = ?, "
            "error = NULL, error_stage = NULL, error_stage_label = NULL, updated_at = ? "
            "WHERE id = ? AND uid = ? AND status IN ('failed', 'interrupted')",
            (status, stage, stage_label, stage_index, now_iso(), run_id, uid),
        )
        return cursor.rowcount == 1


def mark_interrupted_on_startup() -> int:
    """Runs that were mid-flight when the server stopped cannot still be running.
    Mark them so the UI shows the truth (and offers Retry) instead of spinning forever."""
    message = "The server restarted while this run was in progress."
    with _write_lock, _db() as conn:
        cursor = conn.execute(
            "UPDATE runs SET status = 'interrupted', error = ?, error_stage = stage, "
            "error_stage_label = stage_label, updated_at = ? "
            "WHERE status IN ('planning', 'running')",
            (message, now_iso()),
        )
        return cursor.rowcount
