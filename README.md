# Chatter Realm

A hand-drawn fantasy battle royale for stream chat and browser players. Explore an illustrated realm, gather supplies, and survive a shrinking safe circle. Outside the circle the old map dissolves into illegible ink; after the cataclysm, a new region is gradually drawn into existence.

**Status:** source-available playable build with authoritative multiplayer rounds, browser play, read-only spectator/overlay views, and optional receive-only chat integration. The [GitHub Pages preview](https://myrqyry.github.io/chatterealm/) serves the static frontend UI (artwork lab, demos, layout), while live multiplayer rooms require running the Node/Socket.IO backend separately.

## Highlights

- **Authoritative simulation & derived stats:** Server-authored combat, movement, equipment, cooldowns, progressive landmark searches, and derived player stats in a single `GameRoom`.
- **Cached terrain & animated hazards:** Pre-cached Rough.js terrain overlays paired with animated hazard passes and reactive tile exposure during contraction and rebirth.
- **Diegetic landmark HUD:** On-map landmark search progress, bounded overlay HUD positioning (`hud`, `scale`, `inset`), and a live server-authored event feed.
- **Shared registries:** Centralized `STATUS_EFFECT_REGISTRY` (buffs and debuffs with polarity/stacks), `CREATURE_BESTIARY` (archetyped NPCs with base stats and loot profiles), and `BUILDING_BLUEPRINTS` (passability, buffs, and preferred loot tables).
- **Active NPC AI:** Autonomous creature behavior driven by the bestiary and live room state.
- **Atmosphere & biomes:** Six rotating biome themes paired with a hand-drawn weather overlay and reduced-motion support.
- **Local artwork pipeline:** Bundled Rough.js sprite atlas and client-side raster-to-SVG ink conversion with optional cached three-frame ink-boil variants for native Twitch emotes.

## Browser showcase (no backend)

Open the [GitHub Pages preview](https://myrqyry.github.io/chatterealm/). When
hosted on `github.io` without a configured backend, the play route shows a
client-side showcase: switch parchment/dark/night themes, inspect the sprite
atlas, or open the [Artwork Lab](https://myrqyry.github.io/chatterealm/artwork)
and [Animation Demo](https://myrqyry.github.io/chatterealm/animations). The
preview deliberately suppresses live Socket.IO connections and does not
simulate an authoritative multiplayer session. For real gameplay and OBS,
launch the loopback playtest below. See [static Pages deployment](DEPLOYMENT.md#static-github-pages-preview).

## Quick start

Requires Node.js 20+ and pnpm 10.16.1.

```bash
pnpm install --frozen-lockfile
pnpm build
node packages/backend/scripts/local-playtest.cjs
```

Open [the local playtest](http://127.0.0.1:3000/playtest). No Twitch credentials or AI services are required for simulated viewers or browser gameplay. The launcher binds only to loopback (`127.0.0.1`) and keeps world state in memory.

| Route | Purpose |
| --- | --- |
| `/playtest` | Local host panel with simulated viewers and optional receive-only chat connection |
| `/play` | Character creation, movement, combat, inventory, and settings |
| `/spectate` | Live read-only monitor and roster |
| `/overlay` | Stream map and round HUD without browser controls |
| `/artwork` | Local image conversion and illustrated asset gallery |
| `/profile/:playerId` | Current player profile view |

## Chat commands

| Command | Action |
| --- | --- |
| `!join` / `!spawn` | Join with a default character |
| `!join mochi` / `!join bao` / `!join kiko` | Join as Mochi Mech, Bao Beat, or Kiko Kettle |
| `!join 😺` / `!join Kappa` | Choose one Unicode emoji or a native Twitch emote (validated Chatbus fragment) |
| `!up`, `!down`, `!left`, `!right` | Move; compass aliases and `!move up` also supported |
| `!attack` | Attack a nearby target |
| `!plushbash` | Mochi Mech Plush Bash against a nearby target |
| `!drumroll` | Bao Beat Drum Roll against a nearby target |
| `!steamburst` | Kiko Kettle Steam Burst against all adjacent enemies |
| `!loot` | Collect nearby revealed ground loot |
| `!search` / `!stopsearch` | Recover supplies from an adjacent landmark over time / cancel |
| `!equip` | Equip the strongest available gear |
| `!heal` | Consume a healing item |
| `!wander` / `!stop` | Toggle automatic movement / stop it |
| `!vote <theme>` | Vote for the next region's rebirth theme (when cataclysm/rebirth steering is active) |

Legacy `!shieldbash`, `!backstab`, and `!fireball` aliases remain supported. Commands route through the single authoritative `GameRoom` with shared cooldown and round participation rules.

## Optional integrations

- **Chatbus (receive-only chat):** Provide the path to an installed Chatbus browser module when launching locally:
  ```bash
  CHATBUS_MODULE=/path/to/chatbus/dist-browser/chatbus.mjs \
  CHATBUS_CHANNELS=twitch:mychannel,kick:otherchannel \
  node packages/backend/scripts/local-playtest.cjs
  ```
  `CHATBUS_CHANNELS` accepts 1–4 unique `twitch:<name>` or `kick:<name>` entries (dev-only, receive-only); you can also select a platform and channel in `/playtest`. Connected feeds support `!vote <theme>` rebirth steering and normalized community events (`raid`, `subscription`, `gift-subscription`, `cheer`, `donation`) surfaced in the stream event ticker. No outbound chat messages are sent, and no arbitrary chat image URLs are fetched.
- **Playalong / Twitch:** Optional Twitch Extension / Playalong adapters are included in the backend for hosted panel integration.
- **OBS Browser Source:** Point a Browser Source at `http://127.0.0.1:3000/overlay` (for example `1920×1080`). Optional query params reposition the round HUD: `?hud=bottom-right&scale=1.2&inset=24` (`hud`: `top-left`, `top-right`, `bottom-left`, `bottom-right`, or `off`; `scale`: `0.75–1.5`; `inset`: `4–96`).

## Development

- `packages/shared` (`@chatterealm/shared`): shared game types, registries, constants, and balance data.
- `packages/backend`: Node.js, Express, Socket.IO, and authoritative room services.
- `packages/frontend`: React, Vite, Zustand, Rough.js, and Tone.js.

```bash
pnpm --filter @chatterealm/shared build
pnpm typecheck
pnpm build
pnpm test
pnpm --filter frontend lint
pnpm --filter frontend generate:api
```

## Documentation

- [Architecture](docs/architecture-current-state.md) · [State ownership](docs/state-ownership.md) · [API reference](API_REFERENCE.md)
- [Deployment and local playtest](DEPLOYMENT.md) · [Contributing](CONTRIBUTING.md)
- [Biome rendering](BIOME_RENDERING.md) · [Art direction](ROUGH_FILL_GUIDE.md) · [Performance tuning](PERFORMANCE_TUNING.md)
- [Sharp edges and troubleshooting](docs/sharp-edges-and-troubleshooting.md)

## License

Chatter Realm is licensed under the **Elastic License 2.0 (ELv2)**. See [LICENSE](LICENSE) for full terms.

Third-party assets retain their original licenses:
- `packages/frontend/public/realm-emoji/`: licensed under the **Apache License 2.0** (see [packages/frontend/public/realm-emoji/LICENSE](packages/frontend/public/realm-emoji/LICENSE)).
- Vendored artwork conversion utilities under `packages/frontend/src/vendor/sketchy-artwork/`: see [VENDORED.md](packages/frontend/src/vendor/sketchy-artwork/VENDORED.md) for upstream provenance and license notes.
