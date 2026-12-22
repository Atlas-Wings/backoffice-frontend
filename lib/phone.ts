// Owner: the back office is closed on phones (tablets and computers keep working).

/**
 * A phone, from the request's User-Agent (and Chrome's Sec-CH-UA-Mobile hint).
 * iPads and Android tablets are not phones: an iPad says "iPad" (or "Macintosh" on iPadOS 13+),
 * an Android tablet says "Android" without "Mobile".
 */
export function isPhone(userAgent: string | null | undefined, chUaMobile?: string | null): boolean {
  const ua = userAgent ?? "";
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua)) return false;
  if (chUaMobile === "?1") return true;
  if (/iPhone|iPod|Windows Phone|IEMobile|BlackBerry|BB10|Opera Mini|webOS/i.test(ua)) return true;
  if (/Android/i.test(ua)) return /Mobile/i.test(ua);
  return /Mobi/i.test(ua);
}

/**
 * The browser-side fallback for a phone whose User-Agent hides it (desktop mode): a touch screen
 * (coarse pointer) whose shorter side is under 600px. A narrow window on a computer never matches
 * (its pointer is fine). Runs in <head> before paint; the CSS in components/phone/phone-block.css
 * then shows only the "Not available" page.
 */
export const PHONE_SCRIPT = `try{if(matchMedia("(pointer: coarse)").matches&&Math.min(screen.width,screen.height)<600)document.documentElement.setAttribute("data-aw-phone","")}catch(e){}`;
