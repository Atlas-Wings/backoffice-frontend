import { requireUser } from "@/lib/auth";
import { roleLabel } from "@/lib/auth-types";
import { LogoutButtons } from "@/components/auth/logout-buttons";

// Placeholder home until the real modules come.
export default async function Home() {
  // Same request as the layout: cached, the backend is asked once.
  const user = await requireUser();
  return (
    <main className="flex flex-1 flex-col justify-center gap-6">
      <header className="space-y-1">
        <p className="text-sm font-medium text-muted-foreground">Atlas Wings back office</p>
        <h1 className="text-2xl font-semibold tracking-tight break-words">Welcome, {user.email}</h1>
        <p className="text-muted-foreground">
          Role: <span className="font-medium text-foreground">{roleLabel(user.role)}</span>
        </p>
      </header>
      <LogoutButtons />
    </main>
  );
}
