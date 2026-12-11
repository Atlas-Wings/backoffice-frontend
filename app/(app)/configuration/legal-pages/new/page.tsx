import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { LegalEditor } from "@/components/app/legal/legal-editor";

export const metadata: Metadata = { title: "New legal page" };

// A new legal page: legal.create (others get "No access").
export default async function NewLegalPage() {
  await requirePermission("legal.create");
  return <LegalEditor id={null} />;
}
