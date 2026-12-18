"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { IconDanger } from "@/components/app/icons";

/** On the sign-in pages only (AuthCard): Notice's errors become toasts. Elsewhere they stay inline. */
const ToastErrors = createContext(false);
export const useAuthToasts = () => useContext(ToastErrors);
export function AuthToastScope({ children }: { children: ReactNode }) {
  return <ToastErrors.Provider value>{children}</ToastErrors.Provider>;
}

/**
 * Sign-in errors as a toast at the bottom centre (owner, 2026-12-17). It stays until it is
 * closed or the error goes away; a new error (the parent remounts it) shows again.
 */
export function AuthErrorToast({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div role="alert" className="aw-auth-toast">
      <IconDanger />
      <div className="min-w-0 flex-1">{children}</div>
      <button type="button" aria-label="Close the message" onClick={() => setOpen(false)}>
        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}
