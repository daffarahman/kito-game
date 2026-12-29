export const shopName = 'Kito Digital Model Store';
export const shop = { left: 8, right: 20, back: -6, front: 8, height: 3.75 };
export const door = { x: shop.left, z: 2.65, half: 1.5, height: 2.68 };
export const clerk = { x: 18.42, z: 3.04, height: 1.79 };
export const rack = { x: 13.08, z: 0.04, w: 4.48, d: 1, levels: [0.36, 0.87, 1.38] };
export const gallery = { x: 13.46, z: -3.06, w: 5.42, d: 1.03, levels: [0.47, 1.09] };
export const books = { x: 10.5, z: -5.67, w: 3.72, d: 0.58, levels: [0.43, 0.97, 1.51] };
export const wallRack = { x: 19.61, z: -2.39, w: 0.64, d: 5.36, levels: [0.36, 0.87, 1.38, 1.89] };
// A lower double-sided rack leaves the refreshment counter in view.
export const featureRack = { x: 12.89, z: 4.87, w: 3.8, d: 0.94, levels: [0.36, 0.88], top: 1.42 };
export const specialtyRacks = [
  { id: 'vintage', title: 'CLASSIC FLIGHT', x: 14.05, z: -5.64, side: 1, kits: [3, 2, 5, 1] },
  { id: 'space', title: 'AIR & SPACE', x: 17.38, z: -5.64, side: 1, kits: [4, 0, 1, 5] },
  { id: 'cars', title: 'SPORTS CARS', x: 17.74, z: 7.64, side: -1, kits: [6, 7, 6, 7] },
].map(section => ({ ...section, w: 3.16, d: 0.62, levels: rack.levels }));
export const counter = { x: 17.39, z: 3.04, w: 0.84, d: 4, top: 0.98 };
export const paintRack = { x: 8.38, z: -2.46, w: 0.58, d: 3.4, levels: [0.48, 1.03, 1.58] };
export const paintBoxSize = [0.75, 0.36, 0.18];
export const paintBoxPosition = i => [paintRack.x + 0.164, paintRack.levels[Math.floor(i / 4)] + paintBoxSize[1] / 2,
  paintRack.z + (1.5 - i % 4) * 0.8];
export const storeBin = { x: 8.73, z: 7.19, radius: 0.58, height: 1.04 };
export function binObstacle({ x, z, radius }) {
  const clearance = radius + 0.08;
  return [x - clearance, x + clearance, z - clearance, z + clearance];
}
export const vending = { x: 10.07, z: 7.44, w: 1.36, d: 1.02 };
export const kitchen = { x: 13.13, z: 7.46, w: 4.39, d: 0.96, top: 0.9 };
export const returns = { x: 5.6, z: 7.42, w: 3.4, d: 0.84, top: 0.85 };
export const tables = [rack, gallery, books, wallRack, featureRack, ...specialtyRacks, counter, vending, kitchen, returns, paintRack];
export const food = ['Jet Noodles', 'Rail Coffee', 'Flyby Cola', 'Yuzu Fizz'];
export const machines = [
  { x: 14.62, y: 1.36, z: 7.41, w: 0.99, h: 0.92, d: 0.61, product: 0, action: 'Make cup noodles' },
  { x: 11.64, y: 1.34, z: 7.41, w: 0.81, h: 0.88, d: 0.6, product: 1, action: 'Pour coffee' },
  ...[2, 3].map((product, i) => ({
    x: vending.x + (i - 0.5) * 0.58, y: 1.47, z: 6.91, w: 0.58, h: 1.16, d: 0.15,
    product, action: 'Get ' + food[product],
  })),
];

export const shopObstacles = [
  [door.x - 0.25, door.x + 0.25, -8, door.z - door.half + 0.25],
  [door.x - 0.25, door.x + 0.25, door.z + door.half - 0.25, 8],
  [shop.left, shop.right, -8, shop.back + 0.25],
  ...tables.map(({ x, z, w, d }) => [x - w / 2 - 0.25, x + w / 2 + 0.25, z - d / 2 - 0.25, z + d / 2 + 0.25]),
  binObstacle(storeBin),
  [counter.x, shop.right, counter.z - counter.d / 2, counter.z + counter.d / 2],
];

export function nearDoor(p) {
  return Math.abs(p.x - door.x) < 2.25 && Math.abs(p.z - door.z) < door.half + 0.48;
}

export const leafZ = (side, opening) => door.z + side * (door.half * 0.5 + opening * (door.half + 0.04));

// The divider, lintel and shop envelope also apply in headless physics tests.
export const enclosure = [
  [0.14, 5.6, door.z - door.half + 8, door.x, 2.8, (door.z - door.half - 8) / 2],
  [0.14, 5.6, 8 - door.z - door.half, door.x, 2.8, (door.z + door.half + 8) / 2],
  [0.14, 5.6 - door.height, door.half * 2, door.x, (5.6 + door.height) / 2, door.z],
  [12, 0.3, 14, 14, shop.height + 0.15, 1],
  [12, 4, 0.3, 14, 2, shop.back - 0.15],
  [12, 4, 0.3, 14, 2, shop.front + 0.15],
  [0.3, 4, 14, shop.right + 0.15, 2, 1],
];
