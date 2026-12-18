"""Minimal CORAL provider boundary. No tools or OS access are exposed."""
from typing import Protocol

from .moray import validate_message


class Provider(Protocol):
    def ask(self, message: str) -> str: ...

    def close(self) -> None: ...


class OpenJarvisProvider:
    """Use the upstream SDK without modifying or embedding its source."""

    def __init__(self, model: str | None = None):
        try:
            from openjarvis import Jarvis
        except ImportError as exc:
            raise RuntimeError(
                "OpenJarvis is not installed. Follow the README setup."
            ) from exc
        self._jarvis = Jarvis(**({"model": model} if model else {}))

    def ask(self, message: str) -> str:
        result = self._jarvis.ask(message, agent=None, tools=[], context=False)
        if not isinstance(result, str):
            raise RuntimeError("Unexpected response from OpenJarvis.")
        return result

    def close(self) -> None:
        self._jarvis.close()


class PreviewProvider:
    """Clearly labeled, offline UI preview; not an AI model."""

    def ask(self, message: str) -> str:
        return (
            f"Preview mode — received: {message}\n"
            "Connect OpenJarvis to enable AI replies."
        )

    def close(self) -> None:
        pass


class Coral:
    def __init__(self, provider: Provider):
        self.provider = provider

    def ask(self, message: str) -> str:
        return self.provider.ask(validate_message(message))

    def close(self) -> None:
        self.provider.close()
