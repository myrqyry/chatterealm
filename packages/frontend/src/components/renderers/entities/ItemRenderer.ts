import type { Item } from '@chatterealm/shared';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { Options } from 'roughjs/bin/core';
import { equipmentArtwork } from '../../../services/realmAtlas';
import { drawAtlasArtwork } from '../../../services/realmAtlasRenderer';
import { makeRoughOptions, type RoughSettingsInput } from '../../../services/roughSettings';

type MakeOptions = (identity: string, base?: Options) => Options;

export const drawAnimatedItem = (
  rc: RoughCanvas,
  x: number,
  y: number,
  gridSize: number,
  item: Item,
  time: number,
  seed?: number,
  ctx?: CanvasRenderingContext2D,
  settings?: RoughSettingsInput
) => {
  const centerX = x * gridSize + gridSize / 2;
  const centerY = y * gridSize + gridSize / 2;
  const opts = makeRoughOptions(settings, seed);

  // Floating animation
  const floatOffset = Math.sin(time * 1.7 + x + y) * gridSize*.035; // Much slower, gentler float

  // Tarkov-style looting visual states
  if (item.isHidden) {
    // Hidden item - show as mysterious obscured shape
    drawHiddenItem(rc, centerX, centerY + floatOffset, time, opts, ctx, item.id);
    return;
  }

  if (item.revealProgress < 1.0) {
    // Revealing item - show progress indicator
    drawRevealingItem(rc, centerX, centerY + floatOffset, item, time, opts, ctx);
    return;
  }

  // Keep concealed items concealed; only the revealed branch uses item art.
  const yFloat=centerY+floatOffset;
  if(drawAtlasArtwork(ctx,equipmentArtwork(item.type),centerX,yFloat,gridSize*.58)){
    if(ctx){
      ctx.save();ctx.strokeStyle=getRarityColor(item.rarity);ctx.lineWidth=Math.max(1.5,gridSize*.04);
      ctx.beginPath();ctx.moveTo(centerX-gridSize*.15,yFloat+gridSize*.31);
      ctx.lineTo(centerX+gridSize*.15,yFloat+gridSize*.31);ctx.stroke();
      if(item.canBeLooted){ctx.fillStyle='#5d865b';ctx.beginPath();ctx.arc(centerX+gridSize*.25,yFloat+gridSize*.23,Math.max(2,gridSize*.045),0,Math.PI*2);ctx.fill();}
      ctx.restore();
    }
    return;
  }
  // Fully revealed item
  drawRevealedItem(rc, centerX, centerY + floatOffset, item, time, gridSize, opts, ctx);
};

const drawHiddenItem = (
  rc: RoughCanvas,
  centerX: number,
  centerY: number,
  time: number,
  opts: MakeOptions,
  ctx: CanvasRenderingContext2D | undefined,
  itemId: string
) => {
  // Mysterious obscured shape with pulsing effect
  const pulseScale = 1 + Math.sin(time * 0.02) * 0.1;
  const key = 'item:' + itemId + ':hidden';

  // Outer mystery glow
  rc.circle(centerX, centerY, 15 * pulseScale, opts(key + ':glow', {
    fill: '#666666',
    fillStyle: 'solid',
    stroke: '#999999',
    strokeWidth: 2,
    roughness: 2.0
  }));

  // Question mark or mystery symbol
  if (ctx) {
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(time * 0.005); // Slow rotation

    // Draw a question mark shape
    rc.circle(0, -3, 3, opts(key + ':mark', {
      fill: '#FFFFFF',
      fillStyle: 'solid',
      stroke: '#666666',
      strokeWidth: 2
    }));

    // Question mark dot
    rc.circle(0, 5, 1, opts(key + ':dot', {
      fill: '#FFFFFF',
      fillStyle: 'solid'
    }));

    ctx.restore();
  }
};

