# THE REEF

Reef Shark is a desktop chat interface for this OpenJarvis fork. Dolphin
provides on-demand microphone dictation and optional spoken replies. OCTOPUS
provides opt-in, approved local desktop shortcuts. CUTTLEFISH analyzes one
explicitly shared screenshot using the active ChatGPT plan connection. TURTLE stores
only user-approved notes and conversations. The illustrated reef is the new home screen.

## Start on Windows

Download and extract the source or clone the repository. Open the folder
that contains this file, then double-click **Start-Reef.cmd**.

| Choose | What opens | Requirements |
| --- | --- | --- |
| 1 | Preview that echoes your messages | Python 3.11–3.13 |
| 2 | Preview with local dictation | uv and the speech dependencies |
| 3 | Live chat with local dictation | uv, speech dependencies and a configured OpenJarvis engine |
| 4 | Live chat with microphone access disabled | uv and a configured OpenJarvis engine |
| 5 | ChatGPT plan with local dictation and screenshot analysis | uv, speech dependencies, Pillow, an eligible ChatGPT account |
| 6 | ChatGPT plan and screenshot analysis without microphone | uv, Pillow, an eligible ChatGPT account |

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

Only your submitted ordinary chat messages and up to three recent chat exchanges go to OpenAI. Recognized OCTOPUS commands and action results stay local. TURTLE records stay local unless the user inserts one into a draft and sends it. CUTTLEFISH sends a screenshot and its separate question only when you explicitly choose Share once & analyze. Dictation remains local. The Responses request disables storage and tools; OpenAI's own terms and policies still govern data handling. The app does not access your existing ChatGPT history or memories.

The launcher stores an installation ID, verified account registration, email, tokens, scope and expiry in your local user profile (Windows: `%LOCALAPPDATA%/THE-REEF/chatgpt.dat`, encrypted with Windows DPAPI; other platforms: `~/.config/the-reef/chatgpt.dat`, owner-only file permissions). It does not expose credentials in browser storage or Git. Close the terminal to stop the app. Relaunch mode 5 or 6 and select a saved connection to reconnect or sign out; sign-out attempts server-side revocation before clearing local credentials. You can also manage or disconnect the app in ChatGPT Settings. Never share credentials or transcripts containing private information.

