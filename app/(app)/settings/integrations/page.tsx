import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { IntegrationsView } from "@/components/app/integrations/integrations-view";
import { toService } from "@/lib/integrations";

export const metadata: Metadata = { title: "Integrations" };

/** Settings › Integrations (design/batch-14/integrations/v3). Owner only: others get "No access", even by URL. */
export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole(["OWNER"]);
  const { tab } = await searchParams;
  return (
    <FillPage>
      <IntegrationsView initialTab={toService(tab)} />
    </FillPage>
  );
}
