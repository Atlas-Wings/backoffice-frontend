import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { FillPage } from "@/components/app/data-table/fill-page";
import { TagsPage } from "@/components/app/products/labels-view";

export const metadata: Metadata = { title: "Labels & destinations" };

// Workspace › Products › Labels & destinations (design/labels, batch-5 §4): two tabs, Labels |
// Destinations (?tab=destinations). Each needs its own view key; with neither: "No access".
export default async function LabelsPage({ searchParams }: PageProps<"/products/labels">) {
  const user = await requireUser();
  const show = { labels: can(user, "labels.view"), destinations: can(user, "destinations.view") };
  if (!show.labels && !show.destinations) forbidden();
  const { tab } = await searchParams;
  const initial = (tab === "destinations" && show.destinations) || !show.labels ? "destinations" : "labels";
  return (
    <FillPage>
      <TagsPage initial={initial} show={show} />
    </FillPage>
  );
}
