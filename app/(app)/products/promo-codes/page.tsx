import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { PromoView } from "@/components/app/promo/promo-view";

export const metadata: Metadata = { title: "Promo codes" };

// Workspace › Products › Promo codes (batch 17). Owner, and managers who can edit products;
// others get the 403 page. The list loads in the browser through lib/promo-codes.
// ?search=<code> (a booking's promo link): the list starts searched for it.
export default async function PromoCodesPage({ searchParams }: PageProps<"/products/promo-codes">) {
  await requirePermission("products.edit");
  const { search } = await searchParams;
  return (
    <FillPage>
      <PromoView search={typeof search === "string" ? search : ""} />
    </FillPage>
  );
}
