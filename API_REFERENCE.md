# Runtime API and rendering reference

The maintained local game uses Socket.IO. The Express/OpenAPI HTTP layer is separate and not yet fully reconciled.

## Player socket

| Event | Direction | Contract |
| --- | --- | --- |
| join_game | Client → server | Character identity, display name, class and optional avatar |
| game_joined | Server → client | Player and complete gameWorld |
| player_command | Client → server | type, playerId and optional data; session association governs the acting player |
| command_result | Server → client | command, success, message |
| game_state_delta | Server → client | Ordered GameStateDelta array |
| leave_game | Client → server | Leave the registered session |
| get_player_profile | Client → server | Player ID |
| player_profile | Server → client | Profile or null |

Supported maintained actions include move (direction or position), move_to (target), attack (nearby or target), pickup/loot_item/use_item, loot_nearby, equip_best, heal, toggle_wander, stop_wander, search_nearby and stop_search. Invalid actions produce feedback rather than synthetic local success. See shared network/game types and backend webSocketServer.ts for exact payloads. The read-only /spectate namespace receives world_snapshot and game_state_delta; it cannot join or issue actions. Legacy creation and debug routes are not qualified public APIs.

## Local host

`GET /_local/state` exposes local status. The /playtest host panel uses local POST command and chat selection routes. These are loopback-only controls, not a public service contract. Use the panel rather than building a public integration around them. [README](README.md) lists viewer commands.

## HTTP and OpenAPI

Express exposes /api/world, /api/players and other legacy routes; /api/openapi.json and /api/docs describe generated schemas. Run `pnpm --filter frontend generate:api` to regenerate backend OpenAPI then Orval. The existing Axios /api/v1 base requires separate reconciliation with /api; the loopback launcher does not implement the full REST API.

## Rendering references

| Module | Role |
| --- | --- |
| services/BiomeIdentificationService.ts | identifyBiomeRegions(grid) |
| services/UnifiedRoughFillService.ts | applyUnifiedBiomeFill(biome, tileSize, animationFrame) |
| utils/boundaryTracing.ts | BoundaryTracer.march(cells, tileSize) |
| services/BiomeTextureService.ts | addTextureOverlay |
| services/BiomeTransitionService.ts / CorruptionOverlayService.ts | Legacy biome effect helpers |
| services/terrainLayer.ts | Bounded cached static layer |
| services/realmAtlas.ts / realmAtlasRenderer.ts | Illustrated map assets and staged frames |
| services/cataclysmInk.ts / rebirthDrawing.ts / rebirthDraft.ts | Deterministic ink and authorized staged reveal |
| services/assetConverter.ts | Local SVG/raster and emote conversion |

Paths in this section are relative to packages/frontend/src. Configuration contracts live in packages/shared/src/types/biomes.ts and constants/biomeConfigs.ts; GAME_CONFIG and ENHANCED_RENDER_CONFIG live in constants/gameConstants.ts. See [biome rendering](BIOME_RENDERING.md) for the active composition pipeline. Do not infer that every legacy config option is exposed or active.
