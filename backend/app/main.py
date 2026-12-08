"""Issue room-scoped LiveKit tokens for local meetings."""

import os
import re
import secrets
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from livekit import api
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env", override=False)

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

    key = os.getenv("LIVEKIT_API_KEY", "devkey")
    secret = os.getenv("LIVEKIT_API_SECRET", "secret")
    server_url = os.getenv("LIVEKIT_URL", "ws://localhost:7880")
    if os.getenv("NETWORK_TEST") == "1":
        parsed_url = urlsplit(server_url)
        if (key == "devkey" or len(secret) < 32 or secret == "secret"
                or parsed_url.scheme != "wss" or not parsed_url.hostname
                or parsed_url.hostname in {"localhost", "127.0.0.1", "::1"}):
            raise HTTPException(status_code=503, detail="Network testing requires LiveKit credentials and a non-local wss URL")

    grants = api.VideoGrants(
        room_join=True,
        room=request.room,
        can_publish=True,
        can_subscribe=True,
        can_update_own_metadata=True,
    )
    token = (
        api.AccessToken(
            key,
            secret,
        )
        .with_identity(secrets.token_hex(16))
        .with_name(name)
        .with_attributes({"transcription_preference": "undecided"})
        .with_ttl(TOKEN_LIFETIME)
        .with_grants(grants)
        .to_jwt()
    )
    return TokenResponse(
        token=token,
        server_url=server_url,
    )


# A built frontend can be served from the same origin as the API for testing.
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"
if (FRONTEND_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/", include_in_schema=False)
def frontend() -> FileResponse:
    index = FRONTEND_DIST / "index.html"
    if not index.is_file():
        raise HTTPException(status_code=503, detail="Build the frontend first: npm run build --prefix frontend")
    return FileResponse(index)
