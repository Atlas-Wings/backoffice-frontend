import type { NextConfig } from "next";

// Read once. A trailing "/" is dropped so the destination never has "//api".
const BACKEND_URL = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    // forbidden() → app/forbidden.tsx ("No access", 403) for a page this role may not see.
    authInterrupts: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  rewrites() {
    if (!BACKEND_URL) {
      console.warn(
        "[next.config] BACKEND_URL is not set — /api/* will 404. Copy .env.example to .env.local."
      );
      return [];
    }

    // Same-origin proxy: the browser only calls `/api/...` on this site, and
    // Next forwards it to the backend on the server. No CORS, and the session
    // cookie stays first-party.
    //
    // `/api` must be repeated in the destination: only the named parameter is
    // carried over, not the literal prefix in `source`.
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
