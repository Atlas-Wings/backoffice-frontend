"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { DialogSize } from "@/components/ui/dialog";
import { Notice } from "@/components/auth/auth-ui";
import { errorMessage } from "@/lib/api";

/**
 * "Are you sure?" before an action (design/dialogs.md). One section, no X,
 * "Cancel" + the main action. `destructive` = red, only for actions that
 * delete, end or discard something; everything else is the dark primary.
 * Cancel gets the first focus (Enter or a stray tap never confirms). Stays
 * open with the pending label while it runs, and shows the error inside if it
 * fails. Phones: main action on top, Cancel below, full width.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  destructive = false,
  size = "sm",
  icon,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A short question: "Delete “Name”?". */
  title: string;
  /** One or two short sentences: what happens. */
  description: ReactNode;
  /** The verb of the action: "Delete", "Log out". Never "OK" / "Yes". */
  confirmLabel: string;
  /** While it runs: "Deleting…". */
  pendingLabel: string;
  /**
   * @deprecated The stay button is always "Cancel" (owner, dialogs standard).
   * Kept so old calls still compile; it is ignored. Remove it from your call.
   */
  cancelLabel?: string;
  /** Red main button: delete, end or discard something. */
  destructive?: boolean;
  /** sm 400 (default) · md 520 · lg 600 (only with a form inside). */
  size?: DialogSize;
  /** Small icon before the title. */
  icon?: ReactNode;
  onConfirm: () => Promise<void>;
  /** Extra content under the text (e.g. a small form). */
  children?: ReactNode;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  async function confirm() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setError(null);
        onOpenChange(next);
      }}
    >
      <AlertDialogContent size={size} initialFocus={cancelRef}>
        <AlertDialogHeader>
          {icon && (
            <AlertDialogMedia className={destructive ? "bg-destructive/10 text-destructive" : undefined}>{icon}</AlertDialogMedia>
          )}
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {error && <Notice tone="danger">{error}</Notice>}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={pending}>
            Cancel
          </AlertDialogCancel>
          <Button variant={destructive ? "destructive" : "default"} onClick={confirm} disabled={pending}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
