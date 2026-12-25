import React from 'react';

export interface MaterialDropdownOption {
  value: string | number;
  label: string;
  icon?: string;
}

interface MaterialDropdownProps {
  label: string;
  value: string | number;
  options: MaterialDropdownOption[];
  onChange: (value: string | number) => void;
  description?: string;
  disabled?: boolean;
  showIcons?: boolean;
}

const MaterialDropdown: React.FC<MaterialDropdownProps> = ({
  label,
  value,
  options,
  onChange,
  description,
  disabled = false,
  showIcons = true,
}) => {
  const id = React.useId();
  return (
    <div className="w-full space-y-1">
      <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">{label}</label>
      <select
        id={id}
        value={String(value)}
        onChange={(event) => { const option=options.find(o=>String(o.value)===event.currentTarget.value); if(option)onChange(option.value); }}
        disabled={disabled}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      >
        {options.map((option) => (
          <option key={option.value} value={String(option.value)}>
            {showIcons && option.icon ? `${option.icon} ` : ''}
            {option.label}
          </option>
        ))}
      </select>
      {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
    </div>
  );
};

export default MaterialDropdown;
