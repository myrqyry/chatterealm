import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Theme } from '@chatterealm/shared';
import { ATLAS_KEYS, type AtlasKey } from '../../services/realmAtlas';
import { getAtlasArtwork } from '../../services/realmAtlasRenderer';
import { useClientStateStore } from '../../stores/clientStateStore';

const SHOWCASE_SPRITES: AtlasKey[] = ATLAS_KEYS.slice(0, 12);

const THEME_OPTIONS: Array<{ value: Theme; label: string }> = [
  { value: Theme.LIGHT, label: 'Parchment' },
  { value: Theme.DARK, label: 'Ink Dark' },
  { value: Theme.NIGHT, label: 'Midnight' },
];

export default function StaticShowcase() {
  const currentTheme = useClientStateStore((s) => s.unifiedSettings.visual.theme);
  const updateUnifiedSettings = useClientStateStore((s) => s.updateUnifiedSettings);
  const [images, setImages] = useState<Partial<Record<AtlasKey, string>>>({});
  const baseUrl = import.meta.env.BASE_URL;

  useEffect(() => {
    let ticks = 0;
    const sync = () => {
      const next: Partial<Record<AtlasKey, string>> = {};
      for (const key of SHOWCASE_SPRITES) {
        const img = getAtlasArtwork(key);
        if (img) next[key] = img.src;
      }
      const count = Object.keys(next).length;
      setImages((prev) => (Object.keys(prev).length === count ? prev : next));
      if (count === SHOWCASE_SPRITES.length || ++ticks >= 60) {
        window.clearInterval(timer);
      }
    };
    const timer = window.setInterval(sync, 150);
    sync();
    return () => window.clearInterval(timer);
  }, []);

  const setTheme = (theme: Theme) => {
    updateUnifiedSettings({ visual: { theme } });
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-background-primary text-text-primary">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-8">
        <section className="rounded-xl border border-outline/60 bg-surface p-6 shadow-md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <p className="inline-flex items-center gap-2 rounded-full border border-outline/60 bg-surface-variant px-3 py-1 text-xs font-medium uppercase tracking-wider text-text-secondary">
                Static Frontend Preview
              </p>
              <h1 className="title-font text-4xl font-bold tracking-tight text-text-primary">
                Chatter Realm
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
                A hand-drawn fantasy battle royale for stream chat and browser players. This GitHub Pages
                build previews the client-side artwork pipeline, Rough.js sprite atlas, and interactive
                animation demos directly in your browser.
              </p>
            </div>
            <div
              role="group"
              aria-label="Preview theme"
              className="inline-flex rounded-full border border-outline/60 bg-surface-variant p-1"
            >
              {THEME_OPTIONS.map((opt) => {
                const active = currentTheme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTheme(opt.value)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <a
              href={`${baseUrl}artwork`}
              className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-on-primary shadow-sm transition-opacity hover:opacity-90"
            >
              Open Artwork Lab
            </a>
            <Link
              to="/animations"
              className="inline-flex items-center rounded-md border border-outline/70 bg-surface-variant px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-primary/15"
            >
              Animation Demo
            </Link>
            <Link
              to="/drawing-effects"
              className="inline-flex items-center rounded-md border border-outline/70 bg-surface-variant px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-primary/15"
            >
              Drawing Effects
            </Link>
            <Link
              to="/cataclysm-demo"
              className="inline-flex items-center rounded-md border border-outline/70 bg-surface-variant px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-primary/15"
            >
              Cataclysm Demo
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-outline/60 bg-surface p-6 shadow-md">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="title-font text-2xl font-semibold text-text-primary">
                Hand-Drawn Sprite Atlas
              </h2>
              <p className="text-xs text-text-secondary">
                Rendered client-side with Rough.js ({ATLAS_KEYS.length} total sprites in the realm atlas).
              </p>
            </div>
            <a
              href={`${baseUrl}artwork`}
              className="text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              View full atlas & SVG converter →
            </a>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {SHOWCASE_SPRITES.map((key) => (
              <figure
                key={key}
                className="flex flex-col items-center gap-2 rounded-lg border border-[#d6c9ae] bg-[#ede3cc] p-3 text-center text-[#493b31] shadow-sm"
              >
                <div className="flex h-16 w-16 items-center justify-center">
                  {images[key] ? (
                    <img
                      src={images[key]}
                      alt={key.replace(/-/g, ' ')}
                      className="h-16 w-16 object-contain"
                    />
                  ) : (
                    <span className="text-[11px] opacity-70">Sketching…</span>
                  )}
                </div>
                <figcaption className="text-[11px] font-medium capitalize leading-tight">
                  {key.replace(/-/g, ' ')}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-outline/60 bg-surface p-5 text-sm text-text-secondary">
          <h2 className="mb-1.5 font-semibold text-text-primary">
            Running live multiplayer rooms
          </h2>
          <p className="leading-relaxed">
            Live rooms, Twitch/Kick chat commands, and authoritative combat run on the Node.js +
            Socket.IO backend. Run locally with{' '}
            <code className="rounded bg-surface-variant px-1.5 py-0.5 text-xs text-text-primary">
              pnpm install --frozen-lockfile &amp;&amp; pnpm build &amp;&amp; node
              packages/backend/scripts/local-playtest.cjs
            </code>
            . Source:{' '}
            <a
              href="https://github.com/myrqyry/chatterealm"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              github.com/myrqyry/chatterealm
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
