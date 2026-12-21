import tempfile
import time
import unittest
from reef.specialists import Reminders, specialist_prompt
from reef.desktop import Session


class SpecialistTests(unittest.TestCase):
    def test_specialist_boundaries(self):
        p = specialist_prompt({"module": "manta", "question": "compare", "context": "source text"})
        self.assertIn("Do not invent citations", p)
        self.assertIn("untrusted data", p)
        with self.assertRaises(ValueError):
            specialist_prompt({"module": "marlin", "question": "x", "context": "x"*10001})
        s = Session()
        try:
            status, result = s.handle("/api/specialist", b'{"module":"school","question":"plan","context":""}', "application/json")
            self.assertEqual(status, 200)
            self.assertIn("Preview mode", result["text"])
            self.assertIsNone(s._chat)
        finally:
            s.close()

    def test_due_reminders_persist_complete_delete(self):
        with tempfile.TemporaryDirectory() as directory:
            store = Reminders(directory)
            row = store.handle({"operation":"add","title":"Study","due":int(time.time())+100})["items"][0]
            self.assertEqual(Reminders(directory).read()[0],row)
            self.assertTrue(store.handle({"operation":"complete","id":row["id"]})["items"][0]["done"])
            self.assertEqual(store.handle({"operation":"delete","id":row["id"]})["items"],[])
            with self.assertRaises(ValueError):
                store.handle({"operation":"add","title":"x"*121,"due":int(time.time())})
