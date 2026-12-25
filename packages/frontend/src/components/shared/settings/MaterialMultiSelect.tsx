import { useId } from 'react';
import type { MaterialDropdownOption } from './MaterialDropdown';

export interface MaterialMultiSelectProps {
  label:string;
  value:ReadonlyArray<string|number>;
  options:ReadonlyArray<MaterialDropdownOption>;
  onChange:(values:Array<string|number>)=>void;
  description?:string;
  disabled?:boolean;
}

export default function MaterialMultiSelect({label,value,options,onChange,description,disabled=false}:MaterialMultiSelectProps){
  const id=useId();
  const selected=Array.isArray(value)?value:[];
  return <fieldset disabled={disabled} className="w-full space-y-1.5" aria-describedby={description?id+'-description':undefined}>
    <legend className="text-xs font-medium text-text-primary">{label}</legend>
    <div className="flex flex-wrap gap-1.5">
      {options.map(option=>{
        const active=selected.includes(option.value);
        return <button key={typeof option.value+':'+option.value} type="button" aria-pressed={active} disabled={disabled} onClick={()=>onChange(active?selected.filter(v=>v!==option.value):[...selected,option.value])} className={'rounded-md border px-2.5 py-1 text-xs '+(active?'bg-primary text-on-primary border-primary':'bg-surface-variant text-text-secondary border-outline')}>
          {option.icon&&<span aria-hidden="true">{option.icon} </span>}{option.label}
        </button>;
      })}
    </div>
    {description&&<p id={id+'-description'} className="text-xs text-muted-foreground">{description}</p>}
  </fieldset>;
}
