import { Box3, MathUtils, Vector3 } from 'three';
import { binObstacle, clerk, door, machines, shop, shopObstacles, storeBin } from './shop/layout.js';

// World coordinates in metres. The island faces +Z, with open aisles on
// all four sides. The two rear stations also face the centre of the room.
export const halfRoom = 8;
export const island = { width: 5.84, depth: 1.64, top: 0.83, bench: 1.17, paint: -1.52, laptop: -0.43 };
// Only 3 mm stands proud. Embed the rest in the worktop so an old save with
// a thin part at desk height resolves upwards instead of under the mat.
const matTop = island.top + 0.003, padHeight = 0.063;
export const cuttingMat = { width: 1.86, depth: 1.08, height: padHeight,
  position: [island.bench, matTop - padHeight / 2, 0.07], top: matTop };
export const bin = { ...storeBin, x: -7.12, z: 7.12 };
export const photo = { x: -5.84, z: -6.68 };
export const collection = { shelf: 3.67, display: 5.91, z: -7.29 };
export const screen = { x: island.laptop, y: 1.153, z: -0.128, w: 0.92, h: 0.552, tilt: -0.32 };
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
  [photo.x - 1.95, photo.x + 1.95, -halfRoom, photo.z + 1.84],
  [collection.shelf - 1.13, collection.display + 1.56, -halfRoom, collection.z + 0.57],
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
  zone('laptop', [island.laptop, 1.12, 0.08], [0.97, 0.59, 0.78]);
  zone('bench', [island.width / 4, 0.417, 0], [island.width / 2, 0.834, island.depth]);
  zone('paintBox', [island.paint, 1.032, -0.548], [1.06, 0.356, 0.055], null, { action: 'Change paint set' });
  zone('paint', [island.paint, 0.47, 0], [1.14, 0.94, 1.12]);
  zone('photo', [photo.x, 1.26, photo.z + 0.17], [3.58, 2.52, 2.7]);
  zone('shelf', [collection.shelf, 1.295, collection.z - 0.09], [1.82, 2.59, 0.41]);
  zone('display', [collection.display, 1.295, collection.z - 0.09], [2.65, 2.59, 0.41]);
  zone('clerk', [clerk.x, 1.38, clerk.z], [0.56, 0.86, 0.65], null, { action: 'Say hi' });
  for (const m of machines) zone('machine', [m.x, m.y, m.z], [m.w, m.h, m.d], null, m);
  return zones;
}

export function findTarget(ray, zones, obstruction = Infinity) {
  let best = Infinity;
  let match = null;
  const point = new Vector3();
  for (const zone of zones) {
    if (!ray.intersectBox(zone.bounds, point)) continue;
    const distance = point.distanceTo(ray.origin);
    if (zone.kind === 'clerk' || zone.kind === 'machine' || zone.kind === 'paintBox') {
      if (distance > Math.min(3.65, obstruction + 0.05)) continue;
    } else if (ray.origin.x > shop.left && distance > obstruction + 0.05) continue;
    // The laptop sits on the bench. Prefer a hit on its screen or keyboard.
    if (zone.kind === 'laptop') return zone;
    if (distance >= best) continue;
    best = distance;
    match = zone;
  }
  return match;
}
