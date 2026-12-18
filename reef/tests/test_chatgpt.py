"""Mocked tests: no external requests, sign-in or real account needed."""
import io
import json
import tempfile
import time
import unittest
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError

from reef.chatgpt import Accounts, API, ChatGPTProvider, PlanError, REQUIRED
from reef.desktop import Session


class PlanTests(unittest.TestCase):
    def setUp(self):
        self.accounts = MagicMock()
        self.profile = dict(client_id="oaiapp_test", scopes=list(REQUIRED),
                            access_token="fake", refresh_token="fake_refresh",
                            expires=time.time()+3600, email="example@example.test")
        self.provider = ChatGPTProvider(self.accounts, self.profile)
        self.provider.model = "test-model"
        self.provider.display_name = "Test Model"

    def stream(self, events):
        response = MagicMock()
        response.__enter__.return_value = io.BytesIO(b"".join(
            b"data: " + json.dumps(item).encode() + b"\n\n" for item in events))
        return response

    def test_completion_and_correct_endpoint(self):
        events = [{"type":"response.output_text.delta", "delta":"hello"},
                  {"type":"response.completed"}]
        with patch("reef.chatgpt.request", return_value=self.stream(events)) as req:
            self.assertEqual(self.provider.ask("question"), "hello")
            self.assertEqual(req.call_args.args, (API + "/responses",))
            self.assertEqual(req.call_args.kwargs["token"], "fake")
            self.assertIs(req.call_args.kwargs["payload"]["store"], False)
            self.assertIs(req.call_args.kwargs["payload"]["stream"], True)
            self.assertNotIn("tools", req.call_args.kwargs["payload"])

    def test_requires_granted_scope(self):
        self.profile["scopes"] = ["openid"]
        with patch("reef.chatgpt.request") as req:
            with self.assertRaises(PlanError):
                self.provider.ask("question")
            req.assert_not_called()

    def test_partial_stream_not_success(self):
        with patch("reef.chatgpt.request", return_value=self.stream([
            {"type":"response.output_text.delta", "delta":"partial"}
        ])):
            with self.assertRaises(PlanError):
                self.provider.ask("question")

    def test_usage_error_blocks_repeat(self):
        with patch("reef.chatgpt.request", return_value=self.stream([
            {"type":"response.failed", "response":{"error":{"code":"subscription_sharing_usage_limit_exceeded"}}}
        ])) as req:
            for _ in range(2):
                with self.assertRaisesRegex(PlanError, "limit"):
                    self.provider.ask("question")
            req.assert_called_once()

    def test_http_denial_blocks_repeat(self):
        err = HTTPError(API, 403, "denied", {}, io.BytesIO(b'{"error":{"code":"subscription_sharing_user_not_eligible"}}'))
        with patch("reef.chatgpt.request", side_effect=err) as req:
            for _ in range(2):
                with self.assertRaisesRegex(PlanError, "unavailable"):
                    self.provider.ask("question")
            req.assert_called_once()

    def test_refresh_rotates_credentials(self):
        self.profile["expires"] = 0
        with patch("reef.chatgpt.read_json", return_value=dict(access_token="new", refresh_token="rotated",
                                    token_type="Bearer", expires_in=3600)) as req:
            self.assertEqual(self.provider.token(), "new")
            self.assertEqual(self.profile["refresh_token"], "rotated")
            self.assertEqual(req.call_args.kwargs["form"]["client_id"], "oaiapp_test")
            self.accounts.save.assert_called_once()

    def test_refresh_removes_permission(self):
        self.profile["expires"] = 0
        with patch("reef.chatgpt.read_json", return_value=dict(access_token="new", token_type="Bearer",
                                    expires_in=3600, scope="openid")):
            with self.assertRaises(PlanError):
                self.provider.token()

    def test_storage_persists_host_and_prevents_second_process(self):
        with tempfile.TemporaryDirectory() as directory:
            a = Accounts(directory)
            try:
                host = a.data["host"]
                with self.assertRaises(PlanError):
                    Accounts(directory)
            finally:
                a.close()
            b = Accounts(directory)
            try:
                self.assertEqual(host, b.data["host"])
            finally:
                b.close()

    def test_desktop_cloud_provider(self):
        provider = MagicMock()
        provider.ask.return_value = "Hi"
        session = Session(chatgpt=provider)
        try:
            self.assertTrue(session.live)
            self.assertEqual(session.handle("/api/chat", b'{"text":"hello"}',"application/json"), (200, {"text":"Hi"}))
            provider.ask.side_effect = PlanError("Plan unavailable.")
            self.assertEqual(session.handle("/api/chat", b'{"text":"hello"}',"application/json"), (503, {"error":"Plan unavailable."}))
        finally:
            session.close()
        provider.close.assert_called_once()
