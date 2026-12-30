import { Box3, MathUtils, Vector3 } from 'three';
import { binObstacle, clerk, counter, door, footprint, machines, shop, shopObstacles, storeBin } from './shop/layout.js';

// World coordinates in metres. The island faces +Z, with open aisles on
// all four sides. The two rear stations also face the centre of the room.
export const halfRoom = 8;
export const island = { width: 5.84, depth: 1.64, top: 0.83, bench: 1.17, paint: -1.52, laptop: -0.43 };
// Only 3 mm stands proud. Embed the rest in the worktop so an old save with
// a thin part at desk height resolves upwards instead of under the mat.
const matTop = island.top + 0.003, padHeight = 0.063;
export const cuttingMat = { width: 1.86, depth: 1.08, height: padHeight,
  position: [island.bench, matTop - padHeight / 2, 0.07], top: matTop };
export const bin = { ...storeBin, x: door.x - 0.87, z: door.z + door.half + 0.98 };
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
// MacBook A1708 local units. The GLB spans -1 to +1 in X. Align the
// feet with the worktop and project the HTML controls onto the LCD inset.
const scale = 0.485;
export const notebook = { scale, x: island.laptop, yaw: 0, y: island.top + 0.713596 * scale, z: 0.17, hingeY: -0.666, hingeZ: -0.679 };
const counterScale = 0.39;
export const register = { scale: counterScale, x: counter.x + 0.055, z: counter.z + 0.76,
  y: counter.top + 0.713596 * counterScale, yaw: Math.PI / 2 };
const tilt = -0.32;
function lidPosition(y, z) {
  const dy = y - notebook.hingeY, dz = z - notebook.hingeZ;
  return [
    island.laptop,
    notebook.y + scale * (notebook.hingeY + Math.cos(tilt) * dy - Math.sin(tilt) * dz),
    notebook.z + scale * (notebook.hingeZ + Math.sin(tilt) * dy + Math.cos(tilt) * dz),
  ];
}
const [x, y, z] = lidPosition(0.02376, -0.685);
export const screen = { x, y, z, w: 1.879 * scale, h: 1.17438 * scale, tilt };
export const laptopSolids = [
  { position: [island.laptop, island.top + 0.018, notebook.z + 0.01], width: 2 * scale, height: 0.036, depth: 1.397 * scale },
  { position: lidPosition(0.015, -0.7), width: 2 * scale, height: 1.397 * scale, depth: 0.018, rotation: [tilt, 0, 0] },
];
// Rotate the same keyboard and tilted screen colliders to face the cashier.
export const registerSolids = laptopSolids.map(({ position, width, height, depth }, index) => {
  const factor = register.scale / notebook.scale;
  const [x, y, z] = position;
  return {
    position: [register.x + (z - notebook.z) * factor, register.y + (y - notebook.y) * factor,
      register.z - (x - notebook.x) * factor],
    width: width * factor, height: height * factor, depth: depth * factor,
    rotation: [index ? tilt : 0, register.yaw, 0, 'YXZ'],
  };
});
export const spawn = { x: 0.63, z: 2.52, yaw: -0.125, pitch: -0.285, y: 1.58 };
export const seats = {
  build: { x: island.bench, z: 0.582, yaw: 0, pitch: -0.839, y: 1.54 },
  paint: { x: island.paint, z: 0.74, yaw: 0, pitch: -0.75, y: 1.52 },
  photo: { x: photo.x, z: photo.z + 0.39, yaw: 0, pitch: -0.46, y: 1.28 },
};
export const viewpoints = {
  bench: { x: island.bench, z: 1.25, yaw: 0, pitch: -0.405 },
  paint: { x: island.paint, z: 1.25, yaw: 0, pitch: -0.36 },
  shelf: { x: collection.shelf, z: collection.z + 3.05, yaw: 0, pitch: -0.08 },
  display: { x: collection.display, z: collection.z + 3.05, yaw: 0, pitch: -0.08 },
  photo: { x: photo.x, z: photo.z + 3.16, yaw: 0, pitch: -0.13 },
};

// Include shoulder clearance, including behind the camera tripod.
const aisleX = island.width / 2 + 0.23, aisleZ = island.depth / 2 + 0.18;
export const obstacles = [
  [-aisleX, aisleX, -aisleZ, aisleZ],
  binObstacle(bin),
  ...[...armchairs, ...sofaSections, ...loungeChairs, loveseat].map(footprint),
  [photo.x - 1.95, photo.x + 1.95, -halfRoom, photo.z + 1.84],
  [collection.shelf - 1.13, collection.display + 1.56, -halfRoom, collection.z + 0.57],
  ...[doorTent, workshopCamp.tent, workshopCamp.pack, workshopCamp.lantern].map(footprint),
  ...shopObstacles,
];

function clear(x, z) {
  return obstacles.every(([l, r, back, front]) => x <= l || x >= r || z <= back || z >= front);
}

