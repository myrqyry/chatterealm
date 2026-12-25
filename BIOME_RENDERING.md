# Biome rendering and illustrated realm

The server generates a coherent 20×15 world through regionPlan.ts. It publishes immutable terrain snapshots and rebirth progress. Rendering never selects replacement geography independently.

## Composition

1. BiomeIdentificationService groups connected terrain; BoundaryTracer in utils/boundaryTracing.ts traces region polygons.
2. UnifiedRoughFillService applies seeded Rough.js fills using shared BIOME_RENDER_CONFIGS.
3. RenderCoordinator paints a warm paper backdrop and ink frame, then uses a bounded TerrainLayer when static; animated biomes bypass caching. Muted storybook biome palettes keep ordinary terrain harmonious while hazard regions remain distinct. Illustrated atlas scenery replaces redundant texture decorations for supported terrain.
4. realmAtlas and realmAtlasRenderer draw cached scenery, landmarks, creatures and gear, including small flowers, water ripples and pebbles. Players draw cached converted avatars; dynamic effects and grid remain live.
5. During contraction cataclysmInk obscures the original map outside the circle. RebirthDrawing and rebirthDraft reveal only authorized tiles, with opaque paper over the unrevealed replacement world and staged wash/outline/hatch/detail drawings.

The native scenery/landmark assets have staged path frames; creature/equipment assets use local emoji art. No fresh vector tracing occurs in the normal playback loop. Reduced-motion clients skip the progressive presentation animation while retaining authoritative visibility.

## Configuration and testing

Biome palettes and default Rough.js parameters reside in shared/constants/biomeConfigs.ts. Changed Rough.js drawing settings override those defaults for active biome fills, texture overlays, grid lines, landmarks and entity fallbacks; static terrain and biome drawables are reused until their geometry or drawing settings change. Legacy animated texture and transition helpers remain; not every ENHANCED_RENDER_CONFIG option affects the active path. See [API reference](API_REFERENCE.md), [art direction](ROUGH_FILL_GUIDE.md) and [performance](PERFORMANCE_TUNING.md) for implementation details. Use the actual /artwork gallery and isolated rebirth smoke before claiming a rendering change works.
