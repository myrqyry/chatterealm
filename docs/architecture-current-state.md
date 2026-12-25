# Current architecture — Chatter Realm

Current implementation baseline: 1cd8e4a (2026-12-11). Historical audits retain their original observations; this page describes the maintained path.

## Workspaces and entry points

| Workspace | Responsibilities |
| --- | --- |
| @chatterealm/shared | GameWorld, Player, Item, Building, round/rebirth and delta contracts, game and biome constants; TypeScript output in dist |
| backend | GameService, GameRoom, GameStateManager, Socket.IO session and command dispatch; separate Express HTTP routes; Jest |
| frontend | React/Vite, Canvas/Rough.js, Zustand, Radix/shadcn-style UI, TanStack Query for HTTP, Tone.js; Vitest |
| extensions/twitch-panel | Older independent panel, outside root workspace lifecycle |

The local launcher serves the built frontend and real room on loopback. The full Express application is a different entry point. Playalong starter is a separate project with a local room adapter; Chatbus is an optional existing receive-only source. Neither is bundled as a second gameplay engine.

## Gameplay flow

```text
Browser CharacterBuilder -> join_game / player_command --+
Chatbus normalized live commands -> roomParticipant -----+--> GameRoom
Local Playalong adapter -> roomParticipant --------------+      |
                                                               GameStateManager
                                                               BattleRoundService
                                                               CataclysmService / regionPlan
                                                               LootService / LootManager
                                                               AutoWanderService / movement / combat
                                                                      |
                                                        snapshot + ordered deltas
                                                                      |
                                            browser player | spectator | OBS overlay
```

GameRoom owns gameplay operations and round gating. The world is in memory. The contraction locks the active roster, applies storm damage, and resolves survival rounds. Rebirth clears obsolete terrain/entities and progressively reveals a coherent seeded new region while preserving player identity and inventory. Search sessions and finite landmark stock are server-owned; recovered items arrive through ordinary world updates. Idle loop cadence wakes when participants or spectators arrive.

## Client and transport

Browser /play and /create-character share a single character creator; only game_joined establishes a joined character. The root socket receives the initial snapshot and ordered game_state_delta events. Explicit leave and disconnection clear local session state. /spectate namespace has only observation handlers; /overlay uses the same live spectator reducer and has no browser player controls. New snapshots replace old state on reconnect. Standalone /artwork does not need a game connection.

The authoritative world is mirrored in useGameStore for players and in useLiveSpectator for read-only views. useClientStateStore owns preferences, UI and notifications, not gameplay. See [state ownership](state-ownership.md).

## Rendering and sound

The frontend draws coherent Rough.js biome regions, cached terrain, a local illustrated atlas, actors and effects. Rebirth masks unrevealed terrain with opaque paper and staged ink drawings; client animation does not advance world state. The pinned Sketchy Chat artwork pipeline shares raster geometry with SVG Roughifier and Rustorizer; static avatars cache up to three seeded drawings. Reduced motion holds a stable frame. Audio is opt-in and uses separate effects/ambient gains routed through a master gain and compressor.

## HTTP and build boundaries

The backend exports OpenAPI under /api/openapi.json, with Express routes under /api. Frontend build generates backend OpenAPI and then Orval clients before Vite. TypeScript is a separate real gate. Vite/Vitest/TypeScript resolve @, ~ and @chatterealm/shared. Generated Axios mutator still uses /api/v1; reconcile it separately, do not claim HTTP parity from socket gameplay.

See [API reference](../API_REFERENCE.md) and [deployment](../DEPLOYMENT.md). Public authentication, production hosting, persistence, real viewers and actual OBS preview remain open.
