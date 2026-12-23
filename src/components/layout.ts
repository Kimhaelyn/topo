import { createRng } from '../engine/rng';
import type { LayoutMode, Problem, Zone } from '../engine/types';

export const UX = 112;
export const UY = 102;
export const NW = 84;
export const NH = 76;

export interface XY {
  x: number;
  y: number;
}

/** top-left positions for React Flow nodes */
export function layoutNodes(p: Problem, mode: LayoutMode): Record<string, XY> {
  const out: Record<string, XY> = {};
  if (mode === 'layered') {
    for (const n of p.nodes) out[n.id] = { x: n.x * UX - NW / 2, y: n.y * UY - NH / 2 };
    return out;
  }
  const rng = createRng((p.seed ^ 0x5bd1e995) >>> 0);
  const order = rng.shuffle(p.nodes);
  const cols = order.length > 14 ? 4 : 3;
  order.forEach((n, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const jx = (rng.next() - 0.5) * 0.25;
    const jy = (rng.next() - 0.5) * 0.2;
    out[n.id] = { x: (c - (cols - 1) / 2 + jx) * UX * 1.15 - NW / 2, y: (r + jy) * UY - NH / 2 };
  });
  return out;
}

export interface ZoneRect {
  zone: Zone;
  x: number;
  y: number;
  w: number;
  h: number;
}

const PAD: Record<string, number> = { cloud: 22, branch: 12, onprem: 14, mgmt: 12 };

export function zoneRects(p: Problem, pos: Record<string, XY>): ZoneRect[] {
  return p.zones.map((zone) => {
    const pts = zone.nodeIds.map((id) => pos[id]).filter(Boolean);
    const pad = PAD[zone.tone] ?? 8;
    // rows are UY apart: keep the bottom tight so stacked zones never overlap
    const bottom = PAD[zone.tone] ? pad : 0;
    const minX = Math.min(...pts.map((q) => q.x)) - pad;
    // the VPC's wide side padding (room for nested subnets) is not needed on top, where it would hit the row above
    const minY = Math.min(...pts.map((q) => q.y)) - (zone.tone === 'cloud' ? 8 : pad) - 14;
    const maxX = Math.max(...pts.map((q) => q.x + NW)) + pad;
    const maxY = Math.max(...pts.map((q) => q.y + NH)) + bottom;
    return { zone, x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  });
}
