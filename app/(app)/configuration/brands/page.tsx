import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { requireRole, serverGet } from "@/lib/auth";
import { CONFIG_PATHS, toList, type Brand } from "@/lib/config";
import { FillPage } from "@/components/app/data-table/fill-page";
import { BrandsView } from "@/components/app/config/brands-view";

export const metadata: Metadata = { title: "Brands" };

// Owner only: Managers and Fleet get the 403 page, even by URL (the backend refuses them too).
export default async function BrandsPage() {
  await requireRole(["OWNER"]);
  const result = await serverGet<unknown>(CONFIG_PATHS.brands);
  if (!result.ok && result.status === 403) forbidden();
  return (
    <FillPage>
      <BrandsView brands={result.ok ? toList<Brand>(result.data) : null} failed={!result.ok} />
    </FillPage>
  );
}
