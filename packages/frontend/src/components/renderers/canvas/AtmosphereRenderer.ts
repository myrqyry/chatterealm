import { BiomeType, type RegionThemeId } from '@chatterealm/shared';
import { inkSeed } from '../../../services/cataclysmInk';

export type WeatherKind = 'clear' | 'rain' | 'snow' | 'sandstorm' | 'spores' | 'ash';
export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';

interface Atmosphere {
  width: number;
  height: number;
  clouds: { xRadius: number; yRadius: number; gradient: CanvasGradient }[];
  shaft: CanvasGradient;
}

interface WeatherSeed {
  x: number;
  y: number;
  speed: number;
  size: number;
  drift: number;
}

const WEATHER_POOL_SIZE = 48;
const atmospheres = new WeakMap<CanvasRenderingContext2D, Atmosphere>();

function buildWeatherPool(kind: WeatherKind): WeatherSeed[] {
  const pool: WeatherSeed[] = [];
  for (let i = 0; i < WEATHER_POOL_SIZE; i++) {
    const a = (inkSeed(`wx:${kind}:${i}:a`) & 0xffff) / 0xffff;
    const b = (inkSeed(`wx:${kind}:${i}:b`) & 0xffff) / 0xffff;
    const c = (inkSeed(`wx:${kind}:${i}:c`) & 0xffff) / 0xffff;
    const d = (inkSeed(`wx:${kind}:${i}:d`) & 0xffff) / 0xffff;
    pool.push({
      x: a,
      y: b,
      speed: 0.4 + c * 0.8,
      size: 0.5 + d * 0.9,
      drift: (c - 0.5) * 2,
    });
  }
  return pool;
}

const WEATHER_POOLS: Record<WeatherKind, WeatherSeed[]> = {
  clear: buildWeatherPool('clear'),
  rain: buildWeatherPool('rain'),
  snow: buildWeatherPool('snow'),
  sandstorm: buildWeatherPool('sandstorm'),
  spores: buildWeatherPool('spores'),
  ash: buildWeatherPool('ash'),
};

const TIME_OF_DAY_TINTS: Record<TimeOfDay, { composite: GlobalCompositeOperation; fill: string } | null> = {
  day: null,
  dawn: { composite: 'multiply', fill: 'rgba(244, 210, 178, 0.16)' },
  dusk: { composite: 'multiply', fill: 'rgba(218, 176, 152, 0.22)' },
  // Cool slate multiply capped <= 0.38 instead of heavy flat purple 0.8
  night: { composite: 'multiply', fill: 'rgba(56, 68, 96, 0.36)' },
};

const THEME_WEATHER: Record<RegionThemeId, WeatherKind> = {
  valley: 'clear',
  frostfall: 'snow',
  dunes: 'sandstorm',
  marsh: 'rain',
  ruins: 'ash',
  blight: 'spores',
};

export function deriveWeatherKind(
  regionTheme?: RegionThemeId,
  grid?: { type: BiomeType }[][]
): WeatherKind {
  if (regionTheme && THEME_WEATHER[regionTheme]) return THEME_WEATHER[regionTheme];
  if (!grid || grid.length === 0) return 'clear';

  let snow = 0, sand = 0, rain = 0, spores = 0, ash = 0;
  for (const row of grid) {
    for (const cell of row) {
      switch (cell.type) {
        case BiomeType.SNOW:
        case BiomeType.ICE:
        case BiomeType.SNOWY_HILLS:
          snow++;
          break;
        case BiomeType.SAND:
        case BiomeType.DUNES:
        case BiomeType.DESERT:
          sand++;
          break;
        case BiomeType.SWAMP:
        case BiomeType.MARSH:
        case BiomeType.DENSE_JUNGLE:
          rain++;
          break;
        case BiomeType.TOXIC_ZONE:
        case BiomeType.INFECTED_NORMAL:
        case BiomeType.INFECTED_HEAVY:
        case BiomeType.INFECTED_CORE:
          spores++;
          break;
        case BiomeType.RADIATION_FIELD:
        case BiomeType.WASTELAND:
        case BiomeType.URBAN_RUINS:
          ash++;
          break;
      }
    }
  }
  const max = Math.max(snow, sand, rain, spores, ash);
  if (max < 12) return 'clear';
  if (max === snow) return 'snow';
  if (max === sand) return 'sandstorm';
  if (max === rain) return 'rain';
  if (max === spores) return 'spores';
  return 'ash';
}

