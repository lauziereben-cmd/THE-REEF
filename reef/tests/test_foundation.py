import unittest
from unittest.mock import MagicMock, patch

from reef.coral import Coral, OpenJarvisProvider, PreviewProvider
from reef.ecosystem import MODULES
from reef.moray import validate_message


class CoralTests(unittest.TestCase):
    def test_preview_label(self):
        self.assertIn("Preview mode", Coral(PreviewProvider()).ask("hello"))

    def test_empty(self):
        with self.assertRaises(ValueError):
            Coral(PreviewProvider()).ask("  ")

    def test_limit(self):
        with self.assertRaises(ValueError):
            Coral(PreviewProvider()).ask("x" * 16001)

    def test_provider_contract(self):
        jarvis = MagicMock()
        jarvis.Jarvis.return_value.ask.return_value = "Hello"
        with patch.dict("sys.modules", {"openjarvis": jarvis}):
            coral = Coral(OpenJarvisProvider(model="example-model"))
            self.assertEqual(coral.ask("hi"), "Hello")
            jarvis.Jarvis.assert_called_once_with(model="example-model")
            jarvis.Jarvis.return_value.ask.assert_called_once_with(
                "hi", agent=None, tools=[], context=False
            )
            coral.close()
            jarvis.Jarvis.return_value.close.assert_called_once()

    def test_policy_rejects_non_text(self):
        with self.assertRaises(TypeError):
            validate_message({"tool": "shell"})

    def test_policy_normalizes_whitespace(self):
        self.assertEqual(validate_message("  hi  "), "hi")

    def test_unique_modules(self):
        self.assertEqual(len({m[0] for m in MODULES}), 12)
