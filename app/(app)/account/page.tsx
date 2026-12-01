import { redirect } from "next/navigation";

// Old address: the account pages are under Settings now.
export default function AccountPage() {
  redirect("/settings/account");
}
