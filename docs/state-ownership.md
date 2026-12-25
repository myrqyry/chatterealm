# State ownership

One owner per domain. A rendered frame, local preference, or request result must not become authoritative gameplay state.

| Owner | Owns |
| --- | --- |
| GameRoom / GameStateManager | World grid, entities, inventories, equipment, combat, round, phase, rebirth and landmark search outcomes |
| BattleRoundService / CataclysmService / regionPlan | Round eligibility and outcome, phase timing, coherent replacement geography |
| LootService / AutoWanderService | Room-tick search sessions, finite supplies, automatic movement |
| WebSocketServer | Session-to-player mapping, command forwarding, snapshots and ordered deltas |
| roomParticipant | Common chat and Playalong participant action adapter |
| useGameStore | Player-side server snapshot and command dispatch; not persisted settings |
| useLiveSpectator / spectatorState | Read-only snapshot and delta application, stale/reconnect state |
| useClientStateStore | Local theme, audio, grid, UI state, notifications, settings persistence |
| TanStack Query / Orval | HTTP request/response cache only; not a parallel simulation |
| Renderer / artwork cache / SoundService | Derived presentation resources, animation and opt-in audio |

## Maintained vertical slice

1. /play opens CharacterBuilder; /create-character redirects there.
2. join_game registers a player in the server room; game_joined supplies player and world.
3. Browser sends player_command; server uses registered session identity and validates/executes the room action.
4. command_result describes actual success or rejection. It does not replace the world snapshot.
5. game_state_delta updates the mirrored world and current player. Read-only spectators consume their own snapshot and ordered deltas.
6. leave_game or disconnect clears player session state. A missing profile resolves to a bounded recovery screen, not an invented character.

Chatbus and Playalong go through the same room actions; provider reception is not proof of an accepted gameplay outcome. Search progress is an authoritative Player.buildingSearch field, with Building.suppliesRemaining stock. Stop/resume and rebirth must not duplicate supplies or leak unrevealed terrain.

## Synchronization tests

Consume all ordered deltas from the initial snapshot and wait for convergence with the authoritative server state. The next packet alone is not proof of completion. When a test manually advances time, stop the real interval. Test actual interval behavior separately in a browser fixture.

Players and spectators receive full avatars in their initial snapshots. Clients announcing compact avatar support receive full roster replacements with unchanged large avatar bytes omitted; the shared reducer restores those bytes from the same player ID in the current view. Legacy clients still get full avatar bytes in player deltas. New and changed avatars travel inline without an extra endpoint or privilege.

Settings changes update the existing live audio gains and canvas grid option. Theme system preference is observed locally; no setting changes the server's round timing. Legacy HTTP and developer paths are still present but not the qualified browser game path. See [architecture](architecture-current-state.md).
