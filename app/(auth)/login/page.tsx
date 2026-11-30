import type { Metadata } from "next";
import { safeNextPath } from "@/lib/auth-types";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

// Blocks on the server on purpose (URL data), so nothing flashes.
export const instant = false;

// Search params are read here on the server, so the form renders at once.
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, reset } = await searchParams;
  return (
    <LoginForm
      next={safeNextPath(typeof next === "string" ? next : null)}
      passwordReset={reset === "done"}
    />
  );
}
