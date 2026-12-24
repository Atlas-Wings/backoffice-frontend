import type { Metadata } from "next";
import { FreshOnShow } from "@/components/app/use-fresh";
import { requireRole } from "@/lib/auth";
import { TransferEditor } from "@/components/app/products/transfer-editor";

export const metadata: Metadata = { title: "Transfer" };

/** A saved transfer product (the day-trip editor answers 409 wrong_product_type for it). */
export default async function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["OWNER", "MANAGER"]);
  const { id } = await params;
  return (
    <FreshOnShow>
      <TransferEditor id={id} />
    </FreshOnShow>
  );
}
