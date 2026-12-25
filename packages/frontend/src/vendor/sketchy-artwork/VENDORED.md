Source: ~/loam/sketchy-chat, commit 8df049c (2026-12-09).
The raster tracer, worker, bounded conversion queue, interior ink recovery,
Rustorizer rescue and SVG roughifier/image ink renderer are copied unchanged.
types.ts is a narrow Rough.js Options type shim, not the chat settings model.
The canonical SVG roughifier is ~/loam/svg-roughifier; its original provenance
and Rustorizer MIT license are retained in vendor/. Do not fork renderer logic
in Chatter Realm: update from the source project with its tests.

2026-12-11 local compatibility patch: sketchyConverter.ts accepts optional
additionalInkSeeds and returns inkVariants rendered from the single recovered
geometry pass. This is an additive extension to the original renderer, not a
second brush implementation. UPSTREAM-SHA256SUMS retains the unmodified source
snapshot; SHA256SUMS verifies the current vendored files. Keep this small patch
when updating from Sketchy Chat or upstream the geometry-reuse API.
