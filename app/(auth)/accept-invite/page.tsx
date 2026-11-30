import type { Metadata } from "next";
import { serverGet } from "@/lib/auth";
import { AcceptInviteForm, type InviteCheck } from "./accept-invite-form";

export const metadata: Metadata = {
  title: "Accept your invite",
  // The token is in the URL: never send it to other sites as a referrer.
  referrer: "no-referrer",
};

// Blocks on the server on purpose (URL data), so nothing flashes.
export const instant = false;

/** Check the link on the server, so the page shows the right state at once. */
async function checkInvite(token: string): Promise<InviteCheck> {
  if (!token) return { kind: "invalid" };
  const result = await serverGet<{ email: string; displayName?: string | null }>(
    `/auth/invitation?token=${encodeURIComponent(token)}`,
    { public: true }
  );
  if (result.ok) return { kind: "ready", email: result.data.email, displayName: result.data.displayName ?? null };
  if (result.status === 400 || result.status === 404 || result.status === 410) return { kind: "invalid" };
  return { kind: "error" };
}

export default async function AcceptInvitePage({ searchParams }: PageProps<"/accept-invite">) {
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";
  return <AcceptInviteForm token={value} check={await checkInvite(value)} />;
}