function getAtmosphere(ctx: CanvasRenderingContext2D, width: number, height: number): Atmosphere {
  const cached = atmospheres.get(ctx);
  if (cached?.width === width && cached.height === height) return cached;

  const clouds = Array.from({length: 3}, (_, index) => {
    const xRadius = width * (0.6 - index * 0.12);
    const yRadius = height * (0.35 - index * 0.08);
    const gradient = ctx.createRadialGradient(0, 0, Math.min(10, yRadius * 0.05), 0, 0, Math.max(xRadius, yRadius));
    gradient.addColorStop(0, 'rgba(91,69,48,0.025)');
    gradient.addColorStop(0.5, 'rgba(91,69,48,0.055)');
    gradient.addColorStop(1, 'rgba(91,69,48,0)');
    return {xRadius, yRadius, gradient};
  });
  const shaft = ctx.createLinearGradient(-height, 0, width, height);
  shaft.addColorStop(0, 'rgba(255,244,214,0)');
  shaft.addColorStop(0.45, 'rgba(255,244,214,0.10)');
  shaft.addColorStop(0.55, 'rgba(255,244,214,0.04)');
  shaft.addColorStop(1, 'rgba(255,244,214,0)');
  const atmosphere = {width, height, clouds, shaft};
  atmospheres.set(ctx, atmosphere);
  return atmosphere;
}

export function drawAtmosphere(ctx: CanvasRenderingContext2D, width: number, height: number, time: number) {
  if (width <= 0 || height <= 0) return;
  const {clouds, shaft} = getAtmosphere(ctx, width, height);
  ctx.save();
  try {
    ctx.globalCompositeOperation = 'multiply';
    clouds.forEach(({xRadius, yRadius, gradient}, index) => {
      const speed = 0.02 + index * 0.005;
      const cx = ((time * speed * 60) % (width * 2)) - width * 0.5 + index * 120;
      const cy = height * (0.2 + index * 0.15);
      ctx.translate(cx, cy);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(0, 0, xRadius, yRadius, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(-cx, -cy);
    });
  } finally {
    ctx.restore();
  }

  ctx.save();
  try {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.06 * (0.7 + 0.3 * Math.sin(time * 0.002));
    ctx.fillStyle = shaft;
    const shaftWidth = width * 0.15;
    for (let index = 0; index < 2; index++) {
      const pos = (time * 0.01 + index * 0.5) % (width + height) - height * 0.5;
      ctx.translate(0, pos);
      ctx.fillRect(-height, -shaftWidth / 2, width + height * 2, shaftWidth);
      ctx.translate(0, -pos);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Pure, seeded, zero-allocation weather & paper-harmonious time-of-day overlay.
 * Renders below CataclysmVisualizer ink and HUD; honors prefers-reduced-motion.
 */
export function drawWeatherOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  weatherKind: WeatherKind = 'clear',
  timeOfDay: TimeOfDay = 'day',
  reducedMotion: boolean = false
): void {
  if (width <= 0 || height <= 0) return;

  const tint = TIME_OF_DAY_TINTS[timeOfDay];
  if (tint) {
    ctx.save();
    ctx.globalCompositeOperation = tint.composite;
    ctx.fillStyle = tint.fill;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  if (reducedMotion) {
    if (weatherKind !== 'clear') {
      ctx.save();
      ctx.fillStyle =
        weatherKind === 'snow' ? 'rgba(240, 246, 255, 0.08)'
        : weatherKind === 'sandstorm' ? 'rgba(210, 172, 118, 0.10)'
        : weatherKind === 'spores' ? 'rgba(138, 108, 160, 0.08)'
        : weatherKind === 'ash' ? 'rgba(92, 86, 80, 0.08)'
        : 'rgba(96, 122, 152, 0.08)';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    return;
  }

  if (weatherKind === 'clear') return;

  const pool = WEATHER_POOLS[weatherKind];
  const t = time;

  ctx.save();
  try {
    if (weatherKind === 'rain') {
      ctx.strokeStyle = 'rgba(72, 98, 128, 0.22)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const px = ((p.x * width + t * 48 * p.speed) % width + width) % width;
        const py = ((p.y * height + t * 240 * p.speed) % height + height) % height;
        const len = 10 + p.size * 10;
        ctx.moveTo(px, py);
        ctx.lineTo(px + len * 0.22, py + len);
      }
      ctx.stroke();
    } else if (weatherKind === 'sandstorm') {
      ctx.strokeStyle = 'rgba(186, 146, 92, 0.26)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const px = ((p.x * width + t * 180 * p.speed) % width + width) % width;
        const py = ((p.y * height + Math.sin(t * 2 + i) * 14) % height + height) % height;
        const len = 12 + p.size * 18;
        ctx.moveTo(px, py);
        ctx.lineTo(px + len, py + 2);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle =
        weatherKind === 'snow' ? 'rgba(246, 250, 255, 0.28)'
        : weatherKind === 'spores' ? 'rgba(156, 118, 182, 0.24)'
        : 'rgba(84, 78, 72, 0.24)';
      ctx.beginPath();
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const px = ((p.x * width + Math.sin(t * 1.1 + i) * 18 + t * p.drift * 16) % width + width) % width;
        const vy = weatherKind === 'spores' ? -22 : 28;
        const py = ((p.y * height + t * vy * p.speed) % height + height) % height;
        const r = 1.2 + p.size * (weatherKind === 'snow' ? 2.2 : 1.6);
        ctx.moveTo(px + r, py);
        ctx.arc(px, py, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  } finally {
    ctx.restore();
  }
}
