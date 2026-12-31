import { clerk, clerkChair, door, mats, returns, shop, storeBin, tables } from './shop/layout.js';
import { decor } from './decor.js';

// Original model coordinates in metres. The two adjoining desks and
// equipment face +Z before the saved transforms are applied.
export const halfRoom = 8;
export const island = { width: 5.84, depth: 1.64, top: 0.83, bench: 1.17, paint: -1.52, laptop: -0.43 };
// Only 3 mm stands proud. Embed the rest in the worktop so an old save with
// a thin part at desk height resolves upwards instead of under the mat.
const matTop = island.top + 0.003, padHeight = 0.063;
export const cuttingMat = { width: 1.86, depth: 1.08, height: padHeight,
  position: [island.bench, matTop - padHeight / 2, 0.07], top: matTop };
export const bin = { ...storeBin, radius: 0.5, height: 0.89, x: door.x - 0.87, z: door.z + door.half + 0.98 };
export const binSlots = ['bin1', 'bin2', 'bin3'];
export const deskSlots = ['desk1', 'desk2', 'desk3', 'desk4'];
export const tableSlots = [...deskSlots, ...decor.filter(f => f.size.table).flatMap(f => f.slots)];
export const printIds = ['kitPrint', 'coffeePrint', 'timePrint'];
// Keep the original slot names for old saves. Copies share model coordinates
// but have independent placement and inventory entries.
const copies = (key, count = 2) => Array.from({ length: count }, (_, i) => i ? key + (i + 1) : key);
export const itemSlots = {
  shelf: copies('shelf'), display: copies('display', 4), table: copies('table'), photo: copies('photo'),
  couch: copies('couch', 6), corner: copies('corner'), mat: copies('mat', 3), lamp: copies('lamp', 3),
  ...Object.fromEntries(printIds.map(id => [id, copies(id, 8)])),
};
export const printSlots = printIds.flatMap(id => itemSlots[id]);
export const equipment = { mat: 'Cutting mat', laptop: 'Laptop', paint: 'Paint box', lamp: 'Desk lamp' };
export const starterTool = slot => Object.hasOwn(equipment, slot);
export const desktop = slot => starterTool(slot) || itemSlots.mat.includes(slot) || itemSlots.lamp.includes(slot);
export const desk = { x: island.width / 4, z: 0, w: island.width / 2, d: island.depth, top: island.top };
const frame = { x: 0, z: 0, w: 1.34, h: 1.98, d: 0.04 };
const basket = { ...bin, w: 2 * bin.radius + 0.032, d: 2 * bin.radius + 0.032 };
export function roomBins(room) {
  return binSlots.filter(slot => room[slot]).map(slot => positionAt(slot, room[slot], bin));
}
export const photo = { x: -5.84, z: -6.68 };
// Centre the tent on the view after a half turn from spawn. The openings
// and the foot ends of the workshop sleeping bags face the island.
export const workshopCamp = {
  tent: { x: 0.1, z: 6.78, w: 1.91, d: 2.07 },
  mats: [
    { x: 1.91, z: 6.34, yaw: Math.PI, rest: 'sit' },
    { x: -2.23, z: 6.12, yaw: Math.PI, rest: 'sleep' },
  ],
  lantern: { x: -1.3, z: 5.55, w: 0.24, h: 0.55, d: 0.24 },
  pack: { x: -1.32, z: 7.39, w: 0.56, h: 0.58, d: 0.49 },
};
export const doorTent = { x: door.x - 1.2, z: door.z - door.half - 1.37, w: 2.07, d: 1.91 };
// Armchairs face the island, under the two prints and along the shop wall.
// The approach is just outside the padded navigation bounds.
export const cushionHeight = 0.45;
export const benchChair = { x: -1.62, z: 1.85, w: 0.86, d: 0.77, h: 0.87, yaw: Math.PI };
export const armchairs = [
  { x: -1.4, z: -7.22, yaw: 0 },
  { x: 1.4, z: -7.22, yaw: 0 },
  { x: 7.18, z: -4.22, yaw: -Math.PI / 2 },
  { x: 7.18, z: -2.28, yaw: -Math.PI / 2 },
].map(({ x, z, yaw }) => ({
  x, z, yaw, w: yaw ? 0.76 : 0.96, d: yaw ? 0.96 : 0.76, h: cushionHeight * 2,
}));
// Opposite the shop, a two-seat settee and two deep chairs under the pendants.
export const loveseat = { x: -7.23, z: 0, w: 0.84, d: 2.04, h: 0.89, yaw: Math.PI / 2 };
export const loungeChairs = [-2.81, 2.81].map(z => ({
  x: loveseat.x, z, w: 0.89, d: 1.01, h: 0.79, yaw: loveseat.yaw,
}));
// Leave both pads walkable, with their pillow ends against the wall.
export const loungeMats = [-1.66, 1.66].map((z, i) => ({
  x: -6.79, z, yaw: Math.PI / 2, w: 2.05, d: 0.86, rest: i ? 'sleep' : 'sit',
}));
export const loveseatSeats = [-0.44, 0.44].map(z => ({ ...loveseat, z }));
export const loungeSeats = [...loungeChairs, ...loveseatSeats];
// A large L-shaped sectional. Keep the space between the two runs walkable.
export const sofa = { x: -6.13, z: 6.11, w: 3.45, d: 3.5, h: 0.89 };
export const sofaSections = [
  { x: sofa.x - 1.05, z: sofa.z, w: 1.35, d: sofa.d },
  { x: sofa.x + 0.675, z: sofa.z + 1.075, w: 2.1, d: 1.35 },
];
export const sofaSeats = [
  ...[-1.16, -0.15].map(z => ({ x: sofa.x - 0.7, z: sofa.z + z, yaw: Math.PI / 2 })),
  ...[1.18, 0.13].map(x => ({ x: sofa.x + x, z: sofa.z + 0.72, yaw: Math.PI })),
];
export const collection = { shelf: 3.67, display: 5.91, z: -7.29 };

