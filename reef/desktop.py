"""Launch the REEF SHARK desktop UI on a private loopback port."""

import argparse
import json
import os
import secrets
import subprocess
import sys
import threading
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .appearance import Appearance
from .chatgpt import Accounts, ChatGPTProvider, PlanError, select_account
from .coral import Coral, OpenJarvisProvider, PreviewProvider
from .cuttlefish import MAX_VISION_REQUEST, VisionError, validate_screenshot
from .dolphin import AUDIO_FORMATS, MAX_AUDIO_BYTES, Dolphin
from .ecosystem import MODULES
from .specialists import Reminders, specialist_prompt
from .moray import MAX_MESSAGE_LENGTH, validate_message
from .turtle import MAX_REQUEST as MAX_MEMORY_REQUEST, MemoryErrorSafe, Turtle
from .octopus import Action, ActionError, Octopus, parse_command

STATIC = Path(__file__).with_name("static")
ASSETS = {
    "/": ("index.html", "text/html"),
    "/reef.css": ("reef.css", "text/css"),
    "/shark.js": ("shark.js", "text/javascript"),
    "/app.js": ("app.js", "text/javascript"),
    "/reef-motion.js": ("reef-motion.js", "text/javascript"),
    "/reef-backdrop.webp": ("reef-backdrop.webp", "image/webp"),
    "/reef-3d.js": ("reef-3d.js", "text/javascript"),
    "/reef-art.js": ("reef-art.js", "text/javascript"),
}


MAX_CONTEXT = 6000


def chat_prompt(data, live):
    """Use at most three recent exchanges from this window for follow-ups."""
    request = json.loads(data.decode("utf-8"))
    message = validate_message(request["text"])
    if not live:
        return message
    history = request.get("history", [])
    if not isinstance(history, list) or len(history) > 3:
        raise ValueError("Invalid history")
    name = (
        "You are Reef Shark, the chat assistant in THE REEF. "
        "You can only respond with text. OCTOPUS handles explicit local shortcuts separately; your reply cannot execute any action."
    )
    prompt = f"User: {message}\nReef Shark:"
    if len(name) + len(prompt) + 2 > MAX_MESSAGE_LENGTH:
        return message
    context = ""
    for turn in reversed(history):
        question = validate_message(turn["question"])
        answer = validate_message(turn["answer"])
        pair = f"User: {question}\nReef Shark: {answer}\n"
        if len(context) + len(pair) > min(
            MAX_CONTEXT, MAX_MESSAGE_LENGTH - len(name) - len(prompt) - 2
        ):
            break
        context = pair + context
    return f"{name}\n\n{context}{prompt}"


