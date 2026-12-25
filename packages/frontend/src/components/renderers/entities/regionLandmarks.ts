import { BuildingType, type Building } from '@chatterealm/shared';
import type { Options } from 'roughjs/bin/core';
import { makeRoughOptions, type RoughSettingsInput } from '../../../services/roughSettings';

interface LandmarkCanvas {
  rectangle(x:number,y:number,w:number,h:number,options: Options): unknown;
  polygon(points:[number,number][],options:Options):unknown;
  line(x1:number,y1:number,x2:number,y2:number,options:Options):unknown;
}

/** Draw compact map symbols synchronously, independent of emoji assets. */
export function drawRegionLandmark(
  rc: LandmarkCanvas,
  building: Building,
  tile: number,
  settings?: RoughSettingsInput
): boolean {
  if(building.roughSvg || ![BuildingType.HOUSE,BuildingType.SHOP,BuildingType.RUINS].includes(building.type))return false;
  const x=building.position.x*tile,y=building.position.y*tile;
  const w=building.size.width*tile,h=building.size.height*tile;
  let strokeIndex=0;
  const makeOptions=makeRoughOptions(settings);
  const options=(fill?:string)=>makeOptions(building.id+':'+strokeIndex++,{
    stroke:'#3a2c25',strokeWidth:Math.max(1,tile*.035),
    roughness:.8,bowing:.7,...(fill?{fill,fillStyle:'solid' as const}:{})
  });
  const rect=(a:number,b:number,c:number,d:number,fill:string)=>rc.rectangle(x+a*w,y+b*h,c*w,d*h,options(fill));
  const poly=(pts:[number,number][],fill:string)=>rc.polygon(pts.map(([a,b])=>[x+a*w,y+b*h]),options(fill));
  const line=(a:number,b:number,c:number,d:number)=>rc.line(x+a*w,y+b*h,x+c*w,y+d*h,options());
  if(building.type===BuildingType.RUINS){
    rect(.12,.45,.76,.36,'#c5b7a0');rect(.13,.22,.19,.47,'#9a8d79');rect(.67,.30,.20,.40,'#9a8d79');
    poly([[.12,.45],[.38,.28],[.52,.46],[.72,.36],[.88,.45]],'#b4a591');
    line(.38,.59,.48,.70);line(.58,.48,.66,.58);
  }else{
    rect(.18,.38,.64,.45,'#ead4a9');
    poly([[.08,.43],[.50,.13],[.92,.43]],building.type===BuildingType.SHOP?'#6c8b82':'#b36e50');
    rect(.42,.60,.17,.23,'#715143');
    rect(.24,.48,.12,.13,'#f3e9cc');rect(.65,.48,.12,.13,'#f3e9cc');
    if(building.type===BuildingType.SHOP){
      poly([[.12,.52],[.88,.52],[.82,.65],[.18,.65]],'#e7b76c');
      line(.38,.53,.36,.64);line(.64,.53,.66,.64);
    }
  }
  return true;
}
