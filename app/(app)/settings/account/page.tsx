import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { accountRows } from "./account-parts";
import { AccountView } from "./account-view";
import { dayKey } from "./sign-ins";

export const metadata: Metadata = { title: "Account" };

/** Your details, at a glance, and the year of sign-ins (design/account/v3/SPEC.md). */
export default async function AccountSettingsPage({ searchParams }: PageProps<"/settings/account">) {
  const user = await requireUser("/settings/account");
  const asked = Number((await searchParams).year);
  return <AccountView rows={accountRows(user)} today={dayKey(new Date())} initialYear={Number.isInteger(asked) && asked > 2000 ? asked : undefined} />;
}
