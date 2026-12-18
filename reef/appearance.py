"""Device-local cosmetic settings; never supplied to an AI provider."""
import json
import os
from pathlib import Path
import tempfile

SPECIES = frozenset("shark dolphin manta marlin turtle cuttlefish octopus jellyfish remora coral moray school".split())
COLORS = frozenset(("natural", "lagoon", "violet", "gold", "rose"))
PATTERNS = frozenset(("natural", "bands", "speckles", "glow"))
DEFAULT = {"nickname": "", "color": "natural", "size": 100, "speed": 100, "pattern": "natural"}
MAX_BYTES = 8192


def validate(animal, value):
    if animal not in SPECIES or not isinstance(value, dict) or set(value) not in (set(DEFAULT), set(DEFAULT) - {"pattern"}):
        raise ValueError("Invalid animal customization.")
    nickname, color, size, speed = (value[key] for key in ("nickname", "color", "size", "speed"))
    pattern = value.get("pattern", "natural")
    if (not isinstance(nickname, str) or len(nickname) > 24 or
            any(not c.isprintable() for c in nickname) or color not in COLORS or pattern not in PATTERNS or
            type(size) is not int or not 75 <= size <= 125 or
            type(speed) is not int or not 50 <= speed <= 150):
        raise ValueError("Invalid appearance settings.")
    return {"nickname": nickname.strip(), "color": color, "size": size, "speed": 100 if animal == "coral" else speed, "pattern": pattern}


class Appearance:
    def __init__(self, directory):
        self.file = Path(directory) / "appearance.json"

    def read(self):
        try:
            with self.file.open("rb") as stream:
                data = stream.read(MAX_BYTES + 1)
            if len(data) > MAX_BYTES:
                return {}
            values = json.loads(data)
            if not isinstance(values, dict):
                return {}
            return {key: validate(key, value) for key, value in values.items()}
        except (OSError, ValueError, TypeError, KeyError):
            return {}

    def save(self, payload):
        animal = payload["animal"]
        value = validate(animal, payload["appearance"])
        looks = self.read()
        if value == DEFAULT:
            looks.pop(animal, None)
        else:
            looks[animal] = value
        self.file.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        fd, temp = tempfile.mkstemp(dir=self.file.parent, prefix="appearance-")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as stream:
                json.dump(looks, stream, ensure_ascii=True)
            os.replace(temp, self.file)
        finally:
            if os.path.exists(temp):
                os.unlink(temp)
        return looks
