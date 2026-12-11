// Workspace favicon (design/favicon/api-contract.md): one icon for the whole
// workspace, set by the OWNER in Settings › General, seen by everyone (browser
// tab, sidebar tile, login page). GET /api/public/workspace gives its URL.

import { api, ApiError } from "@/lib/api";

export type Workspace = { faviconUrl: string | null; appearance?: unknown };
export type FaviconUpload = { contentType: string; sizeBytes: number; url: string };

export const WORKSPACE_PATH = "/public/workspace";
export const FAVICON_PATH = "/settings/favicon";
export const FAVICON_MAX_BYTES = 512 * 1024;
/** The file picker's filter (the server checks the bytes again). */
export const FAVICON_ACCEPT = ".png,.svg,.ico,.webp,image/png,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,image/webp";

const TYPES = ["image/png", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon", "image/webp"];
const EXTENSIONS = /\.(png|svg|ico|webp)$/i;

const ERRORS: Record<string, string> = {
  invalid_favicon: "This file can't be used. Use a PNG, SVG, ICO or WebP file.",
  file_too_large: "This file is bigger than 512 KB.",
  owner_only: "Only the owner can change the favicon.",
};

/** A URL that may be put in the page (only our own same-origin API path). */
export function safeFaviconUrl(url: unknown): string | null {
  return typeof url === "string" && url.startsWith("/api/public/favicon") ? url : null;
}

/** Checked before the upload: the wrong type or too big → the message to show. */
export function checkFaviconFile(file: File): string | null {
  if (!TYPES.includes(file.type) && !EXTENSIONS.test(file.name)) return "Wrong file type. Use a PNG, SVG, ICO or WebP file.";
  if (file.size > FAVICON_MAX_BYTES) return `This file is ${Math.ceil(file.size / 1024)} KB. The limit is 512 KB.`;
  return null;
}

export function faviconError(err: unknown): string {
  if (err instanceof ApiError) {
    const reasons = err.data?.reasons;
    if (err.code === "invalid_favicon" && Array.isArray(reasons) && typeof reasons[0] === "string") return `${ERRORS.invalid_favicon} (${reasons[0]})`;
    return ERRORS[err.code] ?? err.message;
  }
  return "Could not upload. Try again.";
}

/** Multipart "file" (the JSON helper can't send files; XHR gives the progress). Same CSRF header as lib/api. */
export function uploadFavicon(file: File, progress: (pct: number) => void): Promise<FaviconUpload> {
  const token = () => document.cookie.split("; ").find((c) => c.startsWith("XSRF-TOKEN="))?.slice(11);
  return new Promise((resolve, reject) => {
    const go = () => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `/api${FAVICON_PATH}`);
      xhr.setRequestHeader("Accept", "application/json");
      xhr.setRequestHeader("X-XSRF-TOKEN", decodeURIComponent(token() ?? ""));
      xhr.upload.onprogress = (e) => e.lengthComputable && progress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        let data: Record<string, unknown> | undefined;
        try {
          data = JSON.parse(xhr.responseText) as Record<string, unknown>;
        } catch {
          // Not JSON.
        }
        if (xhr.status >= 200 && xhr.status < 300 && data) return resolve(data as FaviconUpload);
        const code = typeof data?.error === "string" ? data.error : xhr.status === 413 ? "file_too_large" : "unknown_error";
        reject(new ApiError(xhr.status, code, ERRORS[code] ?? "Could not upload. Try again.", data));
      };
      xhr.onerror = () => reject(new ApiError(0, "network_error", "Could not upload. Check your connection."));
      const body = new FormData();
      body.append("file", file);
      xhr.send(body);
    };
    if (token()) go();
    else void fetch("/api/auth/csrf", { credentials: "same-origin" }).finally(go);
  });
}

export const removeFavicon = () => api(FAVICON_PATH, { method: "DELETE" });

/** In the browser (login pages): the favicon URL and the workspace look; nulls when none or on error. */
export async function loadWorkspace(): Promise<{ faviconUrl: string | null; appearance: unknown }> {
  try {
    const res = await fetch(`/api${WORKSPACE_PATH}`, { headers: { Accept: "application/json" } });
    if (!res.ok) return { faviconUrl: null, appearance: null };
    const data = (await res.json()) as Workspace;
    return { faviconUrl: safeFaviconUrl(data.faviconUrl), appearance: data.appearance ?? null };
  } catch {
    return { faviconUrl: null, appearance: null };
  }
}
