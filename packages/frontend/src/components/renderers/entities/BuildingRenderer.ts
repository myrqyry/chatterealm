import { Buff, type Building, type Player } from '@chatterealm/shared';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { Options } from 'roughjs/bin/core';
import { getRealmArtwork, paintRealmArtwork } from '../../../services/assetConverter';
import { drawRegionLandmark } from './regionLandmarks';
import { landmarkArtwork } from '../../../services/realmAtlas';
import { drawAtlasArtwork } from '../../../services/realmAtlasRenderer';
import { makeRoughOptions, type RoughSettingsInput } from '../../../services/roughSettings';

const BUFF_SIGILS: Partial<Record<Buff, { color: string; glyph: string }>> = {
  [Buff.HealthRegen]: { color: '#c83e37', glyph: '+' },
  [Buff.ManaRegen]: { color: '#2b6cb0', glyph: '◆' },
  [Buff.DamageBoost]: { color: '#c05621', glyph: '▲' },
  [Buff.SpeedBoost]: { color: '#0d9488', glyph: '»' },
  [Buff.Shielded]: { color: '#475569', glyph: '⛨' },
  [Buff.Inspired]: { color: '#b45309', glyph: '★' },
};

/**
 * Lightweight native Canvas2D diegetic overlay for landmarks:
 * depleted corner dash, stock pips along bottom edge, buff sigil top-right,
 * and smooth radial search progress arc around the footprint.
 */