const drawRevealingItem = (
  rc: RoughCanvas,
  centerX: number,
  centerY: number,
  item: Item,
  time: number,
  opts: MakeOptions,
  ctx: CanvasRenderingContext2D | undefined
) => {
  // Show item with reveal progress
  const progress = item.revealProgress;
  const key = 'item:' + item.id + ':revealing';

  // Background reveal circle
  rc.circle(centerX, centerY, 18, opts(key + ':bg', {
    fill: '#333333',
    fillStyle: 'solid',
    stroke: '#666666',
    strokeWidth: 2
  }));

  // Progress arc
  if (ctx) {
    ctx.save();
    ctx.translate(centerX, centerY);

    // Draw progress arc
    ctx.beginPath();
    ctx.arc(0, 0, 16, -Math.PI / 2, -Math.PI / 2 + (progress * 2 * Math.PI));
    ctx.lineWidth = 3;
    ctx.strokeStyle = getRarityColor(item.rarity);
    ctx.stroke();

    ctx.restore();
  }

  // Partially revealed item (scaled by progress)
  const scale = 0.3 + (progress * 0.7); // Start small, grow as revealed
  if (ctx) {
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(scale, scale);

    drawItemShape(rc, 0, 0, item, time, opts, ctx);

    ctx.restore();
  }

  // Progress text
  if (ctx) {
    ctx.save();
    ctx.translate(centerX, centerY + 25);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '10px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(progress * 100)}%`, 0, 0);
    ctx.restore();
  }
};

const drawRevealedItem = (
  rc: RoughCanvas,
  centerX: number,
  centerY: number,
  item: Item,
  time: number,
  gridSize: number,
  opts: MakeOptions,
  ctx: CanvasRenderingContext2D | undefined
) => {
  const rarityColors = {
    common: '#9CA3AF',
    uncommon: '#10B981',
    rare: '#3B82F6',
    epic: '#8B5CF6',
    legendary: '#F59E0B'
  };

  const color = rarityColors[item.rarity as 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'] || '#9CA3AF';
  const key = 'item:' + item.id + ':revealed';

  // Lootable indicator (green glow if can be looted)
  if (item.canBeLooted) {
    rc.circle(centerX, centerY, 14, opts(key + ':loot', {
      fill: '#00FF00',
      fillStyle: 'solid',
      stroke: '#FFFFFF',
      strokeWidth: 2,
      roughness: 1.0
    }));
  }

  // Animated glow effect
  rc.circle(centerX, centerY, 12, opts(key + ':glow', {
    fill: color,
    fillStyle: 'solid',
    stroke: '#FFF',
    strokeWidth: 7,
    roughness: 1.5
  }));

  // Inner item shape
  drawItemShape(rc, centerX, centerY, item, time, opts, ctx);

  // Sparkle effects for rare items
  if (item.rarity === 'legendary' || item.rarity === 'epic') {
    for (let s = 0; s < 3; s++) {
      const sparkleX = centerX + Math.sin(time * 0.025 + s * 2) * 6;
      const sparkleY = centerY + Math.cos(time * 0.05 + s * 2) * 8;
      rc.circle(sparkleX, sparkleY, 2, opts(key + ':sparkle:' + s, {
        fill: '#FFD700',
        fillStyle: 'solid'
      }));
    }
  }
};

const drawItemShape = (
  rc: RoughCanvas,
  centerX: number,
  centerY: number,
  item: Item,
  time: number,
  opts: MakeOptions,
  ctx: CanvasRenderingContext2D | undefined
) => {
  const rotation = time * 0.01; // Slower rotation
  const key = 'item:' + item.id + ':shape';
  if (ctx) {
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(rotation);

    const color = getRarityColor(item.rarity);

    // Draw different shapes based on item type
    if (item.type === 'weapon') {
      // Sword shape
      rc.rectangle(-3, -8, 6, 12, opts(key + ':weapon', {
        fill: '#C0C0C0',
        fillStyle: 'solid',
        stroke: '#808080',
        strokeWidth: 4
      }));
    } else if (item.type === 'consumable') {
      // Potion bottle
      rc.rectangle(-3, -6, 6, 9, opts(key + ':potion', {
        fill: color,
        fillStyle: 'solid',
        stroke: '#000',
        strokeWidth: 4
      }));
      // Cork
      rc.rectangle(-2, -9, 4, 3, opts(key + ':cork', {
        fill: '#8B4513',
        fillStyle: 'solid'
      }));
    } else {
      // Generic item
      rc.circle(0, 0, 5, opts(key + ':generic', {
        fill: color,
        fillStyle: 'solid',
        stroke: '#000',
        strokeWidth: 4
      }));
    }

    ctx.restore();
  }
};

const getRarityColor = (rarity: string): string => {
  const colors = {
    common: '#9CA3AF',
    uncommon: '#10B981',
    rare: '#3B82F6',
    epic: '#8B5CF6',
    legendary: '#F59E0B'
  };
  return colors[rarity as keyof typeof colors] || '#9CA3AF';
};