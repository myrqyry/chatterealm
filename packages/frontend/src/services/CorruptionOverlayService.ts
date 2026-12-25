import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { Options } from 'roughjs/bin/core';
import { Biome, Position } from '@chatterealm/shared';
import PoissonDiskSampling from 'poisson-disk-sampling';
import { makeRoughOptions, seededRandom, type RoughSettingsInput } from './roughSettings';

export class CorruptionOverlayService {
  public applyCorruptionEffects(
    biome: Biome,
    corruptionLevel: number,
    rc: RoughCanvas,
    animationFrame: number,
    settings?: RoughSettingsInput
  ): void {
    if (corruptionLevel < 0.1) return;

    const chaosMultiplier = Math.min(corruptionLevel * 5, 8);

    this.addCorruptionGrowths(biome, chaosMultiplier, corruptionLevel, rc, animationFrame, settings);
  }

  private addCorruptionGrowths(
    biome: Biome,
    chaosMultiplier: number,
    corruptionLevel: number,
    rc: RoughCanvas,
    animationFrame: number,
    settings?: RoughSettingsInput
  ): void {
    const { minX, minY, maxX, maxY } = biome.bounds;
    const sampleSeed = `corruption-sample:${biome.type}:${minX},${minY},${maxX},${maxY}:${biome.cells.length}:${chaosMultiplier}`;
    const pds = new PoissonDiskSampling({
      shape: [maxX - minX, maxY - minY],
      minDistance: 30 - chaosMultiplier * 2,
      maxDistance: 100 - chaosMultiplier * 5,
      tries: 10,
    }, seededRandom(sampleSeed));

    const points = pds.fill();
    const opts = makeRoughOptions(settings);
    const cells = new Set(biome.cells.map(cell => `${cell.x},${cell.y}`));

    points.forEach((point, index) => {
      const worldPoint = { x: point[0] + minX, y: point[1] + minY };
      if (!cells.has(`${Math.floor(worldPoint.x)},${Math.floor(worldPoint.y)}`)) return;

      const identity = `corruption:${biome.type}:${minX},${minY},${maxX},${maxY}:${index}:${Math.round(worldPoint.x * 100)},${Math.round(worldPoint.y * 100)}`;
      const random = seededRandom(identity);
      const size = (5 + random() * 10) * corruptionLevel;
      const angle = random() * 180;
      const animatedSize = this.animateGrowthSize(size, animationFrame, worldPoint);
      this.drawCorruptionGrowth(rc, worldPoint, animatedSize, opts(identity, {
        fill: `rgba(148, 0, 211, ${0.3 + chaosMultiplier / 10})`,
        fillStyle: 'zigzag-line',
        hachureAngle: angle,
        hachureGap: (animatedSize / 4) * (1 / (chaosMultiplier/4 + 1)),
        roughness: 2 + chaosMultiplier,
        stroke: `rgba(75, 0, 130, ${0.5 + chaosMultiplier/10})`,
        strokeWidth: 1 + chaosMultiplier / 4,
      }));
    });
  }

  private animateGrowthSize(baseSize: number, animationFrame: number, point: Position): number {
    const animationSpeed = 0.1;
    const sizeVariation = 0.2;
    return baseSize * (1 + Math.sin(animationFrame * animationSpeed + point.x) * sizeVariation);
  }

  private drawCorruptionGrowth(
    rc: RoughCanvas,
    p: Position,
    s: number,
    options: Options
  ) {
    rc.circle(p.x, p.y, s, options);
  }
}