const slots = new Map([
  [benchChair, 'bench'], [armchairs[0], 'north1'], [armchairs[1], 'north2'], [armchairs[2], 'east1'], [armchairs[3], 'east2'],
  [loungeChairs[0], 'west1'], [loungeChairs[1], 'west2'], [loveseat, 'couch'],
  ...loveseatSeats.map(s => [s, 'couch']), ...[...sofaSections, ...sofaSeats].map(s => [s, 'corner']),
  [workshopCamp.tent, 'tent'], [doorTent, 'door'], [workshopCamp.pack, 'tent'], [workshopCamp.lantern, 'tent'],
  ...[...workshopCamp.mats, ...loungeMats].map((m, i) => [m, 'bag' + (i + 1)]),
]);

// A slot identifies an instance, never a required location. Old saves use
// just a product ID. The original layout is also the model's reference frame.
export const pieceId = entry => typeof entry === 'string' ? entry : entry?.id;
export const slotFor = piece => slots.get(piece);
export function placedSlots(room, piece) {
  const base = slotFor(piece);
  return base ? (itemSlots[base] ?? [base]).filter(key => room[key]) : [undefined];
}
export const installed = (room, piece) => slots.has(piece) ? pieceId(room[slots.get(piece)]) : true;
const pads = [...workshopCamp.mats, ...loungeMats].map(m => ({ w: 0.86, d: 2.05, ...m }));
export const origins = {
  ...Object.fromEntries(decor.flatMap(({ slots, size }) => slots.map(slot =>
    [slot, { x: 0, z: 0, ...size, ...(size.table && { top: island.top }) }]))),
  desk1: desk, desk2: { ...desk, x: -desk.x }, desk3: { ...desk, z: -3 }, desk4: { ...desk, z: 3 },
  mat: { x: island.bench, z: cuttingMat.position[2], w: cuttingMat.width, d: cuttingMat.depth },
  laptop: { x: island.laptop, z: 0.07, w: 0.97, d: 0.92 },
  lamp: { x: island.bench - 1.01, z: -0.598, w: 0.31, d: 0.31 },
  paint: { x: island.paint, z: -0.456, w: 1.06, d: 0.22 },
  ...Object.fromEntries(binSlots.map(slot => [slot, basket])),
  ...Object.fromEntries(printSlots.map(slot => [slot, frame])),
  bench: benchChair, north1: armchairs[0], north2: armchairs[1], east1: armchairs[2], east2: armchairs[3],
  west1: loungeChairs[0], west2: loungeChairs[1], couch: loveseat, corner: sofa, table: returns,
  tent: workshopCamp.tent, door: doorTent, bag1: pads[0], bag2: pads[1], bag3: pads[2], bag4: pads[3],
  shelf: { x: collection.shelf, z: collection.z, w: 1.82, d: 0.6 },
  display: { x: collection.display, z: collection.z, w: 2.66, d: 0.6 },
  photo,
};
export const fitsDesktop = slot => desktop(slot) || !!(origins[slot]?.pot && origins[slot].h < 1);
const parts = {
  corner: sofaSections,
  tent: [workshopCamp.tent, workshopCamp.pack, workshopCamp.lantern,
    { x: workshopCamp.pack.x, z: workshopCamp.pack.z - 0.41, w: 0.1, d: 0.1 }],
  photo: [{ x: photo.x, z: photo.z + 0.31, w: 3.84, d: 1.84 }],
};

