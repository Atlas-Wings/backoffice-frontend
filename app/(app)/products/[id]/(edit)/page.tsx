import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { ProductEditor } from "@/components/app/products/product-editor";

export const metadata: Metadata = { title: "Product" };

/** Products › {name}: the product's own page (sections menu + one long page). */
export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const user = await requireRole(["OWNER", "MANAGER"]);
  const { id } = await params;
  return <ProductEditor id={id} owner={user.role === "OWNER"} />;
}
