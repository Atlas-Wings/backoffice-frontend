import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { LegalEditor } from "@/components/app/legal/legal-editor";

export const metadata: Metadata = { title: "Legal page" };

// One legal page: open with legal.view; saving needs legal.edit (the button hides without it).
export default async function LegalPageEditor({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("legal.view");
  const { id } = await params;
  return <LegalEditor id={id} />;
}
