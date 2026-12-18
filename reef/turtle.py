"""Explicitly saved, user-managed local memories. No automatic profiling or retrieval."""
import json
import os
from pathlib import Path
import sys
import tempfile
from datetime import datetime, timezone
from contextlib import contextmanager
import uuid

from .chatgpt import protected

MAX_RECORDS = 100
MAX_BODY = 12000
MAX_TITLE = 80
MAX_REQUEST = (MAX_BODY + MAX_TITLE) * 6 + 1024
MAX_STORE = 4 * 1024 * 1024


class MemoryErrorSafe(ValueError):
    """Fixed, safe user-facing storage error."""


def now():
    return datetime.now(timezone.utc).isoformat()


class Turtle:
    def __init__(self, directory=None):
        self.directory = Path(directory) if directory is not None else (
            Path(os.environ.get("LOCALAPPDATA", Path.home())) / "THE-REEF"
            if sys.platform == "win32" else Path.home() / ".config" / "the-reef"
        )
        self.file = self.directory / "turtle.dat"
        self.enabled = False

    @contextmanager
    def _locked(self):
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        with open(self.directory / "turtle.lock", "a+b") as lock:
            try:
                if sys.platform == "win32":
                    import msvcrt
                    lock.seek(0)
                    msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl
                    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except OSError:
                raise MemoryErrorSafe("Memory is busy in another REEF window. Try again.") from None
            yield

    def _read(self):
        if not self.file.exists():
            return []
        if self.file.stat().st_size > MAX_STORE:
            raise MemoryErrorSafe("The memory file exceeds the supported size.")
        records = json.loads(protected(self.file.read_bytes(), True))
        if not isinstance(records, list) or len(records) > MAX_RECORDS:
            raise MemoryErrorSafe("The memory file is invalid.")
        return records

    def _write(self, records):
        data = protected(json.dumps(records, ensure_ascii=False).encode())
        if len(data) > MAX_STORE:
            raise MemoryErrorSafe("Memory storage is full. Remove an old record first.")
        fd, path = tempfile.mkstemp(dir=self.directory)
        try:
            with os.fdopen(fd, "wb") as output:
                output.write(data)
                output.flush()
                os.fsync(output.fileno())
            os.replace(path, self.file)
        finally:
            if os.path.exists(path):
                os.unlink(path)

    def handle(self, operation, request):
        if not isinstance(request, dict):
            raise MemoryErrorSafe("Invalid memory request.")
        if operation == "settings":
            if set(request) != {"enabled"} or type(request["enabled"]) is not bool:
                raise MemoryErrorSafe("Invalid memory setting.")
            if request["enabled"]:
                if sys.platform == "win32":
                    try:
                        import win32crypt  # Protected Windows storage must be available.
                    except ImportError:
                        raise MemoryErrorSafe("Protected memory storage requires the updated ChatGPT launcher (mode 5 or 6).") from None
                with self._locked():
                    records = self._read()
                    self.enabled = True
                return {"enabled": True, "records": records}
            self.enabled = False
            return {"enabled": False, "records": []}
        if not self.enabled:
            raise MemoryErrorSafe("Enable TURTLE locally before using saved memory.")
        with self._locked():
            records = self._read()
            if operation == "list" and not request:
                return {"records": records}
            if operation == "save" and set(request) == {"id", "kind", "title", "body"}:
                identity, kind, title, body = (request[key] for key in ("id", "kind", "title", "body"))
                if (identity is not None and not isinstance(identity, str)) or kind not in ("note", "chat"):
                    raise MemoryErrorSafe("Invalid record type or identity.")
                if not isinstance(title, str) or not 1 <= len(title.strip()) <= MAX_TITLE:
                    raise MemoryErrorSafe("Enter a title of 1–80 characters.")
                if not isinstance(body, str) or not 1 <= len(body.strip()) <= MAX_BODY:
                    raise MemoryErrorSafe("Enter memory text of 1–12,000 characters.")
                existing = next((r for r in records if r["id"] == identity), None)
                if identity is not None and existing is None:
                    raise MemoryErrorSafe("This memory no longer exists. Reload the list.")
                if existing is None and len(records) >= MAX_RECORDS:
                    raise MemoryErrorSafe("Memory is full. Delete a record before saving another.")
                new = {"id": identity or uuid.uuid4().hex, "kind": kind, "title": title.strip(),
                       "body": body.strip(), "created": existing["created"] if existing else now(),
                       "updated": now()}
                records = [new] + [r for r in records if r["id"] != new["id"]]
                self._write(records)
                return {"records": records}
            if operation == "delete" and set(request) == {"id"} and isinstance(request["id"], str):
                filtered = [r for r in records if r["id"] != request["id"]]
                if len(filtered) == len(records):
                    raise MemoryErrorSafe("This memory no longer exists.")
                self._write(filtered)
                return {"records": filtered}
            if operation == "clear" and request == {"confirm": True}:
                if self.file.exists():
                    self.file.unlink()
                return {"records": []}
            raise MemoryErrorSafe("Invalid memory operation.")