class Session:
    """Keep SDK initialization, requests and cleanup on the same thread."""

    def __init__(self, live=False, model=None, voice=False, chatgpt=None):
        self.live = live or chatgpt is not None
        self.chatgpt = chatgpt
        self.model = model
        self.voice = Dolphin() if voice else None
        self._chat = Coral(chatgpt) if chatgpt else None
        self._worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="coral")
        self._busy = threading.Lock()
        self.octopus = Octopus()
        self.turtle = Turtle()
        self.appearance = Appearance(self.turtle.directory)
        self.reminders = Reminders(self.turtle.directory)

    def _ask(self, message):
        if self._chat is None:
            provider = (
                OpenJarvisProvider(self.model) if self.live else PreviewProvider()
            )
            self._chat = Coral(provider)
        return self._chat.ask(message)

    def handle(self, route, data, mime):
        if not self._busy.acquire(blocking=False):
            return 409, {"error": "Another request is still running."}
        try:
            if route == "/api/specialist":
                try:
                    message = specialist_prompt(json.loads(data.decode("utf-8")))
                except (ValueError, TypeError, KeyError):
                    return 400, {"error": "Enter a question and valid source/code context."}
                if not self.live:
                    return 200, {"text": "Preview mode — no AI request was made. Select live mode to use this specialist."}
                reply = self._worker.submit(self._ask, message).result()
                return 200, {"text": reply}
            if route == "/api/reminders":
                try:
                    return 200, self.reminders.handle(json.loads(data.decode("utf-8")))
                except (ValueError, TypeError, KeyError) as exc:
                    return 400, {"error": "Invalid reminder. Check title, date or item."}
                except OSError:
                    return 503, {"error": "Local reminder storage is unavailable."}
            if route == "/api/reef/appearance":
                try:
                    payload = json.loads(data.decode("utf-8"))
                    return 200, {"appearance": self.appearance.save(payload)}
                except (ValueError, TypeError, KeyError):
                    return 400, {"error": "Invalid appearance settings."}
                except OSError:
                    return 503, {"error": "Appearance could not be saved on this device."}
            if route.startswith("/api/turtle/"):
                try:
                    payload = json.loads(data.decode("utf-8"))
                    return 200, self.turtle.handle(route.rsplit("/", 1)[-1], payload)
                except MemoryErrorSafe as exc:
                    return 400, {"error": str(exc)}
                except (ValueError, TypeError, KeyError):
                    return 400, {"error": "Invalid memory request or storage format."}
            if route in ("/api/octopus/settings", "/api/octopus/resolve"):
                try:
                    request = json.loads(data.decode("utf-8"))
                    if not isinstance(request, dict):
                        raise ValueError()
                    if route.endswith("/settings"):
                        if set(request) != {"enabled"}:
                            raise ValueError()
                        return 200, self.octopus.set_enabled(request["enabled"])
                    if set(request) != {"id", "approve"}:
                        raise ValueError()
                    return 200, self.octopus.resolve(request["id"], request["approve"])
                except (ValueError, TypeError, KeyError):
                    return 400, {"error": "Invalid OCTOPUS request."}
            if route == "/api/vision":
                self.octopus.pending = None
                if self.chatgpt is None:
                    return 403, {"error": "CUTTLEFISH requires an authorized ChatGPT plan connection (mode 5 or 6)."}
                try:
                    question, image = validate_screenshot(data)
                except VisionError as exc:
                    return 400, {"error": str(exc)}
                reply = self._worker.submit(self.chatgpt.ask_image, question, image).result()
                if not isinstance(reply, str) or not reply.strip():
                    return 502, {"error": "No screenshot analysis was returned."}
                return 200, {"text": reply}
            if route == "/api/chat":
                try:
                    request = json.loads(data.decode("utf-8"))
                    command = parse_command(validate_message(request["text"]))
                    self.octopus.pending = None
                    if isinstance(command, Action):
                        return 200, self.octopus.propose(command)
                    if isinstance(command, str):
                        return 200, {"text": command, "local": True}
                    message = chat_prompt(data, self.live)
                except (ValueError, TypeError, KeyError):
                    return 400, {"error": "Enter a message of 1 to 16,000 characters."}
                reply = self._worker.submit(self._ask, message).result()
                if not reply.strip():
                    return 502, {"error": "Empty model reply. Try again."}
                return 200, {"text": reply}
            if route == "/api/transcribe" and self.voice is not None:
                transcript = self.voice.transcribe(data, mime)
                if not transcript:
                    return 422, {"error": "No words detected. Please record again."}
                return 200, {"text": transcript}
            return 403, {"error": "DOLPHIN dictation is disabled for this session."}
        except ActionError as exc:
            return 400, {"error": str(exc)}
        except PlanError as exc:
            return 503, {"error": str(exc)}
        except Exception:
            # Provider errors may contain credentials or private request bodies.
            if route in ("/api/chat", "/api/specialist"):
                return 503, {"error": "ChatGPT request failed. Check your connection." if self.chatgpt else "Check your OpenJarvis provider and model."}
            if route.startswith("/api/turtle/"):
                return 503, {"error": "Local memory storage could not be accessed."}
            if route == "/api/vision":
                return 503, {"error": "Screenshot analysis failed. Check your ChatGPT connection."}
            if route.startswith("/api/octopus/"):
                return 503, {"error": "Desktop shortcut failed."}
            return 503, {
                "error": "Transcription failed. Check speech setup and model download."
            }
        finally:
            self._busy.release()

    def close(self):
        if self._worker is None:
            return

        def finish():
            if self._chat is not None:
                self._chat.close()

        try:
            self._worker.submit(finish).result()
        finally:
            self._worker.shutdown()
            self._worker = None


