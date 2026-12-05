# Room Cast

An invite-link video meeting app built with React, TypeScript, FastAPI, and LiveKit. Participants enter a name and join a room to share audio and video, mute their microphone, turn their camera on or off, and leave.

The local call is implemented. A temporary LiveKit Cloud and HTTPS tunnel setup is available for group testing; **the 3–5 person cross-network and reconnection test has not yet been verified**. Consent-based transcripts, meeting notes, and the transcript assistant are planned for a later milestone.

## Architecture

Room Cast has three main parts: a React frontend in each participant's browser, a FastAPI backend that issues access tokens, and a LiveKit server that connects the meeting. The backend keeps the LiveKit API secret; browsers receive only their own signed tokens.

```mermaid
flowchart LR
    Host[Host browser<br/>React + TypeScript] -->|Share invite link| Guest[Guest browser<br/>React + TypeScript]
    Host -->|Request room token| API[FastAPI<br/>Token service]
    Guest -->|Request room token| API
    Host <-->|Signaling + WebRTC media| LK[LiveKit server]
    Guest <-->|Signaling + WebRTC media| LK
```

- **Frontend:** creates invite links, requests tokens, displays participant tiles, and provides meeting controls.
- **FastAPI:** validates the name and room ID, then signs a short-lived token using the server-side LiveKit credentials. It does not carry the meeting audio or video.
- **LiveKit:** authenticates participants, handles signaling, and distributes audio and video. It also handles reconnection attempts through its client SDK.
- **Delivery:** in local development, Vite serves the frontend and proxies API requests to FastAPI, while Docker Compose runs LiveKit. For the temporary network test, FastAPI serves the built frontend, Cloudflare Quick Tunnel exposes it over HTTPS, and LiveKit Cloud provides the meeting server. The tunnel carries app and API traffic; browsers connect to LiveKit Cloud separately for the meeting.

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
```

Each guest follows the same join sequence using the shared room ID and their own name. FastAPI generates a unique identity and a ten-minute token for each request. After connecting, participants can mute, toggle their camera, or leave. If a connection is interrupted, LiveKit attempts to reconnect; if recovery fails, the participant can join again.

The token's expiration limits its validity for joining; it does not automatically end an active call. There is no separate application WebSocket. Anyone with an invite can request access in the current test setup, and names are self-declared.

## Requirements

- Python 3.10 or newer
- Node.js 22.22 or newer and npm
- For local calls: Docker with Compose and a running Docker daemon
- For cross-network tests: a LiveKit Cloud project, `cloudflared`, and an internet connection
- A browser with access to a camera and microphone

## Run a local call

These instructions run both participants in separate browser sessions on the **same computer**. Open three terminals in the project directory.

**Terminal 1: LiveKit**

```sh
docker compose up
```

**Terminal 2: FastAPI**

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m uvicorn app.main:app --app-dir backend --reload --port 8000
```

**Terminal 3: frontend**

```sh
cd frontend
npm install
npm run dev
```

Open the localhost URL printed by Vite, normally <http://localhost:5173>. Create a meeting, copy its link, and join with your name. Open the same link in a second browser or private window and join with a different name. Allow camera and microphone access, and click **Click to enable audio** if it appears. Check that both sessions can see and hear each other, then test mute, camera toggle, and leave.

Vite forwards `/api` requests to FastAPI. Local development uses LiveKit's `devkey`/`secret` credentials and `ws://localhost:7880` by default; these are development values only. If another program is using your camera or microphone, your operating system may prevent both browser sessions from accessing it. Headphones help avoid feedback.

Stop the frontend and backend with Ctrl+C in their terminals. Stop LiveKit with Ctrl+C in its terminal or run `docker compose down` from the project directory.

## Test across networks

This test uses a **LiveKit Cloud project** for media and a **Cloudflare Quick Tunnel** to give the local app a temporary HTTPS URL. Docker Compose and `npm run dev` are not needed for this setup.

1. Create a LiveKit Cloud project and obtain its WebSocket URL, API key, and API secret. Keep the secret private; use a dedicated test project and check your provider's limits and charges. Install [`cloudflared`](https://developers.cloudflare.com/tunnel/downloads/).
2. Build the frontend from the project root:

   ```sh
   cd frontend
   npm install
   npm run build
   cd ..
   ```

