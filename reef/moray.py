"""MORAY's initial boundary: validate chat requests; deny tool invocation."""

MAX_MESSAGE_LENGTH = 16000


def validate_message(message: str) -> str:
    """Validate the only supported operation: text chat."""
    if not isinstance(message, str):
        raise TypeError("Expected a text message.")
    message = message.strip()
    if not message:
        raise ValueError("Enter a message first.")
    if len(message) > MAX_MESSAGE_LENGTH:
        raise ValueError("Message exceeds the 16,000-character limit.")
    return message
