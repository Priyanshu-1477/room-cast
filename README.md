# Room Cast

An invite-link video meeting app built with React, TypeScript, FastAPI, and LiveKit. Participants enter a name and join a room to share audio and video, mute their microphone, turn their camera on or off, exchange chat messages, and leave.

The meeting view adapts to the number of participants and displays the shared meeting duration.

## Architecture

Room Cast has three main parts: a React frontend in each participant's browser, a FastAPI backend that issues access tokens, and a LiveKit server that connects the meeting. The backend keeps the LiveKit API secret; browsers receive only their own signed tokens.

```mermaid
flowchart TB
    subgraph browsers["Participant browsers"]
        direction LR
        Host["Host<br/>React + TypeScript"]
        Guest["Guest<br/>React + TypeScript"]
        Host -. "Invite link with room ID" .-> Guest
    end

    subgraph services["Meeting services"]
        direction LR
        API["FastAPI backend<br/>Validate room and name · Sign tokens<br/>Look up room start time"]
        LK["LiveKit server<br/>Authenticate · Signal<br/>Route audio, video and chat"]
    end

    Host <-->|"Token and timing requests"| API
    Guest <-->|"Token and timing requests"| API
    API <-->|"Room timing lookup"| LK
    Host <-->|"Signaling + media + chat"| LK
    Guest <-->|"Signaling + media + chat"| LK

    classDef browser fill:#eaf2ff,stroke:#3b66b0,color:#12274d
    classDef backend fill:#e9f8ee,stroke:#398452,color:#173e27
    classDef livekit fill:#fff2e1,stroke:#b87424,color:#4c2c0d
    class Host,Guest browser
    class API backend
    class LK livekit
```

- **Frontend:** creates invite links, requests tokens, displays participant tiles, and provides meeting controls.
- **FastAPI:** validates the name and room ID, signs short-lived tokens, and retrieves the room start time for the meeting timer.
- **LiveKit:** authenticates participants, handles signaling, and distributes audio, video and in-meeting chat. It also handles reconnection attempts through its client SDK.
- **Delivery:** in local development, Vite serves the frontend and proxies API requests to FastAPI, while Docker Compose runs LiveKit. For remote access, FastAPI can serve the built frontend through an HTTPS tunnel while browsers connect separately to LiveKit Cloud for the meeting.

## Workflow and data flow

```mermaid
sequenceDiagram
    actor Host
    participant Browser as Participant browser
    participant API as FastAPI
    participant LiveKit
    Host->>Browser: Create meeting
    Note over Browser: Generate a random room ID
    Browser-->>Host: Show invite link containing room ID
    Note over Host,Browser: Host shares the link with guests
    Host->>Browser: Enter name and join
    Browser->>API: POST /api/token (room ID, name)
    Note over API: Validate input and sign room-scoped token
    API-->>Browser: Token and LiveKit server URL
    Browser->>LiveKit: Connect using token
    Note over Browser,LiveKit: LiveKit signaling and WebRTC audio/video
    Browser->>API: Request meeting start time using room token
    API->>LiveKit: Look up room creation time
    API-->>Browser: Room start time and current server time
```

Each guest follows the same join sequence using the shared room ID and their own name. FastAPI generates a unique identity and a ten-minute token for each request. After connecting, participants can mute, toggle their camera, exchange messages, or leave. Chat messages are held in each participant’s browser during the call; they are not saved or delivered to participants who join later. If a connection is interrupted, LiveKit attempts to reconnect; if recovery fails, the participant can join again.

The token's expiration limits its validity for joining; it does not automatically end an active call. There is no separate application WebSocket. Anyone with an invite can request access, and names are self-declared.

## Getting started

### Prerequisites

- Python 3.10 or newer
- Node.js 22.22 or newer and npm
- Docker with Compose
- A browser with camera and microphone access

### Local development

Run these commands from the project root in separate terminals.

**LiveKit server**

```sh
docker compose up
```

**FastAPI backend**

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m uvicorn app.main:app --app-dir backend --reload --port 8000
```

**React frontend**

```sh
cd frontend
npm install
npm run dev
```

Open the URL printed by Vite, normally <http://localhost:5173>. Create a meeting, share the invite link, and join with a name. The default LiveKit configuration uses loopback addresses and is intended for browser sessions on the same computer. If a project-root `.env` contains cloud settings, replace them with the local values from the configuration table before starting the backend.

### Remote access

The built frontend can be served by FastAPI and exposed through an HTTPS reverse proxy or tunnel. Copy `.env.example` to `.env` in the project root, then edit `.env` to add your LiveKit Cloud URL, API key, and API secret. Keep `NETWORK_TEST=1` for the Cloud setup. The `.env` file is ignored by Git and must remain private. Build the frontend **before** starting Uvicorn:

```sh
npm install --prefix frontend
npm run build --prefix frontend
python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

The frontend and API need an HTTPS address for browser camera and microphone access on remote devices. LiveKit must also be reachable by those devices.

## Configuration

| Variable | Purpose | Local default |
| --- | --- | --- |
| `LIVEKIT_URL` | WebSocket URL returned to the browser | `ws://localhost:7880` |
| `LIVEKIT_API_KEY` | Key used to sign LiveKit tokens | `devkey` |
| `LIVEKIT_API_SECRET` | Secret used to sign LiveKit tokens | `secret` |
| `NETWORK_TEST` | Set to `1` to require non-development credentials and a non-local `wss://` URL | Unset |

FastAPI loads the project-root `.env` when it starts. Existing shell environment variables take precedence over `.env`; unset any previously exported values if you want the file values to be used. Restart Uvicorn after editing `.env`. If no `.env` or shell variables are set, the local development defaults are used. When `NETWORK_TEST=1`, the backend checks the configuration format, but it cannot confirm that the URL, key, and secret belong together.

## Security and current limitations

Room access is based on possession of the invite link; display names are self-declared. The token endpoint does not provide account authentication, guest approval, or rate limiting. Local development credentials are publicly known and must not be used for a public deployment. Keep real API secrets on the backend and out of version control. This project is not yet production-ready.

## Project layout

```text
backend/app/main.py          FastAPI endpoints and token creation
backend/tests/               Backend token tests
frontend/src/App.tsx         Meeting flow and connection lifecycle
frontend/src/components/     Join form and LiveKit meeting view
frontend/src/lib/meeting.ts  Invite and token-request helpers
compose.yaml                 Local LiveKit development server
```
