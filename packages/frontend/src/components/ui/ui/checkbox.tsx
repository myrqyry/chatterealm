import React from 'react';

export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  checked?: boolean;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(({ checked, ...props }, ref) => {
  return <input ref={ref} type="checkbox" checked={checked} {...props} />;
});

Checkbox.displayName = 'Checkbox';