for (const [base, keys] of Object.entries(itemSlots)) for (const key of keys) {
  origins[key] = origins[base];
  if (parts[base]) parts[key] = parts[base];
}

export const yawAt = entry => (entry?.turn ?? 0) * Math.PI / 2;
// Equipment geometry is authored at the old worktop height. A wall print
// is authored about its centre, and floor furniture has its feet at zero.
export function heightAt(slot, entry) {
  if (printSlots.includes(slot)) return entry?.y ?? 0;
  if (origins[slot]?.pot && entry?.surface) return island.top;
  return desktop(slot) && entry?.turn != null && !entry.surface ? -island.top : 0;
}

export function positionAt(slot, entry, point, inverse = false) {
  if (entry?.turn == null) return point;
  const from = inverse ? entry : origins[slot], to = inverse ? origins[slot] : entry;
  const turn = inverse ? (4 - entry.turn) % 4 : entry.turn;
  const dx = point.x - from.x, dz = point.z - from.z;
  const result = { ...point, x: to.x + [dx, dz, -dx, -dz][turn], z: to.z + [dz, -dx, -dz, dx][turn] };
  if (point.y != null) result.y += (inverse ? -1 : 1) * heightAt(slot, entry);
  if (point.yaw != null) result.yaw = point.yaw + (inverse ? -1 : 1) * yawAt(entry);
  if (turn % 2 && point.w && point.d) [result.w, result.d] = [point.d, point.w];
  return result;
}

export function arrayAt(slot, entry, [x, y, z]) {
  const p = positionAt(slot, entry, { x, y, z });
  return [p.x, p.y, p.z];
}

export function pieceBoxes(slot, entry) {
  return (parts[slot] ?? [origins[slot]]).map(box => positionAt(slot, entry, box));
}

// A desk carries its equipment in the same local frame. Packing the desk
// leaves the equipment on the floor where the feet used to be.
export function rearranged(room, slot, entry) {
  const result = { ...room, [slot]: entry };
  if (!entry) delete result[slot];
  for (const [key, item] of Object.entries(room)) {
    if (item.surface !== slot) continue;
    const { surface, ...loose } = item;
    const local = positionAt(slot, room[slot], item, true);
    result[key] = entry ? { ...positionAt(slot, entry, local),
      turn: (item.turn + (entry.turn ?? 0) - (room[slot].turn ?? 0) + 4) % 4 } : loose;
  }
  return result;
}

