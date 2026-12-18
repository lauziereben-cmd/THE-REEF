"""Screenshot validation and cloud request tests; no personal data or network."""
import base64
import io
import json
import threading
import unittest
from http.client import HTTPConnection
from unittest.mock import MagicMock, patch
import time

from PIL import Image
from reef.chatgpt import API, ChatGPTProvider, REQUIRED, PlanError
from reef.cuttlefish import PREFIX, MAX_DIMENSION, VisionError, validate_screenshot
from reef.desktop import ReefServer, Session


def image_url(size=(32, 20), metadata=b"test private metadata"):
    stream = io.BytesIO()
    Image.new("RGB", size, "navy").save(stream, "JPEG", comment=metadata)
    return PREFIX + base64.b64encode(stream.getvalue()).decode("ascii")


def payload(image=None, **updates):
    return {"question": "What is shown?", "image": image or image_url(), "share": True} | updates


class ScreenshotTests(unittest.TestCase):
    def test_validation_and_metadata_stripping(self):
        question, clean = validate_screenshot(json.dumps(payload()).encode())
        self.assertEqual(question, "What is shown?")
        data = base64.b64decode(clean[len(PREFIX):])
        self.assertNotIn(b"test private metadata", data)
        with Image.open(io.BytesIO(data)) as img:
            self.assertEqual(img.size, (32, 20))
            self.assertEqual(img.format, "JPEG")

    def test_invalid_image_and_explicit_permission(self):
        for request in (
            payload(share=False), payload(share="true"), payload(question=" "),
            payload(image="https://example.test/photo.jpg"), payload(image=PREFIX + "!!!!"),
            payload(image=PREFIX + base64.b64encode(b"not jpeg").decode()),
            payload(image=image_url((MAX_DIMENSION+1, 2))), payload(extra="unsupported"),
        ):
            with self.assertRaises(VisionError):
                validate_screenshot(json.dumps(request).encode())

    def test_provider_uses_one_image_and_no_tools(self):
        profile = {"client_id":"oaiapp_test", "scopes":list(REQUIRED), "access_token":"fake",
                   "expires":time.time()+3600}
        provider = ChatGPTProvider(MagicMock(), profile)
        provider.model = "test"
        image = image_url()
        events = [{"type":"response.output_text.delta","delta":"A screenshot"},
                  {"type":"response.completed"}]
        response = MagicMock()
        response.__enter__.return_value = io.BytesIO(b"".join(
            b"data: " + json.dumps(item).encode() + b"\n\n" for item in events))
        with patch("reef.chatgpt.request", return_value=response) as req:
            self.assertEqual(provider.ask_image("Describe it", image), "A screenshot")
        body = req.call_args.kwargs["payload"]
        self.assertEqual(req.call_args.args, (API + "/responses",))
        self.assertEqual(body["input"], [{"role":"user","content":[
            {"type":"input_text","text":"Describe it"},
            {"type":"input_image","image_url":image,"detail":"auto"}]}])
        self.assertFalse(body["store"])
        self.assertTrue(body["stream"])
        self.assertNotIn("tools", body)
        self.assertNotIn("previous_response_id", body)

    def test_permission_denied_means_no_image_request(self):
        provider = ChatGPTProvider(MagicMock(), {"scopes": []})
        provider.model = "test"
        with patch("reef.chatgpt.request") as req, self.assertRaises(PlanError):
            provider.ask_image("Describe it", image_url())
        req.assert_not_called()


class ScreenshotEndpointTests(unittest.TestCase):
    def setUp(self):
        self.provider = MagicMock()
        self.provider.ask_image.return_value = "Looks like a test image."
        self.session = Session(chatgpt=self.provider)
        self.server = ReefServer(self.session)
        thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval":.01})
        thread.start()
        self.addCleanup(thread.join, 2)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def post(self, request, **extra):
        conn = HTTPConnection(*self.server.server_address, timeout=4)
        try:
            headers = {"Content-Type":"application/json", "Origin":self.server.origin,
                       "X-Reef-Session":self.server.token} | extra
            conn.request("POST", "/api/vision", json.dumps(request), headers)
            response = conn.getresponse()
            return response.status, json.loads(response.read())
        finally:
            conn.close()

    def test_confirmation_origin_and_session_required(self):
        for value, headers, expected in (
            (payload(share=False), {}, 400),
            (payload(), {"Origin":"https://example.test"}, 403),
            (payload(), {"X-Reef-Session":"fake"}, 403),
        ):
            self.assertEqual(self.post(value, **headers)[0], expected)
        self.provider.ask_image.assert_not_called()
        status, result = self.post(payload())
        self.assertEqual(status, 200)
        self.assertEqual(result["text"], "Looks like a test image.")
        self.provider.ask_image.assert_called_once()
        self.provider.ask.assert_not_called()

    def test_preview_refuses_vision(self):
        self.session.chatgpt = None
        self.assertEqual(self.post(payload())[0], 403)
        self.provider.ask_image.assert_not_called()
