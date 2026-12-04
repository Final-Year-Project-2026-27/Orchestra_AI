from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/app/core/config.py -> parents[2] is the "backend" folder, so the .env
# is found no matter which folder you start the server from.
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    supabase_url: str
    gemini_api_key: str
    tavily_api_key: str
    gemini_model: str = "gemini-3.5-flash-lite"
    firebase_project_id: str | None = None
    firebase_service_account_path: str | None = None
    firebase_service_account_json: str | None = None

    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")


    supabase_service_role_key: str
settings = Settings()