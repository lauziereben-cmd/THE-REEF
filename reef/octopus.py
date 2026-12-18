"""Opt-in, local-only desktop shortcuts. Model responses are never commands."""
from dataclasses import dataclass
import os
from pathlib import Path
import re
import secrets
import stat
import subprocess
import sys
import time
import webbrowser

APPS = {"calculator": ("Calculator", "calc.exe"),
        "notepad": ("Notepad", "notepad.exe"),
        "paint": ("Paint", "mspaint.exe")}
FOLDERS = {"documents": "Documents", "downloads": "Downloads", "desktop": "Desktop"}
SITES = {
    "github": ("GitHub", "https://github.com/"),
    "wikipedia": ("Wikipedia", "https://www.wikipedia.org/"),
    "python docs": ("Python documentation", "https://docs.python.org/3/"),
    "khan academy": ("Khan Academy", "https://www.khanacademy.org/"),
}
HELP = (
    "OCTOPUS commands: open calculator, open notepad, open paint, "
    "open documents, open downloads, open desktop, open github, "
    "open wikipedia, open python docs, open khan academy, "
    "or find files named REPORT. Each action requires approval."
)


class ActionError(Exception):
    """Only safe, local status messages."""


@dataclass(frozen=True)
class Action:
    kind: str
    target: str

    @property
    def description(self):
        if self.kind == "app":
            return "Launch Windows " + APPS[self.target][0]
        if self.kind == "folder":
            return "Open your " + FOLDERS[self.target] + " folder"
        if self.kind == "site":
            name, url = SITES[self.target]
            return "Open " + name + " in your browser (" + url + ")"
        return ("Find filenames containing “" + self.target +
                "” in your regular Desktop, Documents and Downloads folders. "
                "Only filenames are inspected; results stay in this window.")


def parse_command(text):
    """Recognize only explicit user commands, not embedded text or model output."""
    text = text.strip()
    if text.startswith("/"):
        text = text[1:]
    lower = text.casefold()
    if lower == "octopus help":
        return HELP
    match = re.fullmatch(r"(?:please )?open ([a-z][a-z ]{0,50})(?: please)?[.!]?", lower)
    if match:
        target = match.group(1).strip()
        if target.endswith(" please"):
            target = target[:-7].strip()
        if target.startswith("my "):
            target = target[3:]
        aliases = {"the calculator": "calculator", "the notepad": "notepad",
                   "file explorer": "documents", "the documents folder": "documents",
                   "documents folder": "documents", "downloads folder": "downloads",
                   "desktop folder": "desktop"}
        target = aliases.get(target, target)
        for kind, catalog in (("app", APPS), ("folder", FOLDERS), ("site", SITES)):
            if target in catalog:
                return Action(kind, target)
        return HELP
    match = re.fullmatch(r"(?:please )?find files named (.+)", text, flags=re.IGNORECASE)
    if match:
        term = match.group(1).strip()
        if (not 1 <= len(term) <= 80 or any(ch in term for ch in '/\\:*?"<>|')
                or any(ord(ch) < 32 for ch in term)):
            return "Enter a plain filename fragment, not a path or wildcard."
        return Action("find", term)
    if lower.startswith(("open ", "please open ", "find files", "please find files")):
        return HELP
    return None


def plain_path(path):
    """Exclude links, junctions, hidden entries and special files."""
    try:
        meta = path.lstat()
        attributes = getattr(meta, "st_file_attributes", 0)
        return (not path.name.startswith(".") and not stat.S_ISLNK(meta.st_mode)
                and not attributes & (getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400)
                                      | getattr(stat, "FILE_ATTRIBUTE_HIDDEN", 2)))
    except OSError:
        return False


def search_names(term, home=None, max_entries=5000, max_results=25, seconds=3):
    home = Path.home() if home is None else Path(home)
    matches = []
    scanned = 0
    skipped = 0
    end = time.monotonic() + seconds
    truncated = False
    for label in FOLDERS.values():
        root = home / label
        if not plain_path(root) or not root.is_dir():
            skipped += 1
            continue
        stack = [root]
        while stack:
            if scanned >= max_entries or time.monotonic() >= end or len(matches) >= max_results:
                truncated = True
                break
            directory = stack.pop()
            if not plain_path(directory):
                continue
            try:
                with os.scandir(directory) as entries:
                    for entry in entries:
                        if scanned >= max_entries or time.monotonic() >= end or len(matches) >= max_results:
                            truncated = True
                            break
                        scanned += 1
                        path = Path(entry.path)
                        if not plain_path(path):
                            continue
                        if entry.is_dir(follow_symlinks=False):
                            stack.append(path)
                        elif entry.is_file(follow_symlinks=False) and term.casefold() in entry.name.casefold():
                            matches.append(str(path.relative_to(home)))
            except OSError:
                skipped += 1
        if truncated:
            break
    result = "Matching files (filename search only):\n" + "\n".join(sorted(matches)) if matches else "No matching filenames found in the folders searched."
    if truncated:
        result += "\nSearch stopped at its time, scan or result limit."
    if skipped:
        result += "\nSome folders were unavailable, redirected, or unreadable."
    return result


def execute(action):
    """Only static actions, no shell, file execution, content reads, or arbitrary URLs."""
    if action.kind == "find":
        return search_names(action.target)
    if action.kind == "site":
        if not webbrowser.open(SITES[action.target][1]):
            raise ActionError("Your browser did not accept the shortcut.")
        return "Requested " + SITES[action.target][0] + " in your browser."
    if sys.platform != "win32":
        raise ActionError("Application and folder shortcuts currently require Windows.")
    if action.kind == "app":
        root = Path(os.environ.get("SystemRoot", r"C:\Windows"))
        executable = root / "System32" / APPS[action.target][1]
        if not executable.is_file():
            raise ActionError("This Windows application was not found.")
        subprocess.Popen([str(executable)], shell=False, cwd=str(executable.parent))
        return "Requested " + APPS[action.target][0] + " to open."
    if action.kind == "folder":
        path = Path.home() / FOLDERS[action.target]
        if not plain_path(path) or not path.is_dir():
            raise ActionError("This standard folder is unavailable or redirected.")
        os.startfile(str(path), "explore")
        return "Requested your " + FOLDERS[action.target] + " folder to open."
    raise ActionError("Unsupported desktop action.")


class Octopus:
    def __init__(self):
        self.enabled = False
        self.pending = None

    def set_enabled(self, value):
        if type(value) is not bool:
            raise ActionError("Invalid OCTOPUS setting.")
        self.pending = None
        self.enabled = value
        return {"enabled": value}

    def propose(self, action):
        self.pending = None
        if not self.enabled:
            return {"text": "OCTOPUS is off. Enable it in Settings → Octopus to use local shortcuts.",
                    "local": True}
        token = secrets.token_urlsafe(32)
        self.pending = (token, time.monotonic() + 60, action)
        return {"local": True, "action": {"id": token, "description": action.description}}

    def resolve(self, token, approve):
        if type(approve) is not bool or not isinstance(token, str):
            raise ActionError("Invalid approval.")
        if not self.enabled or not self.pending:
            raise ActionError("No active desktop approval.")
        expected, expires, action = self.pending
        if not secrets.compare_digest(token, expected):
            raise ActionError("This approval does not match the pending action.")
        self.pending = None
        if time.monotonic() >= expires:
            raise ActionError("Approval expired. Ask for the action again.")
        if not approve:
            return {"local": True, "text": "Desktop action cancelled."}
        try:
            return {"local": True, "text": execute(action)}
        except OSError:
            raise ActionError("Windows could not complete the requested shortcut.") from None