3. In a terminal at the project root, activate the Python environment and configure the backend. Replace the URL and key placeholders with the values from the **same** LiveKit project. The hidden secret prompt below is for Zsh:

   ```sh
   . .venv/bin/activate
   python -m pip install -r backend/requirements.txt
   export NETWORK_TEST=1
   export LIVEKIT_URL='<your wss:// LiveKit URL>'
   export LIVEKIT_API_KEY='<your API key>'
   read -rs 'LIVEKIT_API_SECRET?LiveKit API secret: '
   export LIVEKIT_API_SECRET
   python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
   ```

   Paste the matching API secret at the prompt and press Enter; it will not be displayed. In Bash, use `read -rs -p 'LiveKit API secret: ' LIVEKIT_API_SECRET` in place of the Zsh `read` command. Do not paste secrets or tokens into chat, commit them, or put them in frontend code. Start Uvicorn **after** the frontend build so it can serve the built assets.
4. In a second terminal, start the tunnel and leave it running:

   ```sh
   cloudflared tunnel --url http://localhost:8000
   ```

   Open the HTTPS `trycloudflare.com` URL printed by the command. Create a meeting and share the full invite privately. A Quick Tunnel is temporary; restarting it changes the address. See [Cloudflare's Quick Tunnel documentation](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).
5. Have 3–5 testers join, including at least one person on a different network. Confirm everyone can see and hear each other, and test mute, camera toggle, leaving, and rejoining. Briefly disconnect and restore a participant's network; observe whether the app shows reconnecting and whether audio/video recover. If it returns to the join screen, try joining again. Record the result for each participant.

Stop the tunnel with Ctrl+C when testing is finished, then stop Uvicorn. The temporary site and token endpoint are reachable by anyone with the site address, and anyone with a room invite can join. Use trusted testers and avoid sensitive conversations; this setup has no account authentication, guest approval, or rate limiting and is **not production-ready**.

## Configuration

| Variable | Purpose | Local default |
| --- | --- | --- |
| `LIVEKIT_URL` | WebSocket URL returned to the browser | `ws://localhost:7880` |
| `LIVEKIT_API_KEY` | Key used to sign LiveKit tokens | `devkey` |
| `LIVEKIT_API_SECRET` | Secret used to sign LiveKit tokens | `secret` |
| `NETWORK_TEST` | Set to `1` to require non-development credentials and a non-local `wss://` URL | Unset |

Set variables in the shell **before starting Uvicorn**. `.env.example` is a reference and is not automatically loaded. Network test mode checks the configuration format, but it cannot confirm that the URL, key, and secret actually belong together.

## Checks

From the project root:

```sh
. .venv/bin/activate
python -m unittest discover -s backend/tests -v
npm run build --prefix frontend
```

The backend tests check token grants, unique identities, token lifetime, invalid input, and network-test configuration. A successful build or unit test does not replace the real group call and reconnect test.

## Troubleshooting

- **Page fails to load:** confirm FastAPI and the tunnel are running. Rebuild the frontend, restart Uvicorn, and use the current HTTPS tunnel URL.
- **Cannot get a token:** check the backend terminal and <http://localhost:8000/api/health>. For a cloud test, ensure the variables were exported in the same shell that started Uvicorn.
- **Invalid token:** request a fresh token by joining again. Check that the LiveKit URL, API key, and API secret belong to the same project/key, the actual secret was pasted rather than its masked dots, and the computer's clock is correct. Restart Uvicorn after changing environment variables.
- **Camera or microphone unavailable:** allow browser and operating-system permissions, check selected devices and whether another app is using them. A plain HTTP network IP is not a secure context for browser media; use localhost for the local test or the HTTPS tunnel for remote testing.
- **Participant cannot connect or recover:** try another network and check LiveKit's [firewall guidance](https://docs.livekit.io/deploy/admin/firewall/). Rejoin using the invite if automatic reconnection fails. Record the exact error without sharing secrets, tokens, or invite links publicly.

## Project layout

```text
backend/app/main.py          FastAPI endpoints and token creation
backend/tests/               Backend token tests
frontend/src/App.tsx         Meeting flow and connection lifecycle
frontend/src/components/     Join form and LiveKit meeting view
frontend/src/lib/meeting.ts  Invite and token-request helpers
compose.yaml                 Local LiveKit development server
```
