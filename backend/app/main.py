import app.core.llm_defaults  # noqa: F401
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.documents import router as documents_router
from app.api.orchestrate import router as orchestrate_router
from app.api.runs import router as runs_router
from app.api.exports import router as exports_router
from app.core import run_store


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Runs that were in progress when the server stopped can't continue (in-memory checkpoint)
    try:
        await asyncio.to_thread(run_store.mark_interrupted)
    except Exception as e:
        print(f"[WARN] could not mark interrupted runs: {e}", flush=True)
    yield


app = FastAPI(title="ResearchCrew API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(orchestrate_router)
app.include_router(documents_router)
app.include_router(runs_router)
app.include_router(exports_router)


@app.get("/health")
def health_check():
    return {"status": "ok"}