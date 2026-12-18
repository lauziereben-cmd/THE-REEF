# THE REEF — phase 1

Intelligence is an ecosystem.

THE REEF builds an animal-inspired personal assistant ecosystem on the
OpenJarvis foundation. Upstream OpenJarvis remains intact; its Apache-2.0
license and contributor credits remain in the repository. This directory
adds original prototype code rather than renaming or replacing upstream APIs.

## Start REEF SHARK

From the repository root, with Python 3.11–3.13 and Tkinter available:

```powershell
py -3.12 -m reef.desktop
```

Preview is offline and returns clearly labeled sample responses, not AI output.

To enable the real AI, first review the upstream setup instructions in
README.md and configure an inference provider. Run in the repository using
the OpenJarvis environment:

```powershell
uv run python -m reef.desktop --live
```

You may specify a configured model using `--model MODEL_NAME`. Live chat
uses the inference engine configured by OpenJarvis, which may be remote;
review its privacy and configuration settings before sending private text.
OpenJarvis may also retain telemetry according to its configuration.

The adapter takes only text and explicitly disables agent tools and memory
context. This is not a complete security sandbox. No microphone, screen
capture, desktop automation, or external app permissions are exposed by the
new REEF SHARK prototype. Upstream features are not changed by this branch.

## Ecosystem

| Module | Responsibility | Status |
|---|---|---|
| CORAL | Model provider boundary | Starter |
| REEF SHARK | Desktop chat | Prototype |
| MORAY | Chat input validation and no-tool boundary | Starter |
| DOLPHIN | Voice and wake word | Planned |
| TURTLE | User-controlled memory | Planned |
| REMORA | Integrations | Planned |
| OCTOPUS | Permission-gated workflows | Planned |
| MANTA | Research | Planned |
| MARLIN | Coding | Planned |
| CUTTLEFISH | Creative assistance | Planned |
| JELLYFISH | Scheduled services | Planned |
| SCHOOL | Agent coordination | Planned |

## Verification

Run from the repository root:

```powershell
python -m unittest discover -s reef/tests -v
```

These tests verify the preview, validation and mocked SDK contract. Live
inference and native Windows GUI behavior require local integration testing.
The upstream frontend and Tauri app are retained; a future phase will decide
how the original Reef Shark interface will integrate with those components.

Before adding tools or automation, require explicit per-capability user
permission, audit visibility, revocation, and a stop control. Never bypass
OS, school, parental, or application-level access restrictions.
