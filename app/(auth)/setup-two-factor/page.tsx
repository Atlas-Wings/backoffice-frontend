import type { Metadata } from "next";
import { safeNextPath } from "@/lib/auth-types";
import { ForcedSetup } from "@/components/auth/two-factor";

export const metadata: Metadata = { title: "Set up two-factor" };

// Blocks on the server on purpose (URL data), so nothing flashes.
export const instant = false;

// The forced setup (users v4 §2): the Owner turned two-factor on, so after the
// password the login lands here (a half-done login that may only set up 2FA).
// Full screen in the login column; logging out is the only way to leave.
export default async function SetupTwoFactorPage({ searchParams }: PageProps<"/setup-two-factor">) {
  const { next } = await searchParams;
  return <ForcedSetup next={safeNextPath(typeof next === "string" ? next : null)} />;
}
