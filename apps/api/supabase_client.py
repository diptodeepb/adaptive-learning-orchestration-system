import os
import threading
from pathlib import Path
from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv(Path(__file__).parent / ".env")

_client: Client | None = None
_client_lock = threading.Lock()


def _get_credentials() -> tuple[str | None, str | None]:
    url = os.getenv("SUPABASE_URL", "").strip()
    key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_KEY") or "").strip()
    is_https = url.startswith("https://")
    is_local_http = url.startswith(("http://localhost", "http://127.0.0.1"))
    if not (is_https or is_local_http):
        return None, None
    if not key or key.startswith("your_"):
        return None, None
    return url, key


def is_supabase_configured() -> bool:
    url, key = _get_credentials()
    return bool(url and key)


def get_supabase_client() -> Client | None:
    """Return a lazily initialized Supabase client, or None if unconfigured."""
    global _client

    if _client is not None:
        return _client

    url, key = _get_credentials()
    if not url or not key:
        print("WARNING: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not configured.")
        return None

    with _client_lock:
        if _client is None:
            try:
                _client = create_client(url, key)
            except Exception as e:
                print(f"WARNING: Failed to initialize Supabase client: {e}")
                return None
        return _client
