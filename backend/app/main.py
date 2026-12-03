"""Issue room-scoped LiveKit tokens for local meetings."""

import os
import re
import secrets
from datetime import timedelta

from fastapi import FastAPI, HTTPException
from livekit import api
from pydantic import BaseModel, Field

ROOM_PATTERN = re.compile(r"^[a-f0-9]{32}$")
TOKEN_LIFETIME = timedelta(minutes=10)

app = FastAPI(title="Meeting token service")


class JoinRequest(BaseModel):
    room: str
    name: str = Field(min_length=1, max_length=60)


class TokenResponse(BaseModel):
    token: str
    server_url: str


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/token", response_model=TokenResponse)
def create_token(request: JoinRequest) -> TokenResponse:
    name = request.name.strip()
    if not ROOM_PATTERN.fullmatch(request.room) or not name:
        raise HTTPException(status_code=400, detail="Invalid room or name")

    grants = api.VideoGrants(
        room_join=True,
        room=request.room,
        can_publish=True,
        can_subscribe=True,
    )
    token = (
        api.AccessToken(
            os.getenv("LIVEKIT_API_KEY", "devkey"),
            os.getenv("LIVEKIT_API_SECRET", "secret"),
        )
        .with_identity(secrets.token_hex(16))
        .with_name(name)
        .with_ttl(TOKEN_LIFETIME)
        .with_grants(grants)
        .to_jwt()
    )
    return TokenResponse(
        token=token,
        server_url=os.getenv("LIVEKIT_URL", "ws://localhost:7880"),
    )
