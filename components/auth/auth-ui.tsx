import type { ReactNode } from "react";
import { IconDanger, IconSuccess } from "@/components/app/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { AuthErrorToast, useAuthToasts } from "./auth-toast";
import { cn } from "@/lib/utils";

// Small parts shared by the login / password pages.

/** The page title and one line under it (the sign-in look, auth-card.css). */
export function AuthHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header>
      <h1>{title}</h1>
      {subtitle && <p className="sa-lead">{subtitle}</p>}
    </header>
  );
}

/**
 * Message above a form: red for errors, the accent colour for good news. On the sign-in pages (AuthCard) errors show as
 * a toast at the bottom (owner, 2026-12-17); `inline`: an error that IS the page's state (a dead
 * link, a load error) stays in the page.
 */
export function Notice({ tone, inline, children }: { tone: "danger" | "success"; inline?: boolean; children: ReactNode }) {
  const toasts = useAuthToasts();
  if (tone === "danger" && !inline && toasts) return <AuthErrorToast key={typeof children === "string" ? children : undefined}>{children}</AuthErrorToast>;
  return (
    <Alert
      variant={tone === "danger" ? "destructive" : "default"}
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "px-3 py-2.5",
        tone === "success" && "border-primary/35 bg-primary-soft text-foreground *:[svg]:text-primary"
      )}
    >
      {tone === "danger" ? <IconDanger /> : <IconSuccess />}
      <AlertDescription className={cn("text-current", tone === "danger" && "text-destructive")}>
        {children}
      </AlertDescription>
    </Alert>
  );
}

/** Label + field + optional hint or error under it. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  aside,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const noteId = `${htmlFor}-note`;
  return (
    <div className="space-y-2">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <Label htmlFor={htmlFor}>{label}</Label>
        {aside}
      </div>
      {children}
      {(error || hint) && (
        <p id={noteId} className={cn("text-sm", error ? "text-destructive" : "text-muted-foreground")}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

/** Full-width link that looks like a button (44px tall on phones). */
export const LINK_BUTTON =
  "inline-flex h-11 w-full items-center justify-center rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9";

/** Inline text link with a 44px tap area on phones. */
export const TEXT_LINK =
  "-my-3 inline-flex h-11 items-center text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:underline md:my-0 md:h-auto";
