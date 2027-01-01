import { Euler, Quaternion, Vector3 } from 'three';
import { createTrays } from '../../models/trays.js';
import { layoutSprue } from './sprueLayout.js';
import { mates, sectionsOf } from '../workbench/kit.js';
import { origins, itemSlots, positionAt, yawAt, bin, binSlots, tableSlots, halfRoom, island, plinth, rackPosition } from './navigation.js';
import { counter, featureRack, inBin, shop, storeBin } from './shop/layout.js';
import { paintKits } from '../paintKits.js';

export const layoutKey = 'kito:room-layout-v3';
export const keyFor = (item, type, id = '') => item.id + ':' + type + (id ? ':' + id : '');
export const at = (x, y, z, yaw = 0) => ({ x, y, z, yaw });
export const boxHome = at(island.bench, 0.835, 0.13);
export const cutterHome = at(island.bench + 0.63, 0.835, 0.26, -0.4);
export const brushKeys = ['brush:0', 'brush:1'];
export const modelWidth = 0.66;

const cache = new WeakMap();

export function sprues(model) {
  if (!cache.has(model)) {
    const { trays, codes } = createTrays(model);
    cache.set(model, { trays: trays.map(tray => layoutSprue(tray, codes, model)), codes });
  }
  return cache.get(model);
}

export function readLayout(item, room = {}) {
  try {
    const current = localStorage.getItem(layoutKey);
    const previous = current ?? localStorage.getItem('kito:room-layout-v2');
    const saved = JSON.parse(previous ?? localStorage.getItem('kito:room-layout-v1'));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      const layout = Object.fromEntries(Object.entries(saved).filter(([, p]) => p === null || p &&
        [p.x, p.y, p.z, p.yaw].every(Number.isFinite) && p.x >= -halfRoom && p.x <= shop.right &&
        (p.x <= halfRoom || (p.z >= shop.back && p.y < shop.height + 0.05)) &&
        Math.abs(p.z) <= halfRoom && p.y >= -0.05 && p.y < 5.65 &&
        (!p.q || (Array.isArray(p.q) && p.q.length === 4 && p.q.every(Number.isFinite) && Math.abs(Math.hypot(...p.q) - 1) < 0.001))));
      // Both brushes now share the paint box pot. Keep any loose brush positions.
      delete layout['brushes:1'];
      // Move saved bin contents once, before the sofa occupies the old corner.
      // Leave new items placed on the sofa at their saved positions.
      if (previous == null) for (const pos of Object.values(layout)) {
        if (pos && Math.abs(pos.x + 7.12) < storeBin.radius && Math.abs(pos.z - 7.12) < storeBin.radius &&
            pos.y > 0.06 && pos.y < storeBin.height + 0.2) {
          pos.x += bin.x + 7.12;
          pos.z += bin.z - 7.12;
        }
      }
      // Relocate only stacks from the two former spawn patches occupied by
      // the new sleeping pad and tent. Keep each box's height and rotation.
      if (current == null) for (const [key, pos] of Object.entries(layout)) {
        if (!pos) continue;
        // The new checkout laptop needs a little more room on either side.
        if (key === 'shop:reading' && Math.abs(pos.x - counter.x) < 0.04 && Math.abs(pos.z - 3.36) < 0.04 &&
            Math.abs(pos.y - counter.top) < 0.03) pos.z = 3.17;
        if (!key.startsWith('cardboard:')) continue;
        if (Math.hypot(pos.x + 6.95, pos.z + 1.59) < 0.25) { pos.x -= 0.23; pos.z -= 2.47; }
        if (Math.hypot(pos.x - 7.15, pos.z - 0.14) < 0.25) { pos.x -= 3.9; pos.z += 5.47; }
      }
      // The pantry replaced the car display. Only move old spawn stacks
      // that would now occupy the counter or its serving aisle.
      for (const [key, pos] of Object.entries(layout)) {
        if (/^shop:(cars|bar):/.test(key)) delete layout[key];
        if (!pos) continue;
        // Keep the original shelf keys, moving only items resting in the
        // previous Staff Picks slots. Loose stock stays where it was left.
        if (key.startsWith('shop:picks:')) {
          const column = Number(key.split(':').at(-1));
          const offset = key.includes(':built:') ? (column - 1.5) * 0.91 : (column - 2) * 0.71;
          if (Math.abs(pos.x - 12.78 - offset) < 0.06 && Math.abs(pos.z - featureRack.z) < 0.42)
            pos.x += featureRack.x - 12.78;
        }
        if (!key.startsWith('cardboard:')) continue;
        if (Math.hypot(pos.x - 9.73, pos.z - 4.58) < 0.18) { pos.x -= 1.12; pos.z += 0.16; }
        if (Math.hypot(pos.x - 15.74, pos.z - 7.41) < 0.18) pos.x -= 4.2;
        if (Math.hypot(pos.x - 19.35, pos.z - 5.89) < 0.18) { pos.x -= 6.8; pos.z += 1.52; }
      }
      return layout;
    }
  } catch { /* Use the starter layout. */ }
  return !item || item.kit.fitted.length ? {} : { [keyFor(item, 'box')]: positionAt('mat', room.mat, boxHome) };
}

