// Vehicle class images (owner): the stored file is the PLAIN car, never a panel. The back office
// (car-panel.tsx) and the forms draw the panel behind it in the Form settings accent, so a colour
// change updates every car at once. Here the browser only tidies the file before upload: the car's
// empty edges are cut and it is fitted, centred, in the same box as the first live images
// (transparent 600×400 PNG, car in x 24 to 575, y 44 to 355), so every car sits the same way on the panel.

export const CAR_IMAGE = {
  w: 600,
  h: 400,
  /** Where the panel is drawn (car-panel.tsx PANEL_STYLE); only used here to spot old files that have it painted in. */
  panel: { x: 91, y: 0, w: 283, h: 400, r: 28 },
  fit: { x: 24, y: 44, w: 552, h: 312 },
} as const;

export type CarFit = {
  /** What goes up: the plain 600×400 PNG, or the file as it is (has a panel painted in / could not be read). */
  file: File;
  /** A preview URL (revoke it when done). */
  url: string;
  /** False = no transparent pixel (e.g. a JPG with a white box): the box hides the panel behind the car. */
  transparent: boolean;
  /** An old file with the panel painted in: it goes up as it is (its panel sits on the drawn one). */
  hadPanel: boolean;
  /** The browser could not read it: it goes up as it is (the server says what is wrong). */
  failed?: boolean;
};

const WORK_MAX = 1600;

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no canvas");
  return { c, ctx };
}

const near = (d: Uint8ClampedArray, i: number, [r, g, b]: [number, number, number]) => d[i + 3] > 240 && Math.abs(d[i] - r) < 14 && Math.abs(d[i + 1] - g) < 14 && Math.abs(d[i + 2] - b) < 14;

/** A panel is already in the picture: 3:2, see-through corners, one solid colour in the panel's top and bottom bands (the car never covers those). Any colour: the accent may have changed since. */
function hasPanel(ctx: CanvasRenderingContext2D, w: number, h: number) {
  if (Math.abs(w / h - CAR_IMAGE.w / CAR_IMAGE.h) > 0.02) return false;
  const d = ctx.getImageData(0, 0, w, h).data;
  const at = (x: number, y: number) => (Math.min(h - 1, Math.round((y / CAR_IMAGE.h) * h)) * w + Math.min(w - 1, Math.round((x / CAR_IMAGE.w) * w))) * 4;
  const clear = (x: number, y: number) => d[at(x, y) + 3] < 16;
  const ref = at(232, 6);
  if (d[ref + 3] < 240) return false;
  const colour: [number, number, number] = [d[ref], d[ref + 1], d[ref + 2]];
  return clear(2, 2) && clear(597, 2) && [at(232, 394), at(110, 22), at(355, 22), at(110, 380), at(355, 380)].every((i) => near(d, i, colour));
}

/** The box of the pixels that are not see-through (the whole picture when none is). */
function solidBox(d: Uint8ClampedArray, w: number, h: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? { x: 0, y: 0, w, h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** The picked car → a plain transparent 600×400 PNG, the car fitted in the box. No panel. */
export async function fitCar(file: File): Promise<CarFit> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    return { file, url: URL.createObjectURL(file), transparent: true, hadPanel: false, failed: true };
  }
  // A working copy at most 1600 px wide or tall (fast to scan, still sharp at 600×400).
  const k = Math.min(1, WORK_MAX / Math.max(bmp.width, bmp.height));
  const ww = Math.max(1, Math.round(bmp.width * k));
  const wh = Math.max(1, Math.round(bmp.height * k));
  const work = canvas(ww, wh);
  work.ctx.imageSmoothingQuality = "high";
  work.ctx.drawImage(bmp, 0, 0, ww, wh);
  bmp.close();

  if (hasPanel(work.ctx, ww, wh)) return { file, url: URL.createObjectURL(file), transparent: true, hadPanel: true };

  const data = work.ctx.getImageData(0, 0, ww, wh).data;
  let transparent = false;
  for (let i = 3; i < data.length; i += 4)
    if (data[i] < 250) {
      transparent = true;
      break;
    }
  const box = solidBox(data, ww, wh);

  const out = canvas(CAR_IMAGE.w, CAR_IMAGE.h);
  const { fit } = CAR_IMAGE;
  // The car: as big as fits in the box, centred (never wider or taller than the box).
  const s = Math.min(fit.w / box.w, fit.h / box.h);
  const dw = box.w * s;
  const dh = box.h * s;
  out.ctx.imageSmoothingQuality = "high";
  out.ctx.drawImage(work.c, box.x, box.y, box.w, box.h, fit.x + (fit.w - dw) / 2, fit.y + (fit.h - dh) / 2, dw, dh);

  const blob = await new Promise<Blob | null>((r) => out.c.toBlob(r, "image/png"));
  if (!blob) return { file, url: URL.createObjectURL(file), transparent, hadPanel: false, failed: true };
  const name = `${file.name.replace(/\.[^.]+$/, "") || "car"}.png`;
  const png = new File([blob], name, { type: "image/png" });
  return { file: png, url: URL.createObjectURL(png), transparent, hadPanel: false };
}
