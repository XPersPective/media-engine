# YouTube research — model-free cinematic Canvas 2D animation (last 2-3 months)

Research target: how people are making **cinematic-looking animation in the browser with Canvas 2D / procedural / motion-graphics techniques, with no generative video model and no paid service**, published roughly **Oct 2026 – Jan 2027** (today in this environment is 2026-01-01 / the session clock reads Jan 2027).

Scope note: this file is **research only**. It proposes changes; it makes none. The engine, the SKILL and the other references files are owned elsewhere and were not touched.

---

## How to read this

**Date window.** The hard filter is publication date inside ~2026-10-01 → 2027-01-01. Anything dated earlier is listed under *Rejected / not applicable* (with its verified date) or *Unverified dates*. **24 sources passed the date filter and are in the main table below.** 7 more were date-verified in-window and are listed as corroboration. 5 more were read but could not be date-verified. Several older but mechanically important sources (2019–2024) are named only as prior art for a specific mechanism and are explicitly excluded from the count.

**How dates were verified.** YouTube watch pages return raw HTML through this tool and are not readable for metadata, so the date + channel came from the search index surface, which publishes each result as `channel` + `Mon DD, YYYY (duration)` alongside the description and an auto-transcript. For written sources the date came from the page itself (Higgsfield shows "Updated Nov 25, 2026") or from the GitHub commits API (`/repos/:owner/:repo/commits?per_page=1` → `commit.author.date`). Every date in the table is a date I actually saw in a tool result — none are inferred.

**Honest limitation.** No video was watched. Every "technique" below is derived from the publisher's own description and the auto-generated transcript surfaced by the search index. Where the mechanism was not stated in those, the cell says so rather than inventing detail.

**Verdicts**, against *this* repo's constraints: Node 22 + `puppeteer-core` + plain JS, Canvas 2D only, **no ML model, no WebGL dependency, no paid service, no build step**.

| Verdict | Meaning |
|---|---|
| APPLICABLE | The mechanism is implementable in our own Canvas 2D code with no new dependency. |
| PARTIAL | The idea transfers, but the source implementation needs a GUI app, a shader, or a runtime we do not have. The portable part is named. |
| NOT APPLICABLE | Hosted/paid product, desktop-only app, or a pure model demo with no transferable mechanism. |

**Target notation.** `file → symbol` means the exact place in this repo where the change should land.

---

## Main table — 24 date-verified sources (Oct 2026 – Jan 2027)