// Missing positions spawn permanent props at their defaults. Mark those as
// removed instead. Disposable items can release their keys for the next order.
export function emptyTrash(layout, contents) {
  const next = { ...layout };
  for (const { key } of contents) {
    if (/^shop:(snack|empty):/.test(key)) delete next[key];
    else next[key] = null;
  }
  return next;
}

function sectionHome(section, room) {
  const home = positionAt('mat', room.mat, boxHome);
  return section ? offset(home, (section % 2 ? -1 : 1) * 0.44, Math.ceil(section / 2) * 0.28, 0) : home;
}

export function recoverKit(layout, item, room = {}) {
  // A null patch clears a stored marker, restoring the default position or
  // packing the item back into its box. Loose builds also need a place to land.
  const changes = Object.fromEntries(Object.entries(layout).filter(([key, pos]) =>
    pos === null && key.startsWith(item.id + ':')));
  const box = keyFor(item, 'box');
  if (layout[box] === null) changes[box] = sectionHome(0, room);
  for (const [section, ids] of sectionsOf(item.kit).entries()) {
    const key = keyFor(item, 'model', section ? ids[0] : null);
    if (layout[key] === null) changes[key] = sectionHome(section, room);
  }
  return changes;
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
    if (key in layout) continue;
    result[key] = offset(pose, 0, height, 0);
    height += tray.height + 0.003;
  }
  const key = keyFor(item, 'manual');
  if (!(key in layout)) result[key] = offset(pose, 0, height, 0);
  return result;
}

// Default shelf contents follow the cabinet automatically. Move the loose
// items sitting on it too, preserving the item's tilt and its local offset.
export function relocateContents(slot, before, after, objects, hands, physics) {
  const changes = {};
  const basket = binSlots.includes(slot);
  const cabinet = itemSlots.shelf.includes(slot) || itemSlots.display.includes(slot);
  if (!basket && !tableSlots.includes(slot) && !cabinet && !itemSlots.table.includes(slot) &&
      !itemSlots.photo.includes(slot) && !itemSlots.mat.includes(slot) && slot !== 'paint') return changes;
  const origin = origins[slot];
  const bottom = cabinet ? 0.43 : 0.80;
  const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yawAt(after) - yawAt(before));
  for (const o of objects) {
    if (o.rack || o.shelf || hands.includes(o.key) || physics?.borrowed(o.key)) continue;
    const pos = positionAt(slot, before, physics?.pose(o) ?? o.pos, true);
    if (basket) {
      if (!inBin(offset(pos, 0, o.size[1] / 2, 0), bin)) continue;
    } else if (pos.y < bottom || pos.y > 2.85 ||
        Math.abs(pos.x - origin.x) > (origin.w ?? 2.46) / 2 ||
        Math.abs(pos.z - origin.z) > (origin.d ?? 1.17) / 2) continue;
    const next = positionAt(slot, after, pos);
    if (pos.q) next.q = new Quaternion(...pos.q).premultiply(rotation).toArray();
    changes[o.key] = next;
  }
  return changes;
}

