export const shopName = 'Kito Digital Model Store';
export const shop = { left: 8, right: 20, back: -6, front: 8, height: 3.75 };
export const door = { x: shop.left, z: 2.65, half: 1.5, height: 2.68 };
// The front wall is on the right when walking in from the workshop.
export const streetDoor = { x: (shop.left + shop.right) / 2, z: shop.front, half: 1.06, height: 2.58 };
export const streetLeafX = (side, opening) =>
  streetDoor.x + side * streetDoor.half * (0.5 + opening);
export const clerk = { x: 18.84, z: 3.04, height: 1.79 };
export const clerkChair = { x: 19.61, z: clerk.z, yaw: -Math.PI / 2, w: 0.65, d: 0.93, h: 1.08 };
export const rack = { x: 12.98, z: 0.76, w: 4.48, d: 1, levels: [0.36, 0.87, 1.38] };
export const gallery = { x: 12.8, z: -3.37, w: 5.42, d: 1.03, levels: [0.47, 1.09] };
export const books = { x: 10.5, z: -5.67, w: 3.72, d: 0.58, levels: [0.43, 0.97, 1.51] };
export const miniRack = { x: 13.27, z: -1.29, w: 6.46, d: 0.82 };
export const miniSize = [0.342, 0.492, 0.176];
// Redistribute the nine former end cards across the two long faces.
export const pegCount = side => side > 0 ? 18 : 17;
export const pegX = (side, col) => miniRack.x + (col - (pegCount(side) - 1) / 2) * 0.356;
export const tent = { x: 18.88, z: -2.91, w: 2.07, d: 1.91 };
export const gear = { x: 19.53, z: -0.54, w: 0.8, d: 2.59 };
export const mats = [
  { x: 16.99, z: -3.32, rest: 'sleep' },
  { x: 18.12, z: -0.72, rest: 'sit' },
];
// A lower double-sided rack leaves the refreshment counter in view.
export const featureRack = { x: 11.52, z: 4.85, w: 3.8, d: 0.94, levels: [0.36, 0.88], top: 1.42 };
export const specialtyRacks = [
  { id: 'vintage', title: 'Classic Flight', x: 14.05, z: -5.64, side: 1, kits: [3, 2, 5, 1] },
  { id: 'space', title: 'Air & Space', x: 17.38, z: -5.64, side: 1, kits: [4, 0, 1, 5] },
].map(section => ({ ...section, w: 3.16, d: 0.62, levels: rack.levels }));
export const counter = { x: 17.39, z: 3.04, w: 0.84, d: 4, top: 0.98 };
export const paintRack = { x: 8.38, z: -2.46, w: 0.58, d: 3.4, levels: [0.48, 1.03, 1.58] };
export const paintBoxSize = [0.75, 0.36, 0.18];
export const paintBoxPosition = i => [paintRack.x + 0.164, paintRack.levels[Math.floor(i / 4)] + paintBoxSize[1] / 2,
  paintRack.z + (1.5 - i % 4) * 0.8];
export const storeBin = { x: 8.73, z: 7.19, radius: 0.58, height: 1.04, wall: 0.036, base: 0.04 };
export function inBin({ x, y, z }, container) {
  const inside = container.radius * (0.8 + 0.2 * y / container.height) - container.wall;
  return y >= container.base - 0.002 && y <= container.height &&
    Math.hypot(x - container.x, z - container.z) < inside;
}
export function binObstacle({ x, z, radius }) {
  const clearance = radius + 0.08;
  return [x - clearance, x + clearance, z - clearance, z + clearance];
}
export const vending = { x: 10.07, z: 7.44, w: 1.36, d: 1.02 };
export const kitchen = { x: 17.56, z: 7.46, w: 4.39, d: 0.96, top: 0.9 };
export const urnX = kitchen.x + 0.42;
export const returns = { x: 5.6, z: 7.42, w: 3.4, d: 0.84, top: 0.85 };
export const tables = [rack, gallery, books, miniRack, tent, gear, featureRack, ...specialtyRacks, counter, vending, kitchen, returns, paintRack];
// Product numbers are part of saved cup and can keys.
export const food = ['Jet Noodles', 'Rail Coffee', 'Flyby Cola', 'Yuzu Fizz', 'Nice Milk hazelnut shake'];
export const milkshakeMachine = {
  x: kitchen.x - 0.6, y: 1.44, z: 7.39, w: 0.82, h: 1.08, d: 0.66, overhang: 0.22, product: 4, prepare: 'Place milkshake mug', action: 'Make hazelnut milkshake',
};
export const machines = [
  { x: kitchen.x + 1.49, y: 1.36, z: 7.41, w: 0.99, h: 0.92, d: 0.61, product: 0, prepare: 'Place noodle cup', action: 'Make cup noodles' },
  { x: kitchen.x - 1.49, y: 1.34, z: 7.41, w: 0.81, h: 0.88, d: 0.6, product: 1, prepare: 'Place coffee cup', action: 'Pour coffee' },
  ...[2, 3].map((product, i) => ({
    x: vending.x + (i - 0.5) * 0.58, y: 1.47, z: 6.91, w: 0.58, h: 1.16, d: 0.15,
    product, can: true, action: 'Get ' + food[product],
  })),
  milkshakeMachine,
];

export function footprint({ x, z, w, d }) {
  return [x - w / 2 - 0.25, x + w / 2 + 0.25, z - d / 2 - 0.25, z + d / 2 + 0.25];
}

export const returnsObstacle = footprint(returns);
export const clerkMat = [clerk.x - 0.42, clerk.x + 0.42, clerk.z - 0.98, clerk.z + 0.98];
export const shopObstacles = [
  [door.x - 0.25, door.x + 0.25, -8, door.z - door.half + 0.25],
  [door.x - 0.25, door.x + 0.25, door.z + door.half - 0.25, 8],
  [shop.left, shop.right, -8, shop.back + 0.25],
  ...tables.map(t => t === returns ? returnsObstacle : footprint(t)),
  binObstacle(storeBin),
  footprint(clerkChair),
  // Leave both ends of checkout open and keep a path alongside the cashier's bag.
  clerkMat,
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
