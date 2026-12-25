# Rendering performance

Aim for readable, responsive stream output; a 60 FPS target has a 16.67ms frame budget, not a guaranteed performance result.

## Implemented optimizations

- TerrainLayer caches static terrain at the target backing resolution, keyed by immutable grid identity, dimensions, transform and tile size. Animated terrain and targets above 8,388,608 pixels bypass the layer; the backing RGBA budget is about 32 MiB per cached target.
- Shared artwork cache retains completed decoded drawings; bounded conversion concurrency and geometry reuse avoid repeated traces. Render paths do not run conversion.
- Atlas assets and staged SVG frames are prepared outside normal playback; reduced motion avoids needless frame changes.
- Empty rooms use a slower game tick and wake when players/spectators arrive. Search timers belong to the room tick, not separate intervals.

## Measure rather than assume

Build first, start a local playtest, then use packages/backend/scripts/local-render-profile.cjs with the Playwright module and Chromium executable configured for the test environment. Compare identical world snapshots, viewport, DPR, warmup and load. Record RAF callback duration, interval and draw counts; these are not GPU timings.

Earlier before/after profiles on different generated maps suggested a p95 callback improvement from 3.2ms to 2.2ms; this was not a controlled benchmark. Do not promote it to an FPS claim. Test actual OBS/CEF on the desktop GPU separately; Xvfb GPU initialization failed previously. See [deployment](DEPLOYMENT.md).

Potential follow-ups: controlled profiling, cache invalidation review, memory under sustained multiplayer load and actual stream preview. Do not remove the opaque rebirth mask, deterministic ink or reduced-motion behavior merely to lower draw counts.