| # | Source | Date | Technique (mechanism) | Verdict | Target in this repo | Expected quality effect |
|---|---|---|---|---|---|---|
| 1 | **Animasyon Stil Katalogu GitHub Explained: Playwright to FFmpeg Animation Pipeline** — Alex Hitt · [video](https://www.youtube.com/watch?v=CXWHQerYP1g) | 2026-10-01 | HTML Canvas computes the frame; Playwright drives headless Chromium at a strict 30 fps, scraping the canvas and piping frames straight into FFmpeg. The Playwright layer holds a constant frame rate so no frames drop or stutter. Verification is an FFmpeg-extracted 4×5 contact sheet from the *output file*, so textures and motion paths can be checked for regressions and blank frames without opening a player. | APPLICABLE | `adapters/visual-canvas2d/export.cjs → run()` (frame loop + `frame()` helper); `scripts/quality-gate.mjs` | Adds a per-shot visual gate that catches blank / duplicated frames before a full render is paid for. |
| 2 | **Light Shaders** — Nik Bear Brown · [video](https://www.youtube.com/watch?v=uzRymj7oe60) | 2026-10-15 | 2D lighting as a per-pixel function: final colour = surface colour × (ambient + Σ lights), each light contributing its own colour × energy × a soft-edge alpha that falls 1→0 at the texture border. Rounding that alpha down to quarters yields banded cel shading; multiplying by \|sin(time)\| makes the lamp breathe. `step` → `smoothstep` softens the beam edge; radius 0 then tweened out gives a bloom with no animation player. | PARTIAL (Godot shader; the falloff maths is portable) | `engines/canvas2d/cinema.js → Cinema.paint.grade()`; new `Cinema.paint.light()` | Gives per-shot key/rim/fill with a real falloff instead of flat tints. |
| 3 | **Claude Code Animation: 2D Motion Graphics Made Entirely by Claude (No Video AI)** — WhatIfYouWereHistory · [video](https://www.youtube.com/watch?v=IeH09EuYi94) | 2026-10-18 | Every frame drawn by code (Canvas 2D in a browser), rendered with Playwright, stitched with ffmpeg — no video model, no paid API. The claim is the prompt is ~10% of the result: name the method (draw it yourself / framework / model API / B-roll), give *tactics* not descriptions, feed references at three levels with a TAKE/DON'T-TAKE list, write a brief with gates, and make the model **watch its own frames** — contact sheet, strip, phone test, loop test, determinism test. | APPLICABLE | `adapters/visual-canvas2d/export.cjs → validate()`; `protocols/story-animatic/SKILL.md §1` | Turns the existing in/hero/out contact strip into a deterministic self-review gate. |
| 4 | **Inside a Cartoon Blender File! 2D animation in Blender!** — Youpie Toons · [video](https://www.youtube.com/watch?v=q4rS_iXZakU) | 2026-10-21 | Background painted once in Clip Studio, characters as Grease Pencil objects, and a *separate* dry-brush Grease Pencil object that receives a blur filter. Film grain comes from a 4D noise texture whose **location** is keyframed 0→20, so the noise itself travels instead of the image flickering. Node chain: render layers → blur → noise texture → soft light → viewer. | PARTIAL (Blender; the grain mechanism is portable) | `engines/canvas2d/core.js → grain()`; `engines/canvas2d/cinema.js → Cinema.paint.grade()` | Animated grain instead of a static paper pattern → kills the "sticker on paper" flatness. |
| 5 | **Claude Opus 5.5 Is INSANE at Creating Viral 2D Animated Videos** — RandomAI · [video](https://www.youtube.com/watch?v=PgA4C6J3PZ4) | 2026-10-23 | A repeatable prompt contract: reference screenshots → *"recreate this style at the same quality using Remotion plus a hand-drawn Canvas 2D drawing kit"*, a named character with a swappable colour, a 4-second scene, *"make the visual animation look fluid and high quality"*, then **"review your own work and fix any mistakes"**, then sound effects generated in Python and synced. | APPLICABLE (workflow level) | `protocols/story-animatic/SKILL.md §1` | Bakes "review your own frames and fix it" into the animatic protocol instead of leaving it to the operator. |
| 6 | **Claude Opus 5.5 Is INSANE at Creating Viral 2D Animated Videos** — Meerimo AI Animation · [video](https://www.youtube.com/watch?v=LuWlqdcuqqQ) | 2026-10-28 | Same family of prompt with the constraint spelled out: *"smooth easing, no jitter, no distortion"*, 4-second scene, one named palette item, *"render it, review it, and fix anything that looks off"*. The agent studies the frames, builds **a small reusable drawing kit**, animates the scene, and makes the sounds — the kit is shared across shots rather than re-derived per scene. | APPLICABLE | `engines/canvas2d/core.js → wob()`; `protocols/story-animatic/SKILL.md §1` | Makes "no jitter, no distortion" a checkable acceptance criterion instead of a wish. |
| 7 | **The Lens: Perspective, Ortho, Depth of Field \| Shack Animator 2D Course 14.3** — Shack Games Studio · [video](https://www.youtube.com/watch?v=mHDRb2sPec4) | 2026-10-29 | Multiplane from flat layers: each layer gets a depth **Z** (scaled up to compensate for distance); a perspective camera then makes far layers drift slower than near ones — that is parallax. FOV picks the lens (narrow = telephoto, wide = wide angle). Depth of field = focus distance (camera→subject) + focus range + max blur; keying two focus distances is a focus pull. | APPLICABLE (concept; implement in 2D maths) | `engines/canvas2d/core.js → cam()` / `camKeys()`; new `Cinema.paint.dof()` | Per-shot depth of field + true multiplane parallax. |
| 8 | **Codex Builds 12 JavaScript Graphics Scenes with Minimal Code** — Back To Code · [video](https://www.youtube.com/watch?v=1cPXYWt6Wb4) | 2026-10-29 | A shared runner hands each scene exactly `(ctx, width, height, time-in-seconds, pointer)`. Every scene is a **pure function of time**: sine/cosine map an angle to a position, `t` supplies motion. Layered patterns are built by repeating a sampled path with an offset in *position, phase and colour* (a wave ribbon) — no stateful animator, so the same `t` always yields the same pixels. | APPLICABLE | `engines/canvas2d/core.js → noise1()` / `rng()`; `adapters/visual-canvas2d/export.cjs → frame()` | Enforces pure-function-of-`t` discipline → guarantees the determinism `export.cjs` already asserts. |
| 9 | **Claude + Hyperframe is INSANE for MOTION GRAPHICS ! (8 Examples + Prompts)** — Ethan Cole · [video](https://www.youtube.com/watch?v=mJxPg_HTWdE) | 2026-10-31 | Prompt recipes mapped to concrete mechanisms: a p5.js paper cut-out story where *"every shape looks hand-cut, with a slight wobble and paper texture"*; a p5.js music video in *"hand-painted watercolor style with visible brushstrokes"*, split one scene per lyric line and timed to the audio; a single-HTML-file short film with a real beginning/middle/end, title card and end credits; palette changing per scene like pages in a picture book. | APPLICABLE | `engines/canvas2d/core.js → wob()` / `hatch()`; `engines/canvas2d/cinema.js → Cinema.paint.mass()` | A paper-cut look with per-shape wobble → kills the flat-vector look. |
| 10 | **How to Render Animated Explainers with Claude Code** — Deven Goratela · [short](https://www.youtube.com/shorts/f9NoPttrIQ8) | 2026-11-01 | The 3-part stack is HTML5 Canvas + headless Playwright + FFmpeg. The agent renders a **contact sheet and inspects it with vision** to catch layout and text bugs itself. Cuts are locked to music beats and to spoken-word timestamps at millisecond resolution (faster-whisper). Seven art styles ship as presets: cut paper, risograph, math explainers, pixel art, isometric. | APPLICABLE | `adapters/visual-canvas2d/export.cjs → run()` (contact strip); `protocols/story-animatic/SKILL.md §1` | Millisecond-accurate cut-to-speech sync + a ready-made style catalogue. |
| 11 | **HyperFrames: HTML, Timelines, and Batch Video** — updownx · [video](https://www.youtube.com/watch?v=Tzjxz7mGQuo) | 2026-11-03 | The renderer asks headless Chrome for frames **one at a time and never plays in real time**, so a heavy frame cannot be dropped and output is byte-stable. Determinism is enforced by a lint that bans `Date.now`, `requestAnimationFrame`, `setTimeout`, `Array.random` and unseeded `Math.random`, network fetches during render, and infinite loops. Three check tiers: static lint → runtime check in a browser → final visual gate on representative snapshots. | APPLICABLE | `adapters/visual-canvas2d/export.cjs → validate()`; `adapters/visual-canvas2d/run.mjs` (zod schemas) | A hard determinism gate → stops one-frame flicker between two renders of the same film. |
| 12 | **motion-graphics-skills GitHub Overview: Deterministic HTML and WebGL Video** — Alex Hitt · [video](https://www.youtube.com/watch?v=CSvuGHyGf-U) | 2026-11-04 | Animation state is a function of elapsed time; effects use **seeded** pseudo-randomness; and before encoding, stills are extracted at 1 s, the temporal middle and the end and audited against strict criteria (legible at phone size, no overlapping text, background geometry not mirrored behind the title) — so layout errors are caught before a full-length render is paid for. | APPLICABLE | `adapters/visual-canvas2d/export.cjs → run()` (3-point still audit); `scripts/quality-gate.mjs` | Cheap pre-render audit → avoids burning a full render on a broken shot. |
| 13 | **6 GSAP Techniques: Nothing Here Was Moved by Hand** — NexGen · [video](https://www.youtube.com/watch?v=eY7qi-DRPtQ) | 2026-11-15 | Everything is a number on one timeline: tweens with easing, staggers, and a timeline that schedules tweens. The frame-exact trick: keep the timeline **paused** and set `tl.time(t)` per frame instead of letting it play. MotionPath carries an object along a curve and turns its body to face the direction of travel; a camera is just three numbers (angle, height, distance). | PARTIAL (GSAP-specific; the "paused timeline seeked per frame" idea is portable) | `engines/canvas2d/core.js → key()` / `keyPath()` / `camKeys()`; `engines/canvas2d/studio.js → motionPath()` | Turns the camera from ad-hoc tweening into one seekable timeline. |
| 14 | **Turn Your Godot Prototype Into a Real Game Part 2** — DeeRaghooGames · [video](https://www.youtube.com/watch?v=LY-8FGVI5H8) | 2026-11-21 | A contact shadow is a black **radial-gradient sprite squashed to ~¼ height** placed under the feet, on a light mask of zero so lights cannot brighten it. Surface response comes from a silhouette shader that samples alpha two pixels left/right and above/below to infer a normal, so flat art gets real surface lighting with no extra artwork. Color grading (ambient, glow, bloom, threshold, contrast, saturation, vignette) is applied once to the whole canvas. | APPLICABLE (2D gradients and alpha edge sampling are Canvas 2D friendly) | `engines/canvas2d/cinema.js → Cinema.paint.boot()` / `Cinema.paint.limb()`; `Cinema.paint.grade()` | Characters stop floating → contact shadow under every planted foot. |
| 15 | **Fable 5.2 Drew One Scene in Three Painted Styles, All in Code** — @higgsfield.studio (Higgsfield blog) · [written](https://higgsfield.ai/@higgsfield.studio/blogs/one-scene-three-hand-painted-looks-drawn-entirely-in-code) | 2026-11-25 | The gouache build writes a small **brush engine**: every element is first laid out as flat light and shadow masses, then re-painted with opaque flat-brush strokes that have a loaded start, bristle streaks and a dry tail; strokes follow edges where there is contrast and keep a consistent direction in flat areas (horizontal in sky, diagonal on the slope, vertical on bark). Lights warm, shadows cool, no outlines anywhere, and the top stroke layer is painted three times and **cycled on twos** so the image "boils" like hand-painted animation. The watercolour build blends soft deformed polygons with `multiply` so overlaps mix like pigment, then warps the paint, darkens drying rims, adds salt spots and a fixed paper tooth. Heavy static paintings are painted once into **offscreen canvases** and reused. | APPLICABLE | `engines/canvas2d/cinema.js → Cinema.paint.mass()` (brush engine); `Cinema.paint.dryBrush()` (boil); `engines/canvas2d/core.js → twos()` | The single biggest fix for the flat-vector look: real brush strokes, warm/cool light, and a boil on twos. |
| 16 | **mwa-cinematic-video Skill (SKILL.md + review.md + offline renderer)** — MoneztiewithAI · [repo](https://github.com/MoneztiewithAI/mwa-cinematic-video) | 2026-11-26 | Locks classic hand-drawn rules into the renderer: every outline is **tapered** in warm sepia black — thin at the tips, heavier away from the light; every background is painted **once** as a watercolor or gouache plate with fixed paper grain on top, so nothing flickers between frames; **characters animate on twos (12 drawings/s) while the camera glides on ones (24 fps)**. A five-pose character sheet is locked before the story so silhouette and warm-vs-cool light carry the story without dialogue; `references/review.md` permanently remembers director critiques; a 1:57 track is analysed to 0.01 s beat hits. | APPLICABLE | `protocols/story-animatic/SKILL.md §1`; `engines/canvas2d/cinema.js → Cinema.paint.mass()` (taper); `engines/canvas2d/core.js → twos()` | Characters on twos + camera on ones → real hand-drawn weight. |
| 17 | **Gemini 4 Neon Made This 2-Minute Animated Film (One Skill)** — Monetize with AI · [video](https://www.youtube.com/watch?v=L_kf4TTJwt8) | 2026-11-27 | The same skill driving a 1:57 orchestral track: beats analysed to 0.01 s, character sheet and branding locked before rendering, opening-shot blocking fixable without re-rolling the rest of the film, critiques stored in `references/review.md` so they persist. Warm window light sweeps rhythmically across a cat and a bench while its spine and shoulders soften; the story is told by **silhouette and warm-vs-cool light with no dialogue**. | APPLICABLE | `protocols/story-animatic/SKILL.md §1`; `engines/canvas2d/cinema.js → Cinema.paint.grade()` (warm/cool light sweep) | Warm/cool lighting that tells the story without dialogue. |
| 18 | **Create Viral Stickman Animation Videos 100% FREE with Antigravity** — Febble AI · [video](https://www.youtube.com/watch?v=pH3rzbXTNLY) | 2026-12-05 | The reference is inspected **strictly frame by frame** to capture exact timing, poses and format (1080×1920, 60 fps), then recreated purely in code — 870 frames of HTML5 Canvas — with the agent extracting the core physics, skeletal rigging and camera transitions into a separate animation-engine file. The agent renders all frames to MP4 and then **visually verifies the output frames against the original automatically**. | APPLICABLE (workflow level) | `adapters/visual-canvas2d/export.cjs → run()`; `scripts/quality-gate.mjs` | Adds a reference-diff verification pass over the rendered frames. |
| 19 | **Procedural Animation in Godot: No Keyframes, Just Code** — RookieDev · [video](https://www.youtube.com/watch?v=lW182iq5lNQ) | 2026-12-09 | A **world-space step planner** instead of a cyclical walk curve, with one strict rule: *a foot that is planted on the ground never moves*, and only one foot swings at a time. When a planted foot drifts more than 7 cm from where it should be it lifts; it aims for where the hip will be half a stance after it lands and re-aims mid-air; if the other foot is out of reach the swinging foot hurries; swing time shortens from 0.34 s at a slow walk to 0.23 s at full speed, so turning on the spot and the small settling steps emerge for free. Two-bone IK is solved with the **law of cosines** instead of iteration. The pose updates 12×/s like hand-drawn animation while body and camera stay smooth. | APPLICABLE (the planner maths is engine-agnostic) | `engines/canvas2d/cinema.js → Cinema.gaitBiped()` (replace the cycle); `Cinema.gaitStones()` | **Fixes foot-planting and foot-slide** — the exact defect on this project. |
| 20 | **Sprite Stacking Tutorial: Make 2D Pixel Art Look 3D (No 3D Model, 26 Lines of JS)** — Be Artificially Intelligent · [video](https://www.youtube.com/watch?v=R5PgYCdUrdI) | 2026-12-11 | A cheap fake-3D: one flat image is sliced into ~15 horizontal strips, each drawn 1 px apart with image smoothing off; the render loop **offsets the strips before rotating**, so the sprite turns like a 3D model seen from above. The video names the traps: draw-call and caching cost, low camera angles, and that every layer must be redrawn on every animated frame. | PARTIAL (2.5D look, not painterly 2D) | `engines/canvas2d/core.js → layer()` / `blit()`; new slice helper | Enables 2.5D "paper theatre" props that turn in depth. |
| 21 | **Claude Code Can Now Build Full 2D Animations** — @ZeroKey · [video](https://www.youtube.com/watch?v=BJz5DNP_8jE) | 2026-12-15 | 2D characters are drawn once onto a sharp HTML canvas with **plum ink strokes, oval bean heads and swappable expression faces**, then mounted as camera-facing billboards inside the 3D scene; characters are proportioned at 3.5 head-heights. Camera shake, every brick and every sound effect are generated in code — no manual keyframes. | PARTIAL (3D scene; billboard/depth separation is the transferable part) | `engines/canvas2d/cinema.js → Cinema.paint.mass()` (ink strokes); `engines/canvas2d/core.js → layer()` | Swappable expression faces + depth-separated ink characters. |
| 22 | **HyperFrames: Make Videos with HTML (No Video Editor) — Install & Full Tutorial** — Cool AI Tips · [video](https://www.youtube.com/watch?v=JBk5VB2u7Zg) | 2026-12-21 | Before any render, `check` loads the page in Chrome, samples frames and runs **seven test groups: lint, runtime errors, layout, motion, contrast, craft, audio**. "Craft" caught an empty first frame (it matters because the first frame is often the thumbnail) and text too small to read on a phone. `snapshot --at 1,3,5,9` saves stills plus a contact sheet and auto-adds the last frame; `timeline` draws every track as a bar so you can see what plays when. | APPLICABLE | `adapters/visual-canvas2d/export.cjs → validate()`; `scripts/quality-gate.mjs` | "Empty first frame" and "text unreadable on a phone" become hard gate failures. |
| 23 | **I Built a Kurzgesagt-Style Video With Pure Code (Claude Opus 5.6)** — Rosidssoy · [video](https://www.youtube.com/watch?v=DC1tJBJ_RCc) | 2026-12-25 | A deterministic scene file exposes `window.renderFrame(t)` for `t = 0..36 s`; a separate `render.mjs` uses `playwright-core` with an explicit `executablePath` plus ffmpeg to export. The loop is: write the whole canvas engine → **inspect still frames** → render a draft → review the stills → fix → render v2. The quality comes from inspecting stills *before* committing to the full render. | APPLICABLE | `adapters/visual-canvas2d/export.cjs → run()`; `adapters/visual-canvas2d/board.cjs` | A still-review loop in front of the expensive render. |
| 24 | **Mografy — Canvas motion graphics for coding agents** — mografy · [repo](https://github.com/mografy/mografy) | 2026-12-31 | A Canvas runtime with easing and springs, a **film camera**, a shot table of "beats", layers, blur and bloom, text reveals and a tempo grid; scenes are compiled and trial-rendered in Chromium. `check --motion` additionally reports **jumps and hard stops** — i.e. it diffs consecutive frames to find motion discontinuities, not just runtime errors. | APPLICABLE (concepts only; the tool itself is a separate dependency) | `adapters/visual-canvas2d/export.cjs → run()` (add a `--motion` continuity check); `engines/canvas2d/core.js → spring()` / `settle()` | Automated detection of camera jumps and hard stops between frames. |

**Also date-verified inside the window, used as corroboration** (not in the table because each overlaps a row above): Prograamer, *How to Make Videos with Claude Code: HyperFrames vs Remotion* (2026-11-03); Open Box Tech, *Gemini 4 Argon Is INSANE at Motion Graphics!* (2026-10-13); Tech Cosmopolitan, *HOW TO CREATE MOTION GRAPHICS WITH GEMINI 4!* (2026-10-16); Gucha, *How I Make ANY Style of Viral 3D Shorts with Antigravity* (2026-12-03); The Quiet Fight, *BURNOUT | An Animated Short Film* (2026-11-07, "pure procedural Canvas 2D cinematic animation"); Open Designer Cloud, *AniCraft 0.4.0* (2026-12-22); `heygen-com/hyperframes` repo, last commit 2027-01-01.

---

## Techniques we can adopt immediately

Grouped by the file that would carry them. All are Canvas 2D, dependency-free, and fit the existing `core.js → studio.js → cels.js → cinema.js` stack.

### `engines/canvas2d/cinema.js`
- **A real brush engine, not a filled polygon** (rows 15, 16). Draw the element twice: once as flat light and shadow *masses*, then re-paint it with opaque flat-brush strokes that have a loaded start, bristle streaks and a dry tail; stroke direction follows contrast and stays consistent inside flat areas. → `Cinema.paint.mass()`
- **Tapered outlines in warm sepia black** (row 16) — thin at the tips, heavier away from the light. The repo already has `paintMass(..., { inkWidth })` but no taper along the stroke. → `Cinema.paint.mass()`
- **Boil on twos** (rows 15, 16) — the top stroke layer is painted three times and cycled on a 12 fps grid while the camera stays on ones at 24 fps. `core.js` already has `twos()` (line 153); cinema.js does not use it for the character layer. → `Cinema.paint.dryBrush()`
- **Backgrounds painted once as a fixed plate** (row 16) — a watercolor/gouache plate plus fixed paper grain, composited as a single image, so the background never flickers between frames. → `Cinema.paint.paperTex()` / `Cinema.paint.grade()`
- **Contact shadow under every planted foot** (row 14) — a black radial gradient squashed to ~¼ height, scaled by how far the foot is off the ground. → `Cinema.paint.boot()`
- **Warm-key / cool-shadow split and a swept light pass** (row 17) — one warm light source, one cool fill, and an optional moving light band across the shot. → `Cinema.paint.grade()`
- **Depth of field per shot** (row 7) — focus distance + focus range + max blur; key two focus distances for a focus pull. Implementable with `ctx.filter = 'blur(Npx)'` on out-of-focus layers. → new `Cinema.paint.dof()`
- **World-space step planner** (row 19) — planted foot never moves; 7 cm drift triggers a lift; the swing foot aims for where the hip will be half a stance after landing and re-aims mid-air; swing time scales with speed; two-bone IK via the law of cosines. → `Cinema.gaitBiped()`, `Cinema.gaitStones()`

### `engines/canvas2d/core.js`
- **Animate the grain, don't stamp it** (row 4) — a noise tile whose *offset* changes per frame reads as film grain; a static pattern reads as paper. → `grain()`
- **Paper-cut wobble** (row 9) — every shape carries a slight wobble plus paper texture so edges read as hand-cut rather than vector. → `wob()`, `hatch()`
- **Jitter suppression** (row 6) — `wob()` currently always adds roughening; it needs a quality flag so a shot can opt out of per-frame line jitter entirely. → `wob()`
- **Multiplane depth** (row 7) — give each layer a depth Z and scale it to compensate, so a camera move produces true parallax rather than a flat pan. → `cam()`, `camKeys()`
- **Deterministic, seeded noise** (rows 8, 12) — animation state is a function of elapsed time and all randomness is seeded. `core.js` already provides `rng(seed)` and `noise1(x, seed)`; the rule must be enforced, not just preferred. → `rng()`, `noise1()`, `drift()`
- **One seekable camera timeline** (row 13) — camera as a small set of numbers on a single timeline (position, zoom, rotation) that can be seeked to any `t`. `key()` / `keyPath()` / `camKeys()` already have this shape. → `camKeys()`

### `adapters/visual-canvas2d/`
- **Frame-by-frame, never play** (rows 11, 13) — request one frame at a time from headless Chrome so a heavy frame cannot be dropped. `export.cjs` already does this; the missing half is the *lint* that bans `Date.now` / `Math.random` / `requestAnimationFrame` inside the film page. → `export.cjs → validate()`
- **A determinism lint** (rows 11, 12) — static check that the film page is a pure function of frame index. → `export.cjs → validate()`
- **A 3-point still audit before the full render** (rows 12, 23) — extract first frame, temporal middle and last frame, and check them against explicit criteria before spending a full render. → `export.cjs → run()`
- **A `--motion` continuity check** (row 24) — diff consecutive frames and report jumps and hard stops, not just runtime errors. → `export.cjs → run()`
- **A contact sheet from the encoded output** (row 1) — verify the *file*, not just the canvas, so a broken encode is caught. → `export.cjs → run()`
- **Millisecond cut-to-speech sync** (row 10) — cuts locked to spoken-word timestamps. → `export.cjs → run()` (dialogue ranges are already in the plan)

### `protocols/story-animatic/SKILL.md §1`
- **State the hand-drawn rules explicitly** (rows 15, 16): characters on twos (12 drawings/s), camera on ones (24 fps); tapered warm-sepia outlines; warm light / cool shadow; background painted once as a fixed plate; no outlines in painted styles.
- **Add a "review your own frames" gate** (rows 3, 5, 6) before a render is committed.
- **Add a style catalogue** (row 10) instead of one global look.

---

## Techniques needing engine work

Things that are real and current but cannot be dropped into the existing code without new machinery.

| Technique | Source | Why it is not immediate | Work required |
|---|---|---|---|
| Per-pixel lighting function | row 2 | Canvas 2D has no fragment stage; a light function needs either a pixel loop or an offscreen composite | New `Cinema.paint.light()` doing a mask/gradient composite per light, or a low-res `getImageData` pass |
| Full brush-stroke engine with bristle streaks | row 15 | The repo's `paintMass` fills a smoothed polygon; it does not lay individual tapered strokes | A stroke sampler over the mass outline: sample edges, emit strokes with per-stroke seed, direction, width taper |
| Silhouette / surface-normal lighting from alpha | row 14 | Requires reading back pixels and deriving a normal field | Alpha sampling around the silhouette; probably only worth it for the character layer |
| 2.5D sprite stacking | row 20 | Needs a slice-and-offset renderer and per-frame redraw of every slice | New `layer()`-based slice helper + a per-frame draw cost warning |
| Multiplane with perspective camera | row 7 | `cam()` is currently a flat 2D affine transform with no Z | Extend `cam()`/`camKeys()` to take per-layer Z and a FOV, or pre-scale layers by Z |
| Beat / audio-reactive timing | rows 10, 16, 17 | The plan schema has no beat data; audio analysis is a separate upstream step | Extend the plan schema with a `beats` array and extend `export.cjs → validate()` to accept it |
| Directional light that sweeps across a shot | row 17 | `gradeFrame()` applies a flat tint; a sweep needs a moving mask | A directional gradient mask driven by a keyframed angle |
| Watercolour multiply blending of deformed washes | row 15 | Needs `globalCompositeOperation = 'multiply'` over many soft polygons plus a paper-tooth pass | New `Cinema.paint.wash()` — offscreen canvas + multiply compositing + warp |

---

## Rejected / not applicable

**Rejected as a dependency (the idea may still be useful, the tool is not for us):**
- **Motion Canvas** (TypeScript + generators + Vite editor) — adds a TS toolchain, a dev server and a second rendering path. Its *concepts* (film camera, shot table of "beats", layers, blur/bloom, tempo grid) are already reflected in rows 24 and 7.
- **Remotion / React** — used by several sources in the table, but only as the glue; the Canvas 2D kit inside is what we want. Adding React contradicts "no build step".
- **Cavalry** (Scene Group / Canva) — desktop-only paid node-based motion app.
- **Claude Motion** (official Anthropic product, in beta since 2026-10-08 per `awesomeclaude.ai`) — hosted product; no code of ours can consume it, and it is outside the "no paid/hosted service" constraint.
- **Three.js / WebGL shader looks** — our engine is Canvas 2D with no WebGL dependency. The `ctx.filter` blur route is the Canvas 2D equivalent for depth of field (row 7); full shader work is out.
- **Gemini 4 Argon / Claude Opus showreels** (rows in the corroboration list) — model demonstrations. No technique is stated in the description or transcript that is not already covered by a table row.

**Date-verified but OUTSIDE the window (Oct 2026 – Jan 2027) — read, useful, excluded from the count:**
- *The Last Programmer | Animated Short Film* — Fazley Rabbi — 2026-09-29 — every frame drawn live in JavaScript on an HTML canvas; hand-drawn pencil look, film grain, flicker and CRT glow all procedural, no image files. Three weeks outside the window; would qualify if the window is stretched.
- *Out of Office — A Mini Film Made 100% in Code with Claude Opus 5.5* — AI Slopfest — 2026-09-23 — torn paper, grain, "boiling" outlines and ransom-note letters all generated by code; 4,224 frames at 24 fps in 1080p rendered frame-by-frame in headless Chrome. Same mechanism as rows 15/16.
- *Cinematic 2D Morning Village | Interactive HTML5 Canvas Animation* — REAL APPS — 2026-09-25 — rising sun with ray scattering, layered mountain parallax, shimmering river, chimney smoke, interactive camera perspective depth. Same mechanism as row 7.
- *Claude Code Made This Documentary Look — Film Grain, Blur Map, Chromatic Aberration* — claude_m1 — 2026-08-06 — three noise tiles swapped on the 12 fps step composited in overlay; a blurred copy masked by a radial gradient so only the edges go soft; red and cyan plates pushed apart and recombined, kept under one pixel. **Mechanism is exactly rows 15 and 7 — worth re-reading even though the date fails.**
- *Paper Sketch fx: Paper Texture, Hand-Drawn Look* — Xtal — 2026-09-29 — a feedback loop accumulating rendered lines over time into layered, imperfect strokes. Feedback loops are *not* deterministic and would break `export.cjs`'s frame-equality assertion.
- *I Made 11 Animations With Claude Opus 5.5 — $0 Video Credits* — The AI Video Insider — 2026-09-25 — one HTML page per animation, rendered frame by frame in a headless browser.
- `feitangyuan/doodle-anim` (GitHub) — last commit 2026-08-29 — 100% Canvas 2D procedural hand-drawn pipeline: watercolour paper textures, pencil jitter strokes, bone kinematics, camera keyframes, seeded PRNG, frame-exact capture via Playwright. **Closest prior art to this project**; excluded only by date.
- `ledbetterljoshua/functional-emotions-video` (GitHub) — last commit 2026-09-23 — custom WebGL2 stroke renderer: a flat Canvas2D underpainting plus an additive light layer, then ~60,000 instanced textured brushstrokes in three size layers, each stroke sampling its colour from the underpainting and aligning to the local edge, following a flow field in flat areas; strokes re-roll a few times a second ("boil"); whip pans smear every stroke along the motion; bloom, canvas weave, grain and vignette on top. **This is the single best description of the technique this project lacks** — but it is WebGL2, so only the Canvas 2D subset (flow-field stroke direction, boil, motion smear) is adoptable, and the date fails.

---

## Unverified dates

These were read and are technically relevant, but **no publication date could be verified**, so per the date rule they are kept out of the main table. Treat the dates as unknown.

| Source | Why it matters | What could not be established |
|---|---|---|
| *Anatomy: The Claude Skill That Builds Working Machines* — Praveer Sharma · [video](https://www.youtube.com/watch?v=XeY_Rvh9Wvw) | "Verify like a critic": one `build.mjs --audit` command proves the geometry (target: *line ends: 0*); then headless Chrome takes screenshots on desktop and on a phone, 4× zoom close-ups, and slowed-down contact sheets of the animation, and the model reads its own screenshots and fixes what looks wrong | Publication date not present in the search index; the channel is listed but no date field was published |
| *How to Make a Launch Video With Code (HyperFrames Tutorial)* — Beau Johnson · [video](https://www.youtube.com/watch?v=qvd4ZrOhL2Q) | Frame = `frameNumber / fps`; the real clock is never used and every animation is paused and jumped to that exact moment, so a heavy frame cannot be dropped. `check` flagged a 3.63 s dead stretch where nothing on screen changes, and ran 41 contrast checks. It renders 10 key frames, four sheets of the cuts between scenes, and a phone-size sheet | Publication date not present in the search index |
| *Make Viral 3D Animated Shorts with Google Antigravity ($0, No Blender)* · [video](https://www.youtube.com/watch?v=DzgK2o8C7OM) | A **10-second preview gate**: render only the first 300 frames first so the look can be judged in minutes; a browser verification loop captures frames at 1 s, 4 s and 8 s, inspects them like an editor, and checks console logs; visual self-checks are **capped at two screenshot passes per scene**, after which the agent stops and asks instead of looping blindly | Publication date not present in the search index |
| *【经验开源】AI 做动画视频完全指南：原理、技巧、Skill 一次给全* — code秘密花园 · [video](https://www.youtube.com/watch?v=0RIUsrk28GE) | The "hand-drawn" reveal is a dashed stroke whose dash and gap equal the line length, shifted so the solid line draws in. Canvas is the only way to draw thousands of particles; shaders handle scanlines, chromatic aberration, curved surfaces and film grain, layered **on top of** the canvas content. `p5.brush` gives 11 brush types with coloured-pencil and watercolour bleed. "Living lines" come from **re-seeding the random seed every few frames** — a boil implementation | Publication date not present in the search index |
| `mografy/mografy` — created_at | The repo's own release cadence; last commit 2026-12-31 is what qualified it as a source (row 24) | The repository creation date was not read |

---

## Sources

YouTube (date-verified, in window):
- https://www.youtube.com/watch?v=CXWHQerYP1g — Alex Hitt, 2026-10-01
- https://www.youtube.com/watch?v=uzRymj7oe60 — Nik Bear Brown, 2026-10-15
- https://www.youtube.com/watch?v=IeH09EuYi94 — WhatIfYouWereHistory, 2026-10-18
- https://www.youtube.com/watch?v=q4rS_iXZakU — Youpie Toons, 2026-10-21
- https://www.youtube.com/watch?v=PgA4C6J3PZ4 — RandomAI, 2026-10-23
- https://www.youtube.com/watch?v=LuWlqdcuqqQ — Meerimo AI Animation, 2026-10-28
- https://www.youtube.com/watch?v=mHDRb2sPec4 — Shack Games Studio, 2026-10-29
- https://www.youtube.com/watch?v=1cPXYWt6Wb4 — Back To Code, 2026-10-29
- https://www.youtube.com/watch?v=mJxPg_HTWdE — Ethan Cole, 2026-10-31
- https://www.youtube.com/shorts/f9NoPttrIQ8 — Deven Goratela, 2026-11-01
- https://www.youtube.com/watch?v=Tzjxz7mGQuo — updownx, 2026-11-03
- https://www.youtube.com/watch?v=Knq5_RadSOE — Prograamer, 2026-11-03
- https://www.youtube.com/watch?v=CSvuGHyGf-U — Alex Hitt, 2026-11-04
- https://www.youtube.com/watch?v=3XR9aJ5RCW8 — The Quiet Fight, 2026-11-07
- https://www.youtube.com/watch?v=eY7qi-DRPtQ — NexGen, 2026-11-15
- https://www.youtube.com/watch?v=LY-8FGVI5H8 — DeeRaghooGames, 2026-11-21
- https://www.youtube.com/watch?v=L_kf4TTJwt8 — Monetize with AI, 2026-11-27
- https://www.youtube.com/watch?v=-8nUyv11C5I — Gucha, 2026-12-03
- https://www.youtube.com/watch?v=pH3rzbXTNLY — Febble AI, 2026-12-05
- https://www.youtube.com/watch?v=lW182iq5lNQ — RookieDev, 2026-12-09
- https://www.youtube.com/watch?v=rkbz1mXtwdQ — ABVx, 2026-12-09
- https://www.youtube.com/watch?v=R5PgYCdUrdI — Be Artificially Intelligent, 2026-12-11
- https://www.youtube.com/watch?v=BJz5DNP_8jE — @ZeroKey, 2026-12-15
- https://www.youtube.com/watch?v=JBk5VB2u7Zg — Cool AI Tips, 2026-12-21
- https://www.youtube.com/watch?v=WIlSZv5o8dc — Open Designer Cloud, 2026-12-22
- https://www.youtube.com/watch?v=DC1tJBJ_RCc — Rosidssoy, 2026-12-25
- https://www.youtube.com/watch?v=uyVJg15Gm0k — Open Box Tech, 2026-10-13
- https://www.youtube.com/watch?v=puzItKkjiBA — Tech Cosmopolitan, 2026-10-16

YouTube (read, date unverified):
- https://www.youtube.com/watch?v=XeY_Rvh9Wvw — Praveer Sharma
- https://www.youtube.com/watch?v=qvd4ZrOhL2Q — Beau Johnson
- https://www.youtube.com/watch?v=DzgK2o8C7OM — channel not shown in the index
- https://www.youtube.com/watch?v=0RIUsrk28GE — code秘密花园

YouTube (date-verified, outside the window):
- https://www.youtube.com/watch?v=I7UmV-atFPI — Fazley Rabbi, 2026-09-29
- https://www.youtube.com/watch?v=yX4ENqpM6DU — AI Slopfest, 2026-09-23
- https://www.youtube.com/watch?v=7RMbJL6RTTM — REAL APPS, 2026-09-25
- https://www.youtube.com/watch?v=XXFDJa4rTaI — claude_m1, 2026-08-06
- https://www.youtube.com/watch?v=M30m52SDWBs — Xtal, 2026-09-29
- https://www.youtube.com/watch?v=P8pS194JNfE — The AI Video Insider, 2026-09-25
- https://www.youtube.com/watch?v=fFcbTkboR_A — Chamel Does Art, 2026-02-09
- https://www.youtube.com/watch?v=BJ8ATPDtgBM — Astrella, 2026-09-16

Written / repository (date-verified):
- https://higgsfield.ai/@higgsfield.studio/blogs/one-scene-three-hand-painted-looks-drawn-entirely-in-code — @higgsfield.studio, updated 2026-11-25
- https://github.com/MoneztiewithAI/mwa-cinematic-video — last commit 2026-11-26
- https://github.com/mografy/mografy — last commit 2026-12-31
- https://github.com/heygen-com/hyperframes — last commit 2027-01-01
- https://github.com/heygen-com/hyperframes/blob/8d2b6e7bdc1c2c26d1abf64ef075c00a1bb230a2/skills/hyperframes-animation/techniques.md — 13 production motion-design techniques with minimal code patterns (SVG path drawing, Canvas 2D procedural art with a deterministic `hash()`, per-word kinetic typography, velocity-matched transitions, MotionPath, audio-reactive animation, clip-path reveal masks) and an explicit instruction to always ship a Canvas 2D gradient fallback for WebGL-free environments

Written / repository (date-verified, outside the window):
- https://github.com/feitangyuan/doodle-anim — last commit 2026-08-29
- https://github.com/ledbetterljoshua/functional-emotions-video — last commit 2026-09-23

---

## Recommended next 10 engine changes

For the caller to implement — text only, no edits made here.

1. `engines/canvas2d/cinema.js → Cinema.paint.mass()` — add a real brush-stroke engine: lay down flat light/shadow masses first, then re-paint them with opaque strokes that have a loaded start, bristle streaks, a dry tail and a direction that follows contrast.
2. `engines/canvas2d/cinema.js → Cinema.paint.dryBrush()` — implement "boil": re-roll the stroke seed on the 12 fps `twos()` grid so the top stroke layer cycles every other frame while the camera stays on ones.
3. `engines/canvas2d/cinema.js → Cinema.paint.mass()` — taper the ink outline along the stroke: thin at the tips, heavier away from the light, warm sepia black.
4. `engines/canvas2d/cinema.js → Cinema.gaitBiped()` — replace the sinusoidal walk cycle with a world-space step planner (planted foot never moves, 7 cm drift → lift, mid-air re-aim, swing time scales with speed, law-of-cosines IK) to kill foot-slide.
5. `engines/canvas2d/cinema.js → Cinema.paint.boot()` — draw a contact shadow (squashed radial gradient) under the planted foot, scaled by the foot's lift, so characters stop floating.
6. `engines/canvas2d/cinema.js → Cinema.paint.grade()` — add a warm-key / cool-shadow split, an optional swept light band, and an animated grain mode (noise offset per frame) instead of a static paper pattern.
7. `engines/canvas2d/core.js → cam()` / `camKeys()` — add per-layer depth Z (multiplane parallax) and a focus distance/range so out-of-focus layers can be blurred with `ctx.filter = 'blur(Npx)'`.
8. `engines/canvas2d/core.js → wob()` — add a quality flag so a shot can suppress per-frame line jitter, and expose a per-shot boil toggle.
9. `adapters/visual-canvas2d/export.cjs → validate()` — extend the plan schema with `look` (style preset), `depth` (layer Z map) and `focus` (distance/range/pull), and add a determinism lint that bans `Date.now`, unseeded `Math.random` and `requestAnimationFrame` inside the film page.
10. `adapters/visual-canvas2d/export.cjs → run()` — add a 3-point still audit (first frame, temporal middle, last frame) plus a `--motion` pass that diffs consecutive frames to flag camera jumps and hard stops, writing the stills as a contact sheet next to the shot folders.
