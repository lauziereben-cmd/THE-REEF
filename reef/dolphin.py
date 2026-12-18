"""DOLPHIN handles one short, explicitly submitted recording at a time."""

from importlib.util import find_spec
from threading import Lock

MAX_AUDIO_BYTES = 2 * 1024 * 1024
AUDIO_FORMATS = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a"}


class Dolphin:
    def __init__(self):
        self._backend = None
        self._lock = Lock()

    @staticmethod
    def installed() -> bool:
        packages = ("openjarvis", "faster_whisper")
        return all(find_spec(name) is not None for name in packages)

    def transcribe(self, data: bytes, mime: str) -> str:
        if mime not in AUDIO_FORMATS or not 0 < len(data) <= MAX_AUDIO_BYTES:
            raise ValueError("Unsupported recording.")
        with self._lock:
            if self._backend is None:
                from openjarvis.speech.faster_whisper import FasterWhisperBackend

                self._backend = FasterWhisperBackend(
                    model_size="base", device="cpu", compute_type="int8"
                )
            result = self._backend.transcribe(data, format=AUDIO_FORMATS[mime])
            return result.text.strip()
