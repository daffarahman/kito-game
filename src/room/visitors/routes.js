import { halfRoom, roomObstacles } from '../navigation.js';
import { clerkMat, counter, shop } from '../shop/layout.js';

// The player bounds already include a little clearance. Leave room for
// swinging arms and for the outside foot as a visitor turns at a corner.
export function visitorWalls(room, staff = false) {
  const blocks = roomObstacles(room).filter(block => !staff || block !== clerkMat)
    .map(([l, r, b, f]) => [l - 0.19, r + 0.19, b - 0.19, f + 0.19]);
  if (!staff) blocks.push([counter.x, shop.right, counter.z - counter.d / 2, counter.z + counter.d / 2]);
  return blocks;
}
const walls = visitorWalls();
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const around = ({ x, z }, r) => [x - r, x + r, z - r, z + r];
const inside = (p, [l, r, b, f]) => p.x > l && p.x < r && p.z > b && p.z < f;
export const clear = (p, blocks = walls) => p.x >= 0.4 - halfRoom && p.x <= shop.right - 0.4 && Math.abs(p.z) <= halfRoom - 0.4 &&
  !blocks.some(rect => inside(p, rect));

export function visible(a, b, blocks = walls) {
  // Intersect the segment's parameter intervals on X and Z.
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const [l, r, back, front] of blocks) {
    if (Math.max(a.x, b.x) <= l || Math.min(a.x, b.x) >= r ||
        Math.max(a.z, b.z) <= back || Math.min(a.z, b.z) >= front) continue;
    const enter = Math.max(dx ? ((dx > 0 ? l : r) - a.x) / dx : 0, dz ? ((dz > 0 ? back : front) - a.z) / dz : 0);
    const leave = Math.min(dx ? ((dx > 0 ? r : l) - a.x) / dx : 1, dz ? ((dz > 0 ? front : back) - a.z) / dz : 1);
    if (enter < leave) return false;
  }
  return true;
}

// Shortest path through visible corners. A temporary obstacle can enclose
// the start (e.g. the player walked up to us), so allow walking out of it.
export function route(start, end, temporary = [], fixed = walls) {
  const blocks = fixed.concat(temporary.filter(rect => !inside(start, rect)));
  if (!clear(end, blocks)) return null;
  if (visible(start, end, blocks)) return [end];
  const open = [{ x: start.x, z: start.z, cost: 0 }, { ...end, cost: Infinity }];
  const goal = open[1];
  for (const [l, r, b, f] of blocks) {
    for (const x of [l - 0.04, r + 0.04]) for (const z of [b - 0.04, f + 0.04]) {
      if (clear({ x, z }, blocks)) open.push({ x, z, cost: Infinity });
    }
  }
  while (open.length) {
    const next = open.reduce((a, b) => a.cost < b.cost ? a : b);
    if (!Number.isFinite(next.cost)) return null;
    if (next === goal) {
      const path = [];
      for (let p = goal; p.from; p = p.from) path.unshift({ x: p.x, z: p.z });
      return path;
    }
    open.splice(open.indexOf(next), 1);
    for (const p of open) {
      const cost = next.cost + distance(next, p);
      if (cost < p.cost && visible(next, p, blocks)) {
        p.cost = cost;
        p.from = next;
      }
    }
  }
  return null;
}
