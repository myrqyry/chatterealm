import { BiomeRenderConfig, BiomeType } from '../types/biomes';

export const BIOME_RENDER_CONFIGS: Record<BiomeType, BiomeRenderConfig> = {
  [BiomeType.GRASSLAND]: {
    name: 'Grassland',
    colors: { primary: '#cbd9a8', secondary: '#b7c795', border: '#879773' },
    roughnessBase: 1.2,
    bowingBase: 0.8,
    fillPattern: 'hachure',
    hachureAngle: 45,
    hachureGap: 9,
    strokeWidth: 1.5,
    textureOverlay: { type: 'trees', density: 0.05, size: 8 },
  },
  [BiomeType.FOREST]: {
    name: 'Forest',
    colors: { primary: '#a8b98e', secondary: '#91a77e', border: '#657a5b' },
    roughnessBase: 1.5,
    bowingBase: 1,
    fillPattern: 'hachure',
    hachureAngle: -45,
    hachureGap: 10,
    strokeWidth: 1.5,
    textureOverlay: { type: 'trees', density: 0.2, size: 10 },
  },
  [BiomeType.DESERT]: {
    name: 'Desert',
    colors: { primary: '#e6c99a', secondary: '#d8b783', border: '#ae8d62' },
    roughnessBase: 0.8,
    bowingBase: 0.2,
    fillPattern: 'dots',
    hachureAngle: 0,
    hachureGap: 10,
    strokeWidth: 1,
  },
  [BiomeType.WASTELAND]: {
    name: 'Wasteland',
    colors: { primary: '#b9b2a6', secondary: '#a39d92', border: '#7e786f' },
    roughnessBase: 2.5,
    bowingBase: 2,
    fillPattern: 'cross-hatch',
    hachureAngle: 45,
    hachureGap: 8,
    strokeWidth: 2,
    textureOverlay: { type: 'rocks', density: 0.1, size: 6 },
  },
  [BiomeType.TOXIC_ZONE]: {
    name: 'Toxic Zone',
    colors: { primary: '#c8d98e', secondary: '#b4ca78', border: '#7f9654' },
    roughnessBase: 3,
    bowingBase: 2.5,
    fillPattern: 'solid',
    hachureAngle: 0,
    hachureGap: 0,
    strokeWidth: 1,
    animationProperties: { breathingIntensity: 0.3, colorPulse: 0.5, roughnessVariation: 1.5 },
  },
  [BiomeType.RADIATION_FIELD]: {
    name: 'Radiation Field',
    colors: { primary: '#e4d88e', secondary: '#d4c477', border: '#a3924f' },
    roughnessBase: 1,
    bowingBase: 3,
    fillPattern: 'zigzag-line',
    hachureAngle: 0,
    hachureGap: 6,
    strokeWidth: 2,
    animationProperties: { breathingIntensity: 0.5, colorPulse: 0.8, roughnessVariation: 2 },
  },
  [BiomeType.CRYSTAL_GARDEN]: {
    name: 'Crystal Garden',
    colors: { primary: '#c4e1df', secondary: '#a8d2d2', border: '#72a8aa' },
    roughnessBase: 0.5,
    bowingBase: 0.5,
    fillPattern: 'hachure',
    hachureAngle: 60,
    hachureGap: 3,
    strokeWidth: 1,
    textureOverlay: { type: 'crystals', density: 0.15, size: 12 },
    animationProperties: { breathingIntensity: 0.1, colorPulse: 0.2, roughnessVariation: 0.5 },
  },
  [BiomeType.URBAN_RUINS]: {
    name: 'Urban Ruins',
    colors: { primary: '#a7a29a', secondary: '#918d86', border: '#65625e' },
    roughnessBase: 2,
    bowingBase: 0.2,
    fillPattern: 'cross-hatch',
    hachureAngle: 90,
    hachureGap: 10,
    strokeWidth: 2.5,
    textureOverlay: { type: 'ruins', density: 0.08, size: 15 },
  },
  [BiomeType.INFECTED_NORMAL]: {
    name: 'Infected Territory',
    colors: { primary: '#d4c3d4', secondary: '#c2aec5', border: '#8b6f91' },
    roughnessBase: 3.5,
    bowingBase: 4,
    fillPattern: 'hachure',
    hachureAngle: 15,
    hachureGap: 7,
    strokeWidth: 2,
    textureOverlay: { type: 'corruption', density: 0.1, size: 5 },
    animationProperties: { breathingIntensity: 0.7, colorPulse: 0.3, roughnessVariation: 2.5 },
  },
  [BiomeType.INFECTED_HEAVY]: {
    name: 'Heavily Infected Territory',
    colors: { primary: '#bda3bd', secondary: '#a98ba9', border: '#7e5e80' },
    roughnessBase: 4.5,
    bowingBase: 5,
    fillPattern: 'cross-hatch',
    hachureAngle: 30,
    hachureGap: 6,
    strokeWidth: 2.5,
    textureOverlay: { type: 'corruption', density: 0.25, size: 8 },
    animationProperties: { breathingIntensity: 1, colorPulse: 0.5, roughnessVariation: 3.5 },
  },
  [BiomeType.INFECTED_CORE]: {
    name: 'Infection Core',
    colors: { primary: '#8f6f91', secondary: '#765577', border: '#563b58' },
    roughnessBase: 6,
    bowingBase: 7,
    fillPattern: 'solid',
    hachureAngle: 0,
    hachureGap: 0,
    strokeWidth: 3,
    textureOverlay: { type: 'corruption', density: 0.5, size: 12 },
    animationProperties: { breathingIntensity: 1.5, colorPulse: 1, roughnessVariation: 5 },
  },
  // Adding configs for other existing biomes for completeness
  [BiomeType.WATER]: {
    name: 'Water',
    colors: { primary: '#9fc6d4', secondary: '#82b1c4', border: '#5f8fa6' },
    roughnessBase: 0.5, bowingBase: 2, fillPattern: 'solid', hachureAngle: 0, hachureGap: 0, strokeWidth: 1
  },
  [BiomeType.OCEAN]: {
    name: 'Ocean',
    colors: { primary: '#769eaf', secondary: '#5f879e', border: '#456b82' },
    roughnessBase: 1, bowingBase: 3, fillPattern: 'solid', hachureAngle: 0, hachureGap: 0, strokeWidth: 1
  },
  [BiomeType.RIVER]: {
    name: 'River',
    colors: { primary: '#b4d4d8', secondary: '#96c0ca', border: '#6b9eaa' },
    roughnessBase: 0.2, bowingBase: 1.4, fillPattern: 'solid', hachureAngle: 0, hachureGap: 0, strokeWidth: 1
  },
  [BiomeType.MOUNTAIN_PEAK]: {
    name: 'Mountain Peak',
    colors: { primary: '#d9d6cf', secondary: '#f0ebe0', border: '#8f8b84' },
    roughnessBase: 4, bowingBase: 1, fillPattern: 'hachure', hachureAngle: 45, hachureGap: 10, strokeWidth: 3
  },
  [BiomeType.MOUNTAIN]: {
    name: 'Mountain',
    colors: { primary: '#b9b3aa', secondary: '#a39e96', border: '#7d7972' },
    roughnessBase: 3, bowingBase: 1, fillPattern: 'cross-hatch', hachureAngle: 45, hachureGap: 17, strokeWidth: 1.5
  },
  [BiomeType.HILLS]: {
    name: 'Hills',
    colors: { primary: '#d4c99a', secondary: '#c2b783', border: '#968b62' },
    roughnessBase: 1.5, bowingBase: 0.5, fillPattern: 'hachure', hachureAngle: 20, hachureGap: 11, strokeWidth: 1.5
  },
  [BiomeType.SNOW]: {
    name: 'Snow',
    colors: { primary: '#f1eee5', secondary: '#e4e5df', border: '#b9c2c2' },
    roughnessBase: 0.8, bowingBase: 0.8, fillPattern: 'solid', hachureAngle: 0, hachureGap: 0, strokeWidth: 1
  },
  [BiomeType.ICE]: {
    name: 'Ice',
    colors: { primary: '#dcebef', secondary: '#c4dfe7', border: '#91b5c2' },
    roughnessBase: 0.3, bowingBase: 0.2, fillPattern: 'cross-hatch', hachureAngle: 45, hachureGap: 15, strokeWidth: 0.8
  },
  [BiomeType.SNOWY_HILLS]: {
    name: 'Snowy Hills',
    colors: { primary: '#e4e5df', secondary: '#d2dce0', border: '#a5b4bc' },
    roughnessBase: 1.8, bowingBase: 1, fillPattern: 'hachure', hachureAngle: -20, hachureGap: 8, strokeWidth: 1.5
  },
  [BiomeType.DUNES]: {
    name: 'Dunes',
    colors: { primary: '#e7d2a7', secondary: '#d8bd8e', border: '#b29369' },
    roughnessBase: 1, bowingBase: 1.5, fillPattern: 'zigzag-line', hachureAngle: 0, hachureGap: 8, strokeWidth: 1.2
  },
  [BiomeType.OASIS]: {
    name: 'Oasis',
    colors: { primary: '#a9c9a0', secondary: '#8db98e', border: '#648c6c' },
    roughnessBase: 0.7, bowingBase: 1, fillPattern: 'solid', hachureAngle: 0, hachureGap: 0, strokeWidth: 1,
    textureOverlay: { type: 'trees', density: 0.3, size: 7 }
  },
  [BiomeType.SAND]: {
    name: 'Sand',
    colors: { primary: '#ead9b5', secondary: '#ddc79e', border: '#b39d78' },
    roughnessBase: 0.5, bowingBase: 0.5, fillPattern: 'dots', hachureAngle: 0, hachureGap: 15, strokeWidth: 1
  },
  [BiomeType.DENSE_JUNGLE]: {
    name: 'Dense Jungle',
    colors: { primary: '#789b70', secondary: '#64875f', border: '#49634d' },
    roughnessBase: 2.2, bowingBase: 1.8, fillPattern: 'hachure', hachureAngle: -55, hachureGap: 4, strokeWidth: 2.5,
    textureOverlay: { type: 'trees', density: 0.4, size: 12 }
  },
  [BiomeType.JUNGLE]: {
    name: 'Jungle',
    colors: { primary: '#9fbd91', secondary: '#86a97c', border: '#5f7e62' },
    roughnessBase: 1.8, bowingBase: 1.5, fillPattern: 'hachure', hachureAngle: -50, hachureGap: 5, strokeWidth: 2,
    textureOverlay: { type: 'trees', density: 0.25, size: 10 }
  },
  [BiomeType.DEEP_WATER]: {
    name: 'Deep Water',
    colors: { primary: '#587f98', secondary: '#476b85', border: '#34536b' },
    roughnessBase: 1.2, bowingBase: 3.5, fillPattern: 'solid', hachureAngle: 0, hachureGap: 0, strokeWidth: 1
  },
  [BiomeType.MARSH]: {
    name: 'Marsh',
    colors: { primary: '#a9b28a', secondary: '#929e78', border: '#6f7d5e' },
    roughnessBase: 1.3, bowingBase: 2, fillPattern: 'zigzag-line', hachureAngle: 10, hachureGap: 7, strokeWidth: 1.5
  },
  [BiomeType.SWAMP]: {
    name: 'Swamp',
    colors: { primary: '#929d78', secondary: '#7d8967', border: '#5c6852' },
    roughnessBase: 1.6, bowingBase: 2.5, fillPattern: 'cross-hatch', hachureAngle: 80, hachureGap: 9, strokeWidth: 1.8
  },
  [BiomeType.DENSE_FOREST]: {
    name: 'Dense Forest',
    colors: { primary: '#829b78', secondary: '#6f8868', border: '#4f654e' },
    roughnessBase: 2, bowingBase: 1.2, fillPattern: 'hachure', hachureAngle: -45, hachureGap: 4, strokeWidth: 2.2,
    textureOverlay: { type: 'trees', density: 0.35, size: 11 }
  },
  [BiomeType.CLEARING]: {
    name: 'Clearing',
    colors: { primary: '#e3cda4', secondary: '#d5ba8e', border: '#a98c68' },
    roughnessBase: 0.7, bowingBase: 0.4, fillPattern: 'solid', hachureAngle: 0, hachureGap: 0, strokeWidth: 1
  },
  [BiomeType.ROLLING_HILLS]: {
    name: 'Rolling Hills',
    colors: { primary: '#c9bd8c', secondary: '#b5a876', border: '#8c805a' },
    roughnessBase: 1.4, bowingBase: 0.8, fillPattern: 'hachure', hachureAngle: 10, hachureGap: 7, strokeWidth: 1.3
  },
  [BiomeType.FLOWER_FIELD]: {
    name: 'Flower Field',
    colors: { primary: '#e7c6c5', secondary: '#d9a9b2', border: '#b77f8e' },
    roughnessBase: 0.6, bowingBase: 0.6, fillPattern: 'zigzag-line', hachureAngle: 45, hachureGap: 5, strokeWidth: 1,
    textureOverlay: { type: 'trees', density: 0.02, size: 5 }
  },
  [BiomeType.ROUGH_TERRAIN]: {
    name: 'Rough Terrain',
    colors: { primary: '#b7a18a', secondary: '#a18b75', border: '#7c6858' },
    roughnessBase: 2.8, bowingBase: 1.5, fillPattern: 'cross-hatch', hachureAngle: 45, hachureGap: 8, strokeWidth: 2.2,
    textureOverlay: { type: 'rocks', density: 0.15, size: 7 }
  },
  [BiomeType.ANCIENT_RUINS]: {
    name: 'Ancient Ruins',
    colors: { primary: '#b7b1a4', secondary: '#a39e92', border: '#7c766c' },
    roughnessBase: 2.1, bowingBase: 0.3, fillPattern: 'cross-hatch', hachureAngle: 90, hachureGap: 12, strokeWidth: 2.5,
    textureOverlay: { type: 'ruins', density: 0.12, size: 18 }
  },
  [BiomeType.PLAIN]: {
    name: 'Plain',
    colors: { primary: '#e7dfb9', secondary: '#d8cfa4', border: '#a89e78' },
    roughnessBase: 1, bowingBase: 0.5, fillPattern: 'solid', hachureAngle: 0, hachureGap: 0, strokeWidth: 1
  }
};