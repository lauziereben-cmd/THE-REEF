"""Turtle storage and loopback tests; no real memories or cloud calls."""
import json
from pathlib import Path
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from unittest.mock import MagicMock

from reef.turtle import Turtle, MemoryErrorSafe
from reef.desktop import ReefServer, Session


def note(identity=None, title="Project", body="THE REEF", kind="note"):
    return {"id": identity, "title": title, "body": body, "kind": kind}


class TurtleTests(unittest.TestCase):
    def test_opt_in_persistence_edit_delete_and_clear(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp) / "memory"
            first = Turtle(directory)
            with self.assertRaises(MemoryErrorSafe):
                first.handle("save", note())
            self.assertFalse(directory.exists())
            first.handle("settings", {"enabled": True})
            self.assertFalse(first.file.exists())
            records = first.handle("save", note())["records"]
            identity = records[0]["id"]
            self.assertEqual(records[0]["body"], "THE REEF")
            first.handle("settings", {"enabled": False})
            with self.assertRaises(MemoryErrorSafe):
                first.handle("list", {})
            second = Turtle(directory)
            self.assertFalse(second.enabled)
            self.assertEqual(second.handle("settings", {"enabled":True})["records"][0]["id"], identity)
            updated = second.handle("save", note(identity, body="Updated"))["records"]
            self.assertEqual(len(updated), 1)
            self.assertEqual(updated[0]["body"], "Updated")
            self.assertEqual(second.handle("delete", {"id":identity}), {"records":[]})
            second.handle("save", note(kind="chat"))
            self.assertEqual(second.handle("clear", {"confirm": True}), {"records":[]})
            self.assertFalse(second.file.exists())

    def test_invalid_requests_do_not_create_storage(self):
        with tempfile.TemporaryDirectory() as temp:
            engine = Turtle(temp)
            engine.handle("settings", {"enabled":True})
            for value in (note(title=""), note(body="x"*12001), note(kind="unknown"),
                          note(identity="../../file"), note(identity="missing"), note(body=None)):
                with self.assertRaises(MemoryErrorSafe):
                    engine.handle("save", value)
            self.assertFalse(engine.file.exists())


class MemoryEndpointTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        provider = MagicMock()
        self.provider = provider
        self.session = Session(chatgpt=provider)
        self.session.turtle = Turtle(directory.name)
        self.server = ReefServer(self.session)
        thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval":.01})
        thread.start()
        self.addCleanup(thread.join, 2)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def post(self, path, payload, **extra):
        conn = HTTPConnection(*self.server.server_address, timeout=4)
        try:
            headers = {"Content-Type":"application/json", "Origin":self.server.origin,
                       "X-Reef-Session":self.server.token} | extra
            conn.request("POST", "/api/turtle/" + path, json.dumps(payload), headers)
            response = conn.getresponse()
            return response.status, json.loads(response.read())
        finally:
            conn.close()

    def test_memory_requires_origin_token_and_opt_in_no_provider_calls(self):
        self.assertEqual(self.post("save", note())[0], 400)
        self.assertEqual(self.post("settings", {"enabled":True}, Origin="https://example.test")[0], 403)
        self.assertEqual(self.post("settings", {"enabled":True}, **{"X-Reef-Session":"bad"})[0], 403)
        self.assertEqual(self.post("settings", {"enabled":True})[0], 200)
        status, result = self.post("save", note())
        self.assertEqual(status, 200)
        self.assertEqual(result["records"][0]["title"], "Project")
        self.assertEqual(self.post("list", {})[1], result)
        self.provider.ask.assert_not_called()
        self.provider.ask_image.assert_not_called()
