import type { CSSProperties } from 'react';
import {
  ControlBar,
  ParticipantTile,
  RoomAudioRenderer,
  StartAudio,
  TrackLoop,
  useConnectionState,
  useParticipants,
  useTracks,
} from '@livekit/components-react';
import { ConnectionState, Track } from 'livekit-client';
import { MeetingTimer } from './MeetingTimer';

interface MeetingProps {
  room: string;
  token: string;
  copied: boolean;
  onCopy: () => void;
}

export function Meeting({ room, token, copied, onCopy }: MeetingProps) {
  const state = useConnectionState();
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }]);
  const participants = useParticipants();
  const desktopColumns = tracks.length <= 1 ? 1 : tracks.length <= 4 ? 2 : 3;
  const mobileColumns = tracks.length <= 2 ? 1 : 2;
  const gridStyle = {
    '--video-columns': desktopColumns,
    '--mobile-video-columns': mobileColumns,
  } as CSSProperties;
  const reconnecting = state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting;

  return (
    <div className="meeting" data-lk-theme="default">
      <header className="meeting-header">
        <div className="meeting-brand"><span className="brand-mark" aria-hidden="true">R</span><span>Room Cast</span></div>
        <div className="meeting-meta">
          <MeetingTimer room={room} token={token} state={state} />
          <span className="participant-count">{participants.length} {participants.length === 1 ? 'person' : 'people'}</span>
          <button type="button" className="invite-button" onClick={onCopy}>{copied ? 'Copied' : 'Copy invite'}</button>
        </div>
      </header>
      {reconnecting && <p className="connection-message" role="status">Connection interrupted. Reconnecting…</p>}
      <div className="video-stage">
        <div className="video-grid" style={gridStyle}><TrackLoop tracks={tracks}><ParticipantTile /></TrackLoop></div>
      </div>
      <RoomAudioRenderer />
      <StartAudio label="Click to enable audio" />
      <ControlBar controls={{ microphone: true, camera: true, screenShare: false, chat: false, leave: true }} />
    </div>
  );
}
