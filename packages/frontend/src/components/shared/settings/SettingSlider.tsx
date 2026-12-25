import { useId } from 'react';

export interface SettingSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  unit?: string;
  showReset?: boolean;
  resetValue?: number;
  description?: string;
  disabled?: boolean;
}

export default function SettingSlider({label,value,min,max,step=1,onChange,unit='',showReset=false,resetValue,description,disabled=false}:SettingSliderProps){
  const id=useId();
  const clamp=(n:number)=>Math.min(max,Math.max(min,n));
  const current=Number.isFinite(value)?clamp(value):min;
  return <div className="w-full space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-xs font-medium text-text-primary">{label}</label>
      <output htmlFor={id} className="text-xs tabular-nums">{current}{unit}</output>
      {showReset&&resetValue!==undefined&&Number.isFinite(resetValue)&&<button type="button" disabled={disabled} aria-label={'Reset '+label} onClick={()=>onChange(clamp(resetValue))} className="rounded-md px-2 py-1 text-xs border border-outline">Reset</button>}
    </div>
    <input id={id} type="range" min={min} max={max} step={step} value={current} disabled={disabled} aria-describedby={description?id+'-description':undefined} onChange={e=>{if(Number.isFinite(e.currentTarget.valueAsNumber))onChange(clamp(e.currentTarget.valueAsNumber));}} className="w-full accent-primary"/>
    {description&&<p id={id+'-description'} className="text-xs text-muted-foreground">{description}</p>}
  </div>;
}
