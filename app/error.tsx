"use client";

import { useEffect } from "react";
import { ServerErrorScreen } from "@/components/app/error-screens";

/**
 * 500: a page failed on the server (the backend did not answer, or a bug).
 * "Try again" loads the same page again. The reference is the error's id in
 * the server logs, so support can find it.
 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = typeof error === "object" && error && "digest" in error ? String(error.digest) : undefined;
  return <ServerErrorScreen retry={retry} reference={digest} />;
}
