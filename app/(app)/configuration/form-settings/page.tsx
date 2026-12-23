import type { Metadata } from "next";
import { requirePermission, serverGet } from "@/lib/auth";
import { API_PATH, tabOf, type FormSettings } from "./parts";
import { FormSettingsTabs } from "./forms-tab";

export const metadata: Metadata = { title: "Form settings" };

/** Configuration › Form settings: the owner, and managers with Form settings › View (others get "No access"). Tabs Forms (?tab=forms) | General settings (no tab; old ?tab=settings) | Booking form (?tab=booking) | Transfer form (?tab=transfer). */
export default async function FormSettingsPage({ searchParams }: PageProps<"/configuration/form-settings">) {
  await requirePermission("form-settings.view");
  const { tab } = await searchParams;
  const result = await serverGet<FormSettings>(API_PATH);
  return <FormSettingsTabs initialTab={tabOf(tab)} initial={result.ok ? result.data : null} />;
}
