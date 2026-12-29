import { sign } from '../surfaces.js';
import { books, clerk, counter, door, featureRack, gallery, kitchen, machines, paintRack,
  rack, returns, shop, specialtyRacks, vending, wallRack } from './layout.js';
import { bookPoster, chalk, department, finishes, charcoal, ink, marquee, graphite, texture } from './prints.js';

const faceLeft = [0, -Math.PI / 2, 0], faceRight = [0, Math.PI / 2, 0], reverse = [0, Math.PI, 0];
const flat = [-Math.PI / 2, 0, 0], white = '#ffffff';

function storefront({ panel, trim, wall }) {
  const { x, z, half, height } = door;
  const { back, front, height: top } = shop;
  // The workshop builds the opposite face of this divider.
  function section(a, b, bottom) {
    const plane = panel(wall, x + 0.07, (bottom + top) / 2, (a + b) / 2, b - a, top - bottom, faceRight);
    const { position, uv } = plane.attributes;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (front - position.getZ(i)) / (front - back), position.getY(i) / top);
    }
  }
  section(back, z - half, 0);
  section(z - half, z + half, height);
  section(z + half, front, 0);
  for (const side of [-1, 1]) {
    trim(x, height / 2, z + side * half, 0.2, height, 0.1, ink);
  }
  trim(x, height, z, 0.32, 0.14, half * 2 + 0.1, ink);
}

function refreshments({ box, panel, trim, cylinder, contact, metal }, art, laminate) {
  const { x, z, w, d, top } = kitchen;
  const logos = Array.from({ length: 4 }, (_, i) => texture(128, 128, c => {
    const s = art.products.width / 2;
    c.drawImage(art.products, s * (i % 2), s * (i >> 1), s, s, 0, 0, 128, 128);
  }));
  box(x, 0.43, z, w, 0.86, d, charcoal);
  box(x, top - 0.04, z, w + 0.07, 0.08, d + 0.04, white, laminate);
  contact(x, 0, z, w * 1.39, d * 2.4);
  for (let i = -2; i <= 2; i++) {
    trim(x + i * 0.86, 0.44, z - 0.49, 0.84, 0.68, 0.04, '#484848');
    trim(x + i * 0.86, 0.69, z - 0.54, 0.28, 0.035, 0.047, chalk);
  }
  for (const { product, x: px, y, z: pz, w: width, h, d: depth } of machines.slice(0, 2)) {
    const front = pz - depth / 2;
    box(px, y, pz, width, h, depth, product ? '#414141' : graphite);
    trim(px, 1.18, front - 0.01, width * 0.81, 0.4, 0.04, ink);
    trim(px, 1.35, front - 0.075, 0.13, 0.1, 0.15, '#919191');
    trim(px, 0.96, front - 0.09, width * 0.9, 0.07, 0.19, ink);
    panel(logos[product], px, y + 0.21, front - 0.009, 0.37, 0.37, reverse, false);
    for (const s of [-1, 1]) trim(px + s * 0.3, 1.51, front - 0.016, 0.08, 0.047, 0.05, s < 0 ? '#b8b8b8' : chalk);
  }
  // Stainless hot water urn and take-out cup stack.
  cylinder(13.13, 1.13, 7.67, 0.195, 0.46, '#ababab', null, 12);
  cylinder(13.13, 1.385, 7.67, 0.21, 0.05, ink);
  trim(13.13, 1.08, 7.47, 0.07, 0.085, 0.13, ink);
  for (const s of [-1, 1]) {
    cylinder(13.13 + s * 0.45, 1.12, 7.67, 0.107, 0.44, chalk, null, 10);
    for (let i = 0; i < 5; i++) trim(13.13 + s * 0.45, 1.02 + i * 0.07, 7.562, 0.14, 0.012, 0.01, graphite);
  }
  const vx = vending.x, vz = vending.z, front = vz - vending.d / 2;
  box(vx, 1.14, vz, vending.w, 2.28, vending.d, '#383838');
  trim(vx, 1.51, front - 0.005, 1.22, 1.28, 0.036, ink);
  trim(vx, 0.45, front - 0.025, 0.88, 0.35, 0.06, '#131313');
  trim(vx, 0.29, front - 0.08, 0.95, 0.08, 0.16, white, metal);
  panel(sign('PICK UP'), vx, 0.57, front - 0.06, 0.56, 0.077, reverse);
  for (const m of machines.slice(2)) {
    panel(logos[m.product], m.x, 1.78, front - 0.028, 0.555, 0.57, reverse, false);
    for (let i = -1; i <= 1; i++) {
      const xx = m.x + i * 0.172;
      trim(xx, 1.29, front - 0.027, 0.146, 0.255, 0.045, '#cecece');
      panel(logos[m.product], xx, 1.29, front - 0.052, 0.145, 0.211, reverse, false);
    }
    trim(m.x, 1, front - 0.04, 0.29, 0.085, 0.076, '#c9c9c9');
  }
  panel(department('04', 'NOODLES & COFFEE', graphite), 12.5, 2.78, 7.969, 4.9, 0.74, reverse, false);
}