export function walk(pose, right, forward, distance) {
  const stride = distance / Math.max(1, Math.hypot(right, forward));
  const sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw);
  const atWall = Math.abs(pose.z - door.z) > door.half - 0.25;
  const left = atWall && pose.x > door.x ? door.x + 0.25 : 0.25 - halfRoom;
  const rightEdge = atWall && pose.x < door.x ? door.x - 0.25 : shop.right - 0.25;
  const x = MathUtils.clamp(pose.x + (right * cos - forward * sin) * stride, left, rightEdge);
  const z = MathUtils.clamp(pose.z - (forward * cos + right * sin) * stride, 0.25 - halfRoom, halfRoom - 0.25);
  if (clear(x, pose.z)) pose.x = x;
  if (clear(pose.x, z)) pose.z = z;
}

export function rackPosition(i) {
  return [collection.shelf + (i % 2 - 0.5) * 0.826, 2.156 - Math.floor(i / 2) * 0.46, collection.z + 0.12];
}

export function plinth(i) {
  return [collection.display + (i % 2 - 0.5) * 1.28, 1.708 - Math.floor(i / 2) * 0.604, collection.z + 0.05];
}

// Aim anywhere along a shelf, including at the back of a bay above eye level.
// Only constrain the footprint at the cabinet walls. Other surfaces use the ray hit directly.
export function shelfPlacement(point, yaw, [width, , depth]) {
  const { display, z } = collection;
  const dx = point.x - display;
  if (Math.abs(dx) > 1.33 || Math.abs(point.z - z) > 0.31 || point.y < 0.45 || point.y > 2.38) return null;
  const level = MathUtils.clamp(Math.floor((point.y - 0.45) / 0.604), 0, 2);
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const margin = Math.min(0.61, (width * c + depth * s) / 2 + 0.01);
  const reach = Math.min(0.25, (depth * c + width * s) / 2);
  return {
    x: display + Math.sign(dx || 1) * MathUtils.clamp(Math.abs(dx), 0.025 + margin, 1.27 - margin),
    y: plinth(4 - 2 * level)[1], z: MathUtils.clamp(point.z, z - 0.24 + reach, z + 0.29 - reach), yaw,
  };
}

// Keep the printed controls on the cabinet base and their hit areas together.
export function shelfSwitches(area, page, pages) {
  if (pages < 2) return [];
  return [-1, 1].map((step) => ({
    area, step, page: (page + step + pages) % pages,
    label: step < 0 ? '< Prev' : 'Next >',
    position: [collection[area] + step * 0.42, 0.224, collection.z + 0.307],
  }));
}

export function targets(boxes, display, switches = []) {
  const zones = [];
  function zone(kind, center, extent, item, control) {
    zones.push({ kind, item, control, bounds: new Box3().setFromCenterAndSize(new Vector3(...center), new Vector3(...extent)) });
  }
  boxes.forEach((item, i) => zone('kit', rackPosition(i), [0.795, 0.447, 0.29], item));
  display.forEach((item, i) => {
    const [x, y, z] = plinth(i);
    zone('exhibit', [x, y + 0.247, z], [1.23, 0.57, 0.525], item);
  });
  for (const control of switches) {
    zone('switch', control.position, [0.83, 0.42, 0.07], null, control);
  }
  zone('laptop', [island.laptop, 1.17, 0.07], [0.97, 0.7, 0.91]);
  zone('bench', [island.width / 4, 0.417, 0], [island.width / 2, 0.834, island.depth]);
  zone('paintBox', [island.paint, 1.032, -0.548], [1.06, 0.356, 0.055], null, { action: 'Change paint set' });
  zone('paint', [island.paint, 0.47, 0], [1.14, 0.94, 1.12]);
  zone('photo', [photo.x, 1.26, photo.z + 0.17], [3.58, 2.52, 2.7]);
  zone('shelf', [collection.shelf, 1.295, collection.z - 0.09], [1.82, 2.59, 0.41]);
  zone('display', [collection.display, 1.295, collection.z - 0.09], [2.65, 2.59, 0.41]);
  zone('clerk', [clerk.x, 1.38, clerk.z], [0.56, 0.86, 0.65], null, { action: 'Say hi' });
  // From the end of the counter the cashier can be reached on the bag.
  // From the customer side the normal greeting spot works even when he is asleep.
  zone('sleeper', [clerk.x, 0.21, clerk.z], [0.7, 0.42, 1.86], null, { action: 'Wake cashier' });
  for (const m of machines) zone('machine', [m.x, m.y, m.z], [m.w, m.h, m.d], null, m);
  return zones;
}

export function findTarget(ray, zones, obstruction = Infinity, sleeping = false) {
  let best = Infinity;
  let match = null;
  const point = new Vector3();
  const sleeper = sleeping && zones.find(zone => zone.kind === 'sleeper');
  for (const zone of zones) {
    if (zone.kind === 'sleeper' && !sleeping) continue;
    if (!ray.intersectBox(zone.bounds, point)) continue;
    const distance = point.distanceTo(ray.origin);
    if (zone.kind === 'clerk' || zone.kind === 'sleeper' || zone.kind === 'machine' || zone.kind === 'paintBox') {
      if (distance > Math.min(3.65, obstruction + 0.05)) continue;
    } else if (ray.origin.x > shop.left && distance > obstruction + 0.05) continue;
    // The laptop sits on the bench. Prefer a hit on its screen or keyboard.
    if (zone.kind === 'laptop') return zone;
    if (distance >= best) continue;
    best = distance;
    match = sleeper && zone.kind === 'clerk' ? sleeper : zone;
  }
  return match;
}
