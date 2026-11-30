import type { ReactNode } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

// Small parts shared by the login / password pages.

/** Page title and one line under it. */
export function AuthHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="space-y-1">
      <p className="text-sm font-medium text-muted-foreground">Atlas Wings</p>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
    </header>
  );
}

/** Message box above a form: red for errors, green for good news. */
export function Notice({ tone, children }: { tone: "danger" | "success"; children: ReactNode }) {
  return (
    <Alert
      variant={tone === "danger" ? "destructive" : "default"}
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "px-3 py-2.5",
        tone === "success" && "border-emerald-600/30 text-emerald-700 dark:text-emerald-400"
      )}
    >
      {tone === "danger" ? <CircleAlert aria-hidden /> : <CircleCheck aria-hidden />}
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
