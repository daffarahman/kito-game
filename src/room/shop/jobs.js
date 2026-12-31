import { jobs, product } from '../../economy.js';
import { floorIssue, positionAt, yawAt } from '../placement.js';
import { at } from '../sandbox.js';
import { counter, featureRack, machines, streetDoor } from './layout.js';
import { displays, matchesPickup, productName, stockKey } from './aisles.js';

export const packageKey = 'order:furniture';
export const freightKey = 'order:freight';
export { stockKey };
// Jobs already in progress on older saves used one fixed slot.
export const restockKey = 'shop:rack:1:0:1';
export const restockSlot = job => job.slot ?? restockKey;
export const restockCarton = 'order:restock';
export const restockItem = job => job.batch ? restockCarton : restockSlot(job);
export const counterStock = ['shop:counter:0', 'shop:counter:1', 'shop:counter:2'];
const parcelSize = [0.73, 0.58, 0.84];

// Beside the street entrance, clear of both shopper lanes. Older rooms
// can have a stack of spare cartons against the wall here.
function freightSpot(layout) {
  const x = streetDoor.x - streetDoor.half - 0.5;
  const z = streetDoor.z - 0.7;
  const [w, h, d] = parcelSize;
  const occupied = Object.values(layout).some(p => p && p.y < h && Math.abs(p.x - x) < w && Math.abs(p.z - z) < d);
  return at(x, 0.02, occupied ? z - 1 : z);
}

// Keep the delivery area usable as ordinary floor space. A new or recalled
// carton can go along either side of the bench if its usual spot is taken.
export function deliverySpot(room = {}) {
  const [w, , d] = parcelSize;
  for (const z of [1.66, -1.66, 2.66, -2.66, 3.66, -3.66]) {
    for (let x = 2.62; x >= -3.5; x--) {
      const box = positionAt('mat', room.mat, { x, z, w, d });
      if (!floorIssue(room, [box])) return at(box.x, 0.02, box.z, yawAt(room.mat));
    }
  }
  return positionAt('mat', room.mat, at(1.17, 1.5, 0.07));
}

export function jobStock(goods, { delivery, job, room, vacancies = [] }, layout) {
  function parcel(key, name, pos) {
    goods.push({ key, name, type: 'cardboard', shop: true, parcel: true,
      size: parcelSize, pos: layout[key] ?? pos });
  }
  if (delivery) parcel(packageKey, product(delivery).name + ' delivery', deliverySpot(room));
  if (job?.kind === 'freight') {
    const kit = goods.find(o => o.key === stockKey);
    if (!job.unpacked) {
      goods.splice(goods.indexOf(kit), 1);
      parcel(freightKey, 'Shop delivery', freightSpot(layout));
    } else {
      kit.pos = layout[kit.key] ?? freightSpot(layout);
      kit.name = 'Delivery ' + kit.name;
    }
  }
  if (job?.item) {
    const requested = goods.find(o => o.key === job.item);
    requested.reserved = true;
    for (const o of goods) if (matchesPickup(job.item, o.key)) o.pickup = true;
  }
  if (job?.kind === 'restock') {
    const slot = restockSlot(job);
    const label = displays.get(slot).label;
    const key = restockItem(job);
    const checkout = goods.find(o => o.key === counterStock[1]).home;
    // Clear enough space for a fully assembled aircraft or a carton of replacements.
    goods = goods.filter(o => !counterStock.includes(o.key));
    let item;
    if (job.batch) {
      // Keep the actual spaces the carton will fill, before removing sold stock.
      const gaps = job.batch.map(id => {
        const { home, size } = goods.find(o => o.key === id);
        return { pos: home, size };
      });
      item = { key, name: label + ' × ' + job.batch.length, type: 'cardboard', shop: true, parcel: true,
        size: [0.59, 0.42, 0.62], gaps };
      goods.push(item);
    } else {
      item = goods.find(o => o.key === slot);
      if (item.type === 'mini') item.hanging = false;
    }
    item.pos = layout[key] ?? checkout;
    item.atCheckout = !layout[key];
    item.restock = true;
    item.name = 'Restock ' + item.name;
  }
  return goods.filter(o => !vacancies.includes(o.key) || o.restock);
}

