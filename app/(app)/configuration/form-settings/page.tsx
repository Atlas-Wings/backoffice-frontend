import type { Metadata } from "next";
import { requirePermission, serverGet } from "@/lib/auth";
import { API_PATH, type FormSettings } from "./parts";
import { FormSettingsView } from "./form-settings-view";

export const metadata: Metadata = { title: "Form settings" };

/** Configuration › Form settings: the owner, and managers with Form settings › View (others get "No access"). */
export default async function FormSettingsPage() {
  await requirePermission("form-settings.view");
  const result = await serverGet<FormSettings>(API_PATH);
  return <FormSettingsView initial={result.ok ? result.data : null} />;
}
