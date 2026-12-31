import { compactDisplays, openRacks } from './displays.js';
import { books, clerk, counter, door, featureRack, gallery, kitchen, machines, milkshakeMachine, miniRack, paintRack,
  rack, shop, specialtyRacks, streetDoor, urnX, vending } from './layout.js';
import { milkLogo } from './milkshake.js';
import { checkoutLogo, chalk, department, drinkLogo, finishes, charcoal, ink, marquee, graphite, texture, wallBanner } from './prints.js';

const faceLeft = [0, -Math.PI / 2, 0], faceRight = [0, Math.PI / 2, 0], reverse = [0, Math.PI, 0];
const flat = [-Math.PI / 2, 0, 0], white = '#ffffff';

function storefront({ trim, shopWall }) {
  const { x, z, half, height } = door;
  const { back, front, height: top } = shop;
  shopWall(x + 0.07, 0, 1, faceRight[1], front - back, top,
    { lamps: [[-4.14, 2.96], [0.35, 2.96]], entrance: true });
  for (const side of [-1, 1]) {
    trim(x, height / 2, z + side * half, 0.2, height, 0.1, ink);
  }
  trim(x, height, z, 0.32, 0.14, half * 2 + 0.1, ink);
}

function shakeDispenser({ box, panel, trim, cylinder }) {
  const { x, z, w, d, y, h } = milkshakeMachine;
  const front = z - d / 2, top = y + h / 2;
  const cream = '#ffe5b8', red = '#a7381c', chrome = '#c6cdcb';
  // Leave a real opening between the nozzle and the slotted drip tray.
  box(x, y, z + 0.15, w, h, d - 0.3, red);
  box(x, top - 0.24, front + 0.15, w, 0.48, 0.3, cream);
  box(x, kitchen.top + 0.04, z - 0.02, w, 0.08, d + 0.04, red);
  for (const side of [-1, 1]) {
    box(x + side * (w / 2 - 0.04), y - 0.2, front + 0.16, 0.08, 0.52, 0.28, cream);
    for (let i = 0; i < 4; i++) trim(x + side * 0.244, 1.524 + i * 0.022, front - 0.004, 0.162, 0.011, 0.01, ink);
  }
  trim(x, top - 0.046, z, w + 0.024, 0.075, d + 0.024, red);
  const sign = milkLogo();
  sign.userData.lettering = true;
  panel(sign, x, 1.722, front - 0.006, 0.338, 0.338, reverse, false);
  trim(x, 1.22, front + 0.29, 0.654, 0.48, 0.025, graphite);
  trim(x, 0.993, front + 0.115, 0.64, 0.026, 0.292, ink);
  for (let i = -7; i <= 7; i++) trim(x + i * 0.04, 1.01, front + 0.115, 0.021, 0.012, 0.266, chrome);
  cylinder(x, 1.471, front + 0.093, 0.082, 0.064, ink, null, 16);
  cylinder(x, 1.409, front + 0.093, 0.04, 0.064, chrome, null, 12);
  trim(x, 1.479, front - 0.068, 0.036, 0.038, 0.222, chrome);
  cylinder(x, 1.507, front - 0.17, 0.042, 0.174, red, [0, 0, Math.PI / 2], 12);
}

function refreshments(tools, art) {
  const { box, panel, trim, cylinder, contact } = tools;
  const { x, z, w, d } = kitchen;
  const logos = [0, 1].map(i => texture(192, 192, c => drinkLogo(c, art.products, i, 0, 0, 192, 192)));
  contact(x, 0, z, w * 1.39, d * 2.4);
  for (const { product, x: px, y, z: pz, w: width, h, d: depth } of machines.slice(0, 2)) {
    const front = pz - depth / 2;
    box(px, y, pz, width, h, depth, product ? '#414141' : graphite);
    trim(px, 1.18, front - 0.01, width * 0.81, 0.4, 0.04, ink);
    trim(px, 1.35, front - 0.075, 0.13, 0.1, 0.15, '#919191');
    trim(px, 0.96, front - 0.09, width * 0.9, 0.07, 0.19, ink);
    panel(logos[product], px, y + 0.21, front - 0.009, 0.37, 0.37, reverse, false);
    for (const s of [-1, 1]) trim(px + s * 0.3, 1.51, front - 0.016, 0.08, 0.047, 0.05, s < 0 ? '#b8b8b8' : chalk);
  }
  shakeDispenser(tools);
  // Leave the worktop in front of the urn clear for player-placed drinks.
  cylinder(urnX, 1.13, 7.67, 0.195, 0.46, '#ababab', null, 12);
  cylinder(urnX, 1.385, 7.67, 0.21, 0.05, ink);
  trim(urnX, 1.08, 7.47, 0.07, 0.085, 0.13, ink);
  contact(vending.x, 0, vending.z, vending.w * 1.35, vending.d * 1.62);
  panel(wallBanner('Noodles, Shakes & Coffee'), x, 2.56, 7.969, w, 0.74, reverse, false);
}

