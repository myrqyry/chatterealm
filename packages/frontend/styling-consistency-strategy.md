# Styling consistency — current frontend

Use Tailwind utilities, native semantic controls, and Radix/shadcn-style primitives. The former Material UI implementation was removed; do not restore MUI merely to satisfy old sx props.

- Theme variables: src/hooks/useTheme.ts, src/index.css and src/utils/tokens.ts; shared layout/spacing constants in src/utils/designSystem.ts. System theme follows matchMedia, with explicit light/dark/night options.
- Shared wrappers: src/components/ui/MaterialButton.tsx, MaterialCard.tsx, MaterialChip.tsx, MaterialDialog.tsx and related wrappers use local primitives, despite their historical names.
- The bounded materialStyle.ts adapter interprets the existing legacy spacing aliases, supported hover/disabled properties and chip-label padding. Use ordinary className utilities and valid CSSProperties for new work; it is not a general MUI sx engine.
- Native range inputs, checkbox events, buttons with accessible labels and pressed state, dialogs with bounded scrolling, and visible command feedback are preferred. Interactive chips render buttons; static chips remain spans.
- RealmSettings binds the real client-state preferences. Do not expose inert settings as working controls.
- Map and paper art use the shared Rough.js pipeline, independently of application UI theme.

Review new work at phone, tablet and desktop widths, with keyboard navigation, system and explicit theme choices, and actual canvas/avatar rendering. Full legacy theme parity is still open. Run pnpm typecheck, pnpm --filter frontend lint and behavioral tests. The current lint policy is bounded correctness, not a complete visual or accessibility audit.

See [art direction](../../ROUGH_FILL_GUIDE.md).
