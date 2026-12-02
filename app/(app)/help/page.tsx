import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Help" };

/** Not ready yet (owner): the real guides come later. */
export default async function HelpPage() {
  await requireUser("/help");
  return <ComingSoon text="Guides and answers will be here." />;
}
