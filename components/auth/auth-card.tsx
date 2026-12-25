import "./auth-card.css";

import type { ReactNode } from "react";
import { LOGIN_ACCENT_JS } from "@/lib/preferences";
import { AtlasWingsLogo } from "./atlaswings-logo";
import { AuthToastScope } from "./auth-toast";

// The sign-in look (owner, 2026-12-17), for every app/(auth) page: a grey page, one white card, an inset art
// panel on the LEFT (the accent light, warped by a turbulence displacement map, still; hidden on narrow
// screens) and the page's own content on the RIGHT. Only the look: every page keeps its own logic (API calls,
// 2FA, Turnstile, redirects).

export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="aw-auth">
      {/* The last accent of this browser, before the first paint (lib/preferences.ts). */}
      <script dangerouslySetInnerHTML={{ __html: LOGIN_ACCENT_JS }} />
      <div className="sa-card">
        <div className="sa-art" aria-hidden="true">
          <ArtFilters />
          {/* Three warped layers, still (owner): the panel is drawn once. */}
          <div className="sa-flow sa-flow-a" />
          <div className="sa-flow sa-flow-b" />
          <div className="sa-flow sa-flow-c" />
          <span className="sa-logo">
            <AtlasWingsLogo />
          </span>
          <div className="sa-pitch">
            <p>You can easily</p>
            <p className="sa-head">Run every tour, transfer and booking in one place.</p>
          </div>
        </div>
        <div className="sa-side">
          <div className="sa-col">
            {/* Narrow screens (no panel): the logo above the form. */}
            <span className="sa-logo sa-side-logo">
              <AtlasWingsLogo title="AtlasWings" />
            </span>
            <AuthToastScope>{children}</AuthToastScope>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The displacement maps (auth-card.css, `.sa-flow`): fractal noise pushes the soft accent light and its faint bands
 * out of place, so the panel reads as flowing liquid, not flat circles. One per layer (different seeds), drawn
 * once per size.
 */
function ArtFilters() {
  return (
    <svg className="sa-filters" width="0" height="0" aria-hidden="true" focusable="false">
      <filter id="sa-warp-a" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="2" seed="11" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="230" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id="sa-warp-b" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.007 0.005" numOctaves="2" seed="29" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="200" xChannelSelector="G" yChannelSelector="R" />
      </filter>
      <filter id="sa-warp-c" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.0075" numOctaves="2" seed="47" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="190" xChannelSelector="R" yChannelSelector="B" />
      </filter>
    </svg>
  );
}