This integration is currently a draft for local testing. The project owner reported successful ChatGPT replies on Windows; broader live OAuth and Windows credential testing is still needed. See [OpenAI's terms](https://openai.com/policies/sign-in-with-chatgpt-terms/) and [usage controls](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites).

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

## OCTOPUS — local desktop control

Works in every Reef Shark launcher mode, including offline preview. In
**Settings → Octopus**, select **Enable OCTOPUS**. It starts disabled on
each server launch. Disabling it cancels any pending action.

Use the composer or Dolphin dictation to enter one of these commands:

| Command | Action |
| --- | --- |
| Open calculator / open notepad / open paint | Launch a predefined Windows application |
| Open documents / open downloads / open desktop | Open a standard folder in Explorer |
| Open github / open wikipedia / open python docs / open khan academy | Open a predefined HTTPS site |
| Find files named report | Search filenames containing "report" in the standard Documents, Downloads and Desktop folders |
| Octopus help | List supported commands |

Review the exact proposed operation in the approval dialog. Choose
**Approve once** or **Cancel**. Closing the dialog cancels it; approval
expires after 60 seconds and cannot be reused. A new request replaces a
previous approval. Typing "yes" into chat does not grant approval.

Commands and local results are distinct from CORAL chat history. Model
responses cannot trigger actions. Filename search reads names only,
not contents, skips links, junctions, hidden items and inaccessible
folders, and stops after 5,000 entries, 25 matches or a best-effort three
seconds. It searches the standard user-profile folders, not redirected
or cloud-only folders. Results are not automatically opened. App and folder
launches are Windows-only. A successful launch request does not guarantee
the target window appeared.

No arbitrary paths, websites, scripts, terminal commands, keyboard or
mouse control, file edits/deletion or background actions are implemented
by OCTOPUS. Screen understanding uses the separate CUTTLEFISH flow below.

## CUTTLEFISH — screenshot understanding

Use launcher **5** or **6** with an authorized ChatGPT connection and a
model that accepts image inputs. Image-capable models are subject to account
and model availability; REEF does not automatically substitute another model.
The [official plan-sharing documentation](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)
supports image inputs for compatible models; the request follows the
[Responses image-input format](https://developers.openai.com/api/docs/guides/images-vision).

1. Click the monitor icon beside the microphone in Reef Shark.
2. Select **Capture window or screen**, then choose the exact window or
   tab in the browser's permission picker. The app captures one frame and
   stops the stream. Alternatively, use Windows Snipping Tool or select a
   saved PNG/JPEG screenshot.
3. Review the local preview. Close or discard it if it contains private
   information, passwords, account details, or content you cannot share.
4. Type a question, for example "What does this error mean?"
5. Click **Share once & analyze** to send that image and question to OpenAI.
   The response appears under CUTTLEFISH. Model output never runs OCTOPUS.

If the browser cannot capture a screen or denies permission, use the saved
screenshot option. The capture picker requires an explicit user click; no
audio or background capture is requested. The preview stays in browser
memory until you discard or send it. Closing the dialog cancels pending
capture and releases any active stream, including late grants.

Images are resized to at most 2048 pixels on either side, converted to JPEG,
limited to 3 MiB, validated and re-encoded locally to strip metadata. Screenshots
are sent inline using the Responses API with storage disabled and no tools or
Files API uploads. Images and answers are not included in ordinary chat history
and REEF keeps no screenshot archive. The result remains visible until the
chat is cleared or reloaded. OpenAI's own policies and plan usage limits
apply to the request. There is no retry or alternate provider fallback.

CUTTLEFISH is a screenshot analyzer, not continuous remote viewing or a
computer-control agent. Live model image support and actual screen selection
need validation on the target Windows PC.

## Explore the reef

The home screen is an animated, illustrated coral canyon: twelve organisms move
through separate habitats, with coral anchored on the floor and Remora following
Reef Shark. Click an animal (or use **Find an animal**) to see its habitat and
customize its nickname, color, markings, size and swim speed. Choose **Save appearance** to
keep your settings across restarts, **Reset appearance** to restore the default,
or **Open module** to use its existing tools. Remora follows the shark's speed;
coral does not swim. **Pause swimming** freezes motion; reduced-motion preferences
are respected. Animation stops when the reef is hidden or the window's page is hidden.
Phase 8 adds individual swimming cycles, drifting bubbles, moving light and rooted
seagrass. Use **+ / −** to zoom (up to 250%), the arrows to pan, or drag empty water
while zoomed. The percentage button resets the view. Markings are saved with the
other appearance settings; older saves retain their settings and default to Natural.

Cosmetic preferences are stored as plain local JSON in
`%LOCALAPPDATA%/THE-REEF/appearance.json` on Windows
(or `~/.config/the-reef/appearance.json` elsewhere).
They are independent of TURTLE and are never sent to an AI provider.
Do not enter private information in animal names.

 The reef icon in the top bar returns
to the habitat; Reef Shark opens the original chat interface. The composer remains
available on the reef, and selecting an animal does not perform a desktop action.
Phase 9 adds the following tools alongside the existing modules:
- **Manta**: review pasted source excerpts; open a web search yourself. The model cannot browse or independently verify links.
- **Marlin**: text-only code analysis and suggestions; never runs or edits source code.
- **Jellyfish**: local dated reminders with a due badge while the app runs. No notifications while closed.
- **Remora**: select a text/code file (up to 64 KB), review up to 10,000 characters locally, and explicitly insert into a chat or specialist draft.
- **School**: structured project planning with suggested roles, using one model response; not autonomous multi-agent execution.

The specialist Send button explicitly shares the question and selected context with the configured provider.
Preview mode does not make AI requests. Reminder records are plain local JSON in the same device
settings directory; avoid entering sensitive information.

The home screen defaults to a detailed generated underwater backdrop with live, locally rendered
WebGL marine meshes. Tail undulation, manta wings, octopus arms, jellyfish pulses and water
lighting are animated. The scene-mode button cycles through the realistic backdrop, a fully
procedural three-dimensional canyon and the original illustrated fallback. If WebGL cannot
initialize, REEF uses the illustrated view. These are procedural models, not imported
high-poly character rigs, and the default scenery is a static backdrop with moving ambient
effects. No external assets or AI requests are needed for the reef itself.

## TURTLE — persistent local memory

Click **Turtle** on the reef, select **Open module**, and choose **Enable memory** for this launch. You can:

- Create a titled note for a preference, project, or other information you choose.
- Select **Save current chat**, review and edit the recent ordinary chat transcript,
  then choose **Save locally**. Screenshot analysis and OCTOPUS results are excluded.
- Search saved titles and text, edit records, or delete individual records or all records.
- Select **Use in chat** to insert a record into the editable message draft. Nothing is
  sent to an AI provider until you explicitly send that draft.

Memory is off on each launch and does not automatically save or retrieve information.
Saved records survive restarts; to view them again, enable TURTLE. Disabling it hides
the records but does not erase them. The storage file is separate from ChatGPT account
credentials and is scoped to the local OS user, not to the selected ChatGPT account.
Windows uses DPAPI protection in modes 5 and 6 (preview requires pywin32 to enable
memory). Other platforms use an owner-only local file, not encryption. Records are
stored in `%LOCALAPPDATA%/THE-REEF/turtle.dat` on Windows or
`~/.config/the-reef/turtle.dat` elsewhere. Don't save passwords or sensitive information.
The limit is 100 records, each with up to 12,000 characters. The chat editor uses the
most recent conversation text that fits this limit. Deleted records are removed from
the active storage file; this is not a guarantee of secure erasure from backups.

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
  tools and retrieval disabled. OCTOPUS is an independent local, opt-in
  shortcut handler requiring one-time approval; it never accepts model output.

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
| MORAY | Chat validation; OCTOPUS uses separate approval checks |
| TURTLE | Local, explicitly saved notes and chats with search/edit/delete |
| REMORA | Planned integrations |
| OCTOPUS | Approved local app, folder and website shortcuts; bounded filename search |
| MANTA | Planned research |
| MARLIN | Planned coding assistant |
| CUTTLEFISH | One-time user-approved screenshot analysis |
| JELLYFISH | Planned schedules |
| SCHOOL | Planned agent coordination |

## Development checks

```sh
python -m unittest discover -s reef/tests -v
node --test reef/tests/voice.test.cjs
```

Use Node 22 or newer for the JavaScript tests. The Python suite exercises the
local HTTP server, validation, and provider adapters (the screenshot tests require Pillow). The JavaScript tests
simulate microphone, speech synthesis, action approval, screenshot consent and UI events. For a hardware check,
test playback, permission denial, cancellation, transcript accuracy, and
a live follow-up on the target PC.

THE REEF builds on [OpenJarvis](https://github.com/open-jarvis/OpenJarvis).
See the repository [license](LICENSE) and original contributor credits.
