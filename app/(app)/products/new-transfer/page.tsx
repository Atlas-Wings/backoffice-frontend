import type { Metadata } from "next";
import { FreshOnShow } from "@/components/app/use-fresh";
import { requireRole } from "@/lib/auth";
import { TransferEditor } from "@/components/app/products/transfer-editor";

export const metadata: Metadata = { title: "New transfer" };

/** Products › New product › Transfer: a full page, like the day-trip editor (design/transfer-product). */
export default async function NewTransferPage() {
  await requireRole(["OWNER", "MANAGER"]);
  return (
    <FreshOnShow>
      <TransferEditor />
    </FreshOnShow>
  );
}
