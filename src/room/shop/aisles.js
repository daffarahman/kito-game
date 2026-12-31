import { paintKits } from '../../paintKits.js';
import { books, featureRack, gallery, miniRack, paintBoxPosition, paintBoxSize, paintRack, pegX,
  rack, specialtyRacks } from './layout.js';

// One plan for the physical displays, shopper routes, saved gaps and restock destinations.
// Keep the exchange table's six cartons and the freight job's box in circulation.
export const stockKey = 'shop:picks:-1:1:1';
export const displays = new Map();
const sections = new Map();
function place(id, type, index, fixture, label, row, side, x, y, z, yaw = side < 0 ? Math.PI : 0, scale = 1) {
  const key = 'shop:' + id;
  const home = { x, y, z, yaw };
  const carry = fixture === rack && row === 2 && side === 1 ? { ...home, z: z + 0.81 } : null;
  const section = [label, side, row].join(':');
  if (!sections.has(section)) sections.set(section, []);
  const slots = sections.get(section);
  if (!carry && key !== stockKey) slots.push(key);
  displays.set(key, { key, type, index, fixture, label, slots, side, home, carry, scale });
}

paintKits.forEach((kit, i) => {
  const [x, y, z] = paintBoxPosition(i);
  place('paint:' + kit.id, 'paintPack', i, paintRack, 'Paint Kits', Math.floor(i / 4), 1,
    x, y - paintBoxSize[1] / 2, z, Math.PI / 2);
});
for (const side of [-1, 1]) rack.levels.forEach((y, row) => {
  for (let i = 0; i < 6; i++) {
    place(['rack', side, row, i].join(':'), 'stock', (i + row * 3 + (side > 0 ? 4 : 1)) % 8,
      rack, 'Model Kits', row, side, rack.x + (i - 2.5) * 0.711, y, rack.z + side * 0.33);
  }
});

// Older saves call the extra pegs on the long rails "end" cards.
const kits = [7, 6, 4, 2, 6, 7, 0, 5, 3, 1];
for (let row = 0; row < 3; row++) {
  function hook(id, index, side, col) {
    place('mini:' + id, 'mini', index, miniRack, 'Kito Minis', row + '-' + Math.floor(col / 6), side,
      pegX(side, col), 0.39 + row * 0.56, miniRack.z + side * 0.265);
  }
  for (const side of [-1, 1]) for (let i = 0; i < 16; i++) {
    hook(['09', side, row, i].join(':'), kits[(i + row * 3 + (side > 0 ? 1 : 0)) % kits.length], side, i + 1);
  }
  [[1, 17], [1, 0], [-1, 0]].forEach(([side, col], i) =>
    hook('end:' + row + ':' + i, kits[(i + row * 3 + 3) % kits.length], side, col));
}
for (const fixture of specialtyRacks) {
  const { id, x, z, side, levels, kits, title } = fixture;
  levels.forEach((y, row) => kits.forEach((_, i) => {
    place(id + ':' + row + ':' + i, 'stock', kits[(i + row) % kits.length], fixture, title, row, side,
      x + (i - 1.5) * 0.73, y, z + side * 0.18);
  }));
}
for (const side of [-1, 1]) featureRack.levels.forEach((y, row) => {
  for (let i = 0; i < 5; i++) {
    place(['picks', side, row, i].join(':'), 'stock', (i * 3 + row + (side > 0 ? 0 : 6)) % 8,
      featureRack, 'Staff Picks', row, side, featureRack.x + (i - 2) * 0.71, y, featureRack.z + side * 0.31);
  }
});
[7, 4, 6, 2].forEach((index, i) => {
  place('picks:built:' + i, 'sample', index, featureRack, 'Staff Picks', 'top', 1,
    featureRack.x + (i - 1.5) * 0.91, featureRack.top + 0.046, featureRack.z, Math.PI + (i % 2 ? 0.18 : -0.24));
});
books.levels.forEach((y, row) => {
  for (let i = 0; i < 8; i++) {
    place('book:' + row + ':' + i, 'catalog', (i + row * 3) % 8, books, 'Books & Guides', row, 1,
      books.x + (i - 3.5) * 0.44, y, books.z + 0.11);
  }
});
gallery.levels.forEach((y, row) => {
  for (let i = 0; i < 5; i++) {
    place('built:' + row + ':' + i, 'sample', [5, 6, 0, 3, 7, 7, 2, 4, 6, 1][5 * row + i],
      gallery, 'Built Models', row, 1, gallery.x + (i - 2) * 1.04, y, gallery.z + (row ? 0 : 0.28),
      i % 2 ? -0.3 : 0.27, row ? 1 : 0.54);
  }
});

export const saleSlot = key => displays.get(key)?.slots.includes(key) ?? false;

export function matchesPickup(requested, key) {
  const item = displays.get(requested), held = displays.get(key);
  return saleSlot(key) && item?.type === held.type && item.index === held.index;
}

export function productName(key, models) {
  const { type, index } = displays.get(key);
  if (type === 'paintPack') return paintKits[index].name + ' paint set';
  const name = models[index].name;
  if (type === 'mini') return name + ' mini';
  if (type === 'sample') return 'built ' + name;
  if (type === 'catalog') return name + ' issue of Scale Monthly';
  return name + ' kit';
}

export function pickupSpot(key) {
  const { fixture, side, home } = displays.get(key);
  // The two narrow aisles alongside the peg rack only have room for one walker.
  if (fixture === paintRack) return { x: fixture.x + 1.01, z: home.z };
  if (fixture === books) return { x: Math.max(9.22, home.x), z: -4.68 };
  const gap = fixture === miniRack || fixture === gallery || (fixture === rack && side < 0) ? 0.58 : 0.83;
  return { x: home.x, z: fixture.z + side * (fixture.d / 2 + gap) };
}
