from supabase import create_client, Client
from app.core.config import settings

_client: Client | None = None


def get_db() -> Client:
    """One shared Supabase client for the whole backend (service_role key)."""
    global _client
    if _client is None:
        _client = create_client(settings.supabase_url, settings.supabase_service_role_key)
    return _client