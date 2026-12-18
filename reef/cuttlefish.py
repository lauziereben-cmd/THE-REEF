"""Validate and sanitize one explicitly shared screenshot. No screen capture here."""
import base64
import binascii
import io
import json

MAX_IMAGE_BYTES = 3 * 1024 * 1024
MAX_DIMENSION = 2048
MAX_QUESTION = 2000
MAX_VISION_REQUEST = (MAX_IMAGE_BYTES * 4 // 3) + MAX_QUESTION * 6 + 1024
PREFIX = "data:image/jpeg;base64,"


class VisionError(ValueError):
    """A fixed user-facing validation error; never contains screenshot data."""


def validate_screenshot(data):
    try:
        request = json.loads(data.decode("utf-8"))
        if (not isinstance(request, dict) or set(request) != {"question", "image", "share"}
                or request["share"] is not True):
            raise VisionError("Explicit screenshot sharing confirmation is required.")
        question = request["question"]
        if not isinstance(question, str) or not 1 <= len(question.strip()) <= MAX_QUESTION:
            raise VisionError("Enter a screenshot question up to 2,000 characters.")
        image = request["image"]
        if not isinstance(image, str) or not image.startswith(PREFIX):
            raise VisionError("Choose a valid screenshot.")
        value = image[len(PREFIX):]
        if not value or len(value) > MAX_IMAGE_BYTES * 4 // 3:
            raise VisionError("Screenshot is too large. Choose a smaller image.")
        raw = base64.b64decode(value, validate=True)
        if not raw or len(raw) > MAX_IMAGE_BYTES:
            raise VisionError("Screenshot is too large. Choose a smaller image.")
    except VisionError:
        raise
    except (ValueError, TypeError, KeyError, binascii.Error):
        raise VisionError("Invalid screenshot request.") from None

    try:
        from PIL import Image
    except ImportError:
        raise VisionError("Screenshot support is missing. Restart using the updated launcher mode 5 or 6.") from None
    try:
        # Validate before decoding; intentionally accept only single-frame JPEG.
        with Image.open(io.BytesIO(raw), formats=["JPEG"]) as source:
            if not (1 <= source.width <= MAX_DIMENSION and 1 <= source.height <= MAX_DIMENSION):
                raise VisionError("Screenshot dimensions exceed the supported size.")
            source.verify()
        with Image.open(io.BytesIO(raw), formats=["JPEG"]) as source:
            source.load()
            clean = source.convert("RGB")
            clean.info.clear()
            out = io.BytesIO()
            clean.save(out, "JPEG", quality=92)
        normalized = out.getvalue()
        if len(normalized) > MAX_IMAGE_BYTES:
            raise VisionError("Screenshot is too large after validation.")
    except VisionError:
        raise
    except Exception:
        raise VisionError("The screenshot could not be decoded. Choose another image.") from None
    return question.strip(), PREFIX + base64.b64encode(normalized).decode("ascii")
