"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { IconBrand } from "@/components/app/icons";
import { loadWorkspace } from "@/lib/favicon";
import { applyPrefs, normalizePrefs, writePrefsCookie } from "@/lib/preferences";
import { cn } from "@/lib/utils";

// The workspace favicon (lib/favicon.ts) in the app: the browser tab icon and the
// sidebar's logo tile. The (app) layout reads the URL on the server, so the first
// paint already knows it; Settings › General changes it with setUrl (no reload).

type Ctx = { url: string | null; setUrl: (url: string | null) => void };
const WorkspaceIconContext = createContext<Ctx>({ url: null, setUrl: () => {} });

export const useWorkspaceIcon = () => useContext(WorkspaceIconContext);

export function WorkspaceIconProvider({ initial, children }: { initial: string | null; children: ReactNode }) {
  const [url, setUrl] = useState(initial);
  return (
    <WorkspaceIconContext.Provider value={{ url, setUrl }}>
      <FaviconLink url={url} />
      {children}
    </WorkspaceIconContext.Provider>
  );
}

/** The tab icon. React puts the <link> in <head> and updates it in place; none = the browser default. */
export function FaviconLink({ url }: { url: string | null }) {
  return url ? <link rel="icon" href={url} /> : null;
}

/**
 * Login pages (no session, no server read): ask the public endpoint once for the
 * favicon AND the workspace look (owner's Settings › General, the same for everyone).
 * The look is applied and kept in the cookie copy, so a new device shows it here and
 * paints it right away after login.
 */
export function PublicFavicon() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void loadWorkspace().then(({ faviconUrl, appearance }) => {
      if (!live) return;
      setUrl(faviconUrl);
      if (appearance) {
        const look = normalizePrefs(appearance);
        applyPrefs(look);
        writePrefsCookie(look);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  return <FaviconLink url={url} />;
}

/** The skeleton bone (same as the Settings loaders); no pulse with Reduce motion. */
export const LOGO_BONE =
  "animate-pulse bg-[color-mix(in_oklab,var(--foreground)_12%,transparent)] motion-reduce:animate-none [[data-reduce-motion=true]_&]:animate-none";

/**
 * The logo tile: the uploaded favicon when there is one, else the default icon.
 * While the image loads, a bone of the tile's exact size; if it fails, the
 * default icon. `className` = the tile's size, corner and shadow; `iconClassName`
 * = the default icon's size; `colors` = the default tile's colours.
 */
export function LogoTile({
  url,
  className,
  iconClassName,
  colors = "bg-(--aw-logo-tile-bg) text-(--aw-logo-tile-fg)",
  title,
}: {
  url: string | null;
  className: string;
  iconClassName: string;
  colors?: string;
  title?: string;
}) {
  return (
    <span title={title} className={cn("relative grid shrink-0 place-items-center overflow-hidden", className, !url && colors)}>
      {url ? <LogoImage key={url} url={url} iconClassName={iconClassName} colors={colors} /> : <IconBrand strong className={iconClassName} />}
    </span>
  );
}

function LogoImage({ url, iconClassName, colors }: { url: string; iconClassName: string; colors: string }) {
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const img = useRef<HTMLImageElement>(null);
  // Already in the cache (loaded before React was ready): no bone.
  useLayoutEffect(() => {
    const el = img.current;
    if (el?.complete) setState(el.naturalWidth > 0 ? "ok" : "error");
  }, []);
  if (state === "error") {
    return (
      <span className={cn("absolute inset-0 grid place-items-center", colors)}>
        <IconBrand strong className={iconClassName} />
      </span>
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small same-origin icon of any type (SVG, ICO): no optimizer. */}
      <img
        ref={img}
        src={url}
        alt=""
        draggable={false}
        onLoad={() => setState("ok")}
        onError={() => setState("error")}
        className={cn("absolute inset-0 size-full bg-background object-contain", state !== "ok" && "opacity-0")}
      />
      {state === "loading" && <span aria-hidden className={cn("absolute inset-0", LOGO_BONE)} />}
    </>
  );
}
