# Local launch and deployment status

The qualified runtime is the loopback playtest, not a public service. A Git push is source synchronization, not a deployment. Do not expose the local host panel or simulation endpoints through a tunnel or reverse proxy.

## Build and launch

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm --filter frontend lint
node packages/backend/scripts/local-playtest.cjs
```

Open http://127.0.0.1:3000/playtest. The launcher checks the built frontend and uses the real compiled backend. It binds to 127.0.0.1 only. Stop with Ctrl+C; progress is in memory and a restart creates a new world. Do not restart a populated session without agreement. For a second isolated fixture use `REALM_PLAYTEST_PORT=13000 node packages/backend/scripts/local-playtest.cjs`; the port must be an integer between 1024 and 65535. Use the matching 127.0.0.1 origin for local commands.

### Start cataclysm early (opt-in)

Set `REALM_HOST_CONTROLS=1` on the loopback launcher. Copy the
`REALM_HOST_TOKEN` printed in the terminal into the host panel at its
`127.0.0.1` address. **Start cataclysm now** closes the current exploration
phase with the active roster and begins normal storm contraction. It
does not reset the world, pause time, skip the storm or change durations.
The token rotates each launch; it is not returned by the web server.
Do not share the token or expose the host panel through a tunnel.

### Local match history (opt-in)

Launch with `REALM_HISTORY_PATH="$PWD/.local/match-history.jsonl"`
to show the top five winners in the host panel and keep them across
restarts. The last 1,000 resolved matches are retained. This does not
restore the world or player inventory, and the history is not shown in
the public-facing overlay or Twitch panel. Use one launcher per history
file. Display names and hashed player IDs stay in the local file. Browser
players who create a new identity will be ranked separately.

For receive-only chat, build the separately installed compatible Chatbus browser artifact, supply its absolute path through `CHATBUS_MODULE` and choose the channel in the host panel. Disconnecting the provider does not remove existing players. No OAuth token or external AI API key is required by this local path. The host panel provides synthetic viewers and real chat as separate inputs to the same room. It never sends chat messages.

## OBS desktop acceptance

Use a browser source at http://127.0.0.1:3000/overlay, initially 1920×1080 and 60 FPS. The overlay has no controls or player-join handler. Inspect the actual preview before starting a stream: verify readable map/HUD, avatars, rebirth animation and acceptable rendering cost. A headless Chromium render is not equivalent to CEF rendering in OBS. An isolated Xvfb OBS trial loaded the browser plugin but failed GPU initialization; no successful OBS preview is claimed. Preserve existing scenes and user configuration.

## Other development entry points

The Express application in `packages/backend/src/index.ts` is distinct from the local launcher. `pnpm dev` starts workspace development tasks; Vite proxies /api and /socket.io to port 8081. See the checked-in package .env.example files for existing variables. Build the shared workspace first when running a package alone: `pnpm --filter @chatterealm/shared build`. Backend compiled output is under `packages/backend/dist/backend/src/`; frontend output is `packages/frontend/dist/`.

The normal backend can bind beyond loopback when optional local adapters are absent. Do not start it as a publicly accessible service merely because a production build passes. The Axios mutator still has a legacy /api/v1 base while Express exposes /api routes; generated HTTP contract alignment remains open. Core local gameplay uses Socket.IO, not that HTTP client. The legacy `POST /api/game/command` accepts coordinate moves with two integer arguments and reports `success: false` for unsupported commands or rejected moves. It does not dispatch other room actions. VITE_WS_URL and VITE_BACKEND_URL are read by the socket clients; other example variables should be reconciled before a separate deployment.

## Verification and diagnostics

- Local state: `curl -fsS http://127.0.0.1:3000/_local/state` reports round, phase, participants and provider connection status.
- HTTP 200 for a route only proves that the shell is served. Use the browser smoke tests described in [CONTRIBUTING.md](CONTRIBUTING.md) for actual interaction.
- If a port is occupied, identify the existing session before stopping anything; use a separate test port where supported.
- On a space-constrained workstation use an isolated build tree on an appropriate volume. Preserve lockfile and tracked source, and clean up only your own unused build directories.

## Static GitHub Pages preview

The `.github/workflows/pages.yml` workflow builds the shared package and
frontend with `VITE_BASE_PATH=/chatterealm/`, copies `index.html` to `404.html`
so deep client routes resolve, and publishes only the frontend artifact. This
runs on main pushes or manual workflow dispatch. It does not build, host or
expose the Node/Socket.IO backend. Visit <https://myrqyry.github.io/chatterealm/>.

The frontend detects `github.io` without `VITE_WS_URL` or `VITE_BACKEND_URL`
and uses static showcase mode. `/play` shows artwork, theme controls and links
to the artwork and animation demos; live gameplay, spectator and player profile
state need the actual backend. Use the local launcher for full play and OBS.

## Public deployment prerequisites (not completed)

Public identity/session authentication and authorization, endpoint and origin policy review, durable state/restore strategy, abuse and moderation controls, TLS, verified provider integration, dependency/license review, production monitoring, load testing and a tested deployment/rollback process are required. The separate Playalong integration needs registration, signing and HTTPS before use on Twitch. The old extension is not qualified. The static frontend preview above is not a public multiplayer deployment; this guide does not establish public backend hosting or cloud production configuration.

See [architecture](docs/architecture-current-state.md) for current boundaries and integration details.
