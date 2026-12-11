"""Issue LiveKit access tokens and provide the shared room start time."""

import logging
import os
import re
import secrets
import time
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlsplit

import jwt
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from livekit import api
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env", override=False)

ROOM_PATTERN = re.compile(r"^[a-f0-9]{32}$")
TOKEN_LIFETIME = timedelta(minutes=10)
logger = logging.getLogger(__name__)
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

    grants = api.VideoGrants(room_join=True, room=request.room, can_publish=True, can_subscribe=True)
    token = (
        api.AccessToken(key, secret)
        .with_identity(secrets.token_hex(16))
        .with_name(name)
        .with_ttl(TOKEN_LIFETIME)
        .with_grants(grants)
        .to_jwt()
    )
    return TokenResponse(token=token, server_url=server_url)


@app.get("/api/rooms/{room}/timing")
async def room_timing(room: str, response: Response, authorization: str = Header(default="")) -> dict[str, float]:
    """Return the room's LiveKit creation time only to a valid room participant."""
    if not ROOM_PATTERN.fullmatch(room):
        raise HTTPException(status_code=400, detail="Invalid room")
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing meeting token")

    key = os.getenv("LIVEKIT_API_KEY", "devkey")
    secret = os.getenv("LIVEKIT_API_SECRET", "secret")
    try:
        claims = api.TokenVerifier(key, secret).verify(authorization[7:])
        if not claims.identity or not claims.video or not claims.video.room_join or claims.video.room != room:
            raise ValueError("Token does not grant access to this room")
    except (jwt.PyJWTError, ValueError, TypeError):
        raise HTTPException(status_code=401, detail="Invalid meeting token")

    try:
        async with api.LiveKitAPI(url=os.getenv("LIVEKIT_URL", "ws://localhost:7880"),
                                  api_key=key, api_secret=secret) as client:
            result = await client.room.list_rooms(api.ListRoomsRequest(names=[room]))
    except Exception:
        logger.warning("Could not retrieve LiveKit room timing", exc_info=True)
        raise HTTPException(status_code=503, detail="Meeting time unavailable")

    matching = next((item for item in result.rooms if item.name == room), None)
    if matching is None:
        raise HTTPException(status_code=404, detail="Meeting not found")
    if not matching.creation_time:
        raise HTTPException(status_code=503, detail="Meeting time unavailable")
    response.headers["Cache-Control"] = "no-store"
    return {"started_at": float(matching.creation_time), "server_time": time.time()}


# Serve the built frontend from the same origin when available.
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"
if (FRONTEND_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/", include_in_schema=False)
def frontend() -> FileResponse:
    index = FRONTEND_DIST / "index.html"
    if not index.is_file():
        raise HTTPException(status_code=503, detail="Build the frontend first: npm run build --prefix frontend")
    return FileResponse(index)
