import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface FormDialogProps {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}

/** A dialog on desktop and tablet, the full screen on mobile. */
export function FormDialog({ title, description, onClose, children }: FormDialogProps) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent {...(!description && { 'aria-describedby': undefined })}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Leaves a dialog that has its own address: back to where it was opened, or to its list. */
export function useCloseRoute(fallback: string): () => void {
  const navigate = useNavigate();
  const { state } = useLocation() as { state: { from?: string } | null };
  return () => void navigate(state?.from ?? fallback, { preventScrollReset: true });
}

/** Router state that lets a dialog return to the current page. */
export function useReturnState(): { from: string } {
  const { pathname, search } = useLocation();
  return { from: `${pathname}${search}` };
}
