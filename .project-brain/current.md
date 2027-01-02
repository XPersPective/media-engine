# Current Architecture

**ÜRETİM DURDU** · 2027-01-02 kullanıcı talimatı. Yeni açık talimat olmadan üretimi veya otomasyonu başlatma. Devir ve kanıtlar için tasks/PB-004.md içindeki DEVİR bölümünü oku.

## Runtime
- Windows Node 24.7 (Node >=22.13), SQLite WAL, Chrome, FFmpeg, optional Blender and Edge TTS. `npm ci`, `npm start`, `npm run studio`, `npm test`, `npm run shortcut`.
## Map
- `adapters/*/run.mjs` — runtime adapter contract (`visual-canvas2d`, `visual-charai`, `visual-threejs`, `visual-hybrid`, `visual-blender`, `audio-*`, `analysis-ffmpeg`)
- `engines/canvas2d/cinema.js` — shared biomechanical gait (`gaitBiped`, `gaitStones`, `gaitQuadruped`), Turkish viseme lip-sync (`visemeAt`), painterly human/wolf rigs (`drawHuman`, `drawWolf`), and post-grade (`gradeFrame`)
- `scripts/quality-gate.mjs` — automated 8-dimension film quality gate (ground contact, rig usage, brush texture, camera motion, subject presence, light continuity, lip-sync)
- `core/lipsync.mjs`, `core/stage.mjs` — per-line loudnorm audio mixing, silence trimming, viseme cue generation, and modular multi-shot stage runner
- `core/catalog.mjs` — strict operation schemas, dependency checks and required adapter instructions
- `core/continuity.mjs` — cross-shot world size and state declarations for multi-shot Canvas and stage video. Claims require visual review.
- `core/motion-review.mjs` — within-shot decoded frame diagnostics, independent of the pass threshold.
- `core/skills.mjs` — common + media + workflow + adapter document union, SHA-256 versions, one-use SQLite receipts and current-plan enforcement per ADR-004
- `protocols/media-*/SKILL.md`, `adapters/*/SKILL.md` — shared quality contract and renderer-specific instructions
- `core/engine.mjs` — shared queue, leases, files and verification
- `core/mcp.mjs`, `core/http.mjs`, `core/cli.mjs` — external entry points (plus loopback `POST /api/shutdown`)
- `ui/` — shared Media Engine management console (`127.0.0.1:4183`)
- `studio/` — isolated personal MCP web studio (`127.0.0.1:4184`)
- `scripts/` — toggle open/close launchers (`launch.mjs`, `launch-hidden.vbs`) and Windows desktop shortcut installer (`install-shortcuts.mjs`, `media-engine.ico`, wired to `postinstall`)
- `examples/jobs/` — runnable fixtures
- `protocols/` — instructions for external agents
## Domains
### runtime
Status: OBSERVED
Sources: `core/**`, `adapters/**`, `engines/**`, `package.json`, `protocols/**`, `test/runtime.test.mjs`, `test/skills.test.mjs`
- OBSERVED: MCP media_skills, CLI skills, POST /api/skills and Studio require full text delivery and explicit acceptance before new jobs. Retry and workers reject stale plans. Local entrypoints require matching approval. This cannot prove cognition or subjective quality.
- No internal planner. Steps receive UUIDs or earlier outputs. Local job files and SQLite live in `outputs/` or `MEDIA_HOME`. Worker leases expire after 90 s. User retries interrupted jobs explicitly.
### console
Status: OBSERVED
Sources: `ui/**`, `core/http.mjs`
- Local Turkish output-first gallery with video thumbnails, inline audio/video modal players, backdrop click-to-close, file upload, explicit-save browser microphone, job/adapter/protocol views, and in-app shutdown on loopback port 4183.
### studio
Status: OBSERVED
Sources: `studio/**`, `test/studio.test.mjs`, `scripts/**`
- `npm run studio` or desktop shortcut launches `studio/server.mjs` on `127.0.0.1:4184` (silently via `wscript.exe` + `scripts/launch-hidden.vbs`). Per-project MCP client via `studio/media.mjs` and isolated `MEDIA_HOME`, explicit plan approval, compact chat composer with 1-click Turkish speech-to-text dictation, optimistic sent messages above pinned bottom composer, inline media previews, backdrop click-to-close dialogs, and Bearer-protected in-app shutdown. Only `studio/providers.mjs` invokes user-selected models; API keys stay in page memory only and clear on 401.
## Known Unknowns
- No voice clone executor. Piper awaits external binary and voice data. External client selection belongs to user. Scene output depends on externally authored geometry, instructions and analysis.
