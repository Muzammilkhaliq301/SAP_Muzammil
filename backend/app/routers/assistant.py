"""AI assistant endpoints: status, grounded chat (SSE + JSON), websocket, lead capture."""

from __future__ import annotations

import asyncio
import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, WebSocket, WebSocketDisconnect, status
from fastapi.responses import StreamingResponse

from ..ai.base import AIError, AIRateLimited
from ..ai.resilience import get_rate_limiter
from ..ai.service import get_service
from ..config import get_settings
from ..deps import get_optional_user
from ..schemas import CurrentUser
from ..schemas_assistant import (
    AssistantStatus,
    ChatRequest,
    ChatResponse,
    ChatTurn,
    FeedbackRequest,
    LeadRequest,
    LeadResponse,
    PageContext,
)
from ..services import assistant_store
from ..services.assistant_sessions import (
    SessionMessage,
    broadcast,
    get_session,
    new_message_id,
    trim_messages,
)

router = APIRouter(prefix="/assistant", tags=["assistant"])

SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


def _client_key(request: Request) -> str:
    # Do not trust a caller-supplied X-Forwarded-For header for rate limits.
    # Deployments behind a trusted reverse proxy should configure Uvicorn's
    # proxy-header trust so request.client.host is set by that proxy.
    return request.client.host if request.client else "unknown"


def _sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.get("/status", response_model=AssistantStatus)
def assistant_status() -> AssistantStatus:
    return get_service().status()


@router.post("/chat", response_model=None)
async def assistant_chat(
    body: ChatRequest,
    request: Request,
    stream: Annotated[bool, Query(description="Use Server-Sent Events (default) or JSON.")] = True,
    user: CurrentUser | None = Depends(get_optional_user),
):
    service = get_service()
    client = _client_key(request)

    if not stream:
        try:
            return await service.collect_chat(body, client)
        except AIError as exc:
            headers = {}
            if isinstance(exc, AIRateLimited):
                headers["Retry-After"] = str(getattr(exc, "retry_after", 60))
            raise HTTPException(
                status_code=exc.status_code, detail=exc.message, headers=headers
            ) from exc

    # Run the limit checks before the stream opens so clients get a real 429.
    try:
        service.preflight(body, client)
    except AIRateLimited as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
            headers={"Retry-After": str(getattr(exc, "retry_after", 60))},
        ) from exc
    except AIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    async def events():
        async for item in service.stream_chat(body, client, preflight=False):
            yield _sse(item["event"], item["data"])

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )


@router.post("/lead", response_model=LeadResponse)
def assistant_lead(
    body: LeadRequest,
    request: Request,
    user: CurrentUser | None = Depends(get_optional_user),
) -> LeadResponse:
    settings = get_settings()
    allowed, retry_after = get_rate_limiter(settings).check(
        f"lead:{_client_key(request)}"
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Please wait a moment before submitting another request.",
            headers={"Retry-After": str(int(retry_after))},
        )

    lead_id, persisted = assistant_store.create_lead(
        body, user_id=user.id if user else None
    )
    message = "Thank you. Your request has been received."
    if not persisted:
        message = (
            "We couldn't store your request because the lead database is unavailable. "
            "Please contact SAP directly instead."
        )
    return LeadResponse(ok=persisted, id=lead_id, persisted=persisted, message=message)


@router.post("/feedback", status_code=status.HTTP_202_ACCEPTED)
def assistant_feedback(body: FeedbackRequest) -> dict[str, bool]:
    assistant_store.save_feedback(body.model_dump(by_alias=False))
    return {"ok": True}


def _origin_allowed(origin: str | None) -> bool:
    if not origin:
        return True
    allowed = set(get_settings().cors_origin_list)
    if origin in allowed:
        return True
    return origin.startswith("http://localhost") or origin.startswith("http://127.0.0.1") or origin.startswith(
        "http://testserver"
    )


