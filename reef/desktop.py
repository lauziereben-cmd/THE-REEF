"""REEF SHARK: a small Windows-friendly desktop prototype."""
import argparse
import queue
import threading
import tkinter as tk
from tkinter import ttk

from .coral import Coral, OpenJarvisProvider, PreviewProvider
from .ecosystem import MODULES
from .moray import MAX_MESSAGE_LENGTH

BG, PANEL, FG, MUTED, ACCENT = "#081b29", "#102a3b", "#e4f5fa", "#8cb2bf", "#43dbcc"


def run(preview: bool, model: str | None) -> None:
    window = tk.Tk()
    window.title("THE REEF · Reef Shark")
    window.geometry("1000x650")
    window.minsize(700, 450)
    window.configure(bg=BG)
    jobs = queue.Queue()
    results = queue.Queue()
    pending = False

    def worker():
        coral = None
        try:
            coral = Coral(PreviewProvider() if preview else OpenJarvisProvider(model))
            mode = "Preview mode" if preview else "OpenJarvis provider initialized"
            results.put(("ready", mode))
            while True:
                message = jobs.get()
                if message is None:
                    break
                try:
                    results.put(("reply", coral.ask(message)))
                except Exception:
                    results.put((
                        "error",
                        "Request failed. Check your model configuration and try again.",
                    ))
        except Exception:
            results.put((
                "fatal",
                "Provider unavailable. Check the setup instructions in THE_REEF.md.",
            ))
        finally:
            if coral:
                coral.close()

    sidebar = tk.Frame(window, bg=PANEL, padx=20, pady=20)
    sidebar.pack(side="left", fill="y")
    tk.Label(
        sidebar, text="THE REEF", font=("Segoe UI", 24, "bold"), bg=PANEL, fg=ACCENT
    ).pack(anchor="w")
    tk.Label(sidebar, text="Ecosystem", bg=PANEL, fg=MUTED, pady=15).pack(anchor="w")
    for name, _, stage in MODULES:
        tk.Label(
            sidebar, text=f"{name}  ·  {stage}", bg=PANEL,
            fg=FG if stage == "Starter" else MUTED, pady=4
        ).pack(anchor="w")

    main = tk.Frame(window, bg=BG, padx=25, pady=22)
    main.pack(side="left", expand=True, fill="both")
    tk.Label(
        main, text="REEF SHARK", font=("Segoe UI", 23, "bold"), bg=BG, fg=FG
    ).pack(anchor="w")
    status = tk.StringVar(
        value="Connecting..." if not preview else "Starting preview..."
    )
    tk.Label(main, textvariable=status, bg=BG, fg=ACCENT).pack(anchor="w", pady=(0, 16))
    chat = tk.Text(
        main, wrap="word", state="disabled", bg=PANEL, fg=FG,
        relief="flat", padx=16, pady=16, font=("Segoe UI", 12)
    )
    chat.pack(fill="both", expand=True)
    chat.tag_configure("speaker", foreground=ACCENT, font=("Segoe UI", 11, "bold"))
    composer = tk.Frame(main, bg=BG)
    composer.pack(fill="x", pady=(12, 0))
    entry = ttk.Entry(composer, font=("Segoe UI", 12))
    entry.pack(side="left", fill="x", expand=True, ipady=6)

    def append(who, value):
        chat.configure(state="normal")
        chat.insert("end", who + "\n", "speaker")
        chat.insert("end", value + "\n\n")
        chat.configure(state="disabled")
        chat.see("end")

    def send(event=None):
        nonlocal pending
        if pending or str(button["state"]) == "disabled":
            return
        message = entry.get().strip()
        if not message:
            return
        if len(message) > MAX_MESSAGE_LENGTH:
            status.set("Message is too long.")
            return
        entry.delete(0, "end")
        append("YOU", message)
        pending = True
        button.configure(state="disabled")
        status.set("Working...")
        jobs.put(message)

    button = ttk.Button(composer, text="Send", command=send, state="disabled")
    button.pack(side="left", padx=(8, 0))
    entry.bind("<Return>", send)

    def poll():
        nonlocal pending
        try:
            while True:
                kind, value = results.get_nowait()
                if kind == "ready":
                    status.set(value)
                    button.configure(state="normal")
                elif kind == "fatal":
                    status.set("Connection unavailable")
                    append("SYSTEM", value)
                else:
                    append("REEF SHARK" if kind == "reply" else "SYSTEM", value)
                    status.set("Preview mode" if preview else "Ready")
                    pending = False
                    button.configure(state="normal")
        except queue.Empty:
            pass
        window.after(100, poll)

    def close():
        jobs.put(None)
        window.destroy()

    introduction = (
        "This is an offline interface preview."
        if preview
        else (
            "Messages are sent to your configured OpenJarvis provider. "
            "Desktop actions and memory retrieval are disabled."
        )
    )
    append("REEF SHARK", "Welcome to THE REEF. " + introduction)
    window.protocol("WM_DELETE_WINDOW", close)
    threading.Thread(target=worker, daemon=True).start()
    window.after(100, poll)
    window.mainloop()


def main():
    parser = argparse.ArgumentParser(description="THE REEF desktop prototype")
    parser.add_argument(
        "--live", action="store_true", help="Use your configured OpenJarvis provider"
    )
    parser.add_argument("--model", help="Optional OpenJarvis model override")
    args = parser.parse_args()
    run(not args.live, args.model)


if __name__ == "__main__":
    main()