class ReefServer(ThreadingHTTPServer):
    daemon_threads = False
    request_queue_size = 16

    def __init__(self, session, port=0):
        self.session = session
        self.token = secrets.token_urlsafe(32)
        super().__init__(("127.0.0.1", port), Handler)
        self.host = f"127.0.0.1:{self.server_port}"
        self.origin = "http://" + self.host

    def server_close(self):
        super().server_close()
        self.session.close()


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def log_message(self, *args):
        pass

    def _respond(self, status, body, mime="application/json"):
        if isinstance(body, dict):
            body = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        mic = "(self)" if self.server.session.voice else "()"
        display = "(self)" if self.server.session.chatgpt else "()"
        self.send_header(
            "Permissions-Policy", f"microphone={mic}, camera=(), geolocation=(), display-capture={display}"
        )
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; script-src 'self'; style-src 'self'; "
            "connect-src 'self'; img-src 'self' data:; "
            "frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        )
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _same_host(self):
        return self.headers.get_all("Host") == [self.server.host]

    def do_GET(self):
        if not self._same_host():
            return self._respond(403, {"error": "Invalid host."})
        if self.path == "/api/session":
            session = self.server.session
            return self._respond(200, {
                "live": session.live,
                "chatgpt": session.chatgpt is not None,
                "model": session.chatgpt.display_name if session.chatgpt else None,
                "account": session.chatgpt.profile.get("email") if session.chatgpt else None,
                "voice": session.voice is not None,
                "octopus": session.octopus.enabled,
                "vision": session.chatgpt is not None,
                "turtle": session.turtle.enabled,
                "token": self.server.token,
                "modules": MODULES,
                "appearance": session.appearance.read(),
                "reminders": session.reminders.read(),
                "limit": MAX_MESSAGE_LENGTH,
            })
        if self.path not in ASSETS:
            return self._respond(404, {"error": "Unknown endpoint."})
        filename, mime = ASSETS[self.path]
        self._respond(200, (STATIC / filename).read_bytes(), mime)

    def do_POST(self):
        if (
            not self._same_host()
            or self.headers.get_all("Origin") != [self.server.origin]
            or self.headers.get("X-Reef-Session") != self.server.token
        ):
            return self._respond(403, {"error": "Reopen THE REEF to reconnect."})
        if self.path not in ("/api/chat", "/api/transcribe", "/api/octopus/settings", "/api/octopus/resolve", "/api/vision",
                             "/api/turtle/settings", "/api/turtle/list", "/api/turtle/save",
                             "/api/turtle/delete", "/api/turtle/clear", "/api/reef/appearance", "/api/specialist", "/api/reminders"):
            return self._respond(404, {"error": "Unknown endpoint."})
        audio = self.path == "/api/transcribe"
        mime = self.headers.get_content_type()
        if mime not in (AUDIO_FORMATS if audio else {"application/json"}):
            return self._respond(415, {"error": "Unsupported format."})
        try:
            size = int(self.headers["Content-Length"])
        except (TypeError, ValueError):
            size = 0
        json_limit = (MAX_MESSAGE_LENGTH + MAX_CONTEXT) * 6 + 512
        limit = (MAX_AUDIO_BYTES if audio else MAX_VISION_REQUEST if self.path == "/api/vision"
                 else MAX_MEMORY_REQUEST if self.path.startswith("/api/turtle/")
                 else 2048 if self.path == "/api/reef/appearance" else json_limit)
        if (
            "Transfer-Encoding" in self.headers
            or len(self.headers.get_all("Content-Length", [])) != 1
            or not 0 < size <= limit
        ):
            return self._respond(413, {"error": "Invalid request length."})
        data = self.rfile.read(size)
        if len(data) != size:
            return self._respond(400, {"error": "Incomplete request."})
        self._respond(*self.server.session.handle(self.path, data, mime))


def open_window(url):
    if sys.platform == "win32":
        for folder in ("ProgramFiles(x86)", "ProgramFiles", "LocalAppData"):
            root = os.environ.get(folder)
            if not root:
                continue
            edge = Path(root) / "Microsoft/Edge/Application/msedge.exe"
            if edge.is_file():
                try:
                    subprocess.Popen([str(edge), "--app=" + url])
                    return
                except OSError:
                    continue
    webbrowser.open(url)


def main():
    parser = argparse.ArgumentParser(description="THE REEF desktop assistant")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--live", action="store_true", help="Use configured OpenJarvis")
    mode.add_argument("--chatgpt", action="store_true", help="Use an authorized ChatGPT plan")
    parser.add_argument("--model", help="Override the configured model in live mode")
    parser.add_argument("--voice", action="store_true", help="Enable local dictation")
    parser.add_argument("--no-open", action="store_true", help="Print the URL only")
    args = parser.parse_args()
    if args.voice and not Dolphin.installed():
        parser.error("Install speech support with uv sync --extra speech first.")
    provider = None
    if args.chatgpt:
        accounts = None
        try:
            accounts = Accounts()
            provider = ChatGPTProvider(accounts, select_account(accounts))
            provider.choose_model()
        except (Exception, KeyboardInterrupt) as exc:
            if accounts:
                accounts.close()
            if isinstance(exc, PlanError):
                parser.exit(1, str(exc) + "\n")
            parser.exit(1, "ChatGPT setup did not complete. Check the sign-in, network and setup instructions.\n")
    session = Session(args.live, args.model, args.voice, chatgpt=provider)
    with ReefServer(session) as server:
        print(f"THE REEF is running at {server.origin}/", flush=True)
        print("Keep this terminal open. Press Ctrl+C here to stop.", flush=True)
        if not args.no_open:
            open_window(server.origin + "/")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
