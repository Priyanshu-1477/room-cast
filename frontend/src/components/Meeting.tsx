import {
  ControlBar,
  GridLayout,
  ParticipantTile,
  RoomAudioRenderer,
  StartAudio,
  useTracks,
} from '@livekit/components-react';
import { Track } from 'livekit-client';

export function Meeting() {
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }]);

  return (
    <div className="meeting" data-lk-theme="default">
      <GridLayout tracks={tracks} className="grid">
        <ParticipantTile />
      </GridLayout>
      <RoomAudioRenderer />
      <StartAudio label="Click to enable audio" />
      <ControlBar
        controls={{ microphone: true, camera: true, screenShare: false, chat: false, leave: true }}
      />
    </div>
  );
}
