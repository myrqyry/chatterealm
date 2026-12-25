import type { CSSProperties } from 'react';
type Spacing = string | number;
type BaseStyle = CSSProperties & Partial<Record<'p'|'px'|'py'|'pt'|'pb'|'pl'|'pr'|'m'|'mx'|'my'|'mt'|'mb'|'ml'|'mr',Spacing>>;
type InteractiveStyle = Pick<CSSProperties,'background'|'backgroundColor'|'borderColor'|'color'|'transform'|'boxShadow'|'opacity'>;
export type MaterialStyle = BaseStyle & {'&:hover'?:InteractiveStyle;'&:disabled'?:InteractiveStyle;'& .MuiChip-label'?:Pick<BaseStyle,'px'>};

const spacingKeys = {
 p:['padding'],px:['paddingLeft','paddingRight'],py:['paddingTop','paddingBottom'],pt:['paddingTop'],pb:['paddingBottom'],pl:['paddingLeft'],pr:['paddingRight'],
 m:['margin'],mx:['marginLeft','marginRight'],my:['marginTop','marginBottom'],mt:['marginTop'],mb:['marginBottom'],ml:['marginLeft'],mr:['marginRight']
} as const;

/** Bounded adapter for the remaining legacy sx callers, not a general CSS-in-JS engine. */
export function materialStyle(sx?:MaterialStyle,style?:CSSProperties){
 const result:Record<string,unknown>={};
 const hover:string[]=[],disabled:string[]=[];
 const spacing=(value:unknown)=>typeof value==='number'?value*8:value;
 for(const [key,value] of Object.entries(sx??{})){
  if(key==='&:hover'||key==='&:disabled'){
   const state=key==='&:hover'?'hover':'disabled', keys=state==='hover'?hover:disabled;
   for(const [prop,v] of Object.entries(value??{})){
    if(v==null)continue;
    const css=prop.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
    keys.push(css);result['--realm-'+state+'-'+css]=String(v);
   }
  }else if(key==='& .MuiChip-label'){
   const px=(value as {px?:Spacing})?.px;
   if(px!==undefined)result.paddingLeft=result.paddingRight=spacing(px);
  }else if(Object.prototype.hasOwnProperty.call(spacingKeys,key)){
   for(const prop of spacingKeys[key as keyof typeof spacingKeys])result[prop]=spacing(value);
  }else result[key]=value;
 }
 return {style:{...result,...style} as CSSProperties,'data-realm-hover':hover.join(' ')||undefined,'data-realm-disabled':disabled.join(' ')||undefined};
}
