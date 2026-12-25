import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/ui/dialog';

interface MaterialDialogProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
  fullWidth?: boolean;
}

const MaterialDialog: React.FC<MaterialDialogProps> = ({
  open,
  onOpenChange,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth,
  fullWidth,
}) => {
  const width = maxWidth && ({sm:"28rem",md:"56rem",lg:"72rem"} as Record<string,string>)[maxWidth] || maxWidth;
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      onOpenChange?.(nextOpen);
      if (!nextOpen) {
        onClose?.();
      }
    }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto" style={{width:fullWidth?"calc(100% - 1rem)":undefined,maxWidth:width?`min(calc(100vw - 1rem), ${width})`:undefined}}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {children}
        {footer ? <DialogFooter>{footer}</DialogFooter> : null}
      </DialogContent>
    </Dialog>
  );
};

export default MaterialDialog;
