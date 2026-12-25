# Sharp edges and troubleshooting

Reconciled with 4682aaf and the existing [architecture](architecture-current-state.md),
[state ownership](state-ownership.md) and [deployment](../DEPLOYMENT.md) guides.

## Build and workspace

- Backend TypeScript aliases shared source; compiled backend entry and env validator live under packages/backend/dist/backend/src, not dist/src or dist/config. Build before running compiled scripts.
- Use the explicit package name @chatterealm/shared. The installed pnpm also resolves the old unscoped shorthand in this workspace; it was not a reproduced build failure.
- packages/extensions/twitch-panel is outside the packages/* workspace glob; root Turbo gates do not qualify it.
- Express/Orval is a separate legacy lane: mutator uses /api/v1, Express mounts /api, and the schema generator has older class and phase names. The active gameplay contract is Socket.IO and shared TypeScript. Do not infer REST parity or public hosting readiness.

## Runtime ownership

- Empty exploration rooms without spectators slow the loop from 2000 ms to 10000 ms. broadcastGameDeltas wakes when there are players; spectator connect wakes explicitly. New join/mutation paths must use the existing broadcast path.
- Changed entity collections in getGameStateDelta replace full arrays. Rebirth may send a smaller grid_patch instead of a full grid; clients apply patches only after a fresh world/join snapshot and copy only affected rows. Grid shape changes and larger catch-up patches use a full grid.
- Active commands obey battle.canAct. Keep successful-movement, attack, wander and search cancellation behavior in GameRoom; stop paths may be valid when an action is not. Timed searches advance on the room tick.
- Backend Jest uses --forceExit. Passing tests do not establish clean socket/timer teardown.

## Rendering and settings

- GameCanvas reads unifiedSettings.animations.showGrid (RealmSettings). Legacy VisualModal/UnifiedSettingsMenu paths write visual.showGrid. Do not mistake those controls for the maintained live grid.
- Cached artwork returns fallback geometry until decoded; no synchronous tracing, rescue or roughification in frame drawing. See [art direction](../ROUGH_FILL_GUIDE.md).
- Static TerrainLayer bypasses caching for animated terrain or invalid/oversized backing dimensions above 8,388,608 pixels (~32 MiB RGBA).
- Rebirth uses the shared cell order and revealedCells count. Do not reveal or derive outline hints from covered cells.
- Keep the active session intact; a successful Chromium test does not qualify actual OBS.
