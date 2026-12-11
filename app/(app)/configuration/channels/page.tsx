import type { Metadata } from "next";
import { connection } from "next/server";
import { forbidden } from "next/navigation";
import { requirePermission, serverGet } from "@/lib/auth";
import { CONFIG_PATHS, readRange, statsPath, toList, type Brand, type Channel, type ChannelStats } from "@/lib/config";
import { FillPage } from "@/components/app/data-table/fill-page";
import { ChannelsView } from "@/components/app/config/channels-view";

export const metadata: Metadata = { title: "Channels" };

// Owner, and managers with this page's View (permissions); others get "No access", even by URL (the backend refuses them too).
// Also: the visits for the date range (?range= or ?from=&to=), and the brands for the link per brand.
export default async function ChannelsPage({ searchParams }: PageProps<"/configuration/channels">) {
  await requirePermission("channels.view");
  // Today's date is read at request time, never in the prerendered shell (Cache Components).
  await connection();
  const range = readRange(await searchParams);
  const [result, brands, stats] = await Promise.all([
    serverGet<unknown>(CONFIG_PATHS.channels),
    serverGet<unknown>(CONFIG_PATHS.brands),
    serverGet<ChannelStats>(statsPath(range.from, range.to)),
  ]);
  if (!result.ok && result.status === 403) forbidden();
  return (
    <FillPage>
      <ChannelsView
        channels={result.ok ? toList<Channel>(result.data) : null}
        brands={brands.ok ? toList<Brand>(brands.data) : []}
        stats={stats.ok ? stats.data : null}
        range={range}
        failed={!result.ok}
      />
    </FillPage>
  );
}