export const fixedBoxes = [
  { ...storeBin, w: 2 * storeBin.radius, d: 2 * storeBin.radius },
  ...tables.filter(t => t !== returns), clerkChair, ...[clerk, ...mats].map(m => ({ ...m, w: 0.86, d: 2.05 })),
];
const overlap = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.0001 &&
  Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 0.0001;

export function placementIssue(room, slot, entry) {
  const boxes = pieceBoxes(slot, entry);
  if (printSlots.includes(slot)) return printIssue(room, slot, entry, boxes[0]);
  if (entry.surface) {
    if (!fitsDesktop(slot) || !tableSlots.includes(entry.surface) || !room[entry.surface]) return 'Choose a table';
    const [top] = pieceBoxes(entry.surface, room[entry.surface]);
    const [b] = boxes;
    const dx = Math.abs(b.x - top.x) + b.w / 2, dz = Math.abs(b.z - top.z) + b.d / 2;
    if (dx > top.w / 2 + 0.0001 || dz > top.d / 2 + 0.0001 ||
        (pieceId(room[entry.surface]) === 'round' && Math.hypot(dx, dz) > top.w / 2 + 0.0001)) return 'Keep it on the table';
    for (const [key, item] of Object.entries(room)) {
      if (key !== slot && item.surface === entry.surface && overlap(b, pieceBoxes(key, item)[0])) return 'Make space on the table';
    }
    return '';
  }
  return floorIssue(room, boxes, slot);
}

export function floorIssue(room, boxes, ignore) {
  for (const b of boxes) {
    const left = b.x - b.w/2, right = b.x + b.w/2, back = b.z - b.d/2, front = b.z + b.d/2;
    if (left < -halfRoom || right > shop.right || back < -halfRoom || front > halfRoom ||
        (right > shop.left && back < shop.back)) return 'Keep it inside the room';
    // The sliding leaves travel along the divider, right up to the opening.
    if (left < door.x + 0.08 && right > door.x - 0.08) return 'Move clear of the glass';
    if (fixedBoxes.some(fixed => overlap(b, fixed))) return 'Choose clear floor';
  }
  for (const [other, value] of Object.entries(room)) {
    if (value.surface || printSlots.includes(other)) continue;
    if (other !== ignore && pieceBoxes(other, value).some(a => boxes.some(b => overlap(a, b)))) return 'Furniture overlaps';
  }
  return '';
}

export function validPlacement(room, slot, entry) {
  if (typeof entry === 'string') return !desktop(slot) && !printSlots.includes(slot) && !placementIssue(room, slot, entry);
  return !!entry && Number.isFinite(entry.x) && Number.isFinite(entry.z) &&
    (entry.surface === undefined || (typeof entry.surface === 'string' && tableSlots.includes(entry.surface) && fitsDesktop(slot))) &&
    Number.isInteger(entry.turn) && entry.turn >= 0 && entry.turn <= 3 && !placementIssue(room, slot, entry);
}

const limit = (n, low, high) => Math.round(Math.min(high, Math.max(low, n)) * 1000) / 1000;
// Turn 0 faces into the room from the back wall, then west, south, east.
const walls = [-halfRoom + 0.02, -halfRoom + 0.02, halfRoom - 0.02, door.x - 0.09];
const alongWall = halfRoom - frame.w / 2 - 0.12;
function printIssue(room, slot, entry, box) {
  const { turn, x, y, z } = entry;
  if ((turn % 2 ? x : z) !== walls[turn] || Math.abs(turn % 2 ? z : x) > alongWall ||
      !Number.isFinite(y) || y < 1.12 || y > 4.55) return 'Aim at a workshop wall';
  if (turn === 3 && Math.abs(z - door.z) < door.half + frame.w / 2 + 0.15) return 'Move clear of the glass';
  for (const key of printSlots) {
    const other = room[key];
    if (key !== slot && other && Math.abs(y - other.y) < frame.h && overlap(box, pieceBoxes(key, other)[0])) return 'Posters overlap';
  }
  return '';
}

