import { redirect } from "next/navigation";

export const instant = false;

// Categories moved to Workspace › Products (owner): old links still work.
export default function OldCategoriesPage() {
  redirect("/products/categories");
}
