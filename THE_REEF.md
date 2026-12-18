# THE REEF

Reef Shark is a desktop chat interface for this OpenJarvis fork. Dolphin
provides on-demand microphone dictation and optional spoken replies.

## Start on Windows

Download and extract the source or clone the repository. Open the folder
that contains this file, then double-click **Start-Reef.cmd**.

| Choose | What opens | Requirements |
| --- | --- | --- |
| 1 | Preview that echoes your messages | Python 3.11–3.13 |
| 2 | Preview with local dictation | uv and the speech dependencies |
| 3 | Live chat with local dictation | uv, speech dependencies and a configured OpenJarvis engine |
| 4 | Live chat with microphone access disabled | uv and a configured OpenJarvis engine |
| 5 | ChatGPT plan with local dictation | uv, speech dependencies, an eligible ChatGPT account |
| 6 | ChatGPT plan without microphone | uv and an eligible ChatGPT account |

The launcher opens a separate Microsoft Edge window where available and
otherwise uses your default browser. Keep the terminal open. Closing the
window releases the microphone. Press **Ctrl+C in the terminal** to stop
the local server. If the window does not open, use the printed local URL.

The first uv run may download dependencies. For setup, see the
[uv installation guide](https://docs.astral.sh/uv/getting-started/installation/)
and [OpenJarvis setup](README.md#installation). To check your configured
engine, run `uv run jarvis doctor` from the repository root. Live mode uses
your existing provider settings and can incur provider charges. Preview
does not require a provider or an API key.

## Use your ChatGPT plan (experimental)

Modes 5 and 6 use OpenAI's documented [open-source sign-in flow](https://developers.openai.com/siwc/token-sharing-open-source), not a separately billed API key or a ChatGPT browser cookie. Eligibility is decided by OpenAI. If you are under 18, obtain your parent or guardian's permission before using the connection.

1. Select **6** initially, or **5** for microphone dictation.
2. Read the notice in the terminal, then choose **N** to continue with ChatGPT.
3. Sign in on the official OpenAI page and review the requested permissions; approve plan usage only if you wish.
4. Return to the launcher and choose a model from the account's returned list.
5. Send a test message. The **ChatGPT plan** indicator identifies the active provider. Settings → Session shows the account and a Manage usage link.

This shares your existing plan's usage allowance, not unlimited additional requests. Review credit and usage settings in ChatGPT before using the connection. REEF never silently switches to an API key or a different provider after a denial. When usage runs out, stop and check your usage settings. No background requests are made.

### Privacy and account controls

Only your submitted messages and up to three recent exchanges go to OpenAI. Dictation remains local. The Responses request disables storage and tools; OpenAI's own terms and policies still govern data handling. The app does not access your existing ChatGPT history or memories.

The launcher stores an installation ID, verified account registration, email, tokens, scope and expiry in your local user profile (Windows: `%LOCALAPPDATA%/THE-REEF/chatgpt.dat`, encrypted with Windows DPAPI; other platforms: `~/.config/the-reef/chatgpt.dat`, owner-only file permissions). It does not expose credentials in browser storage or Git. Close the terminal to stop the app. Relaunch mode 5 or 6 and select a saved connection to reconnect or sign out; sign-out attempts server-side revocation before clearing local credentials. You can also manage or disconnect the app in ChatGPT Settings. Never share credentials or transcripts containing private information.

This integration is currently a draft for local testing. The live OAuth and inference flow has not yet been verified on Windows. See [OpenAI's terms](https://openai.com/policies/sign-in-with-chatgpt-terms/) and [usage controls](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites).

## Talk to Reef Shark

1. For a first microphone test, choose **2**. Select the microphone and
   allow access if prompted. Use a recent version of Edge or Chrome.
2. Speak for up to 30 seconds. Select **Done** to transcribe or **Cancel**
   to discard. Escape or hiding the window during a recording also discards it.
3. Review the transcript in the message box. Edit it and press **Enter**
   or the send arrow. **Shift+Enter** adds a line.
4. Open **Settings → Dolphin** to choose and test an installed local voice.
   Select **Voice replies** to read new replies aloud. **Read aloud** plays
   a single answer. Use **Stop speaking** or Escape to interrupt playback.
5. For real model responses, quit the preview and start **5** or **6** for an authorized ChatGPT plan, or **3** after configuring OpenJarvis. Use the plus button to clear the conversation and draft.

### How data moves

- Microphone access starts only on request. The browser records one clip at
  a time. There is no wake word or background listener.
- The browser sends finished clips to the loopback server. Dolphin uses
  OpenJarvis's Faster Whisper backend on the CPU. First use may download the
  multilingual `base` model. That backend uses a temporary audio file which it
  attempts to remove after transcription. THE REEF keeps no audio archive.
- Dictation only fills the draft. Speech synthesis uses voices that the
  browser identifies as local. If none are available, install a system speech
  voice or try Edge. Text chat remains available.
- Live mode sends your submitted message and up to three recent exchanges
  from the current window to the configured provider, which may be remote.
  Prior turns are limited to 6,000 characters and omitted as needed to fit
  the 16,000-character prompt limit. Preview echoes messages locally.
- Clearing or reloading resets the window's history. Your OpenJarvis and
  provider settings govern any telemetry or retained requests.
- The server binds to 127.0.0.1 on a random port. It checks host, origin
  and a per-launch token on writes. Local processes can reach the server.
  Keep it on a trusted machine. CORAL requests direct text responses with
  tools and retrieval disabled. No desktop automation is enabled.

## Command line

Run from the source checkout. On Windows you can use `py -3.12` in place of
`python` for the first command.

```sh
python -m reef.desktop
uv run --extra speech python -m reef.desktop --voice
uv run --extra speech python -m reef.desktop --live --voice
uv run python -m reef.desktop --live
```

Use `--model MODEL_NAME` with live mode to select a configured model, or
`--no-open` to print the address without starting a browser. The earlier
Tkinter interface remains available with `python -m reef.classic` when
Tkinter is installed. The upstream OpenJarvis UI and commands are unchanged.

## Ecosystem

| Component | Scope |
| --- | --- |
| CORAL | Preview, OpenJarvis and ChatGPT plan provider interface |
| REEF SHARK | Desktop chat, session controls and animated shark |
| DOLPHIN | Local dictation, transcript review and voice playback |
| MORAY | Chat validation and no-tool policy |
| TURTLE | Planned user-controlled memory |
| REMORA | Planned integrations |
| OCTOPUS | Planned workflows |
| MANTA | Planned research |
| MARLIN | Planned coding assistant |
| CUTTLEFISH | Planned creative tools |
| JELLYFISH | Planned schedules |
| SCHOOL | Planned agent coordination |

## Development checks

```sh
python -m unittest discover -s reef/tests -v
node --test reef/tests/voice.test.cjs
```

Use Node 22 or newer for the JavaScript tests. The Python suite exercises the
local HTTP server, validation, and provider adapters. The JavaScript tests
simulate microphone, speech synthesis and UI events. For a hardware check,
test playback, permission denial, cancellation, transcript accuracy, and
a live follow-up on the target PC.

THE REEF builds on [OpenJarvis](https://github.com/open-jarvis/OpenJarvis).
See the repository [license](LICENSE) and original contributor credits.
