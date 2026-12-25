import { materialStyle, type MaterialStyle } from './materialStyle';
import React from 'react';
import { cn } from '@/lib/utils';

interface MaterialChipProps {
  label: string;
  className?: string;
  size?: 'small' | 'medium';
  sx?: MaterialStyle;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
}

const MaterialChip: React.FC<MaterialChipProps> = ({ label, className, size = 'medium', sx,onClick }) => {
  const classes=cn('inline-flex items-center rounded-full bg-secondary text-secondary-foreground',
    size==='small'?'px-2 py-0.5 text-xs':'px-3 py-1 text-sm',className);
  const props={className:classes,...materialStyle(sx)};
  return onClick?<button type="button" {...props} onClick={onClick}>{label}</button>:<span {...props}>{label}</span>;
};

export default MaterialChip;
