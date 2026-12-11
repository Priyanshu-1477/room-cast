import { useEffect, useRef, useState } from 'react';
import { ConnectionState } from 'livekit-client';

interface TimerBaseline {
  elapsedSeconds: number;
  observedAt: number;
}

function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  return hours > 0
    ? `${twoDigits(hours)}:${twoDigits(minutes)}:${twoDigits(remainder)}`
    : `${twoDigits(minutes)}:${twoDigits(remainder)}`;
}

export function MeetingTimer({ room, token, state }: { room: string; token: string; state: ConnectionState }) {
  const loaded = useRef(false);
  const [baseline, setBaseline] = useState<TimerBaseline | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (state !== ConnectionState.Connected || loaded.current) return;

    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;

    async function loadTiming() {
      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(room)}/timing`, {
          signal: controller.signal,
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.status === 401) return;
        if (!response.ok) throw new Error('Unable to load meeting time');
        const timing: unknown = await response.json();
        if (typeof timing !== 'object' || timing === null ||
            !('started_at' in timing) || typeof timing.started_at !== 'number' || !Number.isFinite(timing.started_at) ||
            !('server_time' in timing) || typeof timing.server_time !== 'number' || !Number.isFinite(timing.server_time)) {
          throw new Error('Invalid meeting time');
        }
        const seconds = Math.max(0, timing.server_time - timing.started_at);
        loaded.current = true;
        setElapsed(seconds);
        setBaseline({ elapsedSeconds: seconds, observedAt: performance.now() });
      } catch {
        if (!controller.signal.aborted) retry = setTimeout(() => void loadTiming(), 5000);
      }
    }

    void loadTiming();
    return () => { controller.abort(); if (retry) clearTimeout(retry); };
  }, [room, token, state]);

  useEffect(() => {
    if (!baseline) return;
    const tick = () => setElapsed(baseline.elapsedSeconds + (performance.now() - baseline.observedAt) / 1000);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [baseline]);

  return <span className="meeting-time" aria-label={baseline ? `Meeting duration ${formatDuration(elapsed)}` : 'Meeting duration unavailable'}>
    <span className="live-dot" aria-hidden="true" />
    <span aria-hidden="true">{baseline ? formatDuration(elapsed) : '--:--'}</span>
  </span>;
}
