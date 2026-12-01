import { redirect } from "next/navigation";

// Old address: the theme is in Settings › General now.
export default function ThemePage() {
  redirect("/settings/general");
}
