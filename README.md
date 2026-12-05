# Invite meeting — milestone 1

A local, two-person video call. React requests a short-lived, room-scoped LiveKit token from FastAPI. The browser then connects directly to LiveKit for signaling and WebRTC media; there is no application WebSocket. The invite contains a random 128-bit room identifier, so anyone with the link can request a token and join. Names are self-declared. This is a local development setup, not production authentication or a public deployment.

## Requirements

- Docker with Compose and a running Docker daemon
- Python 3.10+ and Node.js 22.22+
- Two browser sessions on the **same computer**, with camera and microphone permissions. Use headphones to prevent feedback. Some operating systems do not allow two browsers to use the same camera simultaneously; if so, use separate camera devices or test video one session at a time.

## Start

From the repository root, open three terminals:

1. Start LiveKit:
   ```sh
   docker compose up
   ```
2. Start FastAPI:
   ```sh
   python3 -m venv .venv
   . .venv/bin/activate
   pip install -r backend/requirements.txt
   uvicorn app.main:app --app-dir backend --reload --port 8000
   ```
3. Start the UI:
   ```sh
   cd frontend
   npm install
   npm run dev
   ```

Open the exact localhost URL printed by Vite (normally http://localhost:5173). Vite forwards `/api` requests to FastAPI. The default development key, secret and LiveKit URL are shown in `.env.example`; the backend uses these defaults automatically. That file is a reference, not automatically loaded.

## Test the milestone

1. Open the UI, click **Create meeting**, and copy the invite. Enter a name and click **Join meeting**. Allow camera and microphone access.
2. Open the copied link in a second browser or private window on the same computer. Enter a different name, join, and grant permissions. Both participant tiles should appear in each window. If a browser shows **Click to enable audio**, click it.
3. Speak into each microphone in turn and confirm the other session hears it. Use separate microphones/headphones if available. Click the microphone control and confirm the other session can no longer hear that participant; turn it back on and confirm audio returns.
4. Turn the camera off and confirm its video disappears for the other participant. Turn it back on and confirm video returns. Click **Leave** in one session and confirm its tile disappears in the other. The left session can join again from the same invite.
5. Stop the UI and backend with Ctrl+C in their terminals, then stop LiveKit with Ctrl+C or `docker compose down`.

If the page cannot get a token, check the FastAPI terminal and visit http://localhost:8000/api/health. If the meeting cannot connect, check the LiveKit terminal and that ports 7880, 7881 and UDP 7882 are available. If there is no sound or picture, check browser site permissions, selected devices, operating-system device sharing, and the enable-audio button. Share the exact error and terminal output when asking for help.

This setup uses localhost links and development credentials; another computer's localhost refers to that computer. It does not yet support testing across networks or secure remote deployment. Token expiration limits initial connection time; it does not automatically end an ongoing call.

## Milestone 2: network test

For a temporary HTTPS test with LiveKit Cloud and 3–5 participants, follow [MILESTONE_2_NETWORK_TEST.md](MILESTONE_2_NETWORK_TEST.md). This requires your own LiveKit project and Cloudflare Quick Tunnel. The group and reconnection tests must be performed before milestone 2 is considered verified.
