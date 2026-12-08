import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { FillPage } from "@/components/app/data-table/fill-page";
import { ProductsView } from "@/components/app/products/products-view";

export const metadata: Metadata = { title: "Products" };

// Owner and Manager (Workspace): Fleet gets the 403 page. The list loads in the
// browser through lib/products (the mock until the backend sends the endpoints).
export default async function ProductsPage() {
  const user = await requireRole(["OWNER", "MANAGER"]);
  return (
    <FillPage>
      <ProductsView owner={user.role === "OWNER"} />
    </FillPage>
  );
}