export function buildShop(tools, art) {
  const { panel, box, trim, contact, diffuser, metal, wall } = tools;
  const { laminate, ceiling } = finishes();
  const brand = marquee(art.mark);
  storefront(tools);
  panel(brand, door.x - 0.09, door.height + 0.43, door.z, 4.34, 0.644, faceLeft, false);
  const h = shop.height;
  panel(ceiling, 14, h, 1, 12, 14, [Math.PI / 2, 0, 0]);
  panel(wall, 14, h / 2, -6, 12, h);
  panel(wall, 14, h / 2, 8, 12, h, reverse);
  panel(wall, 20, h / 2, 1, 14, h, faceLeft);
  for (const z of [-5.98, 7.98]) trim(14, 0.047, z, 12, 0.094, 0.04, '#696969');
  trim(19.98, 0.047, 1, 0.04, 0.094, 14, '#696969');
  for (const x of [9.32, 12.5, 15.72, 18.73]) {
    trim(x, 3.6, 1, 0.13, 0.26, 14, charcoal);
    for (const z of [-3.24, 1.8, 5.7]) diffuser(x, 3.43, z, 0.62, 2.41);
  }
  const posters = [bookPoster(art.images[7], 'SKYLINE GT-R', charcoal), bookPoster(art.images[2], 'CURTISS P40B', graphite)];

  function shelf({ x, z, w, d, levels }, vertical, height) {
    contact(x, 0, z, w + 1.2, d + 1.2);
    box(x, levels[0] / 2 - 0.03, z, w - 0.04, levels[0] - 0.06, d - 0.04, charcoal);
    for (const y of levels) {
      box(x, y - 0.041, z, w, 0.082, d, white, laminate);
      for (const s of [-1, 1]) {
        if (vertical) trim(x + w / 2 * s, y - 0.04, z, 0.018, 0.036, d, chalk);
        else trim(x, y - 0.04, z + d / 2 * s, w, 0.036, 0.018, chalk);
      }
    }
    if (!height) return;
    box(x, height / 2, z, vertical ? 0.068 : w, height, vertical ? d : 0.068, charcoal);
    for (const s of [-1, 1]) {
      if (vertical) box(x, height / 2, z + s * (d / 2 - 0.04), w, height, 0.08, charcoal);
      else box(x + s * (w / 2 - 0.04), height / 2, z, 0.08, height, d, charcoal);
    }
    box(x, height, z, w, 0.092, d, white, laminate);
  }
  shelf(rack, false, 1.98);
  shelf(wallRack, true, 2.5);
  for (const section of specialtyRacks) {
    const { x, z, w, side, title } = section;
    shelf(section, false, 1.98);
    box(x, 2.2, z, w, 0.36, 0.09, charcoal);
    panel(sign(title, charcoal, chalk), x, 2.2, z + side * 0.05, w - 0.18, 0.32, side > 0 ? null : reverse, false);
  }
  shelf(featureRack, false, featureRack.top);
  for (const side of [-1, 1]) {
    panel(sign('STAFF PICKS', charcoal, chalk), featureRack.x, 0.154, featureRack.z + side * (featureRack.d / 2 - 0.016),
      1.52, 0.2, side > 0 ? null : reverse);
    panel(posters[side > 0 ? 0 : 1], featureRack.x + side * (featureRack.w / 2 + 0.006), 0.85,
      featureRack.z, 0.78, 0.99, side > 0 ? faceRight : faceLeft);
  }
  shelf(books, false, 2.12);
  shelf(paintRack, true, 2.11);
  const paintFront = paintRack.x + paintRack.w / 2;
  panel(department('06', 'PAINT KITS'), paintFront, 2.48, paintRack.z, 3.32, 0.55, faceRight, false);
  // A projecting sign faces the entrance. The cartons themselves are movable stock.
  aisle(9.68, 2.54, paintRack.z + paintRack.d / 2, '06', 'PAINT KITS');
  shelf(gallery);
  const runway = texture(128, 128, (c, w, h) => {
    c.fillStyle = '#393939'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d1d1d1';
    for (const x of [7, 119]) c.fillRect(x, 0, 2, 128);
    for (let y = 5; y < h; y += 18) c.fillRect(63, y, 2, 9);
    for (const y of [4, 114]) for (let x = 18; x < w - 18; x += 8) c.fillRect(x, y, 5, 10);
  });
  for (const y of gallery.levels) for (let i = -2; i <= 2; i++) {
    const x = gallery.x + i * 1.04;
    panel(runway, x, y + 0.001, gallery.z, 0.93, 0.94, flat);
    contact(x, y + 0.001, gallery.z, 0.86, 0.75);
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    box(gallery.x + s * 2.65, 0.73, gallery.z + t * 0.45, 0.09, 0.56, 0.09, charcoal);
  }
  function aisle(x, y, z, number, title) {
    const map = department(number, title, number === '01' ? graphite : charcoal);
    box(x, y, z, 2.84, 0.48, 0.072, charcoal);
    for (const s of [-1, 1]) {
      trim(x + s * 1.16, (y + h) / 2, z, 0.025, h - y, 0.025, ink);
      panel(map, x, y, z + s * 0.04, 2.84, 0.475, s < 0 ? reverse : null, false);
    }
  }
  aisle(rack.x, 2.56, rack.z, '01', 'MODEL KITS');
  aisle(gallery.x, 2.46, gallery.z, '02', 'BUILT MODELS');
  aisle(featureRack.x, 2.54, featureRack.z, '05', 'STAFF PICKS');
  panel(department('03', 'BOOKS & GUIDES'), books.x, 2.56, -5.94, 3.51, 0.59, null, false);
  panel(department('01', 'AIR & AUTO'), 19.94, 2.98, wallRack.z, 3.52, 0.58, faceLeft, false);
  panel(sign('BUILT MODELS', charcoal, chalk), gallery.x, 0.235, gallery.z + 0.499, 1.86, 0.245);
  // Feature ends of the gondola and cabinet.
  for (const s of [-1, 1]) {
    panel(posters[s > 0 ? 1 : 0], rack.x + s * (rack.w / 2 + 0.006), 1.13, rack.z, 0.92, 1.22, s > 0 ? faceRight : faceLeft);
  }
  const { x, z, w, d, top } = counter;
  box(x, 0.45, z, w - 0.09, 0.9, d - 0.09, charcoal);
  box(x, top - 0.05, z, w, 0.1, d, white, laminate);
  contact(x, 0, z, w + 1.4, d + 1.2);
  panel(brand, x - 0.382, 0.52, z, 3.6, 0.5, faceLeft, false);
  trim(x - 0.39, 0.19, z, 0.024, 0.047, 3.92, chalk);
  // Till, receipt printer and customer display.
  box(x, 1.085, z + 0.78, 0.51, 0.21, 0.56, '#bcbcbc');
  box(x + 0.061, 1.28, z + 0.78, 0.23, 0.22, 0.51, ink);
  panel(sign('HELLO', '#191919', '#ffffff'), x - 0.06, 1.29, z + 0.78, 0.44, 0.11, faceLeft, false);
  trim(x - 0.12, 1.196, z + 0.78, 0.16, 0.014, 0.42, ink);
  panel(brand, 19.95, 2.84, clerk.z, 5, 0.74, faceLeft, false);
  // Box spines stacked behind the register.
  const spines = texture(384, 160, c => {
    for (let i = 0; i < 12; i++) {
      const xx = i % 3 * 128;
      const row = Math.floor(i / 3) * 40;
      c.fillStyle = ['#24454a', '#b3341a', '#212936', '#b88436'][i % 4]; c.fillRect(xx, row, 127, 38);
      c.drawImage(art.images[i % 8], xx + 4, row + 4, 51, 30);
      c.fillStyle = chalk; c.font = 'italic 900 15px Arial'; c.fillText('Kito', xx + 62, row + 19);
      c.fillRect(xx + 62, row + 24, 58, 2);
      c.fillRect(xx + 62, row + 29, 30, 1);
    }
  }, 2, 2);
  box(19.69, 1.19, z, 0.54, 2.38, 4.28, charcoal);
  panel(spines, 19.41, 1.27, z, 4.14, 2.02, faceLeft);
  for (const y of [0.24, 0.75, 1.26, 1.77, 2.28]) trim(19.36, y, z, 0.19, 0.062, 4.28, white, laminate);
  box(returns.x, 0.4, returns.z, returns.w, 0.8, returns.d, white, metal);
  box(returns.x, 0.81, returns.z, returns.w, 0.08, returns.d, white, laminate);
  refreshments(tools, art, laminate);
}
