# Pishkar Labs

**An accessibility-first engine that lets an AI agent build, run and remember living 3D worlds.**

[![status](https://img.shields.io/badge/status-v0.1%20in%20development-1f6f78)](#project-status)
[![accessibility](https://img.shields.io/badge/accessibility-screen--reader%20first-f2b467)](#accessibility)
[![license](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)](LICENSE)

Pishkar Labs is an open-source research project and early-stage engine for agent-authored virtual worlds. A person describes a place, a role and a situation in ordinary language; an AI agent turns that request into a structured, rule-checked world. The world then runs on its own clock, with objects that have position and ownership, characters with their own paths, timed events, spatial sound, and choices that change what happens next.

The project is being developed in the open as **version 0.1**. It is not a finished game, a complete physics engine, or a claim that every part of the vision below already exists. It is the working foundation for that vision, published early so that developers, educators, scientists and blind users can inspect it, test it and help shape it.

> **Vision in one sentence:** give every person — especially blind and low-vision people — an accessible engine on which an agent can build diverse, 3D, personalized worlds for science education, simulated laboratories, entertainment and virtual life.

## Table of contents

- [Why this project exists](#why-this-project-exists)
- [Project status](#project-status)
- [What works in version 0.1](#what-works-in-version-01)
- [Try a world without a model](#try-a-world-without-a-model)
- [Quick start](#quick-start)
- [How a world works](#how-a-world-works)
- [Agent and model integration](#agent-and-model-integration)
- [Accessibility](#accessibility)
- [Science, laboratories and remote learning](#science-laboratories-and-remote-learning)
- [Entertainment and living worlds](#entertainment-and-living-worlds)
- [Virtual and augmented reality](#virtual-and-augmented-reality)
- [Architecture](#architecture)
- [Security, privacy and cost control](#security-privacy-and-cost-control)
- [Testing and verification](#testing-and-verification)
- [Roadmap](#roadmap)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)
- [Licensing](#licensing)

## Why this project exists

### Accessibility is the primary goal

Most 3D software, virtual worlds and game engines are designed around a mouse, a GPU, a screen and sight. Pishkar Labs starts from the opposite assumption: the world must be understandable and controllable through a semantic interface, a keyboard and a screen reader, with sound and graphics as optional enhancements rather than requirements.

That means:

- every important fact about the world has a text equivalent;
- position, facing direction, distance, altitude, obstacles, inventory and changes are available as readable status;
- a blind player can explore a preview before time starts, locate the nearest object with a radar-style announcement, inspect objects, give commands, converse freely, and pause the world;
- turning off graphics, sound, or both does not remove the ability to play;
- automatic accessibility checks are treated as a minimum, not as a substitute for testing with real screen readers and real people.

The project is developed by a blind developer who uses a screen reader daily. Accessibility is not a feature added at the end; it is the design constraint at the beginning.

### Reality-based science education

We want worlds that model real geography, physics, chemistry and hardware closely enough to teach how things actually behave. A learner should be able to change one variable, observe the consequence, inspect the numbers and compare two outcomes. A world should not allow impossible actions simply because an AI model wrote a convincing sentence: the model proposes, while deterministic rules and validated solvers decide what can happen.

### Laboratories where there are no laboratories

In remote areas and under difficult conditions, a school may have no chemistry bench, no electronics kit, no telescope and no safe place to repeat an experiment. A virtual laboratory can make those experiments available through a browser and a screen reader: change a resistor in a circuit, compare series and parallel current, test pH, watch runoff move downhill, heat water through a phase change, or inspect a hardware assembly piece by piece. The goal is not only to visualize a lab, but to make the underlying model inspectable, repeatable and honest about its limits.

### Entertainment, imagination and virtual life

Learning is not the only reason to build a world. People should be able to step into fictional or ideal worlds and live in them for a while: a storm-lit harbor, a snowbound castle, a train whose last stop vanished from the map. Intelligent agents should be able to create and run these worlds, populate them with characters who have independent goals and memories, and let the player's choices — or silence — change what happens next.

### Virtual and augmented reality, if we can build it well

Our long-term ambition includes virtual reality (VR) and augmented reality (AR). If we can bring the same world state, spatial audio, accessible semantic layer and agent-built content into immersive devices without sacrificing accessibility or scientific honesty, we want to do it. VR and AR are **not implemented** in version 0.1; they are a direction for later versions, not a present claim.

## Project status

**Version 0.1 is in active development.** The repository is publicly available under the [GNU Affero General Public License v3.0 or later](LICENSE). You may use, study, share and modify it freely; network and distribution uses must follow the AGPL source-sharing terms. A separate commercial license is available for proprietary use; see [Licensing](#licensing).

What that means in practice:

- The core loop works end to end in the repository: describe a world, receive a validated structured chapter from a configured model, explore it, run its clock, interact, save, replay and continue.
- The interface currently ships English strings. A browser-locale detection layer is in place and the model language is passed through a versioned contract, so additional interface and content languages can be added deliberately.
- Automated unit, integration and browser tests run without paid API calls, real credentials, user data or production services.
- Many parts of the long-term vision — full scientific simulation in every generated world, persistent multiplayer worlds, VR/AR, a complete visual asset pipeline and public hosting — are future work. They are described here so contributors can see the direction, not because they are finished.

## What works in version 0.1

### World builder

- Describe a world and an optional role in natural language.
- Four built-in starting seeds illustrate the intended range: a circuit laboratory, field geography, a chemistry bench and a living story world.
- The server asks the configured model for a strict JSON chapter, validates every field, rejects malformed or unsafe output, and returns a playable world.
- A failed or incomplete model response does not mutate the existing world; the player's text is preserved and the error is announced.

### Living rules and time

- The world has a tick clock. During preview time does not advance; once started, timed beats fire and actors move on their own even if the player does nothing.
- Entities have stable names, kinds, coordinates, altitude, descriptions, optional ownership, portability and boarding permission.
- The rule engine checks reach and line of movement, ownership, carried tools, altitude, closed doors, obstacles, mounted seats and attached controls.
- Every step follows a fixed order: input, movement and collision, tool effect, character decision, timed event and announcement.
- A player can speak or act freely, run local slash commands, choose numbered actions, inspect, approach, pick up, drop, use, mount, dismount, pause and resume.
- Every accepted action and chapter is recorded; a save is compact, deterministic and replayable without calling the model again.

### Three-dimensional presentation and spatial audio

- The browser renders a live 3D WebGL scene with a perspective camera, lighting, ground grid, fog, per-entity 3D shapes, selection rings, motion (pulse, spin, float), and billboard labels.
- If WebGL is unavailable, the same world falls back to a software 2D perspective renderer built from Three.js geometry projections.
- Optional ambient audio and sound effects use the Web Audio API; positional cues use HRTF panning and update as entities move.
- A beat may define a dedicated spatial sound signal with a source name, label and up to 16 frequencies; the same signal has a visible animated SVG representation so it is never the only channel.
- Optional browser speech reads the scene locally when a matching local voice is available; optional HeyGen narration is an explicit, cost-controlled action.
- `prefers-reduced-motion` is respected by the renderers and animations.

### Accessible interface

- Semantic landmarks, headings, labels, lists, fieldsets and buttons.
- Focus moves to the world title on chapter changes, focus returns predictably from movement mode, and Escape leaves the movement surface.
- `aria-live="polite"` announcements for normal changes and `role="alert"` for errors.
- A text status line always states east/north coordinates, altitude, facing direction, hand contents and whether the player is on foot or riding.
- A hidden description carries the scene and available choices for screen readers.
- Keyboard-only operation for every flow, including opening and saving JSON files, interacting with the world and running the local preview.

### Saving, accounts and external agents

- Download and reopen a JSON save directly in the browser; no account is required for guest play.
- Optional local account registration/sign-in in the private preview with trial credits, saved worlds, restore and replace.
- Optional Telegram OpenID Connect sign-in when a server-side bot configuration is present.
- A short-lived scoped grant lets an external agent observe one world and submit reviewed rename proposals. Automatic agent actions are intentionally not enabled. See [docs/byoa-v1.md](docs/byoa-v1.md).
- Optional server-side bridge integration for account mapping, balance, agents and staging model generation.

### Repository and quality

- TypeScript in strict mode, a browser-only core that does not depend on the UI, validation at boundaries and small focused modules.
- Vitest unit and integration tests, Playwright browser tests, axe-core accessibility checks, a built-artifact preview test and GitHub Actions CI.
- Explicit server-only configuration for model credentials, a hard cost ceiling per preview database, request limits and loopback-only paid routes.
- Documentation of science references and known model limits in [docs/science-sources.md](docs/science-sources.md).

## Try a world without a model

The world called **One Breath to the Tide** is included as [examples/harbor-tide.json](examples/harbor-tide.json). It is a complete demo chapter with timed events, moving characters, spatial sound signals, branching choices and a deterministic ending path.

1. Run the app locally (see [Quick start](#quick-start)).
2. Open **Open a save file**.
3. Choose `examples/harbor-tide.json`.
4. Read the preview, then press **Enter movement mode** to try the keyboard surface, or press **Start world**.
5. Try **Ambient sound** with headphones, or keep sound and graphics off and use only the text surface.
6. Pause time, download the save file, and open it again later — the recording replays the same events without a model call.

The sample is intentionally a complete hand-authored chapter, so it also works offline and in tests.

## Quick start

Requirements: Node.js 22.12 or later and npm.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:5173/labs/](http://127.0.0.1:5173/labs/).

Vite serves the interface. Creating a new world with a model requires the private Play API described in [Agent and model integration](#agent-and-model-integration). Opening a saved JSON file works without a model service.

### Build and preview locally

```sh
npm run typecheck
npm run test:unit
npx playwright install chromium
npm run test:e2e
npm run build
npm run test:preview
npm run preview
```

The built preview binds only to `127.0.0.1:4173` by default. Useful environment variables:

| Variable | Purpose |
| --- | --- |
| `LABS_PORT` | Loopback port for the preview server (default `4173`). |
| `LABS_DIST_DIR` | Use a fixed built directory instead of `dist/`. |
| `LABS_PREVIEW_KEY_FILE` | Absolute path to an owner-readable secret file outside the repository. When set, every route — pages, assets and API — requires HTTP Basic authentication with username `preview`. |
| `LABS_ORIGIN` | Externally authenticated HTTPS origin for account services. |
| `LABS_DATABASE_URL` | Separate Labs PostgreSQL database URL. Apply `apps/api/migrations/001_worlds.sql` there. |
| `LABS_STATE_DIR` | Local state directory for profiles and preview data (default `~/.local/state/labs`). |
| `LABS_TELEGRAM_CLIENT_ID`, `LABS_TELEGRAM_CLIENT_SECRET`, `LABS_TELEGRAM_ALLOWED_ID` | Server-only Telegram OIDC test bot configuration. |
| `LABS_BRIDGE_URL`, `LABS_BRIDGE_TOKEN` | Optional server-side bridge for account and agent mapping. |
| `LABS_ENABLE_PLAY=yes` with `LABS_PLAY_ENV_FILE` | Enables local loopback generation using the model key file at `LABS_PLAY_ENV_FILE` (default `~/.config/labs/model.env`). Requires the local preview origin. |
| `LABS_ENABLE_TEST_GENERATION=yes` with `LABS_TEST_GENERATION_CEILING` | Opt-in non-production fixture generation through the bridge. |

For a remote host, forward the loopback port through SSH instead of exposing it publicly. Replace `user@your-server` with your own SSH account and host:

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:4173:127.0.0.1:4173 user@your-server
```

Then open [http://127.0.0.1:4173/labs/](http://127.0.0.1:4173/labs/). In a shared-host deployment, set `LABS_PREVIEW_KEY_FILE` and keep the server bound to loopback; the preview gate requires Basic authentication on every route, including assets, API and callback paths. `deploy/Caddyfile.example` shows an optional reverse-proxy setup.

### Docker preview

On Linux with Docker, build and run the authenticated preview on loopback. `LABS_PREVIEW_KEY_FILE` is required inside the container; mount the existing owner-readable secret and run as its owner so permissions stay unchanged.

```sh
docker build -t labs:preview .
docker run -d --name labs-preview --restart unless-stopped \
  --user "$(id -u):$(id -g)" --read-only --tmpfs /tmp \
  --cap-drop ALL --security-opt no-new-privileges \
  -p 127.0.0.1:4173:4173 \
  --mount "type=bind,source=$HOME/.local/state/labs/preview.key,target=/run/labs-preview.key,readonly" \
  -e LABS_PREVIEW_KEY_FILE=/run/labs-preview.key labs:preview
```

## How a world works

A generated world is a validated `Chapter` plus a deterministic recording.

### Chapter contract

The model returns a strict JSON object. Extra fields are rejected. Human-readable text is bounded in length; coordinates are integers from `-20` to `20`; altitude is an integer from `0` to `20000` metres. The main fields are:

- `title`, `role`, `scene`, `goal`, `event`;
- `ambience`: one of `castle`, `aircraft`, `forest`, `sea`, `city`, `lab`;
- `entities`: 4–8 elements in a generated chapter (up to 32 in a chapter definition), each with `name`, `kind`, `description`, `x`, `z`, optional `y`, and optional visual fields `shape` (`orb`, `tower`, `ring`, `box`), `color` (`#rrggbb`) and `motion` (`pulse`, `spin`, `float`);
- `seat`: optional mount name for a world that starts mounted;
- `beats`: 6–10 timed phases used by the model workflow, each with `after` (seconds), `next`, `event`, optional `goal`, optional `cue`, optional `move` or `paths`, optional spatial `signal`, and 1–3 `choices`;
- `choices`: `label`, `target`, `result`, `next`, optional `cue`, optional `requires` and optional `action` (`left`, `right`, `forward`, `back`, `open`, `close`, `take`, `board`);
- `effects`: optional bounded list of relationship or door changes with a memory string.

Entity `kind` is one of `person`, `mount`, `tool`, `ground`, `door`, `item`, `place`, `control`. Ownership and permissions are checked before actions are accepted. For example, an item held by another person cannot be taken; a control owned by a vehicle follows that vehicle and remains available to the rider; a door blocks movement while closed; a person or mount cannot walk through an obstacle; a walking step cannot pass an altitude boundary; a mounted player cannot dismount at altitude.

### Recording and replay

A save file stores `version`, `subject`, `initial` (the validated initial chapter), `moves` and `savedAt`. A move is either a local command, a number of elapsed seconds, or a turn containing the free-text action and the accepted continuation chapter. Replaying re-validates every chapter and re-runs the same deterministic transitions. If the game was running when saved, replay advances up to one hour of absence, capped by the recording's total duration. Replaying never calls the model service.

### Validation boundary

All untrusted model output passes through the reader in `packages/contracts/src/play.ts` and the server route in `apps/api/src/play.ts` before it reaches the core. Rejected input includes:

- unknown or extra keys, wrong types, non-integer coordinates, out-of-range values, control characters;
- duplicate entity names or the reserved name `self`;
- scripts or URLs in fields such as `cue`, color values or text;
- missing targets, invalid `next` indices, absent actors in paths, invalid sound sources;
- malformed signals, oversized text, oversized save files or time jumps beyond the replay cap;
- arbitrary code, HTML, stylesheets or external asset URLs — the model only supplies data.

The model is never allowed to execute code or fetch arbitrary URLs on behalf of the world.

## Agent and model integration

Pishkar Labs is designed so a model or external agent can drive the same engine. The current implementation uses a server-side adapter around an OpenRouter-compatible chat completion endpoint, pinned to a configured model with structured JSON output. Model choice is an administrator setting in the local preview; no silent fallback to a different model is allowed when the chosen model is unavailable.

### Server-side Play API

- `POST /labs/api/v1/play` accepts `subject`, `role`, optional `context`, optional `locale` and (for account turns) `requestId`. It validates input, builds a minimal prompt from the current state, reserves budget, calls the model, validates the returned chapter and returns it. Paid routes are restricted to loopback requests with the expected local Host header and no forwarded headers.
- `POST /labs/api/v1/play/voice` synthesizes chapter narration with HeyGen Voice Turbo through the shared server credit. It validates text length and character set, checks the published tariff before reserving budget and refuses to proceed on pricing drift.
- `GET /labs/api/v1/play/model` and `PUT /labs/api/v1/play/model` expose the local preview model setting and remaining test ceiling to the loopback preview.

The browser sends the detected locale with the initial request. The current supported locale is `en`; the model instruction is generated in English and requires all human-readable strings to use that locale. Unsupported locale values are rejected at the API boundary. Adding another language later means adding it to the validated supported list, its instruction mapping and its client strings, while keeping saved worlds replayable.

### How the model is constrained

The system instruction asks for a living simulation, not a fixed story: independent character goals, a causal chain, timed events that continue without player input, choices that are immediately available, sensible ownership and distance rules, spatial sound cues, and strict JSON only. The server still treats the model as untrusted: it accepts only validated data, rejects a response that cannot be played, and never lets narrative prose change state directly.

The server enforces input-size limits, output validation, a shared trial cost ceiling, per-request reservation before dispatch, request-ID deduplication for account retries, and rate limits. Credentials stay server-side and are never sent to the browser.

### Bring your own agent (BYOA)

The v1 protocol lets an account owner save a copy of one active world and issue a short-lived grant (at most 15 minutes) bound to that session and world:

- `GET /labs/api/v1/agents/observation` returns a bounded view: world ID, mode, title, current cursor and each object's ID, kind, label and position. Wallet, private messages, other worlds and credentials are omitted.
- `POST /labs/api/v1/agents/proposals` lets a `suggest` grant submit a bounded rename proposal with `requestId` and `expectedRevision`. The owner reviews and accepts or rejects it; an accepted change is conditional on the original cursor still being current.
- Logout, session end, grant expiry or leaving the world revokes access.

Read [docs/byoa-v1.md](docs/byoa-v1.md) and the runnable client in [examples/observe-agent.mjs](examples/observe-agent.mjs).

## Accessibility

Accessibility is tested at three levels: automated checks, browser-level keyboard and screen-reader-surface tests, and honest limits.

### What a blind player can do without graphics, sound or a mouse

- Read a preview of the scene before time starts.
- Enter and leave a dedicated movement application surface with predictable focus.
- Move with `W/A/S/D`, turn with `Q/E`, cycle targets with `Tab` / `Shift+Tab`, inspect with `I`, approach with `G`, use or interact with `Space`, drop with `X`, dismount with `V`, advance one second with `.`, pause/resume with `P`, list choices with `L`, choose with number keys `1`–`9`, and open the free-text box with `T` or `Alt+Space`.
- Use slash commands for the same local actions: `/forward`, `/back`, `/left`, `/right`, `/radar`, `/next`, `/previous`, `/approach`, `/use`, `/drop`, `/leave`, `/inspect`, `/wait`.
- Hear or read the result of every action, including why an action is unavailable (too far away, belongs to someone else, hands full, wrong altitude, closed door, missing tool).
- Toggle local speech when a local English voice exists; use the same text surface when it does not.
- Pause time to read or think; resume when ready.
- Save, download and reopen the world as a JSON file.

### Focus and announcement rules

- Movement keys only act inside the movement surface, so typing in the free-text field or browsing with a screen reader does not move the character.
- The movement surface has `role="application"`, a label, and a described shortcut list.
- Normal status changes use `aria-live="polite"`, while errors use `role="alert"`.
- When speech is enabled, duplicate polite announcements are turned off for the spoken surface to reduce double reading; when speech is off, the same information remains in the polite live region.
- `prefers-reduced-motion` disables decorative motion and continuous scene animation.
- The canvas and waveform are `aria-hidden="true"`; no essential information exists only in pixels or sound.

### What is not yet verified

Automated axe checks and Playwright keyboard tests run in CI, but they do not replace testing with real screen readers and real people. The project still needs recorded human testing with NVDA on Firefox, JAWS on Chrome, VoiceOver on Safari/macOS/iOS and TalkBack on Chrome/Android, plus headphone listening tests for spatial audio. These remain explicit gates, not implied claims.

## Science, laboratories and remote learning

### Current status

Version 0.1 is the world engine and its accessibility layer. The active live world loop enforces spatial, ownership, timing, interaction and event rules, and can host teacher-authored or agent-authored science scenarios. The repository also contains a tested library of educational solvers in `packages/simulations` and documented reference results in [docs/science-sources.md](docs/science-sources.md). Those solvers are the reference layer for upcoming science packs and are not yet automatically injected into every generated world.

The verified reference modules cover:

- **Free fall and projectile motion** under constant gravity without drag, compared with analytical results.
- **Ohm's law and resistor networks** using ideal sources and linear resistors, with series/parallel reference cases.
- **Materials workshop** with lumped heat capacity, latent heat of fusion and vaporization for water/ice and simple layers, with explicit teaching simplifications.
- **pH calculation** for ideal aqueous acid, neutral and base samples at 25 °C within a declared concentration range.
- **Surface runoff** on a small closed teaching grid that moves water downhill while conserving total water.
- **Plant growth teaching model** scaled by the limiting factor of water and light.
- **Circuit, projectile, matter, network and race simulators** used by the legacy contract tests and the science references in [docs/science-sources.md](docs/science-sources.md).

Every solver has an explicit domain and returns a clear error outside it rather than guessing. Unknown chemical reactions, continuum fluid dynamics, semiconductor behavior, transients and full rigid-body dynamics are outside the current models. The engine principle is: an AI model may explain an ambiguity or suggest an experiment, but numbers and state changes are accepted only through validated rules and solvers.

### Direction

The next science steps are to bind these solvers to structured world packs, expose measurements, units, assumptions and uncertainty in the accessible HUD, let a learner change one variable and compare two runs, and validate each experiment against an independent reference as described in the planning notes and `docs/science-sources.md`. Remote-area laboratories are the motivating use case: a learner with a browser and a screen reader should be able to run an experiment that their school cannot physically provide.

## Entertainment and living worlds

Pishkar Labs also exists for joy and imagination. The same engine that can model a circuit bench can hold a harbor mystery, a snowbound castle, an aircraft cabin or a personal ideal world. The design goals for entertainment worlds are:

- characters pursue their own goals and move on the world clock, not only when the player speaks;
- the player can explore before starting time, then act freely through movement, speech and interaction;
- a choice or a silence has consequences that persist across scenes;
- memory includes what each character witnessed, ownership, commitments, resources and the state of doors or objects;
- worlds can be saved, branched, exported and shared as validated data;
- the model's narrative is a proposal that the deterministic core can check, so a convincing sentence cannot invent a pickup, skip a wall or teleport a character.

The included seeds and demo chapter are first examples of this range. Multi-session narrative memory, richer character cognition, generated visual assets and a shared world library are on the roadmap rather than finished features.

## Virtual and augmented reality

VR and AR are an explicit long-term goal, **not a v0.1 feature**. The project already separates world state from presentation, uses spatial audio with HRTF panning, and keeps a semantic text layer that does not depend on a screen. That architecture is intended to make future immersive renderers possible without breaking the accessible core. Any VR/AR work will need to preserve keyboard/screen-reader equivalence, scientific validity, reduced-motion options and honest performance on modest devices; if those conditions cannot be met, an immersive mode will not replace the existing accessible path.

## Architecture

```mermaid
flowchart TD
  Input["Keyboard, free-text turn and slash commands"] --> Core["Game core: time, rules and memory"]
  Packs["Validated chapters, data and solvers"] --> Check["Schema, permission and consistency checks"]
  Check --> Core
  Core --> State["Versioned state and accepted events"]
  State --> HUD["Semantic HUD and ARIA announcements"]
  State --> Audio["Web Audio spatial sound and speech"]
  State --> Visual["3D WebGL scene with 2D fallback"]
  State --> Save["Save, deterministic replay and JSON export"]
  Save --> Check
  State --> Bridge["Server bridge with bounded context and budget"]
  Bridge --> Model["Configured model service"]
  Bridge --> Agent["External agent with scoped grant"]
  Model --> Check
  Agent --> Check
  Identity["Account, session, grants and trial credits"] --> Bridge
```

### Source map

- `apps/web/` — browser interface, world seed picker, accessible HUD, 3D/2D renderers, Web Audio soundscape, local speech, optional HeyGen narration, account panel and model panel.
- `apps/web/src/play/` — the main v0.1 world builder (`Play.tsx`, `Controls.tsx`, `Media.tsx`, `MediaView.ts`, `MediaWebGL.ts`, `MediaAudio.ts`, `Voice.tsx`, `Profile.tsx`, `Admin.tsx`).
- `apps/web/src/i18n.ts` — browser-language preference matching and document language/direction application. Supported locales are intentionally explicit; English is the first shipped locale.
- `apps/web/src/audio/` — speech helper.
- `apps/api/` — Fastify server, loopback budget/safety boundary, validation routes, optional accounts, PostgreSQL world repository, BYOA grants, optional bridge and model adapters.
- `apps/api/src/integrations/play-model.ts` — server-side model prompt, request reservation, response parsing and the shared experiment ceiling.
- `apps/api/src/integrations/voice.ts` — careful HeyGen Voice Turbo synthesis with tariff verification before spending.
- `packages/contracts/` — shared chapter, snapshot, proposal, atlas and pack data contracts and generated validators.
- `packages/core/` — deterministic world rules, movement, event clock, context builder, replay, legacy world/expedition code.
- `packages/simulations/` — educational solver library and reference models.
- `tests/` — Vitest unit and integration tests, Playwright browser and built-preview tests, English demo chapter `tests/tide.ts` and JSON example `examples/harbor-tide.json`.
- `docs/` — BYOA protocol and science references/limits.
- `deploy/` — example proxy and service configuration.
- `planning/` — local planning documents (git-ignored; not part of the public release).

The core in `packages/core/src/play.ts` does not depend on React, the DOM, Three.js, audio, Telegram or the model provider. It takes a validated chapter and a command/time move, and returns a new state. This boundary is what makes deterministic replay, unit testing and future renderers possible.

## Security, privacy and cost control

- **Secrets stay server-side.** Model API keys and bridge tokens are read only by server startup code and are never sent to the browser, logs, test fixtures or the repository. CI scans the tree for private keys and OpenRouter token patterns.
- **Loopback preview by default.** The built preview binds to `127.0.0.1`. Paid Play routes additionally verify the request IP, Host header and absence of proxy forwarding headers.
- **Preview gate protects every route.** When `LABS_PREVIEW_KEY_FILE` is configured, Basic authentication is required for pages, assets, API and callback routes; hiding a panel is not treated as access control.
- **Session and browser hygiene.** Session cookies are `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS and scoped to `/labs`. State-changing requests check origin. Response headers include `no-store`, `nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` and a restrictive Content Security Policy for built pages.
- **Path and file safety.** Static asset names are allow-listed, built media paths are checked against real paths, hidden files and symlink escapes are rejected, uploaded JSON is bounded and validated, and malformed imports never replace a healthy save.
- **Model output is untrusted.** Only strict JSON contracts pass; no code, HTML, stylesheets or URLs from the model are executed. The model receives bounded context and cannot read account data or credentials.
- **Budget and retry safety.** Before dispatch, the server reserves the maximum expected cost in a local SQLite experiment ledger with a fixed ceiling. Simultaneous calls cannot exceed the ceiling. Account turns are deduplicated by owner and request ID, so retries after a timeout return the accepted result instead of charging twice. Voice synthesis verifies the published tariff and reserves per character before calling the provider.
- **No user data or production systems in tests.** Tests use synthetic chapters, fake model responses, fake voice bytes, in-memory databases or a disposable PostgreSQL database. Real account, paid model, wallet and deployment actions require separate explicit approval from the owner.
- **Private information is not published.** Local planning files, `.env*`, reports and private context are excluded from Git. Contributors must not paste credentials, private user content or personal data into issues, tests or README files.

## Testing and verification

The standard offline checks are defined in `package.json` and run in `.github/workflows/ci.yml`:

```sh
npm ci
npm run typecheck
npm run test:unit -- --maxWorkers=2
npm run test:e2e
npm run build
npm run test:preview
```

What the suite covers in v0.1:

- deterministic preview/time/branching/replay and invalid-input rejection;
- ownership, tools, mounted seats, attached controls, closed doors, altitude and impossible movement;
- model-prompt locale, input validation, loopback scope, model switching, budget reservation across concurrent processes, retries and account isolation;
- voice route restrictions, pinned provider request, tariff drift refusal and shared-credit limits;
- profile privacy, saved-world overwrite and logout behavior;
- browser keyboard play, movement surface focus, Escape, no-canvas mode, timed events, pause, model continuation context, voice caching, narrow viewport and automatic axe accessibility checks;
- browser-locale detection and English seed form behavior;
- built artifact loading under the Content Security Policy and private preview route protection;
- legacy science and contract tests for the reference solvers in `packages/simulations` and `packages/contracts`.

Tests do **not** call paid services. A passing automated suite is necessary but not sufficient: visual rendering is inspected by the developer, and human screen-reader and headphone checks remain separate evidence gates.

## Roadmap

The following is the working direction, not a promise of dates:

1. **Finish and harden v0.1** — stabilize the English public interface, documentation, sample worlds, locale architecture and accessible browser flows.
2. **Bring science solvers into living worlds** — structured experiment packs with units, sources, assumptions, uncertainty, two-run comparison, measurements in the HUD and strict refusal outside each model's valid domain.
3. **Grow the agent interface** — richer bounded context, memory across chapters and sessions, reviewed proposals that can do more than rename, and a documented schema so independent agents can build and run worlds.
4. **Deepen accessibility** — real screen-reader test records, better spatial audio cues, configurable speech and verbosity, keyboard remapping, text-first authoring tools and co-design with blind learners.
5. **Improve visual and media quality** — better procedural geometry, licensed real media with credits, asset indexing and honest performance budgets on ordinary hardware without requiring a GPU.
6. **Explore immersive modes** — WebXR/VR/AR prototypes only with equal access through the semantic layer and without sacrificing scientific validity.
7. **Community and publishing** — public issue templates, contribution guide, release process, safe hosting and reproducible example worlds.

## Known limitations

- **Not a complete physics or science engine.** The live world builder currently enforces rule-based spatial, ownership, time and event logic; full scientific simulation is not applied to every generated world yet. The verified solvers cover declared teaching ranges and omit many real-world effects.
- **Model-dependent creation.** Creating a brand-new world with an agent requires a configured model service and server credentials. Offline usage supports opening and replaying saved worlds.
- **Model quality is not guaranteed.** The server rejects invalid structure and impossible direct state changes, but narrative text can still describe something inaccurately; report such cases as bugs with the saved file.
- **No persistent server simulation or multiplayer.** A world runs in the browser; saves and replay reconstruct state. Multiplayer, shared persistent worlds and background server simulation are future work.
- **Stylized 3D, not photorealistic.** The WebGL scene uses procedural shapes, labels and lighting with a photographic/CSS backdrop; it is not a full asset pipeline or a photorealistic game engine.
- **VR/AR is not implemented.** It is a long-term ambition that depends on preserving accessibility and scientific honesty.
- **Single interface language.** Browser locale detection is implemented and the API passes a validated locale, but only English UI strings are shipped in this version; additional languages are planned.
- **Human accessibility validation is incomplete.** Automated tests and axe checks pass, but real screen-reader and headphone human testing still needs to be recorded for the release gate.
- **Some legacy modules remain.** Older simulation contracts and tests are kept for reference and migration checks while the active v0.1 world builder follows the newer Play contract. They are documented here rather than silently treated as live features.

## Contributing

Contributions are welcome, especially in areas that move the mission forward:

- **Blind and low-vision testers:** try the keyboard and screen-reader flows, report confusing announcements, focus traps and missing status.
- **Educators and scientists:** propose a small, inspectable experiment with a source, units, valid range, assumptions and an independent reference result.
- **Accessibility and audio developers:** improve spatial cues, speech controls, reduced-motion behavior and non-visual navigation.
- **Engine and agent developers:** improve deterministic world rules, memory, validation, replay and bounded BYOA proposals.
- **Writers and world designers:** contribute compact, licensed example chapters like `examples/harbor-tide.json`.

Before opening a pull request:

1. Keep the core independent of browser, model provider, graphics and Telegram.
2. Validate all external data at boundaries; do not execute model output as code.
3. Do not add paid API calls, real credentials, user data or production changes to tests.
4. Keep changes small and consistent with the surrounding TypeScript style.
5. Run `npm run typecheck`, `npm run test:unit -- --maxWorkers=2`, `npm run test:e2e`, `npm run build` and `npm run test:preview` when applicable.
6. Report accessibility impact and any scientific model range or source changes.
7. Do not add AI co-author attribution or commit private files.

If you find a security issue involving credentials, access control or private data, do not publish it in a public issue; contact the project owner privately with reproduction steps and no secrets.

## Licensing

Pishkar Labs and its original packs are licensed under the [GNU Affero General Public License v3.0 or later](LICENSE) (AGPL-3.0-or-later). Copyright (c) 2026 Alireza Madadi (Pishkar Labs). You may use, copy, modify and distribute the software freely under those terms. If you distribute modified versions or make the software available as a network service, the AGPL requires you to offer the corresponding source under the same license.

Organizations that need to use the software under proprietary terms, without the AGPL's source-sharing obligations, can obtain a separate commercial license from the copyright holder. Contact alireza0x07@gmail.com for commercial licensing.

Dependencies retain their own licenses: React, Fastify, openid-client, node-postgres, Three.js and Vite are MIT; Rapier and Playwright are Apache-2.0; axe-core is MPL-2.0. Check the installed dependency tree and license files at release time because package metadata changes between versions. The educational models are implemented from equations and linked references; the repository does not bundle textbook pages, images or external audio recordings. The media files in `apps/web/public/play/` have their credits recorded in `apps/web/public/play/credits.txt`.
