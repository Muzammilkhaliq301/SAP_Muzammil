from supabase import Client, create_client

from .config import get_settings

_clients: dict[str, Client] = {}


class BackendConfigurationError(RuntimeError):
    """Raised when the backend is missing required Supabase configuration."""


def _client_for(key_name: str, value: str) -> Client:
    cached = _clients.get(key_name)
    if cached is not None:
        return cached

    settings = get_settings()
    if not settings.supabase_configured:
        raise BackendConfigurationError(
            "Supabase is not configured. Copy backend/.env.example to backend/.env "
            "and add your Supabase URL and anon key."
        )

    client = create_client(settings.supabase_url, value)
    _clients[key_name] = client
    return client


def get_auth_client() -> Client:
    """Anon-key client. Safe for verifying user JWTs and public auth calls."""
    return _client_for("anon", get_settings().supabase_anon_key)


def get_data_client() -> Client:
    """Privileged client for server-side database operations."""
    settings = get_settings()
    if settings.service_role_configured:
        return _client_for("service_role", settings.supabase_service_role_key)
    return get_auth_client()


def reset_clients() -> None:
    """Clear cached clients. Useful in tests."""
    _clients.clear()
