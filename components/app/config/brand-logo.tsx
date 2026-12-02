import { brandColour, brandInitials, type Brand } from "@/lib/config";
import { cn } from "@/lib/utils";

/** The brand's logo, or its initials on a colour tile (same size). */
export function BrandLogo({ brand, size = 26, src, className }: { brand: Pick<Brand, "id" | "name" | "logoUrl">; size?: number; src?: string | null; className?: string }) {
  const url = src !== undefined ? src : brand.logoUrl;
  const box = { width: size, height: size };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- uploaded logos (any size, SVG too)
    return <img src={url} alt="" style={box} className={cn("shrink-0 rounded-[calc(var(--radius-control)*0.8)] border bg-white object-contain", className)} />;
  }
  return (
    <span
      aria-hidden
      style={{ ...box, background: brandColour(brand.id || brand.name), fontSize: Math.round(size * 0.36) }}
      className={cn("inline-grid shrink-0 place-items-center rounded-[calc(var(--radius-control)*0.8)] font-bold text-white", className)}
    >
      {brandInitials(brand.name)}
    </span>
  );
}
