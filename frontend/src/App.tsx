import { useState } from 'react';
import { LiveKitRoom } from '@livekit/components-react';
import { DisconnectReason } from 'livekit-client';
import { JoinForm } from './components/JoinForm';
import { Meeting } from './components/Meeting';
import {
  createRoomId,
  inviteUrl,
  isValidRoom,
  readRoomFromUrl,
  requestMeetingToken,
  type MeetingConnection,
} from './lib/meeting';

export default function App() {
  const [initialRoom] = useState(readRoomFromUrl);
  const [room, setRoom] = useState(() => initialRoom && isValidRoom(initialRoom) ? initialRoom : '');
  const [connection, setConnection] = useState<MeetingConnection | null>(null);
  const [error, setError] = useState(
    initialRoom && !isValidRoom(initialRoom) ? 'This invite link is invalid. Create a new meeting.' : '',
  );
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const invite = room ? inviteUrl(room) : '';

  function createMeeting() {
    const newRoom = createRoomId();
    setRoom(newRoom);
    setError('');
    setCopied(false);
    window.history.replaceState(null, '', inviteUrl(newRoom));
  }

  async function joinMeeting(name: string) {
    setError('');
    setBusy(true);
    try {
      setConnection(await requestMeetingToken(room, name));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not join the meeting.');
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
    } catch {
      setError('Could not copy automatically. Select and copy the invite link.');
    }
  }

  return (
    <main>
      <header>
        <h1>Invite meeting</h1>
        <p>Simple video calls, together.</p>
      </header>
      {connection ? (
        <section className="call">
          <div className="call-heading">
            <span>Meeting in progress</span>
            <button className="secondary" onClick={() => void copyInvite()}>
              {copied ? 'Copied' : 'Copy invite link'}
            </button>
          </div>
          <LiveKitRoom
            serverUrl={connection.server_url}
            token={connection.token}
            connect
            audio
            video
            onDisconnected={(reason) => {
              setConnection(null);
              if (reason !== DisconnectReason.CLIENT_INITIATED) {
                setError('Disconnected from the meeting. Check your connection and join again.');
              }
            }}
            onError={(cause) => setError(`Meeting error: ${cause.message}`)}
            onMediaDeviceFailure={() => setError('Camera or microphone unavailable. Check browser permissions and device settings.')}
          >
            <Meeting />
          </LiveKitRoom>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      ) : (
        <section className="card">
          {room ? (
            <JoinForm invite={invite} copied={copied} busy={busy} onCopy={() => void copyInvite()} onJoin={(name) => void joinMeeting(name)} />
          ) : (
            <>
              <h2>Start a meeting</h2>
              <p>Create a private invite link and share it with your guest.</p>
              <button onClick={createMeeting}>Create meeting</button>
            </>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      )}
    </main>
  );
}
