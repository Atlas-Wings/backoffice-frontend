"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { IconDevices, IconLogout } from "@/components/app/icons";
import { api } from "@/lib/api";

export type LogoutKind = "one" | "all";

/** Log out (this device) or everywhere. Always asks first: a tap by mistake must not end the session. */
export function LogoutDialog({
  kind,
  open,
  onOpenChange,
}: {
  kind: LogoutKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const all = kind === "all";
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={all ? "Log out from all devices?" : "Log out?"}
      description={
        all
          ? "This ends your session on every phone and computer, this one too."
          : "You will need your password to log in again."
      }
      confirmLabel={all ? "Log out everywhere" : "Log out"}
      pendingLabel="Logging out…"
      // Owner: log out reads as destructive (red confirm), no icon in the dialog.
      destructive
      onConfirm={async () => {
        try {
          await api(all ? "/auth/logout-all" : "/auth/logout", { method: "POST" });
        } catch {
          // Even if the call fails, leave: the server guards check again.
        }
        // Full page load on purpose: it drops every cached page of the old session.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/login");
        // Keep the dialog busy ("Logging out…") until the login page shows.
        await new Promise(() => {});
      }}
    />
  );
}

const BUTTONS: Record<LogoutKind, { label: string; Icon: typeof IconLogout }> = {
  one: { label: "Log out", Icon: IconLogout },
  all: { label: "Log out from all devices", Icon: IconDevices },
};

/** Log-out buttons for a page (Settings › Security shows only "all devices"). */
export function LogoutButtons({ kinds = ["one", "all"] }: { kinds?: LogoutKind[] }) {
  const [open, setOpen] = useState<LogoutKind | null>(null);
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row">
        {kinds.map((kind) => {
          const { label, Icon } = BUTTONS[kind];
          return (
            <Button key={kind} variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => setOpen(kind)}>
              <Icon className="size-4" />
              {label}
            </Button>
          );
        })}
      </div>
      {kinds.map((kind) => (
        <LogoutDialog key={kind} kind={kind} open={open === kind} onOpenChange={(o) => !o && setOpen(null)} />
      ))}
    </>
  );
}
