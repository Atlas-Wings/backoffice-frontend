import type { Metadata } from "next";
import { FreshOnShow } from "@/components/app/use-fresh";
import { requireRole } from "@/lib/auth";
import { ProductEditor } from "@/components/app/products/product-editor";

export const metadata: Metadata = { title: "New product" };

/** Products › New product: a full page (owner: not a sheet). */
export default async function NewProductPage() {
  const user = await requireRole(["OWNER", "MANAGER"]);
  // A new screen starts empty and an edit screen loads its record again each time it is shown (batch-5 §1).
  return (
    <FreshOnShow>
      <ProductEditor id={null} owner={user.role === "OWNER"} />
    </FreshOnShow>
  );
}
