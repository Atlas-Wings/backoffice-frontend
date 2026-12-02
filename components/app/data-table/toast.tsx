"use client";

import { useEffect, type ReactNode } from "react";
import { IconDone } from "./dt-icons";

export type ToastData = { id: number; text: ReactNode; undo?: () => void };

/**
 * "Moved IP · Device after Who. Saved for you. Undo" — 5 s, bottom centre.
 * One at a time: a new toast replaces the old one.
 */
export function TableToast({ toast, onClose }: { toast: ToastData | null; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4">
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center gap-2 rounded-[calc(var(--radius)*1.1)] bg-foreground py-2 pr-2.5 pl-3.5 text-[length:calc(12.5px*var(--aw-text-scale))] text-background shadow-lg animate-in fade-in slide-in-from-bottom-2 motion-reduce:animate-none [&_b]:font-semibold"
        >
          <IconDone className="size-4 text-emerald-400" />
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                onClose();
              }}
              className="ml-1.5 rounded-sm underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-background"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
