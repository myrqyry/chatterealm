# SVG Roughifier source snapshot

Canonical source: `~/loam/svg-roughifier/src/`.

- `roughSvg.ts` SHA-256: `42b6e038b706a0bd659af0ddde333b1c0fe7d89e4c73c5c064b2011d74961f90`
- `roughSettings.ts` SHA-256: `cdd820b44c887dc7297c65a46984cc147c52eb8bb9f4bd518cf5cbb0ff37a624`
- `artworkStyle.ts` SHA-256: `83d5a727e4b26dbeae17bda0c16dd2cfc46e4d8b0e771b2d06e17cebae213cb2`

Run `pnpm sync:sketchy` from the standalone tool after source updates. This copy makes Sketchy Chat deployable without sibling directories.

- Local performance patch (2026-12-07): reuse the sanitized SVG DOM in the existing roughifier instead of serializing and reparsing it. External sanitization and public return types are unchanged.
