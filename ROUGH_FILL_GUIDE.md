# Hand-drawn art direction

Chatter Realm should look like a living illustrated notebook, not a generic grid with a storm overlay. The current world uses a warm paper backdrop, muted storybook/toybox biome washes, a soft ink grid and frame, warm atmosphere, and small cached flowers, ripples and pebbles. Hazard biomes retain stronger color separation so danger remains readable.

Use muted paper, distinct harmonious region palettes, natural boundaries, seeded ink strokes and small recognizable illustrated landmarks. Retain readability for players and creatures. The original terrain should become increasingly illegible outside the contracting safe circle; replacement geography must genuinely differ and be drawn gradually, never instantly exposed under a translucent cover.

The artwork pipeline is shared with Sketchy Chat and SVG Roughifier. Native SVG paths are roughened directly; raster imports use the pinned tracer/worker and Rustorizer rescue before ink rendering. Reuse recovered geometry for alternate ink seeds, preserve viewBox, and cache completed variants. Three avatar drawings at 150ms intervals are current defaults, with stable phase and reduced-motion support. Already roughened uploaded SVGs remain static; native source GIF motion is not implemented.

Use /artwork for local previews and the atlas gallery. Verify at actual canvas scale, with adjacent regions and multiple characters, including late joins and reduced motion. See [biome rendering](BIOME_RENDERING.md), [performance](PERFORMANCE_TUNING.md) and [vendored provenance](packages/frontend/src/vendor/sketchy-artwork/VENDORED.md).
