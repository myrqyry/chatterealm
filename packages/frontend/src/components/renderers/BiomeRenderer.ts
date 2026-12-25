import { Biome, BIOME_RENDER_CONFIGS, type AnimationSettings } from '@chatterealm/shared';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { UnifiedRoughFillService } from '../../services/UnifiedRoughFillService';
import { BiomeTextureService } from '../../services/BiomeTextureService';
import { hasAtlasScenery } from '../../services/realmAtlas';
import type { RoughSettingsInput } from '../../services/roughSettings';

export class BiomeRenderer {
    private unifiedRoughFillService: UnifiedRoughFillService;
    private textureService: BiomeTextureService;
    private currentAnimationFrame: number = 0;
    private settings?: RoughSettingsInput;

    constructor(private rc: RoughCanvas, settings?: AnimationSettings) {
        this.unifiedRoughFillService = new UnifiedRoughFillService(this.rc);
        this.textureService = new BiomeTextureService();
        this.settings = settings;
    }

    public setAnimationFrame(frame: number): void {
        this.currentAnimationFrame = frame;
    }

    public setSettings(settings?: RoughSettingsInput): void {
        this.settings = settings;
    }

    public drawBiome(biome: Biome, tileSize: number): void {
        this.unifiedRoughFillService.applyUnifiedBiomeFill(
            biome,
            tileSize,
            this.currentAnimationFrame,
            this.settings
        );

        const config = BIOME_RENDER_CONFIGS[biome.type];
        if (config.textureOverlay && !hasAtlasScenery(biome.type)) {
            this.textureService.addTextureOverlay(
                biome,
                config.textureOverlay,
                this.rc,
                this.currentAnimationFrame,
                this.settings
            );
        }
    }
}