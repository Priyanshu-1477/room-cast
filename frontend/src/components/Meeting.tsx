import { useState, type CSSProperties } from 'react';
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
import { MeetingChat } from './MeetingChat';

interface MeetingProps {
  room: string;
  token: string;
  copied: boolean;
  onCopy: () => void;
}

export function Meeting({ room, token, copied, onCopy }: MeetingProps) {
  const state = useConnectionState();
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);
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
      <div className="meeting-content">
        <div className="video-stage">
          <div className="video-grid" style={gridStyle}><TrackLoop tracks={tracks}><ParticipantTile /></TrackLoop></div>
        </div>
        <MeetingChat open={chatOpen} onClose={() => setChatOpen(false)} onUnreadChange={setUnread} connectionState={state} />
      </div>
      <RoomAudioRenderer />
      <StartAudio label="Click to enable audio" />
      <div className="meeting-controls">
        <ControlBar controls={{ microphone: true, camera: true, screenShare: false, chat: false, leave: true }} />
        <button type="button" className="chat-toggle" onClick={() => setChatOpen(value => !value)} aria-expanded={chatOpen} aria-controls="meeting-chat">
          Chat {unread > 0 && <span className="chat-unread" aria-label={`${unread} unread messages`}>{unread > 99 ? '99+' : unread}</span>}
        </button>
      </div>
    </div>
  );
}
