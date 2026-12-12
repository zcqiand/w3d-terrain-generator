# w3d-terrain-generator — Ecosystem Terrain Generator

English | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md)

Companion case repo for the xr-know-023 book: an ecosystem sandbox combining elevation-noise terrain, vegetation/rock distribution, and patrol paths, with the seeded generation service running on the backend.
Frontend is vanilla TS + Vite + Three.js (the ch1 template base from the book); the backend is Node 22 + Fastify (the entire generation kernel lives on the backend).

## Port Table

- Frontend: dev vite 5808 / prod web 5315, `https://wterrain.xiangru.uk`
- Backend: dev api 8808 / prod api 5415 (via the `APP_PORT` environment variable; fail-fast, required)
- dev proxy: vite `server.proxy` forwards `/api` to `http://127.0.0.1:8808`; the frontend only uses same-origin relative paths

## Directory Layout

```text
frontend/   vanilla TS + three scene (ch1 template base) + control panel
backend/    Fastify API (seeded generation kernel + presets/terrain endpoints, data-driven via backend/data/presets.json)
```

## Common Commands

```bash
# Frontend (frontend/)
npm run dev        # vite dev server, port 5808
npm run build      # tsc && vite build
npm test           # vitest run (pure logic only; no fake tests for the WebGL scene)

# Backend (backend/)
npm run typecheck  # tsc --noEmit
npm test           # vitest run

# Start the backend server (APP_PORT is required, fail-fast with no fallback — dev api 8808)
# PowerShell:
$env:APP_PORT='8808'; npm run dev   # tsx watch src/server.ts
# bash:
APP_PORT=8808 npm run dev
```

## Health Checks

```bash
# dev (after api 8808 is up)
curl http://127.0.0.1:8808/api/health
# → {"ok":true,"mode":"terrain-generator"}

# prod (after the tag push goes live)
curl https://wterrain.xiangru.uk/api/health
# → {"ok":true,"mode":"terrain-generator"}; web health check = https://wterrain.xiangru.uk/ returns 200
```

## Data-Driven (Presets)

All terrain parameters come from `backend/data/presets.json` (zero hardcoding in TS; startup validation is fail-fast):

- `preset-temperate` temperate forest: octaves 5 / waterLevel 0.35 / dense trees (broadleaf + pine) / default seed 42
- `preset-desert` desert gobi: octaves 3 / waterLevel 0.05 / dense gravel and conglomerate / default seed 7
- `preset-volcanic` volcanic archipelago: octaves 8 / waterLevel 0.2 / basalt and volcanic cinder + charred wood / default seed 99

## Deployment (prod: tag push → dual containers)

- Deployment five-piece set: `backend/Dockerfile` + `frontend/Dockerfile` + `.github/workflows/ci.yml` + `deploy/w3d-terrain-generator.sh` + `deploy/nginx-vps.conf.example`
- tag push (convention `v<MAJOR>.<MINOR>.<PATCH>-<YYYYMMDD>`, no `git push --tags`) → CI builds and pushes both images
  `w3d-terrain-generator-api` / `w3d-terrain-generator-web` → the VPS pulls the containers → health check
- prod layout: web static container (in-container :80 → host 5315) + api container (runs TS directly via tsx, `APP_PORT`=5415, single layer on host 5415);
  the nginx vhost `wterrain.xiangru.uk` serves two upstreams on one domain (`/` → web, `/api/` → api)
- Five GitHub Secrets: `DOCKER_USERNAME` / `DOCKER_PASSWORD` / `VPS_HOST` / `VPS_USER` / `VPS_SSH_KEY`
  (no `LLM_API_KEY` — this repo does not call any LLM)

## Go-Live Acceptance Checklist (integration testing, with dev api 8808 and vite 5808 running together)

1. Open `http://localhost:5808`: the 3D ecosystem sandbox renders, plus the terrain parameter panel on the right (seed input / preset dropdown / regenerate button) and a status line reading "Generated · seed 42 · Temperate Forest".
2. Preset switching ×3: switch the dropdown to "Desert Gobi", "Volcanic Archipelago", then "Temperate Forest"; each switch regenerates the terrain immediately, resets the seed to that preset's default (7 / 99 / 42), and the palette and vegetation/rock mix are visibly different.
3. Change the seed and click "Regenerate": the terrain changes with the seed and the status line updates to the new seed; rapid repeated clicks send only the last request (300ms debounce); a non-positive-integer seed puts the status line into an error state reading "Please enter a positive integer seed", and the page does not break.
4. Patrol path visible: under all three presets the scene shows a closed-loop patrol line hugging the terrain (on the volcanic archipelago it wraps over the water surface in a different shape, but the loop stays unbroken).
5. Water level changes with the preset: temperate forest (waterLevel 0.35) has a clear water surface, desert gobi (0.05) is nearly dry, and switching presets reflects the surface height immediately.
6. Vegetation and rock distribution matches the preset density: dense forest in the temperate forest, gravel and conglomerate covering the ground in the desert gobi, basalt clusters on the volcanic archipelago; vegetation and rocks neither float nor clip into the ground and keep a minimum distance from each other.

## Discipline

Determinism as a hard contract (same seed with same parameters must produce the same output; `Math.random()`/`Date.now()` are banned inside the generation kernel),
version pinning (`version-lock.json` is the source of truth in-repo, exact three segments with no `^`/`~`), npm always via npmmirror,
`APP_PORT` fail-fast with no fallback, TDD, zero pseudocode — see `CLAUDE.md` for the full set of iron rules.
