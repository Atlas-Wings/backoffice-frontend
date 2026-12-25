import type { ZonePoint } from "@/lib/transfer-zones";

/** A zone as both maps draw it. `closed`: the shape is finished (the last point joins the first). */
export type MapZone = { key: string; name: string; colour: string; points: ZonePoint[]; closed: boolean; active: boolean };

/** What the Google and the OpenStreetMap zone maps get: the same zones, the same clicks. */
export type ZoneMapImplProps = {
  zones: MapZone[];
  /** The zone whose points are shown (dragged, clicked). */
  editing: string | null;
  label: string;
  /** A map click adds a point (the crosshair shows). */
  adding: boolean;
  onMapClick: (p: ZonePoint) => void;
  /** A click on another zone's shape: edit that one. */
  onZoneClick: (key: string) => void;
  /** A point of the edited zone: close the shape (the first one, while drawing) or remove it. */
  onPointClick: (index: number) => void;
  onPointMove: (index: number, p: ZonePoint) => void;
  /** The dot between point `after` and the next one: a new point there. */
  onMidClick: (after: number, p: ZonePoint) => void;
};

/** The middle of a shape (the average of its points: good enough for a label). */
export function centroid(points: ZonePoint[]): ZonePoint {
  const n = points.length || 1;
  return { lat: points.reduce((s, p) => s + p.lat, 0) / n, lng: points.reduce((s, p) => s + p.lng, 0) / n };
}

/** The dots between the points (the closing side too, once the shape is closed). */
export function midpoints(points: ZonePoint[], closed: boolean): (ZonePoint & { after: number })[] {
  const out: (ZonePoint & { after: number })[] = [];
  const last = closed ? points.length : points.length - 1;
  for (let i = 0; i < last; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (!a || !b) continue;
    out.push({ lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2, after: i });
  }
  return out;
}
