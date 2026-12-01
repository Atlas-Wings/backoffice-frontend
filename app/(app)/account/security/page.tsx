import { redirect } from "next/navigation";

// Old address: moved to Settings.
export default function OldAccountPage() {
  redirect("/settings/security");
}
