import { getCurrentUser } from "@/lib/auth";
import { accountRows } from "./account-parts";
import { AccountView } from "./account-view";
import { dayKey } from "./sign-ins";

// Loader rule: the page itself with bones (design/account/v3/SPEC.md §2). The user is
// already known (the layout checked the session; cached), so the details keep their
// real words, invisible on bones: nothing moves when the page comes.
export default async function AccountLoading() {
  const user = await getCurrentUser();
  return <AccountView rows={user ? accountRows(user) : []} today={dayKey(new Date())} loading />;
}
