import type { NPC } from '@chatterealm/shared';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { creatureArtwork } from '../../../services/realmAtlas';
import { drawAtlasArtwork } from '../../../services/realmAtlasRenderer';
import { makeRoughOptions, type RoughSettingsInput } from '../../../services/roughSettings';

export const drawAnimatedNPC = (
  rc: RoughCanvas,
  x: number,
  y: number,
  gridSize: number,
  time: number,
  seed?: number,
  npc?: NPC,
  ctx?: CanvasRenderingContext2D,
  settings?: RoughSettingsInput
) => {
  const centerX = x * gridSize + gridSize / 2;
  const centerY = y * gridSize + gridSize / 2;
  const opts = makeRoughOptions(settings, seed);
  const key = 'npc:' + (npc?.id ?? x + ',' + y);

  const bounce=Math.sin(time*2+(x+y)) * gridSize*.025;
  if(npc&&drawAtlasArtwork(ctx,creatureArtwork(npc),centerX,centerY+bounce,gridSize*.76)){
    // Small rust-colored health underline, not a large glowing target.
    if(ctx){
      const hp=Math.max(0,Math.min(1,npc.stats.hp/Math.max(1,npc.stats.maxHp)));
      ctx.save();ctx.fillStyle='#493c35';ctx.fillRect(centerX-gridSize*.21,centerY+gridSize*.4,gridSize*.42,Math.max(2,gridSize*.045));
      ctx.fillStyle='#ba735a';ctx.fillRect(centerX-gridSize*.21,centerY+gridSize*.4,gridSize*.42*hp,Math.max(2,gridSize*.045));ctx.restore();
    }
    return;
  }

  // Breathing animation
  const breathScale = 1 + Math.sin(time * 0.05) * 0.1;

  // Pulsing danger aura
  const auraRadius = 14 + Math.sin(time * 0.04) * 1.5; // Much slower, gentler aura
  rc.circle(centerX, centerY, auraRadius, opts(key + ':aura', {
    fill: '#DC143C',
    fillStyle: 'solid',
    stroke: '#8B0000',
    strokeWidth: 2,
    roughness: 2
  }));

  // Main NPC body with breathing animation
  rc.circle(centerX, centerY, 8 * breathScale, opts(key + ':body', {
    fill: '#DC143C',
    fillStyle: 'solid',
    stroke: '#8B0000',
    strokeWidth: 3,
    roughness: 1.5
  }));

  // Angry eyes that follow movement
  const eyeOffset = Math.sin(time * 0.03) * 2;
  rc.circle(centerX - 3, centerY - 2 + eyeOffset, 1.5, opts(key + ':eye:0', {
    fill: '#FFF',
    fillStyle: 'solid'
  }));
  rc.circle(centerX + 3, centerY - 2 + eyeOffset, 1.5, opts(key + ':eye:1', {
    fill: '#FFF',
    fillStyle: 'solid'
  }));

  // Pupil
  rc.circle(centerX - 3, centerY - 2 + eyeOffset, 0.8, opts(key + ':pupil:0', {
    fill: '#000',
    fillStyle: 'solid'
  }));
  rc.circle(centerX + 3, centerY - 2 + eyeOffset, 0.8, opts(key + ':pupil:1', {
    fill: '#000',
    fillStyle: 'solid'
  }));

  // Spikes/horns using polygon
  for (let s = 0; s < 4; s++) {
    const angle = (s * Math.PI * 2) / 4;
    const spikeX = centerX + Math.cos(angle) * 10;
    const spikeY = centerY + Math.sin(angle) * 10;
    rc.polygon([
      [spikeX - 2, spikeY - 2],
      [spikeX + 2, spikeY - 2],
      [spikeX, spikeY + 2]
    ], opts(key + ':spike:' + s, {
      fill: '#8B0000',
      fillStyle: 'solid',
      roughness: 1
    }));
  }
};