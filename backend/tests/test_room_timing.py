import time
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException, Response
from livekit import api

from backend.app.main import JoinRequest, create_token, room_timing


class RoomTimingTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.env = patch.dict('os.environ', {
            'LIVEKIT_API_KEY': 'test-key', 'LIVEKIT_API_SECRET': 'x' * 32,
            'LIVEKIT_URL': 'wss://example.livekit.cloud', 'NETWORK_TEST': '1',
        })
        self.env.start()
        self.addCleanup(self.env.stop)
        self.room = 'a' * 32
        self.token = create_token(JoinRequest(room=self.room, name='Alice')).token

    async def test_timing_requires_matching_room_token(self):
        for room, header in [(self.room, ''), ('b' * 32, f'Bearer {self.token}'), (self.room, 'Bearer invalid')]:
            with self.subTest(room=room, header=header[:10]):
                with self.assertRaises(HTTPException) as raised:
                    await room_timing(room, Response(), header)
                self.assertEqual(raised.exception.status_code, 401)

    async def test_timing_returns_shared_room_creation_time(self):
        client = AsyncMock()
        client.room.list_rooms.return_value = SimpleNamespace(rooms=[SimpleNamespace(name=self.room, creation_time=1234567890)])
        context = AsyncMock()
        context.__aenter__.return_value = client
        with patch.object(api, 'LiveKitAPI', return_value=context):
            response = Response()
            before = time.time()
            result = await room_timing(self.room, response, f'Bearer {self.token}')
            self.assertEqual(result['started_at'], 1234567890)
            self.assertGreaterEqual(result['server_time'], before)
            self.assertEqual(response.headers['cache-control'], 'no-store')
            self.assertEqual(client.room.list_rooms.call_args.args[0].names, [self.room])

    async def test_missing_room_and_failed_livekit_are_reported(self):
        client = AsyncMock()
        context = AsyncMock()
        context.__aenter__.return_value = client
        with patch.object(api, 'LiveKitAPI', return_value=context):
            client.room.list_rooms.return_value = SimpleNamespace(rooms=[])
            with self.assertRaises(HTTPException) as missing:
                await room_timing(self.room, Response(), f'Bearer {self.token}')
            self.assertEqual(missing.exception.status_code, 404)
            client.room.list_rooms.side_effect = RuntimeError('unavailable')
            with self.assertLogs('backend.app.main', level='WARNING'):
                with self.assertRaises(HTTPException) as failed:
                    await room_timing(self.room, Response(), f'Bearer {self.token}')
            self.assertEqual(failed.exception.status_code, 503)