export function buildShop(tools, art) {
  const { panel, box, trim, contact, pendant, shopWall } = tools;
  const { laminate, ceiling, enamel } = finishes();
  storefront(tools);
  panel(marquee(art.wordmark), door.x - 0.09, door.height + 0.43, door.z, 4.34, 0.644, faceLeft, false);
  const h = shop.height;
  panel(ceiling, 14, h, 1, 12, 14, [Math.PI / 2, 0, 0], false);
  shopWall(14, 0, -6, 0, 12, h, { lamps: [[-1.6, 3.04], [1.6, 3.04], [5.07, 3.04]] });
  const { x: center, z: front, half, height } = streetDoor;
  shopWall(center, 0, front, Math.PI, shop.right - shop.left, h, {
    lamps: [[-3.62, 3.2], [0, 3.35], [3.86, 3]], entrance: { center: 0, half, height },
  });
  // Recess both tracks into the masonry, clear of the counter and its machines.
  for (const s of [-1, 1]) trim(center + s * half, height / 2, front, 0.11, height, 0.24, ink);
  trim(center, height, front, half * 2 + 0.26, 0.17, 0.32, charcoal);
  trim(center, 0.009, front, half * 2, 0.018, 0.22, graphite);
  shopWall(shop.right, 0, 1, faceLeft[1], 14, h, {
    lamps: [[-6.1,2.71],[-3.62,2.74],[-0.05,2.89],[4.17,2.84],[6.2,2.59]],
  });
  for (const x of [11.8, 15.88]) {
    for (const z of [-3.24, 1.8, 5.7]) pendant(x, 2.9, z, h);
  }

  openRacks(tools, enamel);
  for (const section of specialtyRacks) {
    const { x, w, side, title } = section;
    const wall = side > 0 ? shop.back : shop.front;
    panel(wallBanner(title), x, 2.48, wall + side * 0.02, w, 0.5, side > 0 ? null : reverse, false);
  }
  const paintFront = paintRack.x + 0.04;
  panel(wallBanner('Paint Kits'), paintFront, 2.48, paintRack.z, 3.32, 0.55, faceRight, false);
  // A projecting sign faces the entrance. The cartons themselves are movable stock.
  aisle(9.68, 2.93, paintRack.z + paintRack.d / 2, 'Paint Kits');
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
    if (y === gallery.levels[0]) contact(x, y + 0.001, gallery.z + 0.28, 0.55, 0.46);
    else contact(x, y + 0.001, gallery.z, 0.86, 0.75);
  }
  // Suspended signs already have a physical backing. Both faces read outwards.
  function aisle(x, y, z, title, alongZ = false) {
    const map = department(title);
    const width = alongZ ? 2.12 : 2.84, height = alongZ ? 0.41 : 0.48;
    const thickness = 0.06, gap = shop.height - y - height / 2;
    box(x, y, z, alongZ ? thickness : width, height, alongZ ? width : thickness, ink, enamel);
    for (const s of [-1, 1]) {
      const hanger = s * width * 0.39, face = s * (thickness / 2 + 0.003);
      trim(x + (alongZ ? 0 : hanger), shop.height - gap / 2, z + (alongZ ? hanger : 0), 0.022, gap, 0.022, ink);
      const rotation = alongZ ? (s < 0 ? faceLeft : faceRight) : (s < 0 ? reverse : null);
      panel(map, x + (alongZ ? face : 0), y, z + (alongZ ? 0 : face), width, height, rotation, false);
    }
  }
  aisle(rack.x, 2.56, rack.z, 'Model Kits');
  aisle(miniRack.x, 2.45, miniRack.z, 'Kito Minis');
  aisle(gallery.x, 2.46, gallery.z, 'Built Models');
  aisle(featureRack.x, 2.54, featureRack.z, 'Staff Picks');
  panel(wallBanner('Books & Guides'), books.x, 2.48, shop.back + 0.02, 3.51, 0.5, null, false);
  const { x, z, w, d, top } = counter;
  box(x, 0.45, z, w - 0.09, 0.9, d - 0.09, charcoal);
  box(x, top - 0.05, z, w, 0.1, d, white, laminate);
  contact(x, 0, z, w + 1.4, d + 1.2);
  panel(department('Checkout'), x - 0.382, 0.52, z, 2.26, 0.39, faceLeft, false);
  trim(x - 0.39, 0.19, z, 0.024, 0.047, 3.92, chalk);
  panel(checkoutLogo(art.wordmark), shop.right - 0.016, 2.49, clerk.z, 3.48, 1.16, faceLeft, false);
  aisle(16.34, 2.76, -0.09, 'Kito Camp', true);
  refreshments(tools, art);
  compactDisplays(tools, enamel);
}