function printAim(origin, direction, room, slot) {
  let position, nearest = Infinity;
  for (const [turn, wall] of walls.entries()) {
    const axis = turn % 2 ? 'x' : 'z', side = turn % 2 ? 'z' : 'x';
    const distance = (wall - origin[axis]) / direction[axis];
    if (!(distance > 0 && distance < nearest)) continue;
    nearest = distance;
    position = { turn, [axis]: wall, [side]: limit(origin[side] + direction[side] * distance, -alongWall, alongWall),
      y: limit(origin.y + direction.y * distance, 1.12, 4.55) };
  }
  if (!position || origin.x > door.x) return { kind: 'placement', issue: 'Aim at a workshop wall' };
  return { kind: 'placement', position, issue: placementIssue(room, slot, position) };
}

function deskAim(origin, direction, room, slot, turn) {
  if (direction.y >= 0 || origin.y <= desk.top) return;
  const t = (desk.top - origin.y) / direction.y;
  if (t > 6) return;
  const x = origin.x + t * direction.x, z = origin.z + t * direction.z;
  for (const surface of tableSlots) {
    if (!room[surface]) continue;
    const [top] = pieceBoxes(surface, room[surface]);
    if (Math.abs(x - top.x) > top.w/2 || Math.abs(z - top.z) > top.d/2) continue;
    const [item] = pieceBoxes(slot, { x, z, turn });
    // Centre small pieces on the pedestal, away from its curved edge.
    const round = pieceId(room[surface]) === 'round';
    const dx = round ? 0 : Math.max(0, (top.w - item.w)/2), dz = round ? 0 : Math.max(0, (top.d - item.d)/2);
    const position = { x: limit(x, top.x - dx, top.x + dx), z: limit(z, top.z - dz, top.z + dz), turn, surface };
    return { kind: 'placement', position, issue: placementIssue(room, slot, position) };
  }
}

// Project the aim ray onto the floor. Clamp the whole footprint at the walls
// so a cabinet can sit flush even when the pointer is on the skirting board.
export function furnitureAim({ origin, direction }, room, { slot, turn }) {
  if (printSlots.includes(slot)) return printAim(origin, direction, room, slot);
  if (fitsDesktop(slot)) {
    const hit = deskAim(origin, direction, room, slot, turn);
    if (hit) return hit;
  }
  const reach = Math.max(0.001, Math.hypot(direction.x, direction.z));
  const distance = Math.min(5.8 / reach, origin.y / Math.max(0.001, -direction.y));
  const rawX = origin.x + direction.x * distance, rawZ = origin.z + direction.z * distance;
  const across = (door.x - origin.x) / (rawX - origin.x);
  const through = across > 0 && across < 1 && Math.abs(origin.z + (rawZ - origin.z) * across - door.z) < door.half;
  const inShop = (through ? rawX : origin.x) > door.x;
  const left = inShop ? door.x + 0.09 : -halfRoom + 0.02;
  const right = inShop ? shop.right - 0.02 : door.x - 0.09;
  const back = (inShop ? shop.back : -halfRoom) + 0.02, front = halfRoom - 0.02;
  const boxes = pieceBoxes(slot, { x: 0, z: 0, turn });
  const minX = left - Math.min(...boxes.map(b => b.x - b.w/2));
  const maxX = right - Math.max(...boxes.map(b => b.x + b.w/2));
  const minZ = back - Math.min(...boxes.map(b => b.z - b.d/2));
  const maxZ = front - Math.max(...boxes.map(b => b.z + b.d/2));
  const position = { x: limit(rawX, minX, maxX), z: limit(rawZ, minZ, maxZ), turn };
  const player = { ...origin, w: 0.52, d: 0.52 };
  const tooClose = pieceBoxes(slot, position).some(b => overlap(b, player));
  const issue = tooClose ? 'Step back' : placementIssue(room, slot, position);
  return { kind: 'placement', position, issue };
}
