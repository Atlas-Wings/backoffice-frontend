import type { Metadata } from "next";
import { requireRole, serverGet } from "@/lib/auth";
import { API_PATH, type FormSettings } from "./parts";
import { FormSettingsView } from "./form-settings-view";

export const metadata: Metadata = { title: "Form settings" };

/** Configuration › Form settings: Owner only (others get the 403 page). */
export default async function FormSettingsPage() {
  await requireRole(["OWNER"]);
  const result = await serverGet<FormSettings>(API_PATH);
  return <FormSettingsView initial={result.ok ? result.data : null} />;
}
