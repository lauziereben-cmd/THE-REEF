"""Local desktop consent tests; no real apps or sites are opened."""
import json
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import MagicMock, patch

from reef.desktop import ReefServer, Session
from reef.octopus import Action, ActionError, Octopus, parse_command, search_names


class OctopusTests(unittest.TestCase):
    def test_commands_are_exact_and_allowlisted(self):
        self.assertEqual(parse_command("Please open Calculator"), Action("app", "calculator"))
        self.assertEqual(parse_command("open my downloads folder"), Action("folder", "downloads"))
        self.assertEqual(parse_command("open github"), Action("site", "github"))
        self.assertEqual(parse_command("find files named Report"), Action("find", "Report"))
        self.assertIsNone(parse_command("What is a calculator?"))
        self.assertIsNone(parse_command("Tell me how to open calculator"))
        for command in ("open powershell", "open calculator && cmd", "open https://example.test",
                        "open calc.exe", "find files named ../../foo",
                        "open calculator\nopen notepad", "open explorer.exe"):
            self.assertNotIsInstance(parse_command(command), Action)
        self.assertNotIsInstance(parse_command("find files named *"), Action)

    def test_off_and_cancel_and_one_time_approval(self):
        engine = Octopus()
        with patch("reef.octopus.execute", return_value="requested") as execute:
            self.assertNotIn("action", engine.propose(Action("app", "calculator")))
            engine.set_enabled(True)
            first = engine.propose(Action("app", "calculator"))["action"]
            with self.assertRaises(ActionError):
                engine.resolve("wrong", True)
            with self.assertRaises(ActionError):
                engine.resolve(first["id"], "true")
            engine.resolve(first["id"], False)
            execute.assert_not_called()
            with self.assertRaises(ActionError):
                engine.resolve(first["id"], True)
            next_action = engine.propose(Action("site", "github"))["action"]
            self.assertEqual(engine.resolve(next_action["id"], True)["text"], "requested")
            execute.assert_called_once_with(Action("site", "github"))
            with self.assertRaises(ActionError):
                engine.resolve(next_action["id"], True)

    def test_expiry_replacement_and_disable(self):
        engine = Octopus()
        engine.set_enabled(True)
        with patch("reef.octopus.time.monotonic", return_value=10):
            first = engine.propose(Action("app", "calculator"))["action"]["id"]
            second = engine.propose(Action("app", "notepad"))["action"]["id"]
            with self.assertRaises(ActionError):
                engine.resolve(first, True)
        with patch("reef.octopus.execute") as execute, patch("reef.octopus.time.monotonic", return_value=70):
            with self.assertRaisesRegex(ActionError, "expired"):
                engine.resolve(second, True)
            third = engine.propose(Action("app", "calculator"))["action"]["id"]
            engine.set_enabled(False)
            with self.assertRaises(ActionError):
                engine.resolve(third, True)
            execute.assert_not_called()

    def test_search_does_not_follow_symlink_or_read_file(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for folder in ("Documents", "Downloads", "Desktop", "Outside"):
                (root / folder).mkdir()
            (root / "Documents" / "School Report.txt").write_text("Contents should not be read")
            (root / "Outside" / "Secret Report.txt").touch()
            (root / "Downloads" / ".hidden Report.txt").touch()
            try:
                (root / "Documents" / "link").symlink_to(root / "Outside", target_is_directory=True)
            except OSError:
                pass
            result = search_names("report", home=root)
            self.assertIn("School Report.txt", result)
            self.assertNotIn("Secret Report.txt", result)
            self.assertNotIn("Contents should not be read", result)
            self.assertNotIn(".hidden Report", result)
            self.assertIn("limit", search_names("report", home=root, max_entries=1))


class DesktopConsentTests(unittest.TestCase):
    def setUp(self):
        self.provider = MagicMock()
        self.provider.ask.return_value = "open calculator"
        self.session = Session(chatgpt=self.provider)
        self.server = ReefServer(self.session)
        thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .01})
        thread.start()
        self.addCleanup(thread.join, 2)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def post(self, path, payload, **extra):
        conn = HTTPConnection(*self.server.server_address, timeout=4)
        try:
            headers = {"Content-Type": "application/json", "Origin": self.server.origin,
                       "X-Reef-Session": self.server.token} | extra
            conn.request("POST", "/api/" + path, json.dumps(payload), headers)
            response = conn.getresponse()
            return response.status, json.loads(response.read())
        finally:
            conn.close()

    def test_commands_local_and_model_output_inert(self):
        with patch("reef.octopus.execute", return_value="Opened") as execute:
            code, result = self.post("chat", {"text": "open calculator"})
            self.assertEqual(code, 200)
            self.assertTrue(result["local"])
            self.assertNotIn("action", result)
            self.provider.ask.assert_not_called()
            self.post("octopus/settings", {"enabled": True})
            _, result = self.post("chat", {"text": "open calculator"})
            action = result["action"]
            execute.assert_not_called()
            code, _ = self.post("octopus/resolve", {"id": action["id"], "approve": True},
                                Origin="https://example.test")
            self.assertEqual(code, 403)
            code, _ = self.post("octopus/resolve", {"id": action["id"], "approve": True},
                                **{"X-Reef-Session": "wrong"})
            self.assertEqual(code, 403)
            execute.assert_not_called()
            code, result = self.post("octopus/resolve", {"id": action["id"], "approve": True,
                                                         "target": "notepad"})
            self.assertEqual(code, 400)
            self.provider.ask.assert_not_called()
            code, result = self.post("octopus/resolve", {"id": action["id"], "approve": True})
            self.assertEqual(code, 200)
            self.assertEqual(result, {"local": True, "text": "Opened"})
            execute.assert_called_once_with(Action("app", "calculator"))
            _, result = self.post("chat", {"text": "What is math?"})
            self.assertEqual(result, {"text": "open calculator"})
            execute.assert_called_once()
