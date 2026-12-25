import { describe, expect, it, vi } from 'vitest';
import { BuildingType, BiomeType, type Building } from '@chatterealm/shared';
import { drawRegionLandmark } from '../../components/renderers/entities/regionLandmarks';

describe('local landmark drawing',()=>{
  it('draws each generated landmark with stable RoughJS geometry and no async assets',()=>{
    for(const type of [BuildingType.HOUSE,BuildingType.SHOP,BuildingType.RUINS]){
      const b:Building={id:'landmark_1_0',type,emoji:'',position:{x:2,y:3},name:'Landmark',
        description:'',size:{width:1,height:1},isAccessible:false,spawnChance:1,terrainPreference:[BiomeType.PLAIN]};
      const rc={rectangle:vi.fn(),polygon:vi.fn(),line:vi.fn()};
      expect(drawRegionLandmark(rc,b,32)).toBe(true);
      const first=JSON.stringify([rc.rectangle.mock.calls,rc.polygon.mock.calls,rc.line.mock.calls]);
      expect(rc.rectangle.mock.calls.length+rc.polygon.mock.calls.length+rc.line.mock.calls.length).toBeGreaterThan(2);
      rc.rectangle.mockClear();rc.polygon.mockClear();rc.line.mockClear();
      drawRegionLandmark(rc,b,32);
      expect(JSON.stringify([rc.rectangle.mock.calls,rc.polygon.mock.calls,rc.line.mock.calls])).toBe(first);
      expect(drawRegionLandmark(rc,{...b,roughSvg:'<svg/>'},32)).toBe(false);
    }
  });
});
