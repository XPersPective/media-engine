# Current Architecture
## Runtime
- Windows Node 24.7, SQLite WAL, Chrome, FFmpeg, optional Blender and Edge TTS. npm ci, npm start, npm test.
## Map
- `adapters/*/run.mjs` — runtime adapter contract
- `core/catalog.mjs` — strict operation schemas and dependency checks
- `core/engine.mjs` — shared queue, leases, files and verification
- `core/mcp.mjs`, `core/http.mjs`, `core/cli.mjs` — external entry points
- `examples/jobs/` — runnable fixtures
- `protocols/` — instructions for external agents
## Domains
### runtime
Status: OBSERVED
Sources: `core/**`, `adapters/**`, `engines/**`, `package.json`
- No internal planner. Steps receive UUIDs or earlier outputs. Local job files and SQLite live in outputs/ or MEDIA_HOME. Worker leases expire after 90 s. User retries interrupted jobs explicitly.
### console
Status: OBSERVED
Sources: `ui/**`
- Local Turkish gallery, upload, browser microphone with explicit save, job and protocol views on loopback port 4183.
## Known Unknowns
- No voice clone executor. Piper awaits external binary and voice data. External client selection belongs to user. Scene output depends on externally authored geometry, instructions and analysis.


### studio
Status: OBSERVED
Sources: `studio/**`, `test/studio.test.mjs`
- npm run studio → studio/server.mjs on 127.0.0.1:4184. User-profile launcher, per-project MCP client via studio/media.mjs and separate media directories, explicit approval. Only studio/providers.mjs invokes selected models. Browser stores keys in page memory.

