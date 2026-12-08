import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { ProductEditor } from "@/components/app/products/product-editor";

export const metadata: Metadata = { title: "New product" };

/** Products › New product: a full page (owner: not a sheet). */
export default async function NewProductPage() {
  const user = await requireRole(["OWNER", "MANAGER"]);
  return <ProductEditor id={null} owner={user.role === "OWNER"} />;
}
