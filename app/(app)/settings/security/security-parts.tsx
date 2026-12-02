import { IconShieldOff, IconSuccess } from "@/components/app/icons";
import { cn } from "@/lib/utils";

// Shared by the page and its loader (design/security/SPEC.md), so they can not drift.

export const PAGE_TITLE = "Security";
export const PAGE_DESCRIPTION = "How you log in, and where you are logged in.";

export const COPY = {
  password: {
    label: "Password",
    help: "We email you a link to choose a new one. The link works for one hour.",
    button: "Email me a link",
  },
  twoFactor: {
    label: "Two-factor",
    helpOff: "Add a code from an authenticator app to each login. It protects your account if your password leaks.",
    /** Not the Owner, off: only the Owner turns it on (design/users/v4/SPEC.md §3). */
    helpOffUser: "Your login uses only your password.",
    helpOn: "At each login you enter a code from your authenticator app.",
    turnOn: "Turn on",
    turnOff: "Turn off",
    lockOff: "Off · Only the Owner can turn it on",
    lockOn: "On · Turned on by the Owner",
  },
  // The backend does not say how many codes are left yet, so no count.
  backup: { label: "Backup codes", help: "For when you lose your phone. Each code works once.", button: "New backup codes" },
  sessions: {
    label: "Where you are logged in",
    help: "Lost a phone, or used a shared computer? Sign that device out. You stay logged in here.",
    button: "Log out everywhere else",
  },
};

/** On / Off at the end of the section line (standard status style: only the icon is coloured). */
export function TwoFactorStatus({ on, className }: { on: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap", !on && "text-muted-foreground", className)}>
      {on ? <IconSuccess className="size-3 text-emerald-600 dark:text-emerald-400" /> : <IconShieldOff className="size-3" />}
      {on ? "On" : "Off"}
    </span>
  );
}

/** Owner: full control. Others: status only, with a lock. */
export function twoFactorHelp(on: boolean, owner: boolean) {
  return on ? COPY.twoFactor.helpOn : owner ? COPY.twoFactor.helpOff : COPY.twoFactor.helpOffUser;
}

/** Section buttons: the default size, full width on phones. */
export const ROW_BUTTON = "max-md:w-full";
