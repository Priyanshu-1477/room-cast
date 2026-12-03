const ROOM_PATTERN = /^[a-f0-9]{32}$/;

export interface MeetingConnection {
  token: string;
  server_url: string;
}

export function readRoomFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get('room');
}

export function isValidRoom(room: string): boolean {
  return ROOM_PATTERN.test(room);
}

export function createRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function inviteUrl(room: string): string {
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set('room', room);
  return url.toString();
}

export async function requestMeetingToken(room: string, name: string): Promise<MeetingConnection> {
  const response = await fetch('/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ room, name }),
  });

  if (!response.ok) {
    throw new Error('Could not get a meeting token. Check that the backend is running.');
  }

  const data: unknown = await response.json();
  if (
    typeof data !== 'object' || data === null ||
    !('token' in data) || typeof data.token !== 'string' || !data.token ||
    !('server_url' in data) || typeof data.server_url !== 'string' || !data.server_url
  ) {
    throw new Error('The server returned an invalid meeting response.');
  }
  return { token: data.token, server_url: data.server_url };
}
