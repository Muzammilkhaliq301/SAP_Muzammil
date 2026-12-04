"""Provider selection. This is the only place that knows provider names."""

from __future__ import annotations

from ..config import Settings
from .base import AIProvider, UnavailableProvider
from .providers.gemini import GeminiProvider
from .providers.local import LocalProvider
from .providers.mock import MockProvider
from .providers.openai import OpenAIProvider

_cache: dict[tuple[str, str, bool, bool, bool], AIProvider] = {}

GEMINI_MODEL = "gemini-2.5-flash"
OPENAI_MODEL = "gpt-4o-mini"


def resolve_llm(settings: Settings) -> tuple[str, str] | None:
    """Pick a provider that actually has a key.

    AI_PROVIDER=openai with an empty OPENAI_API_KEY used to skip the LLM and
    copy a page description. If the other provider is configured, use that
    and a model name that provider accepts.
    """
    requested = (settings.ai_provider or "gemini").strip().lower()
    order = ["openai", "gemini"] if requested == "openai" else ["gemini", "openai"]
    for name in order:
        if name == "openai" and settings.openai_api_key:
            return name, _model_for(name, settings.ai_model)
        if name == "gemini" and settings.gemini_api_key:
            return name, _model_for(name, settings.ai_model)
    return None


def _model_for(provider: str, model: str) -> str:
    model = (model or "").strip()
    if provider == "gemini" and (not model or model.startswith("gpt")):
        return GEMINI_MODEL
    if provider == "openai" and (not model or model.startswith("gemini")):
        return OPENAI_MODEL
    return model


def get_provider(settings: Settings | None = None) -> AIProvider:
    from ..config import get_settings

    settings = settings or get_settings()
    requested = (settings.ai_provider or "gemini").strip().lower()
    cache_key = (
        requested,
        settings.ai_model,
        bool(settings.gemini_api_key),
        bool(settings.openai_api_key),
        bool(settings.assistant_allow_local_fallback),
    )
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    provider: AIProvider
    if requested == "local":
        provider = LocalProvider()
    elif requested == "mock":
        provider = MockProvider()
    else:
        choice = resolve_llm(settings)
        if choice is None:
            missing = "OPENAI_API_KEY" if requested == "openai" else "GEMINI_API_KEY"
            provider = _fallback_or_unavailable(
                settings, requested, settings.ai_model, f"{missing} is not set."
            )
        else:
            name, model = choice
            tuned = settings.model_copy(update={"ai_provider": name, "ai_model": model})
            try:
                provider = OpenAIProvider(tuned) if name == "openai" else GeminiProvider(tuned)
            except Exception as exc:  # noqa: BLE001 - missing SDK is a config issue
                provider = _fallback_or_unavailable(tuned, name, model, str(exc))

    _cache[cache_key] = provider
    return provider


def _fallback_or_unavailable(
    settings: Settings, name: str, model: str, reason: str
) -> AIProvider:
    if settings.assistant_allow_local_fallback and settings.environment != "production":
        return LocalProvider()
    return UnavailableProvider(name=name, model=model, reason=reason)


def clear_provider_cache() -> None:
    """Test helper."""
    _cache.clear()


__all__ = ["get_provider", "clear_provider_cache"]
