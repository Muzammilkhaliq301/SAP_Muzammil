from typing import Any

from fastapi import APIRouter, Depends

from ..deps import get_current_user
from ..errors import ServiceError
from ..schemas import (
    ApiMessage,
    AuthSessionOut,
    CurrentUser,
    PasswordRecoveryRequest,
    SignInRequest,
    SignUpOut,
    SignUpRequest,
)
from ..services.profiles import ensure_profile
from ..supabase_client import BackendConfigurationError, get_auth_client

router = APIRouter(prefix="/auth", tags=["auth"])


def _dump(value: Any) -> dict:
    if value is None:
        return {}
    if hasattr(value, "model_dump"):
        return value.model_dump(mode="json")
    return dict(value)


@router.post("/signup", response_model=SignUpOut)
def signup(payload: SignUpRequest) -> SignUpOut:
    try:
        response = get_auth_client().auth.sign_up(
            {
                "email": payload.email,
                "password": payload.password,
                "options": {"data": payload.metadata},
            }
        )
    except BackendConfigurationError as exc:
        raise ServiceError(str(exc), status_code=503) from exc
    except Exception as exc:
        raise ServiceError(f"Sign-up failed: {exc}", status_code=400) from exc

    return SignUpOut(
        user=_dump(response.user) or None,
        needs_confirmation=response.session is None,
    )


@router.post("/signin", response_model=AuthSessionOut)
def signin(payload: SignInRequest) -> AuthSessionOut:
    try:
        response = get_auth_client().auth.sign_in_with_password(
            {"email": payload.email, "password": payload.password}
        )
    except BackendConfigurationError as exc:
        raise ServiceError(str(exc), status_code=503) from exc
    except Exception as exc:
        raise ServiceError(f"Sign-in failed: {exc}", status_code=401) from exc

    session = response.session
    if session is None:
        raise ServiceError("Supabase did not return a session.", status_code=401)

    return AuthSessionOut(
        access_token=session.access_token,
        refresh_token=session.refresh_token,
        expires_at=session.expires_at,
        token_type=session.token_type,
        user=_dump(session.user),
    )


@router.post("/recover", response_model=ApiMessage)
def recover(payload: PasswordRecoveryRequest) -> ApiMessage:
    try:
        get_auth_client().auth.reset(payload.email)
    except BackendConfigurationError as exc:
        raise ServiceError(str(exc), status_code=503) from exc
    except Exception as exc:
        raise ServiceError(f"Password recovery failed: {exc}", status_code=400) from exc

    return ApiMessage(message="If the account exists, a password reset e-mail has been sent.")


@router.get("/me")
def me(user: CurrentUser = Depends(get_current_user)) -> dict:
    return {
        "user": user.model_dump(),
        "profile": ensure_profile(user),
    }
