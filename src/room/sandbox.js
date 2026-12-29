import { Euler, Quaternion, Vector3 } from 'three';
import { createTrays } from '../../models/trays.js';
import { mates, sectionsOf } from '../workbench/kit.js';
import { halfRoom, island, plinth, rackPosition } from './navigation.js';
import { shop } from './shop/layout.js';
import { paintKits } from '../paintKits.js';

export const layoutKey = 'kito:room-layout-v1';
export const keyFor = (item, type, id = '') => item.id + ':' + type + (id ? ':' + id : '');
export const at = (x, y, z, yaw = 0) => ({ x, y, z, yaw });
export const boxHome = at(island.bench, 0.835, 0.13);
export const cutterHome = at(island.bench + 0.63, 0.835, 0.26, -0.4);
export const modelWidth = 0.66;

const half = 0.5;
const cache = new WeakMap();

export function sprues(model) {
  if (!cache.has(model)) {
    const { trays, codes } = createTrays(model);
    for (const tray of trays) {
      const cols = Math.ceil(Math.sqrt(tray.ids.length * 1.87));
      const rows = Math.ceil(tray.ids.length / cols);
      const w = 0.624 / cols, d = 0.32 / rows;
      tray.slots = tray.ids.map((id, i) => ({
        id, code: codes[id], w, d, x: (i % cols + half) * w - 0.312, z: (Math.floor(i / cols) + half) * d - 0.16,
      }));
      tray.rows = rows;
    }
    cache.set(model, { trays, codes });
  }
  return cache.get(model);
}

export function readLayout(item) {
  try {
    const saved = JSON.parse(localStorage.getItem(layoutKey));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      return Object.fromEntries(Object.entries(saved).filter(([, p]) => p &&
        [p.x, p.y, p.z, p.yaw].every(Number.isFinite) && p.x >= -halfRoom && p.x <= shop.right &&
        (p.x <= halfRoom || (p.z >= shop.back && p.y < shop.height + 0.05)) &&
        Math.abs(p.z) <= halfRoom && p.y >= -0.05 && p.y < 5.65 &&
        (!p.q || (Array.isArray(p.q) && p.q.length === 4 && p.q.every(Number.isFinite) && Math.abs(Math.hypot(...p.q) - 1) < 0.001))));
    }
  } catch { /* Use the starter layout. */ }
  return item.kit.fitted.length ? {} : { [keyFor(item, 'box')]: boxHome };
}

export function offset(pos, x, y, z) {
  if (pos.q) {
    const v = new Vector3(x, y, z).applyQuaternion(new Quaternion(...pos.q)).add(pos);
    return { ...at(v.x, v.y, v.z, pos.yaw), q: pos.q };
  }
  const c = Math.cos(pos.yaw), s = Math.sin(pos.yaw);
  return at(pos.x + c * x + s * z, pos.y + y, pos.z - s * x + c * z, pos.yaw);
}

// Rotation pivots around the centre of the held item. Its rigid body's
// origin is on the original bottom face, even when placed upside down.
export function tiltedSize([w, h, d], pitch) {
  const c = Math.abs(Math.cos(pitch)), s = Math.abs(Math.sin(pitch));
  return [w, h * c + d * s, d * c + h * s];
}

export function tiltedPose(base, pitch, height, turnedHeight) {
  if (!base || !pitch) return base;
  const rotation = new Quaternion().setFromEuler(new Euler(pitch, base.yaw, 0, 'YXZ'));
  const center = new Vector3(0, height / 2, 0).applyQuaternion(rotation);
  return { ...at(base.x - center.x, base.y + turnedHeight / 2 - center.y, base.z - center.z, base.yaw),
    q: rotation.toArray() };
}

export function unpackRemaining(item, pose, layout) {
  const result = {};
  const { trays } = sprues(item.model);
  let height = 0.014;
  for (const tray of trays.toReversed()) {
    const key = keyFor(item, 'sprue', tray.letter);
    if (layout[key]) continue;
    result[key] = offset(pose, 0, height, 0);
    height += 0.041;
  }
  const key = keyFor(item, 'manual');
  if (!layout[key]) result[key] = offset(pose, 0, height, 0);
  return result;
}

