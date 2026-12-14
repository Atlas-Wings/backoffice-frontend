import type { Metadata } from "next";
import { FreshOnShow } from "@/components/app/use-fresh";
import { requirePermission } from "@/lib/auth";
import { LegalEditor } from "@/components/app/legal/legal-editor";

export const metadata: Metadata = { title: "Legal page" };

// One legal page: open with legal.view; saving needs legal.edit (the button hides without it).
export default async function LegalPageEditor({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("legal.view");
  const { id } = await params;
  // A new screen starts empty and an edit screen loads its record again each time it is shown (batch-5 §1).
  return (
    <FreshOnShow>
      <LegalEditor id={id} />
    </FreshOnShow>
  );
}
