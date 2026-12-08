import {
  ControlBar,
  GridLayout,
  ParticipantTile,
  RoomAudioRenderer,
  StartAudio,
  useTracks,
  useConnectionState,
} from '@livekit/components-react';
import { ConnectionState, Track } from 'livekit-client';
import { TranscriptionConsent } from './TranscriptionConsent';

export function Meeting() {
  const state = useConnectionState();
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }]);

  return (
    <div className="meeting" data-lk-theme="default">
      <p className="connection-status" role="status" aria-live="polite">
        {(state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting) ? 'Connection interrupted. Reconnecting…' :
          state === ConnectionState.Connected ? 'Connected' : 'Connecting…'}
      </p>
      <GridLayout tracks={tracks} className="grid">
        <ParticipantTile />
      </GridLayout>
      <TranscriptionConsent />
      <RoomAudioRenderer />
      <StartAudio label="Click to enable audio" />
      <ControlBar
        controls={{ microphone: true, camera: true, screenShare: false, chat: false, leave: true }}
      />
    </div>
  );
}
