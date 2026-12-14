import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { requireRole, serverGet } from "@/lib/auth";
import { CONFIG_PATHS, toList, type Category } from "@/lib/config";
import { FillPage } from "@/components/app/data-table/fill-page";
import { CategoriesView } from "@/components/app/config/categories-view";

export const metadata: Metadata = { title: "Categories" };

// Owner only: Managers and Fleet get the 403 page, even by URL (the backend refuses them too).
// batch-9: ?form=<key> (from Form settings › Forms) opens it filtered on that booking form.
export default async function CategoriesPage({ searchParams }: PageProps<"/products/categories">) {
  await requireRole(["OWNER"]);
  const { form } = await searchParams;
  const result = await serverGet<unknown>(CONFIG_PATHS.categories);
  if (!result.ok && result.status === 403) forbidden();
  return (
    <FillPage>
      <CategoriesView categories={result.ok ? toList<Category>(result.data) : null} failed={!result.ok} initialForm={typeof form === "string" ? form : undefined} />
    </FillPage>
  );
}
