import { clerk, counter, rack, streetDoor } from '../shop/layout.js';
import { displays, pickupSpot } from '../shop/aisles.js';
import { distance, route } from './routes.js';

const entry = { x: streetDoor.x - 0.44, z: streetDoor.z - 1.4 };
const departure = { x: streetDoor.x + 0.44, z: streetDoor.z - 1.4 };
export const outside = { x: streetDoor.x, z: streetDoor.z + 2.18 };
const checkout = { x: counter.x - 1.25, z: counter.z + 0.62, look: { ...clerk, y: 1.5 } };
const aisle = { x: rack.x, z: rack.z + 1.42, look: { ...rack, y: 1.2 } };

export function onShelf({ pos, home }) {
  return distance(pos, home) < 0.06 && Math.abs(pos.y - home.y) < 0.04;
}

export function slideStreetDoor(opening, customers, dt) {
  const open = customers.some(p => p.customer && !p.outside &&
    Math.abs(p.x - streetDoor.x) < streetDoor.half + 0.48 && Math.abs(p.z - streetDoor.z) < 2.1);
  return open ? Math.min(1, opening + 2.7 * dt) : Math.max(0, opening - 1.5 * dt);
}

// Use the ordinary aisle planner inside. The two short, straight walks
// through the threshold are the only paths outside the player boundary.
export function shopTrip(p, room, blocks, physics, random, time, walls) {
  const arrived = p.stop?.arrived;
  if (arrived && p.customer === 'enter' && p.returning) {
    p.returning = p.customer = p.stop = null;
    p.nextTrip = time + 5;
    return;
  }
  if (arrived && p.stop.fetch) {
    const box = room.forSale.find(o => o.key === p.stop.fetch);
    if (box && onShelf(box) && physics.lift(box, true)) {
      p.parcel = { object: box, since: time, raise: 0 };
      p.customer = 'pay';
    } else p.customer = 'browse';
  } else if (arrived && p.customer === 'pay') {
    p.parcel.paid = true;
    p.customer = 'leave';
  } else if (arrived && p.customer === 'exit') {
    if (p.parcel && !physics.checkout(p.parcel.object)) physics.returnStock(p.parcel.object);
    p.parcel = null;
    if (p.build) {
      p.build = null;
      p.returning = true;
    }
    p.outside = true;
    p.customer = 'enter';
    p.wait = p.returning ? 8 : 48 + random() * 12;
    p.stop = null;
    return;
  } else if (arrived) {
    p.customer = { enter: 'browse', browse: 'leave', leave: 'exit' }[p.customer];
  }

  function walk(stop, crossing = false) {
    const path = crossing ? [stop] : route(p, stop, blocks, walls);
    if (!path) return false;
    p.stop = { ...stop };
    p.path = path;
    p.wait = 0;
    return true;
  }
  p.stop = null;
  p.wait = 0.65;
  if (p.customer === 'enter') {
    if (p.outside) p.x = entry.x;
    p.outside = false;
    walk(entry, true);
  } else if (p.customer === 'browse') {
    // Pick an aisle before an item so 105 mini packs don't drown out the ten
    // built models. Popular sections tend to sell through in small runs.
    const byAisle = new Map(), rows = new Map();
    for (const item of room.forSale) {
      if (physics.borrowed?.(item.key)) continue;
      const { label, slots } = displays.get(item.key);
      if (!byAisle.has(label)) byAisle.set(label, []);
      byAisle.get(label).push(item);
      if (!rows.has(slots)) rows.set(slots, []);
      rows.get(slots).push(item);
    }
    const pick = pool => pool[Math.floor(random() * pool.length)];
    const popular = [...rows.keys()].filter(slots => rows.get(slots).length < slots.length);
    const choices = popular.length && random() < 0.55 ? rows.get(pick(popular)) : pick([...byAisle.values()]) ?? [];
    // Limit failed route searches in a crowded aisle.
    for (let i = 0; i < 5 && choices.length; i++) {
      const { key, home } = choices.splice(Math.floor(random() * choices.length), 1)[0];
      if (walk({ ...pickupSpot(key), look: home, fetch: key })) return;
    }
    if (!walk(aisle)) p.customer = 'leave';
  } else if (p.customer === 'pay') {
    // Leave the centre of the counter free for the player.
    if (!walk(checkout)) walk({ ...checkout, z: counter.z - 1.22 });
  } else if (p.customer === 'leave') {
    if (!walk(departure)) walk(entry);
  } else walk({ ...outside, x: p.x }, true);
}
