import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import jwt
from fastapi import HTTPException
from livekit import api

from backend.app.main import JoinRequest, create_token


class TokenTests(unittest.TestCase):
    @patch.dict("os.environ", {"LIVEKIT_API_KEY": "test-key", "LIVEKIT_API_SECRET": "a" * 32})
    def test_token_grants_access_to_requested_room_with_unique_identity(self):
        request = JoinRequest(room="a" * 32, name=" Alice ")
        first = create_token(request)
        second = create_token(request)
        verifier = api.TokenVerifier("test-key", "a" * 32)
        claims = verifier.verify(first.token)
        other = verifier.verify(second.token)

        self.assertEqual(claims.name, "Alice")
        self.assertEqual(claims.video.room, request.room)
        self.assertTrue(claims.video.room_join)
        self.assertTrue(claims.video.can_publish)
        self.assertTrue(claims.video.can_subscribe)
        self.assertTrue(claims.video.can_update_own_metadata)
        self.assertEqual(claims.attributes["transcription_preference"], "undecided")
        self.assertNotEqual(claims.identity, other.identity)
        payload = jwt.decode(first.token, "a" * 32, algorithms=["HS256"])
        self.assertEqual(payload["exp"] - payload["nbf"], 600)

    def test_rejects_invalid_room_and_blank_name(self):
        for room, name in [("invalid", "Alice"), ("a" * 32, "   ")]:
            with self.subTest(room=room, name=name):
                with self.assertRaises(HTTPException) as caught:
                    create_token(JoinRequest(room=room, name=name))
                self.assertEqual(caught.exception.status_code, 400)

    @patch.dict("os.environ", {"NETWORK_TEST": "1", "LIVEKIT_API_KEY": "devkey", "LIVEKIT_API_SECRET": "secret", "LIVEKIT_URL": "ws://localhost:7880"})
    def test_network_mode_rejects_development_credentials(self):
        with self.assertRaises(HTTPException) as caught:
            create_token(JoinRequest(room="a" * 32, name="Alice"))
        self.assertEqual(caught.exception.status_code, 503)

    @patch.dict("os.environ", {"NETWORK_TEST": "1", "LIVEKIT_API_KEY": "cloud-key", "LIVEKIT_API_SECRET": "a" * 32, "LIVEKIT_URL": "wss://example.livekit.cloud"})
    def test_network_mode_accepts_cloud_configuration(self):
        response = create_token(JoinRequest(room="a" * 32, name="Alice"))
        self.assertEqual(response.server_url, "wss://example.livekit.cloud")


class EnvironmentFileTests(unittest.TestCase):
    def test_project_env_is_loaded_and_existing_environment_takes_precedence(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            app_dir = root / "backend" / "app"
            app_dir.mkdir(parents=True)
            shutil.copy(Path(__file__).resolve().parents[1] / "app" / "main.py", app_dir / "main.py")
            (app_dir / "__init__.py").touch()
            (root / ".env").write_text("LIVEKIT_URL=wss://file.example\nLIVEKIT_API_KEY=file-key\n")
            environment = os.environ.copy()
            for name in ("LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET", "NETWORK_TEST"):
                environment.pop(name, None)
            environment["LIVEKIT_API_KEY"] = "shell-key"
            subprocess.run(
                [sys.executable, "-c", (
                    "import os; import backend.app.main; "
                    "assert os.environ['LIVEKIT_URL'] == 'wss://file.example'; "
                    "assert os.environ['LIVEKIT_API_KEY'] == 'shell-key'"
                )],
                cwd=root,
                env=environment,
                check=True,
            )


if __name__ == "__main__":
    unittest.main()
