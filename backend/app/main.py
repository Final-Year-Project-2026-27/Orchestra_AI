import app.core.llm_defaults  # noqa: F401
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.documents import router as documents_router
from app.api.runs import router as runs_router
from app.core import run_store


@asynccontextmanager
async def lifespan(_app: FastAPI):
    run_store.init_db()
    interrupted = run_store.mark_interrupted_on_startup()
    if interrupted:
        print(f"[STARTUP] Marked {interrupted} unfinished run(s) as interrupted.", flush=True)
    yield


app = FastAPI(title="Orchestra AI API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(runs_router)
app.include_router(documents_router)


@app.get("/health")
def health_check():
    return {"status": "ok"}