export function objectsInRoom(items, boxes, display, layout, selected, bottles = [], opened = paintKits[0], loads = {}) {
  const all = [{ key: 'cutter', type: 'cutter', size: [0.15, 0.035, 0.31], pos: layout.cutter ?? cutterHome }];
  for (const [i, x] of [island.paint - 0.7, island.bench + 1.42].entries()) {
    const key = 'brushes:' + i;
    const tool = 'brush:' + i;
    all.push({ key, type: 'brushes', size: [0.17, 0.37, 0.17], pos: layout[key] ?? at(x, 0.835, 0.122),
      tool: layout[tool] ? null : tool });
    if (layout[tool]) all.push({ key: tool, type: 'brush', size: [0.036, 0.032, 0.34], pos: layout[tool], load: loads[tool] });
  }
  for (const kit of paintKits) bottles.forEach(({ pos: [x, y, z] }, i) => {
    const key = 'paint:' + (kit.id === 'basic' ? '' : kit.id + ':') + i;
    const home = at(x, y - 0.057, z);
    const pos = layout[key] ?? home;
    // Pack up only jars still in the insert. Loose jars stay wherever they were put.
    if (kit !== opened && Math.hypot(pos.x - x, pos.y - home.y, pos.z - z) < 0.06) return;
    all.push({ key, type: 'paint', jar: kit.jars[i], kitId: kit.id, size: [0.092, 0.114, 0.092], home, pos });
  });
  for (const item of items) {
    const { model, kit } = item;
    const { trays } = sprues(model);
    const placed = (type, id) => layout[keyFor(item, type, id)];
    function add(type, size, pos, id, extra) {
      all.push({ type, size, pos, key: keyFor(item, type, id), item, ...extra });
    }
    const depth = 0.72 / model.coverAspect;
    const box = placed('box');
    const lid = placed('lid');
    const index = boxes.indexOf(item);
    if (box) {
      const next = !lid ? null : !placed('manual') ? { type: 'manual' }
        : trays.find((t) => !placed('sprue', t.letter));
      const inside = next?.letter ? { type: 'sprue', tray: next } : next;
      add('box', [0.72, lid ? 0.124 : 0.164, depth], box, null, { inside, open: !!lid });
    } else if (index !== -1) {
      const [x, y, z] = rackPosition(index);
      const width = Math.min(0.75, model.coverAspect * 0.398);
      const size = [width, width * 0.228, width / model.coverAspect];
      const pos = at(x, y - 0.182 + size[2] / 2, z - size[1] / 2);
      pos.q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2).toArray();
      add('box', size, pos, null, { rack: true });
    }
    if (lid) add('lid', [0.73, 0.058, depth + 0.01], lid);
    if (placed('manual')) add('manual', [0.47, 0.014, 0.303], placed('manual'));
    for (const tray of trays) {
      const pos = placed('sprue', tray.letter);
      if (pos) add('sprue', [0.664, 0.038, 0.356], pos, tray.letter, { tray });
      for (const slot of tray.slots) {
        if (!kit.cut?.includes(slot.id) || kit.fitted.includes(slot.id)) continue;
        const part = placed('part', slot.id) ?? offset(pos ?? boxHome, slot.x, pos ? 0.039 : 0, slot.z);
        add('part', [slot.w * 0.84, 0.038, slot.d * 0.76], part, slot.id, { slot, ids: [slot.id] });
      }
    }
    for (const [section, ids] of sectionsOf(kit).entries()) {
      const i = display.indexOf(item);
      const id = section ? ids[0] : null;
      const pos = placed('model', id);
      if (pos || i >= 0 || (selected === item && ids.length < model.partIds.length)) {
        const shelf = !pos && i >= 0;
        const width = shelf ? 0.584 : modelWidth;
        const fallback = section ? offset(boxHome, -(section % 4) * 0.74, Math.floor(section / 8) * 0.28,
          Math.floor(section / 4) % 2 ? -0.56 : 0) : boxHome;
        add('model', [width, 0.235, model.category === 'car' ? 0.46 : width],
          pos ?? (shelf ? at(...plinth(i)) : fallback), id, { shelf, ids, section });
      }
    }
  }
  return all;
}

// Resolve the precise sprue slot in local space, even if a collision has
// tipped the frame onto its side or turned it upside down.
export function targetAt(hit) {
  const { object, pose, point, distance } = hit;
  const local = point.clone().sub(pose).applyQuaternion(new Quaternion(...pose.q).invert());
  const inside = object.inside && local.y > 0.09 && Math.abs(local.x) < 0.335 && Math.abs(local.z) < 0.18
    ? object.inside : null;
  const slot = object.tray?.slots.find(s => Math.abs(s.x - local.x) < s.w / 2 && Math.abs(s.z - local.z) < s.d / 2
    && !object.item.kit.cut?.includes(s.id) && !object.item.kit.fitted.includes(s.id));
  return { kind: 'object', object, inside, slot, distance };
}

// The manual's dependency edges describe mating parts in either direction.
// Only one joint has to match to join two independently built sections.
export function connections(held, target) {
  if (!held?.ids || !target?.ids || held.item !== target.item || held.key === target.key) return [];
  const links = [];
  for (const from of held.ids) {
    for (const to of target.ids) {
      if (mates(held.item.model, from, to)) links.push({ from, to });
    }
  }
  return links;
}

export function canJoin(held, target) {
  return connections(held, target).length > 0;
}

export function joinSections(held, target) {
  if (!canJoin(held, target)) return null;
  const { item } = held;
  const { kit, model } = item;
  const sections = [...sectionsOf(kit)];
  const joined = [held.section, target.section].filter(Number.isInteger).sort((a, b) => a - b);
  // Retain the older section's key. Other builds keep their own positions.
  const index = joined[0] ?? sections.length;
  const base = held.section === index ? held : target;
  const ids = [...base.ids, ...(base === held ? target : held).ids];
  sections[index] = ids;
  if (joined.length === 2) sections.splice(joined[1], 1);
  const assembled = new Set(sections.flat());
  const fitted = model.partIds.filter(id => assembled.has(id));
  return { key: keyFor(item, 'model', index ? ids[0] : null), ids, kit: { ...kit, sections, fitted } };
}