export function objectsInRoom(items, boxes, display, layout, selected, bottles = [], opened = paintKits[0], loads = {}, hasDisplay = true, room = {}, spares = []) {
  const racks = itemSlots.shelf.filter(key => room[key]);
  const cases = itemSlots.display.filter(key => room[key]);
  const cutter = positionAt('mat', room.mat, cutterHome);
  const all = [{ key: 'cutter', type: 'cutter', size: [0.15, 0.035, 0.31], pos: layout.cutter ?? cutter }];
  const pot = positionAt('paint', room.paint, at(island.paint - 0.7, 0.835, -0.32));
  all.push({ key: 'brushes:0', type: 'brushes', size: [0.17, 0.37, 0.17], home: pot, pos: layout['brushes:0'] ?? pot,
    tools: brushKeys.filter(key => !(key in layout)) });
  for (const key of brushKeys) {
    if (layout[key]) all.push({ key, type: 'brush', size: [0.036, 0.032, 0.34], pos: layout[key], load: loads[key] });
  }
  for (const kit of paintKits) bottles.forEach(({ pos: [x, y, z] }, i) => {
    const jarKey = (kit.id === 'basic' ? '' : kit.id + ':') + i;
    function jar(key, point) {
      const home = positionAt('paint', room.paint, point);
      const pos = layout[key] ?? home;
      // Switching sets packs both rows, leaving loose jars where the player put them.
      if (kit !== opened && Math.hypot(pos.x - home.x, pos.y - home.y, pos.z - home.z) < 0.06) return;
      all.push({ key, type: 'paint', jar: kit.jars[i], kitId: kit.id, size: [0.092, 0.114, 0.092], home, pos });
    }
    jar('paint:' + jarKey, at(x, y - 0.057, z));
    if (spares.includes(kit.id)) jar('spare:' + jarKey, at(x, island.top + 0.005, z + 0.17));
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
      const open = lid !== undefined;
      const next = !open ? null : placed('manual') === undefined ? { type: 'manual' }
        : trays.find((t) => placed('sprue', t.letter) === undefined);
      const inside = next?.letter ? { type: 'sprue', tray: next } : next;
      add('box', [0.72, open ? 0.124 : 0.164, depth], box, null, { inside, open });
    } else if (index !== -1) {
      const rack = racks[Math.floor(index / 8)] ?? 'shelf';
      const [x, y, z] = rackPosition(index % 8);
      const width = Math.min(0.75, model.coverAspect * 0.398);
      const size = [width, width * 0.228, width / model.coverAspect];
      const pos = positionAt(rack, room[rack], at(x, y - 0.182 + size[2] / 2, z - size[1] / 2));
      pos.q = new Quaternion().setFromEuler(new Euler(Math.PI / 2, yawAt(room[rack]), 0, 'YXZ')).toArray();
      add('box', size, pos, null, { rack });
    }
    if (lid) add('lid', [0.73, 0.058, depth + 0.01], lid);
    if (placed('manual')) add('manual', [0.47, 0.014, 0.303], placed('manual'));
    for (const tray of trays) {
      const pos = placed('sprue', tray.letter);
      if (pos) add('sprue', [0.664, tray.height, 0.356], pos, tray.letter, { tray });
      for (const slot of tray.slots) {
        if (!kit.cut?.includes(slot.id) || kit.fitted.includes(slot.id)) continue;
        const part = placed('part', slot.id) ?? offset(pos ?? sectionHome(0, room), slot.x, pos ? tray.height + 0.004 : 0, slot.z);
        add('part', slot.size.map(v => Math.max(0.003, v)), part, slot.id, { slot, ids: [slot.id] });
      }
    }
    for (const [section, ids] of sectionsOf(kit).entries()) {
      const i = display.indexOf(item);
      const id = section ? ids[0] : null;
      const pos = placed('model', id);
      if (pos || i >= 0 || (selected === item && (!hasDisplay || ids.length < model.partIds.length))) {
        const shelf = !pos && i >= 0 && (cases[Math.floor(i / 6)] ?? 'display');
        const width = shelf ? 0.584 : modelWidth;
        add('model', [width, 0.235, model.category === 'car' ? 0.46 : width],
          pos ?? (shelf ? positionAt(shelf, room[shelf], at(...plinth(i % 6))) : sectionHome(section, room)), id, { shelf, ids, section });
      }
    }
  }
  return all;
}

// Resolve the precise sprue slot in local space, even if a collision has
// tipped the frame onto its side or turned it upside down.
export function targetAt(hit, direction) {
  const { object, pose, point, distance } = hit;
  const inverse = new Quaternion(...pose.q).invert();
  const local = point.clone().sub(pose).applyQuaternion(inverse);
  const inside = object.inside && local.y > 0.09 && Math.abs(local.x) < 0.335 && Math.abs(local.z) < 0.18
    ? object.inside : null;
  // The ray hits the outside of the collider first. Continue it to the
  // runner plane so a slanted view still picks the part under the cursor.
  if (object.tray && direction) {
    const ray = direction.clone().applyQuaternion(inverse);
    if (Math.abs(ray.y) > 0.1) local.addScaledVector(ray, (object.tray.height / 2 - local.y) / ray.y);
  }
  const slot = object.tray?.slots.find(s => Math.abs(s.x - local.x) < s.w / 2 && local.z >= s.top && local.z < s.top + s.d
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
