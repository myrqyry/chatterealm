import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { Options } from 'roughjs/bin/core';
import { Biome, Position } from '@chatterealm/shared';
import PoissonDiskSampling from 'poisson-disk-sampling';
import { makeRoughOptions, seededRandom, type RoughSettingsInput } from './roughSettings';

interface TextureOverlayConfig {
  type: 'trees' | 'rocks' | 'crystals' | 'ruins' | 'corruption';
  density: number;
  size: number;
}

type MakeOptions = (shape: string, base: Options) => Options;

export class BiomeTextureService {
  private pointCache = new WeakMap<object, Map<string, number[][]>>();

  public addTextureOverlay(
    biome: Biome,
    textureConfig: TextureOverlayConfig,
    roughCanvas: RoughCanvas,
    animationFrame: number,
    settings?: RoughSettingsInput
  ): void {
    const { minX, minY, maxX, maxY } = biome.bounds;
    const points = this.samplePoints(biome, textureConfig);
    const opts = makeRoughOptions(settings);
    const biomeKey = `${biome.type}:${minX},${minY},${maxX},${maxY}`;
    const cells = new Set(biome.cells.map(cell => `${cell.x},${cell.y}`));

    points.forEach((point, index) => {
      const worldPoint = { x: point[0] + minX, y: point[1] + minY };
      if (!cells.has(`${Math.floor(worldPoint.x)},${Math.floor(worldPoint.y)}`)) return;

      const animatedSize = this.animateTextureSize(
        textureConfig.size,
        animationFrame,
        worldPoint
      );
      const identity = `${biomeKey}:${textureConfig.type}:${index}:${Math.round(worldPoint.x * 100)},${Math.round(worldPoint.y * 100)}`;
      const make: MakeOptions = (shape, base) => opts(`${identity}:${shape}`, base);

      switch (textureConfig.type) {
        case 'trees':
          this.drawRoughTree(roughCanvas, worldPoint, animatedSize, make);
          break;
        case 'rocks':
          this.drawRoughRock(roughCanvas, worldPoint, animatedSize, make);
          break;
        case 'crystals':
          this.drawRoughCrystal(roughCanvas, worldPoint, animatedSize, make);
          break;
        case 'ruins':
          this.drawRoughRuins(roughCanvas, worldPoint, animatedSize, make);
          break;
        case 'corruption': {
          const angle = seededRandom(identity + ':properties')() * 180;
          this.drawCorruptionEffect(roughCanvas, worldPoint, animatedSize, angle, make);
          break;
        }
      }
    });
  }

  private samplePoints(biome: Biome, textureConfig: TextureOverlayConfig): number[][] {
    let byConfig = this.pointCache.get(biome.cells);
    if (!byConfig) {
      byConfig = new Map();
      this.pointCache.set(biome.cells, byConfig);
    }
    const cacheKey = `${textureConfig.type}:${textureConfig.density}`;
    const cached = byConfig.get(cacheKey);
    if (cached) return cached;

    const { minX, minY, maxX, maxY } = biome.bounds;
    const seedKey = `texture-sample:${biome.type}:${minX},${minY},${maxX},${maxY}:${biome.cells.length}:${textureConfig.type}:${textureConfig.density}`;
    const pds = new PoissonDiskSampling({
      shape: [maxX - minX, maxY - minY],
      minDistance: 1 / textureConfig.density,
      maxDistance: 2 / textureConfig.density,
      tries: 10
    }, seededRandom(seedKey));
    const points = pds.fill();
    byConfig.set(cacheKey, points);
    return points;
  }

  private animateTextureSize(baseSize: number, animationFrame: number, point: Position): number {
    const animationSpeed = 0.05;
    const sizeVariation = 0.1;
    return baseSize * (1 + Math.sin(animationFrame * animationSpeed + point.x + point.y) * sizeVariation);
  }

  private drawRoughTree(rc: RoughCanvas, p: Position, s: number, make: MakeOptions) {
    const trunkHeight = s * 1.5;
    const foliageRadius = s * 1.2;
    rc.line(p.x, p.y, p.x, p.y - trunkHeight, make('trunk', {
      stroke: '#8B4513',
      strokeWidth: s / 4
    }));
    rc.circle(p.x, p.y - trunkHeight, foliageRadius, make('crown', {
      fill: '#228B22',
      fillStyle: 'hachure',
      hachureAngle: 60,
      hachureGap: s / 4,
      roughness: 1.5,
      stroke: 'darkgreen',
    }));
  }

  private drawRoughRock(rc: RoughCanvas, p: Position, s: number, make: MakeOptions) {
    const rockShape: [number, number][] = [
      [p.x - s * 0.8, p.y + s * 0.3],
      [p.x - s * 0.2, p.y - s * 0.7],
      [p.x + s * 0.7, p.y - s * 0.1],
      [p.x + s * 0.6, p.y + s * 0.6],
      [p.x - s * 0.5, p.y + s * 0.8]
    ];
    rc.polygon(rockShape, make('rock', {
      fill: '#808080',
      fillStyle: 'solid',
      roughness: 2.5,
      stroke: '#696969',
      strokeWidth: 1.5,
    }));
  }

  private drawRoughCrystal(rc: RoughCanvas, p: Position, s: number, make: MakeOptions) {
    const crystalHeight = s * 1.8;
    const crystalBase = s * 0.8;
    const crystalShape: [number, number][] = [
      [p.x, p.y - crystalHeight],
      [p.x + crystalBase / 2, p.y],
      [p.x - crystalBase / 2, p.y]
    ];
    rc.polygon(crystalShape, make('crystal', {
      fill: 'rgba(0, 255, 255, 0.6)',
      fillStyle: 'solid',
      stroke: '#00FFFF',
      strokeWidth: 2,
      roughness: 1,
    }));
  }

  private drawRoughRuins(rc: RoughCanvas, p: Position, s: number, make: MakeOptions) {
    rc.rectangle(p.x - s / 2, p.y - s, s, s, make('ruin:wall', {
      roughness: 2.8,
      fill: '#696969',
      fillStyle: 'cross-hatch',
      hachureGap: s / 3,
      hachureAngle: 45,
      stroke: 'black',
      strokeWidth: 2,
    }));
    rc.rectangle(p.x, p.y - s/2, s/3, s/2, make('ruin:window', {
      roughness: 2,
      stroke: 'black',
      strokeWidth: 1,
    }));
  }

  private drawCorruptionEffect(
    rc: RoughCanvas,
    p: Position,
    s: number,
    angle: number,
    make: MakeOptions
  ) {
    rc.circle(p.x, p.y, s, make('corruption', {
      fill: '#9400D3',
      fillStyle: 'zigzag-line',
      hachureGap: s / 4,
      hachureAngle: angle,
      roughness: 3,
      stroke: '#4B0082',
      strokeWidth: 2,
    }));
  }
}
