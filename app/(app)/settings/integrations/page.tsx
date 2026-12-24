import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { IntegrationsView } from "@/components/app/integrations/integrations-view";

export const metadata: Metadata = { title: "Integrations" };

/** Settings › Integrations (design/batch-24 API): one card, one accordion row per service. Owner only: others get "No access", even by URL. */
export default async function IntegrationsPage() {
  await requireRole(["OWNER"]);
  return <IntegrationsView />;
}
