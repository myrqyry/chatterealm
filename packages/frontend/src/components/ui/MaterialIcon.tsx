import { materialStyle, type MaterialStyle } from './materialStyle';
import React from 'react';

interface MaterialIconProps {
  children?: React.ReactNode;
  className?: string;
  sx?: MaterialStyle;
}

const MaterialIcon: React.FC<MaterialIconProps> = ({ children, className,sx }) => {
  return <span className={className} {...materialStyle(sx)}>{children}</span>;
};

export default MaterialIcon;
