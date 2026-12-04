"""In-memory assistant sessions for the website websocket.

A browser refresh drops the page, but the session stays here. The next
socket with the same id receives the open panel, the transcript, and any
answer that was still being generated.
"""

from __future__ import annotations

import asyncio
import uuid
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket

_MAX_SESSIONS = 500
_MAX_MESSAGES = 40


@dataclass
class SessionMessage:
    id: str
    role: str
    content: str = ""
    citations: list[dict[str, Any]] = field(default_factory=list)
    actions: list[dict[str, Any]] = field(default_factory=list)
    streaming: bool = False
    failed: bool = False

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "role": self.role,
            "content": self.content,
            "citations": self.citations,
            "actions": self.actions,
            "streaming": self.streaming,
            "failed": self.failed,
        }


@dataclass
class AssistantSession:
    session_id: str
    conversation_id: str | None = None
    open: bool = False
    messages: list[SessionMessage] = field(default_factory=list)
    sockets: set[WebSocket] = field(default_factory=set)
    task: asyncio.Task | None = None
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def snapshot(self, restored: bool) -> dict[str, Any]:
        return {
            "type": "snapshot",
            "restored": restored,
            "open": self.open,
            "conversationId": self.conversation_id,
            "messages": [item.public() for item in self.messages],
        }

    def history(self, limit: int) -> list[dict[str, str]]:
        turns = [
            {"role": item.role, "content": item.content.strip()[:2000]}
            for item in self.messages
            if item.content.strip() and not item.streaming and item.role in {"user", "assistant"}
        ]
        return turns[-limit:]


_sessions: dict[str, AssistantSession] = {}
_order: list[str] = []


def clear_sessions() -> None:
    for session in _sessions.values():
        if session.task and not session.task.done():
            session.task.cancel()
    _sessions.clear()
    _order.clear()


def get_session(session_id: str) -> tuple[AssistantSession, bool]:
    existing = _sessions.get(session_id)
    if existing is not None:
        return existing, True
    session = AssistantSession(session_id=session_id)
    _sessions[session_id] = session
    _order.append(session_id)
    while len(_order) > _MAX_SESSIONS:
        oldest = _order.pop(0)
        dropped = _sessions.pop(oldest, None)
        if dropped and dropped.task and not dropped.task.done():
            dropped.task.cancel()
    return session, False


def new_message_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def trim_messages(session: AssistantSession) -> None:
    if len(session.messages) > _MAX_MESSAGES:
        session.messages = session.messages[-_MAX_MESSAGES:]


async def broadcast(session: AssistantSession, payload: dict[str, Any]) -> None:
    dead: list[WebSocket] = []
    for socket in list(session.sockets):
        try:
            await socket.send_json(payload)
        except Exception:
            dead.append(socket)
    for socket in dead:
        session.sockets.discard(socket)
