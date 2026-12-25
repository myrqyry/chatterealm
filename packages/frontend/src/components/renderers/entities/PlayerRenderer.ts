import { CLASS_INFO, type Player } from '@chatterealm/shared';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { getRealmAvatar, getRealmArtwork, paintRealmArtwork } from '../../../services/assetConverter';
import { makeRoughOptions, type RoughSettingsInput } from '../../../services/roughSettings';

interface ParticleEmitter {
  (x: number, y: number, color: string, count?: number): void;
}

/** Small HUD ornament: use ink and health fills without generating Rough paths. */
export function drawHealthBar(ctx: CanvasRenderingContext2D, centerX: number, centerY: number,
  gridSize: number, hp: number, maxHp: number): void {
  const ratio = Number.isFinite(hp) && Number.isFinite(maxHp) && maxHp > 0
    ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
  const width = gridSize * 0.7;
  const height = Math.max(2, gridSize * 0.08);
  const x = centerX - width / 2;
  const y = centerY - gridSize * 0.58;
  // Keep the dark outline thin enough not to swallow the smallest fill.
  const ink = Math.min(1, height / 4, width / 4);
  ctx.fillStyle = '#211915';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = '#8B0000';
  ctx.fillRect(x + ink, y + ink, width - 2 * ink, height - 2 * ink);
  if (ratio > 0) {
    ctx.fillStyle = ratio > 0.6 ? '#32CD32' : ratio > 0.3 ? '#FFD700' : '#DC143C';
    ctx.fillRect(x + ink, y + ink, (width - 2 * ink) * ratio, height - 2 * ink);
  }
}

export const drawAnimatedPlayer = (
  rc: RoughCanvas,
  x: number,
  y: number,
  gridSize: number,
  player: Player,
  time: number,
  addParticles: ParticleEmitter,
  seed?: number,
  ctx?: CanvasRenderingContext2D,
  settings?: RoughSettingsInput
) => {
  const centerX = x * gridSize + gridSize / 2;
  const centerY = y * gridSize + gridSize / 2;
  const opts = makeRoughOptions(settings, seed);

  const classData = {
    mochi: { color: '#F4A6B8', secondary: '#9C4F64', particleColor: '#FFF4E0' },
    bao: { color: '#E0A458', secondary: '#7A4E2D', particleColor: '#FFD700' },
    kiko: { color: '#A8D8EA', secondary: '#5B8DEF', particleColor: '#D6F5FF' }
  };

  const currentClass = classData[player.class as keyof typeof classData] || classData.mochi;

  // Cold artwork is prepared outside this frame. Draw only completed sprites.
  const avatar=player.avatar?.trim();
  const artwork=avatar ? (getRealmAvatar(avatar,player.id,performance.now()) ?? (avatar.startsWith('emote:twitch:') ? getRealmArtwork(CLASS_INFO[player.class]?.emoji ?? '🧸') : undefined)) : undefined;
  const emojiRendered=Boolean(artwork&&ctx);
  if(artwork&&ctx)paintRealmArtwork(ctx,artwork,centerX,centerY,gridSize*.85);

  // Fallback to class-specific rendering if emoji failed
  if (!emojiRendered) {
    // Magical aura for all players
    const auraRadius = 24 + Math.sin(time * 0.02) * 2; // Much slower, gentler aura pulsing
    rc.circle(centerX, centerY, auraRadius, opts('player:'+player.id+':aura', {
      fill: currentClass.color,
      fillStyle: 'solid',
      stroke: currentClass.secondary,
      strokeWidth: 4, // Thicker stroke
      roughness: 2
    }));

    // Main player body with subtle pulsing
    const pulseScale = 1 + Math.sin(time * 0.025) * 0.05; // Much slower, gentler pulsing
    rc.circle(centerX, centerY, 14 * pulseScale, opts('player:'+player.id+':body', { // Larger base size
      fill: currentClass.color,
      fillStyle: 'solid',
      stroke: '#FFF',
      strokeWidth: 6, // Thicker stroke
      roughness: 1
    }));

    if (player.class === 'mochi') {
      rc.rectangle(centerX - 12, centerY - 10, 24, 20, opts('player:'+player.id+':plush', {
        fill: '#F4A6B8',
        fillStyle: 'solid',
        stroke: '#9C4F64',
        strokeWidth: 4,
        roughness: 1
      }));
      rc.circle(centerX - 6, centerY - 2, 2, opts('player:'+player.id+':button:left', {
        fill: '#FFF4E0', fillStyle: 'solid', stroke: '#9C4F64', strokeWidth: 2, roughness: 1
      }));
      rc.circle(centerX + 6, centerY - 2, 2, opts('player:'+player.id+':button:right', {
        fill: '#FFF4E0', fillStyle: 'solid', stroke: '#9C4F64', strokeWidth: 2, roughness: 1
      }));
    } else if (player.class === 'bao') {
      rc.rectangle(centerX - 10, centerY - 8, 20, 16, opts('player:'+player.id+':drum', {
        fill: '#E0A458', fillStyle: 'solid', stroke: '#7A4E2D', strokeWidth: 4, roughness: 1
      }));
      rc.line(centerX - 14, centerY - 12, centerX - 4, centerY - 2, opts('player:'+player.id+':stick:left', {
        stroke: '#7A4E2D', strokeWidth: 4
      }));
      rc.line(centerX + 14, centerY - 12, centerX + 4, centerY - 2, opts('player:'+player.id+':stick:right', {
        stroke: '#7A4E2D', strokeWidth: 4
      }));
    } else if (player.class === 'kiko') {
      const steamOffset = Math.sin(time * 0.015) * 3;
      for (let r = 0; r < 3; r++) {
        const angle = (r * Math.PI * 2) / 3;
        const steamX = centerX + Math.cos(angle) * (16 + steamOffset);
        const steamY = centerY + Math.sin(angle) * (16 + steamOffset);
        rc.circle(steamX, steamY, 3, opts('player:'+player.id+':steam:'+r, {
          fill: '#A8D8EA', fillStyle: 'solid', stroke: '#5B8DEF', strokeWidth: 3, roughness: 1
        }));
      }
    }
  }

  if (ctx) drawHealthBar(ctx, centerX, centerY, gridSize, player.stats.hp, player.stats.maxHp);

  // Player name with shadow effect
  if (ctx) {
    ctx.fillStyle = '#000';
    ctx.font = 'bold '+Math.max(9,Math.min(14,gridSize*.25))+'px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(player.displayName, centerX + 1, centerY - gridSize*.7);

    ctx.fillStyle = '#FFF';
    ctx.fillText(player.displayName, centerX, centerY - gridSize*.7-1);
  }

  // Class indicator
  if (ctx && player.class) {
    ctx.fillStyle = currentClass.secondary;
    ctx.font = '8px Arial';
    ctx.fillText(player.class.toUpperCase(), centerX, centerY + gridSize*.64);
  }

  // Occasional particle effects for active players
  if (Math.random() < 0.02) {
    addParticles(centerX, centerY, currentClass.particleColor, 3);
  }
};