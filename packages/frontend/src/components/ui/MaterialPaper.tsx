import { materialStyle, type MaterialStyle } from './materialStyle';
import React from 'react';
import { cn } from '@/lib/utils';

interface MaterialPaperProps {
  children: React.ReactNode;
  className?: string;
  sx?: MaterialStyle;
}

const MaterialPaper: React.FC<MaterialPaperProps> = ({ children, className, sx }) => {
  return (
    <div className={cn('rounded-lg border bg-card text-card-foreground shadow-sm', className)} {...materialStyle(sx)}>
      {children}
    </div>
  );
};

export default MaterialPaper;