def _safe_session_id(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    text = value.strip()
    if not text or len(text) > 80:
        return None
    if not all(char.isalnum() or char in "-_" for char in text):
        return None
    return text


def _client_history(value: object, limit: int) -> list[ChatTurn]:
    if not isinstance(value, list):
        return []
    turns: list[ChatTurn] = []
    for item in value[-limit:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        content = item.get("content")
        if role not in {"user", "assistant"} or not isinstance(content, str):
            continue
        content = content.strip()[:2000]
        if content:
            turns.append(ChatTurn(role=role, content=content))
    return turns


async def _generate(session_id: str, request: ChatRequest, client_key: str, assistant_id: str) -> None:
    session, _restored = get_session(session_id)
    assistant = next((item for item in session.messages if item.id == assistant_id), None)
    if assistant is None:
        return
    try:
        async for item in get_service().stream_chat(request, client_key):
            event = item["event"]
            data = item["data"]
            if event == "meta":
                session.conversation_id = str(data.get("conversationId") or "") or session.conversation_id
                await broadcast(
                    session,
                    {
                        "type": "meta",
                        "conversationId": session.conversation_id,
                        "provider": data.get("provider"),
                        "model": data.get("model"),
                        "mode": data.get("mode"),
                    },
                )
            elif event == "token":
                text = str(data.get("text") or "")
                assistant.content += text
                await broadcast(session, {"type": "token", "id": assistant.id, "text": text})
            elif event == "citation":
                assistant.citations.append(data)
                await broadcast(session, {"type": "citation", "id": assistant.id, "citation": data})
            elif event == "action":
                assistant.actions.append(data)
                await broadcast(session, {"type": "action", "id": assistant.id, "action": data})
            elif event == "error":
                assistant.failed = True
                assistant.streaming = False
                message = str(data.get("message") or "The assistant is unavailable right now.")
                if assistant.content:
                    assistant.content = f"{assistant.content}\n\n{message}"
                else:
                    assistant.content = message
                await broadcast(session, {"type": "error", "id": assistant.id, "message": message})
            elif event == "done":
                assistant.streaming = False
                session.conversation_id = str(data.get("conversationId") or "") or session.conversation_id
        if assistant.streaming:
            assistant.streaming = False
        await broadcast(session, {"type": "done", "id": assistant.id, "message": assistant.public()})
    except asyncio.CancelledError:
        assistant.streaming = False
        if assistant.content:
            assistant.content = f"{assistant.content}\n\n(Response stopped.)"
        else:
            assistant.content = "(Response stopped.)"
        await broadcast(session, {"type": "done", "id": assistant.id, "message": assistant.public()})
        raise
    except Exception:
        assistant.streaming = False
        assistant.failed = True
        if not assistant.content:
            assistant.content = "The assistant hit an unexpected error. Please try again."
        await broadcast(session, {"type": "done", "id": assistant.id, "message": assistant.public()})
    finally:
        if session.task and session.task is asyncio.current_task():
            session.task = None


@router.websocket("/ws")
async def assistant_ws(websocket: WebSocket) -> None:
    origin = websocket.headers.get("origin")
    if not _origin_allowed(origin):
        await websocket.close(code=1008)
        return
    await websocket.accept()
    session_id: str | None = None
    try:
        while True:
            raw = await websocket.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_json({"type": "error", "message": "Invalid message."})
                continue
            if not isinstance(data, dict):
                continue
            kind = data.get("type")
            if kind == "hello":
                session_id = _safe_session_id(data.get("sessionId"))
                if not session_id:
                    await websocket.send_json({"type": "error", "message": "A session id is required."})
                    continue
                session, restored = get_session(session_id)
                session.sockets.add(websocket)
                await websocket.send_json(session.snapshot(restored))
                continue
            if not session_id:
                await websocket.send_json({"type": "error", "message": "Say hello before chatting."})
                continue
            session, _restored = get_session(session_id)
            if kind == "state":
                session.open = bool(data.get("open"))
                continue
            if kind == "reset":
                if session.task and not session.task.done():
                    session.task.cancel()
                    session.task = None
                session.messages.clear()
                session.conversation_id = None
                await broadcast(session, session.snapshot(True))
                continue
            if kind == "stop":
                if session.task and not session.task.done():
                    session.task.cancel()
                continue
            if kind != "chat":
                continue
            if session.task and not session.task.done():
                await websocket.send_json(
                    {"type": "error", "message": "Please wait for the current answer to finish."}
                )
                continue
            text = data.get("message")
            if not isinstance(text, str) or not text.strip():
                await websocket.send_json({"type": "error", "message": "Please type a question."})
                continue
            page = data.get("page") if isinstance(data.get("page"), dict) else {}
            path = page.get("path") if isinstance(page.get("path"), str) else "/"
            title = page.get("title") if isinstance(page.get("title"), str) else None
            locale = data.get("locale") if isinstance(data.get("locale"), str) else "en"
            limit = get_settings().assistant_max_history_turns
            history = [
                ChatTurn(role=turn["role"], content=turn["content"])
                for turn in session.history(limit)
            ]
            if not history:
                history = _client_history(data.get("history"), limit)
            try:
                request = ChatRequest(
                    message=text.strip()[:1000],
                    conversation_id=session.conversation_id,
                    session_id=session.session_id,
                    page=PageContext(path=path[:300] or "/", title=(title or None) and title[:300]),
                    history=history[-16:],
                    locale=locale[:20] or "en",
                )
            except Exception:
                await websocket.send_json({"type": "error", "message": "Please type a question."})
                continue
            user_message = SessionMessage(id=new_message_id("u"), role="user", content=request.message)
            assistant_message = SessionMessage(
                id=new_message_id("a"), role="assistant", content="", streaming=True
            )
            session.messages.extend([user_message, assistant_message])
            trim_messages(session)
            await broadcast(session, {"type": "user", "message": user_message.public()})
            await broadcast(session, {"type": "assistant-start", "message": assistant_message.public()})
            client_key = websocket.client.host if websocket.client else "unknown"
            session.task = asyncio.create_task(
                _generate(session.session_id, request, client_key, assistant_message.id)
            )
    except WebSocketDisconnect:
        pass
    finally:
        if session_id:
            current, _restored = get_session(session_id)
            current.sockets.discard(websocket)
