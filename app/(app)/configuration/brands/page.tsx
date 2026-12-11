import type { Metadata } from "next";
import { connection } from "next/server";
import { forbidden } from "next/navigation";
import { requirePermission, serverGet } from "@/lib/auth";
import { brandStatsPath, CONFIG_PATHS, toList, type Brand, type BrandStats } from "@/lib/config";
import { FillPage } from "@/components/app/data-table/fill-page";
import { BrandsView } from "@/components/app/config/brands-view";

export const metadata: Metadata = { title: "Brands" };

// Owner, and managers with this page's View (permissions); others get "No access", even by URL (the backend refuses them too).
// ?year= picks the year of the Requests column (this year by default).
export default async function BrandsPage({ searchParams }: PageProps<"/configuration/brands">) {
  await requirePermission("brands.view");
  const params = await searchParams;
  // Today's date is read at request time, never in the prerendered shell (Cache Components).
  await connection();
  const thisYear = new Date().getFullYear();
  const asked = Number.parseInt(typeof params.year === "string" ? params.year : "", 10);
  const year = asked >= 2000 && asked <= thisYear ? asked : thisYear;
  const [result, stats] = await Promise.all([serverGet<unknown>(CONFIG_PATHS.brands), serverGet<BrandStats>(brandStatsPath(year))]);
  if (!result.ok && result.status === 403) forbidden();
  return (
    <FillPage>
      <BrandsView brands={result.ok ? toList<Brand>(result.data) : null} stats={stats.ok ? stats.data : null} year={year} failed={!result.ok} />
    </FillPage>
  );
}