export const drawLandmarkOverlay = (
  ctx: CanvasRenderingContext2D,
  building: Building,
  tileSize: number,
  searcher?: Player | null
): void => {
  const x = building.position.x * tileSize;
  const y = building.position.y * tileSize;
  const width = building.size.width * tileSize;
  const height = building.size.height * tileSize;
  const remaining = building.suppliesRemaining;
  const depleted = remaining === 0;

  ctx.save();

  if (depleted) {
    ctx.strokeStyle = 'rgba(65, 52, 42, 0.72)';
    ctx.lineWidth = Math.max(1.2, tileSize * 0.06);
    ctx.beginPath();
    const pad = Math.max(2, tileSize * 0.1);
    const len = Math.max(4, tileSize * 0.22);
    ctx.moveTo(x + width - pad - len, y + pad);
    ctx.lineTo(x + width - pad, y + pad + len);
    ctx.stroke();
  }

  if (tileSize >= 18) {
    const maxSupplies = Math.max(1, building.maxSupplies ?? 3);
    const filled = remaining === undefined ? maxSupplies : Math.max(0, Math.min(maxSupplies, remaining));
    const r = Math.max(1.8, Math.min(3.4, tileSize * 0.085));
    const gap = r * 2.6;
    const totalW = (maxSupplies - 1) * gap;
    const startX = x + width / 2 - totalW / 2;
    const pipY = y + height - r - 2;

    for (let i = 0; i < maxSupplies; i++) {
      ctx.beginPath();
      ctx.arc(startX + i * gap, pipY, r, 0, Math.PI * 2);
      if (i < filled) {
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(87, 67, 56, 0.75)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    if (!depleted && building.providesBuff) {
      const sigil = BUFF_SIGILS[building.providesBuff];
      if (sigil) {
        const sr = Math.max(4.5, Math.min(8, tileSize * 0.18));
        const sx = x + width - sr - 2;
        const sy = y + sr + 2;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fillStyle = sigil.color;
        ctx.fill();
        ctx.strokeStyle = '#fff8eb';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#fff8eb';
        ctx.font = `bold ${Math.max(7, Math.round(sr * 1.35))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sigil.glyph, sx, sy + 0.5);
      }
    }
  }

  const progress = searcher?.buildingSearch;
  if (progress && progress.status === 'searching' && progress.buildingId === building.id) {
    const ratio = progress.total > 0 ? Math.max(0, Math.min(1, progress.found / progress.total)) : 0;
    const sweep = Math.PI * 2 * Math.max(0.08, ratio);
    const cx = x + width / 2;
    const cy = y + height / 2;
    const radius = Math.max(width, height) * 0.56;

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.lineWidth = Math.max(2, tileSize * 0.08);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + sweep);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = Math.max(2, tileSize * 0.08);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.restore();
};

// Render a building with animated emoji
export const drawAnimatedBuilding = (
  rc: RoughCanvas,
  x: number,
  y: number,
  gridSize: number,
  building: Building,
  time: number,
  seed?: number,
  ctx?: CanvasRenderingContext2D,
  settings?: RoughSettingsInput
) => {
  const depleted = building.suppliesRemaining === 0;
  if (depleted && ctx) {
    ctx.save();
    ctx.globalAlpha *= 0.58;
  }
  try {
    const centerX = x * gridSize + gridSize / 2;
    const centerY = y * gridSize + gridSize / 2;
    const opts = makeRoughOptions(settings, seed);

    const key=landmarkArtwork(building.type);
    if(!building.roughSvg&&key){
      if(drawAtlasArtwork(ctx,key,x*gridSize+building.size.width*gridSize/2,
        y*gridSize+building.size.height*gridSize/2,Math.min(building.size.width,building.size.height)*gridSize*.96))return;
      if(drawRegionLandmark(rc,building,gridSize,settings))return;
    }

    const source=building.roughSvg||building.emoji;
    const image=source?getRealmArtwork(source,Boolean(building.roughSvg)):undefined;
    if(image&&ctx){
      paintRealmArtwork(ctx,image,
        x*gridSize+building.size.width*gridSize/2,
        y*gridSize+building.size.height*gridSize/2,
        Math.min(building.size.width,building.size.height)*gridSize*.85);
    }else drawFallbackBuilding(rc,centerX,centerY,gridSize,building,time,opts);

    // Draw building name if it's a large building
    if (building.size.width > 1 || building.size.height > 1) {
      if (ctx) {
        ctx.fillStyle = '#000';
        ctx.font = 'bold 8px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(building.name, centerX + 1, centerY - building.size.height * gridSize / 2 - 5);

        ctx.fillStyle = '#FFF';
        ctx.fillText(building.name, centerX, centerY - building.size.height * gridSize / 2 - 6);
      }
    }
  } finally {
    if (depleted && ctx) {
      ctx.restore();
    }
  }
};

// Fallback rendering for buildings when emoji fails
const drawFallbackBuilding = (
  rc: RoughCanvas,
  centerX: number,
  centerY: number,
  gridSize: number,
  building: Building,
  time: number,
  opts: (identity: string, base?: Options) => Options
) => {
  const width = building.size.width * gridSize;
  const height = building.size.height * gridSize;
  const x = centerX - width / 2;
  const y = centerY - height / 2;
  const key = 'building:' + building.id;

  // Building base with animated roughness
  const animatedRoughness = 1.2 + Math.sin(time * 0.01) * 0.3;
  rc.rectangle(x, y, width, height, opts(key + ':base', {
    fill: '#8B4513',
    fillStyle: 'solid',
    stroke: '#654321',
    strokeWidth: 2,
    roughness: animatedRoughness
  }));

  // Building details based on type
  switch (building.type) {
    case 'house':
      // Simple house with door
      rc.rectangle(x + width * 0.4, y + height * 0.6, width * 0.2, height * 0.4, opts(key + ':door', {
        fill: '#654321',
        fillStyle: 'solid',
        roughness: animatedRoughness * 0.8
      }));
      break;

    case 'castle':
      // Castle with towers
      rc.rectangle(x + width * 0.1, y, width * 0.15, height * 0.8, opts(key + ':tower:0', {
        fill: '#696969',
        fillStyle: 'solid',
        roughness: animatedRoughness
      }));
      rc.rectangle(x + width * 0.75, y, width * 0.15, height * 0.8, opts(key + ':tower:1', {
        fill: '#696969',
        fillStyle: 'solid',
        roughness: animatedRoughness
      }));
      break;

    case 'tower':
      // Tall tower
      rc.rectangle(x + width * 0.3, y, width * 0.4, height, opts(key + ':tower', {
        fill: '#708090',
        fillStyle: 'solid',
        roughness: animatedRoughness
      }));
      break;

    case 'shop':
      // Shop with sign
      rc.rectangle(x + width * 0.3, y + height * 0.2, width * 0.4, height * 0.3, opts(key + ':sign', {
        fill: '#FFF',
        fillStyle: 'solid',
        roughness: animatedRoughness * 0.7
      }));
      break;

    case 'tavern':
      // Tavern with windows
      for (let i = 0; i < 2; i++) {
        rc.rectangle(x + width * (0.2 + i * 0.3), y + height * 0.3, width * 0.15, height * 0.2, opts(key + ':window:' + i, {
          fill: '#FFD700',
          fillStyle: 'solid',
          roughness: animatedRoughness * 0.6
        }));
      }
      break;

    case 'temple':
      // Temple with pillars
      for (let i = 0; i < 3; i++) {
        rc.rectangle(x + width * (0.15 + i * 0.25), y + height * 0.2, width * 0.08, height * 0.6, opts(key + ':pillar:' + i, {
          fill: '#F5F5DC',
          fillStyle: 'solid',
          roughness: animatedRoughness
        }));
      }
      break;

    default:
      // Generic building
      rc.rectangle(x + width * 0.1, y + height * 0.1, width * 0.8, height * 0.8, opts(key + ':generic', {
        fill: '#D2B48C',
        fillStyle: 'solid',
        roughness: animatedRoughness
      }));
  }
};