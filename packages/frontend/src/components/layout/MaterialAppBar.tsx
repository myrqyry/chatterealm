import {materialStyle,type MaterialStyle} from '../ui/materialStyle';
import React from 'react';

interface MaterialAppBarProps {
  children?: React.ReactNode;
  className?: string;
  sx?:MaterialStyle;
}

const MaterialAppBar: React.FC<MaterialAppBarProps> = ({ children, className,sx }) => {
  return <header className={className ?? 'w-full border-b bg-card p-3'} {...materialStyle(sx)}>{children}</header>;
};

export default MaterialAppBar;