export function objective(job, models, item, hands = [], cups = []) {
  if (job.item) {
    const name = productName(job.item, models);
    if (matchesPickup(job.item, hands[0])) return 'Take the ' + name + ' to checkout';
    if (matchesPickup(job.item, hands[1])) return 'Swap hands to deliver the ' + name;
    return 'Find the ' + name + ' in ' + displays.get(job.item).label;
  }
  const hand = item ? hands.indexOf(item.key) : -1;
  if (job.kind === 'coffee') {
    if (hand === 0) return 'Serve the coffee to a visitor';
    if (hand === 1) return 'Swap hands to serve the coffee';
    if (item) return 'Pick up the Rail Coffee';
    return cups.includes(1) ? 'Pour a Rail Coffee' : 'Place a cup at the coffee machine';
  }
  if (job.kind === 'find') {
    const name = models.find(m => m.slug === job.slug).name;
    if (hand === 1) return 'Swap hands to deliver ' + name;
    return hand === 0 ? 'Take ' + name + ' to checkout' : 'Pick up the ' + name + ' kit';
  }
  if (job.kind === 'freight') {
    if (hand === 1) return job.unpacked ? 'Swap hands to stock the kit' : 'Swap hands to open the carton';
    if (!job.unpacked) return hand === 0 ? 'Open the delivery carton' : jobs.freight.goal;
    return hand === 0 ? 'Carry the kit to Staff Picks' : 'Pick up the delivery kit';
  }
  if (job.kind === 'restock' && item) {
    const label = displays.get(restockSlot(job)).label;
    const name = job.batch ? label + ' carton' : productName(item.key, models);
    if (hand === 0) return job.batch ? 'Refill ' + job.batch.length + ' spots at ' + label
      : 'Take the ' + name + ' to the ' + label + ' rack';
    if (hand === 1) return 'Swap hands to stock ' + name;
    return 'Pick up ' + name + (item.atCheckout ? ' at checkout' : '');
  }
  return jobs[job.kind].goal;
}

function accepts(job, object) {
  if (!object) return false;
  switch (job.kind) {
    case 'coffee': return object.key.startsWith('shop:snack:1:') && !object.empty;
    case 'find': return job.item ? matchesPickup(job.item, object.key)
      : object.type === 'stock' && !object.key.startsWith('shop:counter:') && object.kit.slug === job.slug;
    case 'restock': return object.key === restockItem(job);
    case 'freight': return object.key === (job.unpacked ? stockKey : freightKey);
  }
}

export const canServe = person => person && !person.outside && !person.customer && !person.cat && !person.clerk && !person.sleep;

// Use the reserved copy for the initial search, but any valid copy in either
// hand takes priority. The marker and the instructions change together.
export function jobGuide(job, models, objects, carried, other, cups = []) {
  if (!job) return null;
  const held = [carried, other].find(o => accepts(job, o));
  const preparing = job.kind === 'coffee' && cups.includes(1);
  const item = held ?? (!preparing && objects.find(o => job.item ? o.key === job.item : accepts(job, o)));
  const goal = objective(job, models, item, [carried?.key, other?.key], cups);
  if (job.kind === 'coffee') {
    if (held) return { goal, held, serve: true };
    if (!item) {
      const { x, y, z, w, h, d } = machines[1];
      return { goal, machine: machines[1], areas: [{ pos: at(x, y - h / 2, z - d / 2), size: [w, h, 0.04] }] };
    }
  }
  if (!held) return { goal, object: item };
  if (job.kind === 'freight' && !job.unpacked) return { goal, held };
  if (job.kind === 'find') {
    const { x, z, w, top } = counter;
    return { goal, held, areas: [{ pos: at(x - w / 2, top, z), size: [0.08, 0.36, 1.15] }] };
  }
  return { goal, held, areas: held.gaps ?? [{ pos: held.home, size: held.size }] };
}

const near = (p, target) => Math.abs(p.x - target.x) < target.w / 2 + 1.5 &&
  Math.abs(p.z - target.z) < target.d / 2 + 1.5;

export function jobAction(job, held, target, pose) {
  if (!job) return null;
  if (job.kind === 'freight' && !job.unpacked) return accepts(job, held ?? target?.object) ? 'unpack' : null;
  if (!accepts(job, held)) return null;
  switch (job.kind) {
    case 'coffee': return canServe(target?.person) ? 'coffee' : null;
    case 'find': return near(pose, counter) ? 'find' : null;
    case 'restock': {
      const { fixture } = displays.get(restockSlot(job));
      const dx = Math.max(0, Math.abs(pose.x - fixture.x) - fixture.w / 2);
      const dz = Math.max(0, Math.abs(pose.z - fixture.z) - fixture.d / 2);
      return Math.hypot(dx, dz) < 1.05 ? 'restock' : null;
    }
    case 'freight': return near(pose, featureRack) ? 'freight' : null;
    default: return null;
  }
}

export const jobVerbs = {
  unpack: 'Open delivery', find: 'Hand in item', coffee: 'Serve coffee', restock: 'Stock shelf', freight: 'Stock delivery',
};
