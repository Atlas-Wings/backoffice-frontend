import type { Metadata } from "next";
import { FreshOnShow } from "@/components/app/use-fresh";
import { requirePermission } from "@/lib/auth";
import { LegalEditor } from "@/components/app/legal/legal-editor";

export const metadata: Metadata = { title: "New legal page" };

// A new legal page: legal.create (others get "No access").
export default async function NewLegalPage() {
  await requirePermission("legal.create");
  // A new screen starts empty and an edit screen loads its record again each time it is shown (batch-5 §1).
  return (
    <FreshOnShow>
      <LegalEditor id={null} />
    </FreshOnShow>
  );
}
