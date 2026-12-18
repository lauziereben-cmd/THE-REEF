import tempfile
import unittest
from pathlib import Path
from reef.appearance import Appearance, DEFAULT, validate


class AppearanceTests(unittest.TestCase):
    def test_saved_and_reset_across_launches(self):
        with tempfile.TemporaryDirectory() as directory:
            store = Appearance(directory)
            self.assertEqual(store.read(), {})
            look = dict(DEFAULT, nickname="Glider", color="violet", size=115, speed=80)
            store.save({"animal": "manta", "appearance": look})
            self.assertEqual(Appearance(directory).read(), {"manta": look})
            store.save({"animal": "manta", "appearance": DEFAULT})
            self.assertEqual(store.read(), {})

    def test_invalid_and_anchored(self):
        for look in (dict(DEFAULT, size=999), dict(DEFAULT, color="script"), dict(DEFAULT, nickname="x"*25), dict(DEFAULT, speed=True)):
            with self.assertRaises(ValueError):
                validate("shark", look)
        self.assertEqual(validate("coral", dict(DEFAULT, speed=150))["speed"], 100)

    def test_corrupt_file_falls_back(self):
        with tempfile.TemporaryDirectory() as directory:
            store = Appearance(directory)
            store.file.write_text("broken", encoding="utf-8")
            self.assertEqual(store.read(), {})

    def test_old_appearance_migrates_without_losing_preferences(self):
        with tempfile.TemporaryDirectory() as directory:
            store = Appearance(directory)
            store.file.write_text('{"shark":{"nickname":"Mako","color":"rose","size":110,"speed":120}}', encoding="utf-8")
            self.assertEqual(store.read()["shark"], dict(DEFAULT, nickname="Mako", color="rose", size=110, speed=120))
            with self.assertRaises(ValueError):
                validate("shark", dict(DEFAULT, pattern="unknown"))
