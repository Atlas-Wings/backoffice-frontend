import type { Metadata } from "next";
import { requirePermission, serverGet } from "@/lib/auth";
import { API_PATH, type FormSettings } from "./parts";
import { FormSettingsTabs } from "./forms-tab";

export const metadata: Metadata = { title: "Form settings" };

/** Configuration › Form settings: the owner, and managers with Form settings › View (others get "No access"). Tabs Settings | Forms (?tab=forms) | Transfer form (?tab=transfer). */
export default async function FormSettingsPage({ searchParams }: PageProps<"/configuration/form-settings">) {
  await requirePermission("form-settings.view");
  const { tab } = await searchParams;
  const result = await serverGet<FormSettings>(API_PATH);
  return <FormSettingsTabs initialTab={tab === "forms" || tab === "transfer" ? tab : "settings"} initial={result.ok ? result.data : null} />;
}
