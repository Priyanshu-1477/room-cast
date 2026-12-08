import { useState } from 'react';
import { useConnectionState, useLocalParticipant, useParticipantAttribute, useParticipants } from '@livekit/components-react';
import { ConnectionState, type Participant } from 'livekit-client';

const CONSENT_KEY = 'transcription_preference';

type Choice = 'allow' | 'decline';

function choiceLabel(value: string): string {
  if (value === 'allow') return 'Allow';
  if (value === 'decline') return 'Do not allow';
  return 'Not decided';
}

function ParticipantChoice({ participant }: { participant: Participant }) {
  const value = useParticipantAttribute(CONSENT_KEY, { participant });
  return <li><span>{participant.name || participant.identity}</span><strong>{choiceLabel(value)}</strong></li>;
}

export function TranscriptionConsent() {
  const { localParticipant } = useLocalParticipant();
  const choice = useParticipantAttribute(CONSENT_KEY, { participant: localParticipant });
  const participants = useParticipants();
  const connection = useConnectionState();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function updateChoice(value: Choice) {
    if (pending || connection !== ConnectionState.Connected) return;
    setPending(true);
    setError('');
    try {
      await localParticipant.setAttributes({ [CONSENT_KEY]: value });
    } catch {
      setError('Your choice was not saved. Check your connection and try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="transcription-consent" open>
      <summary>Choose your transcription preference: {choiceLabel(choice)}</summary>
      <div className="transcription-consent-content">
        <p>Transcription is not active. No meeting audio is being transcribed by this app.</p>
        <p>Choose whether you would allow your speech to be transcribed. Your preference is visible to people in this meeting and resets when you leave and rejoin. You can change it at any time while connected.</p>
        <p>Before transcription is introduced, the app will explain how it works and ask again. This choice does not start transcription.</p>
        <div className="consent-actions" role="group" aria-label="Your transcription preference">
          <button type="button" disabled={pending || connection !== ConnectionState.Connected} aria-pressed={choice === 'allow'} onClick={() => void updateChoice('allow')}>Allow</button>
          <button type="button" disabled={pending || connection !== ConnectionState.Connected} aria-pressed={choice === 'decline'} onClick={() => void updateChoice('decline')}>Do not allow</button>
        </div>
        {pending && <p role="status">Saving your choice…</p>}
        {connection !== ConnectionState.Connected && <p role="status">Reconnect to change your choice.</p>}
        {error && <p className="consent-error" role="alert">{error}</p>}
        <h3>Participants' preferences</h3>
        <ul className="consent-participants">
          {participants.map((participant) => <ParticipantChoice key={participant.identity} participant={participant} />)}
        </ul>
      </div>
    </details>
  );
}
