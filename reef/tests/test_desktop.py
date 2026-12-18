"""Exercise real loopback requests without model downloads or hardware."""

import json
import threading
import tempfile
import unittest
from http.client import HTTPConnection
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from reef.appearance import Appearance, DEFAULT
from reef.desktop import ASSETS, ReefServer, Session, chat_prompt
from reef.dolphin import MAX_AUDIO_BYTES, Dolphin
from reef.moray import MAX_MESSAGE_LENGTH


class DesktopTests(unittest.TestCase):
    def setUp(self):
        self.session = Session()
        self.server = ReefServer(self.session)
        thread = threading.Thread(
            target=self.server.serve_forever, kwargs={"poll_interval": 0.01}
        )
        thread.start()
        self.addCleanup(thread.join, 2)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.headers = {
            "X-Reef-Session": self.server.token,
            "Origin": self.server.origin,
            "Content-Type": "application/json",
        }

    def request(self, path, data=None, **headers):
        connection = HTTPConnection(*self.server.server_address, timeout=4)
        try:
            method = "GET" if data is None else "POST"
            all_headers = self.headers | headers if method == "POST" else headers
            connection.request(method, path, data, all_headers)
            response = connection.getresponse()
            return response.status, response.headers, response.read()
        finally:
            connection.close()

    def test_page_and_assets(self):
        for path in ASSETS:
            status, headers, data = self.request(path)
            self.assertEqual(status, 200)
            self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])
            self.assertIn("microphone=()", headers["Permissions-Policy"])
            self.assertIn("no-store", headers["Cache-Control"])
            self.assertNotIn("Access-Control-Allow-Origin", headers)
            self.assertTrue(data)
        self.assertEqual(self.request("/../reef/desktop.py")[0], 404)

    def test_session_and_preview(self):
        response = json.loads(self.request("/api/session")[2])
        self.assertFalse(response["voice"])
        self.assertFalse(response["live"])
        self.assertEqual(response["token"], self.server.token)
        status, _, result = self.request("/api/chat", b'{"text":"hello"}')
        self.assertEqual(status, 200)
        self.assertIn("Preview mode", json.loads(result)["text"])

    def test_foreign_origin_host_or_invalid_token(self):
        for header in [
            {"Origin": "https://example.org"},
            {"Host": "example.org"},
            {"X-Reef-Session": "invalid"},
        ]:
            result = self.request("/api/chat", b'{"text":"test"}', **header)
            self.assertEqual(result[0], 403)
        self.assertEqual(self.request("/api/session", Host="example.org")[0], 403)

    def test_invalid_inputs(self):
        for data in [b"{}", b"{", b"[]", b'{"text":1}', b'{"text":"  "}', b"\xff"]:
            self.assertEqual(self.request("/api/chat", data)[0], 400)
        self.assertEqual(self.request("/api/action", b"{}")[0], 404)
        result = self.request("/api/chat", b"abc", **{"Content-Type": "text/plain"})
        self.assertEqual(result[0], 415)
        data = json.dumps({"text": "a" * (MAX_MESSAGE_LENGTH + 1)}).encode()
        self.assertEqual(self.request("/api/chat", data)[0], 400)

    def test_appearance_is_local_and_requires_token(self):
        with tempfile.TemporaryDirectory() as directory:
            self.session.appearance = Appearance(directory)
            data = json.dumps({"animal": "shark", "appearance": dict(DEFAULT, nickname="Mako")})
            self.assertEqual(self.request("/api/reef/appearance", data, **{"X-Reef-Session": "invalid"})[0], 403)
            self.assertEqual(self.request("/api/reef/appearance", data)[0], 200)
            session = json.loads(self.request("/api/session")[2])
            self.assertEqual(session["appearance"]["shark"]["nickname"], "Mako")
            self.assertIsNone(self.session._chat)
            self.assertEqual(self.request("/api/reef/appearance", b"{}")[0], 400)

    def test_voice_is_opt_in(self):
        headers = {"Content-Type": "audio/webm"}
        self.assertEqual(self.request("/api/transcribe", b"data", **headers)[0], 403)
        self.assertIsNone(self.session._chat)

    def test_transcript_never_auto_submitted(self):
        self.session.voice = MagicMock()
        self.session.voice.transcribe.return_value = "spoken text"
        headers = {"Content-Type": "audio/webm;codecs=opus"}
        code, _, data = self.request("/api/transcribe", b"audio", **headers)
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(data)["text"], "spoken text")
        self.session.voice.transcribe.assert_called_once_with(b"audio", "audio/webm")
        self.assertIsNone(self.session._chat)
        self.session.voice.transcribe.return_value = ""
        self.assertEqual(self.request("/api/transcribe", b"x", **headers)[0], 422)
        self.assertEqual(self.request("/api/transcribe", b"{}")[0], 415)
        headers["Content-Length"] = str(MAX_AUDIO_BYTES + 1)
        self.assertEqual(self.request("/api/transcribe", b"x", **headers)[0], 413)

    def test_live_chat_and_cleanup(self):
        self.session.live = True
        with patch("reef.desktop.OpenJarvisProvider") as provider:
            client = provider.return_value
            client.ask.return_value = "Ready"
            for _ in range(2):
                status, _, data = self.request("/api/chat", b'{"text":"Hi"}')
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(data)["text"], "Ready")
            provider.assert_called_once()
            self.session.close()
            client.close.assert_called_once()

    def test_busy_and_private_errors(self):
        with self.session._busy:
            self.assertEqual(self.request("/api/chat", b'{"text":"abc"}')[0], 409)
        with patch.object(self.session, "_ask", side_effect=RuntimeError("sensitive")):
            code, _, data = self.request("/api/chat", b'{"text":"abc"}')
            self.assertEqual(code, 503)
            self.assertNotIn(b"sensitive", data)
        self.assertEqual(self.request("/api/chat", b'{"text":"abc"}')[0], 200)


class VoiceTests(unittest.TestCase):
    def test_cpu_backend_is_lazy_and_reused(self):
        module = MagicMock()
        backend = module.FasterWhisperBackend.return_value
        backend.transcribe.return_value = SimpleNamespace(text="  Hi there ")
        with patch.dict("sys.modules", {"openjarvis.speech.faster_whisper": module}):
            dolphin = Dolphin()
            module.FasterWhisperBackend.assert_not_called()
            for _ in range(2):
                self.assertEqual(dolphin.transcribe(b"data", "audio/webm"), "Hi there")
            backend.transcribe.assert_called_with(b"data", format="webm")
            module.FasterWhisperBackend.assert_called_once_with(
                model_size="base", device="cpu", compute_type="int8"
            )

    def test_recording_validation(self):
        for data, mime in [
            (b"", "audio/ogg"),
            (b"a", "application/zip"),
            (bytes(MAX_AUDIO_BYTES + 1), "audio/webm"),
        ]:
            with self.assertRaises(ValueError):
                Dolphin().transcribe(data, mime)

    def test_follow_up_context(self):
        turn = {"question": "Choose a name.", "answer": "Dolphin"}
        request = {"text": "What was it?", "history": [turn]}
        data = json.dumps(request).encode()
        self.assertIn("Dolphin", chat_prompt(data, True))
        self.assertEqual(chat_prompt(data, False), "What was it?")
        request["history"] = [turn] * 4
        with self.assertRaises(ValueError):
            chat_prompt(json.dumps(request).encode(), True)
        request["history"] = [turn]
        request["text"] = "x" * MAX_MESSAGE_LENGTH
        result = chat_prompt(json.dumps(request).encode(), True)
        self.assertEqual(result, request["text"])
