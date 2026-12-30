import {
  Box3, BoxGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  LatheGeometry, MeshLambertMaterial, Object3D, PlaneGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bin, collection, cuttingMat, halfRoom, island, laptopSolids, notebook, photo, register, registerSolids } from './navigation.js';
import { mat, print, samples, shade, speckle, wornPaint } from './surfaces.js';
import { fixtures } from './fixtures.js';
import { tripod } from './tripod.js';
import { workshopWalls } from './workshopWalls.js';
import { buildShop } from './shop/interior.js';
import { counter, storeBin } from './shop/layout.js';
import { paintKits } from '../paintKits.js';

const PI = Math.PI, flat = [-PI / 2, 0, 0], front = [PI / 2, 0, 0];
const white = '#ffffff', black = '#24262a';
export const bottles = paintKits[0].jars.map((_, i) => {
  const pos = [island.paint + (i - 3.5) * 0.124, 0.939, -0.43];
  const center = new Vector3(...pos);
  return { pos, bounds: new Box3().setFromCenterAndSize(center, new Vector3(0.11, 0.12, 0.11)) };
});

export function paintAt(ray, kit = paintKits[0]) {
  const index = bottles.findIndex(({ bounds }) => ray.intersectsBox(bounds));
  return kit.jars[index]?.color;
}

// The open bins use a round base and thin sloping walls for collisions.
const binSides = 12;
export function binParts({ x, z, radius, height, wall, base }) {
  const sides = binSides, bottom = radius * 0.8;
  const parts = [{ position: [x, base / 2, z], radius: bottom, height: base }];
  const slope = Math.atan2(radius - bottom, height);
  const r = (bottom + radius - wall) / 2;
  for (let i = 0; i < sides; i++) {
    const yaw = i * 2 * Math.PI / sides;
    parts.push({
      position: [x + r * Math.sin(yaw), height / 2, z + r * Math.cos(yaw)],
      rotation: [slope, yaw, 0, 'YXZ'],
      width: 2 * radius * Math.tan(Math.PI / sides), height: height / Math.cos(slope), depth: wall,
    });
  }
  return parts;
}

// One batch per finish. All the fixed meshes are boxes, planes or low-sided
// cylinders. Print surface details such as drawers instead of modelling them.
export function furnish([atlas, brick, stone, boards], art, models) {
  const room = new Group();
  // The physics world uses the very same dimensions and rotations as the meshes.
  const solids = room.userData.solids = [];
  const { floor, wall, metal, laminate } = samples(atlas.image);
  const shadow = shade(), paint = wornPaint();
  const light = print(256, 88, (c, w, h) => {
    c.fillStyle = '#17191c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#424c48';
    c.fillRect(4, 6, w - 8, h - 12);
    c.fillStyle = '#dceadd'; c.fillRect(9, 10, w - 18, h - 20);
    c.fillStyle = '#f1fbea'; c.fillRect(15, 19, w - 30, h - 38);
    speckle(c, w, h, 24);
  });
  const batches = new Map();
  const transform = new Object3D();
  function put(geometry, position, rotation, color, map, lit = true, cast = true, physical = true) {
    const { width, height, depth, radiusTop, radiusBottom } = geometry.parameters ?? {};
    if (physical && (depth || radiusTop)) solids.push({ position, rotation, width, height, depth, radius: Math.max(radiusTop, radiusBottom) });
    transform.position.set(...position);
    transform.rotation.set(...(rotation || [0, 0, 0]));
    transform.updateMatrix();
    geometry.applyMatrix4(transform.matrix);
    const rgb = new Color(color);
    if (!map) {
      map = paint;
      // Preserve the grain size on long counters, thin rails and door frames.
      if (depth) {
        const { uv, normal } = geometry.attributes;
        const p = geometry.attributes.position;
        for (let i = 0; i < uv.count; i++) {
          const side = Math.abs(normal.getX(i)) > 0.7;
          const horizontal = Math.abs(normal.getY(i)) > 0.7;
          uv.setXY(i, side ? p.getZ(i) : p.getX(i), horizontal ? p.getZ(i) : p.getY(i));
        }
      }
      rgb.multiplyScalar(1.28);
    } else if (!lit && map !== light && map !== shadow && !map.userData.lettering) {
      // Enamel and paper catch indirect light, but only the fixtures glow.
      rgb.multiplyScalar(0.48);
    }
    const data = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i);
    geometry.setAttribute('color', new Float32BufferAttribute(data, 3));
    const key = map.uuid + lit + cast;
    if (!batches.has(key)) {
      const Material = lit ? MeshLambertMaterial : MeshBasicMaterial;
      const material = new Material({ map, vertexColors: true,
        ...(lit && { flatShading: true }),
        ...(map.userData.cutout && { alphaTest: map.userData.cutout, side: DoubleSide }),
        ...(map.userData.lettering && { alphaTest: 0.32, toneMapped: false }),
        ...(map === shadow && { transparent: true, depthWrite: false }) });
      batches.set(key, { material, cast, pieces: [] });
    }
    batches.get(key).pieces.push(geometry);
  }
  function box(x, y, z, w, h, d, color = white, map, rotation) {
    put(new BoxGeometry(w, h, d), [x, y, z], rotation, color, map);
  }
  function panel(map, x, y, z, w, h, rotation, lit = true) {
    const plane = new PlaneGeometry(w, h);
    put(plane, [x, y, z], rotation, white, map, lit, false);
    return plane;
  }
  function cylinder(x, y, z, radius, height, color, rotation, sides = 8) {
    put(new CylinderGeometry(radius, radius, height, sides), [x, y, z], rotation, color);
  }
  function contact(x, y, z, w, d) { panel(shadow, x, y + 0.002, z, w, d, flat, false); }
  // Only print on the upper or lower face. The sides sample the outer rim.
  function printedBox(position, w, h, d, map, top) {
    const body = new BoxGeometry(w, h, d);
    const { normal, uv } = body.attributes;
    for (let i = 0; i < normal.count; i++) {
      if (normal.getY(i) !== (top ? 1 : -1)) uv.setXY(i, 0, 0);
    }
    put(body, position, null, white, map, top, false);
  }
  function diffuser(x, y, z, w, d) {
    printedBox([x, y, z], w, 0.12, d, light, false);
  }

  const span = 2 * halfRoom, height = 5.6;
  // Align every slab to the same two-metre workshop grid at both thresholds.
  function tiled(x, y, z, w, d) {
    const { position, uv } = panel(floor, x, y, z, w, d, flat).attributes;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (position.getX(i) + halfRoom) / 2, (halfRoom - position.getZ(i)) / 2);
    }
  }
  tiled(0, 0, 0, span, span);
  tiled(14, 0, 1, 12, 14);
  panel(wall, 0, height, 0, span, span, front);
  const shopWall = workshopWalls(put, height, brick, stone, boards);
  function trim(x, y, z, w, h, d, color, map, rotation) {
    put(new BoxGeometry(w, h, d), [x, y, z], rotation, color, map, true, false, false);
  }
  buildShop({ panel, box, trim, contact, diffuser, cylinder, shopWall, metal, tiled, put }, art);
  // Slim suspended light bank above the island, with four ceiling panels.
  diffuser(0, 3.08, 0, 5.96, 1.83);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      box(side * 2.75, 4.36, end * 0.625, 0.036, 2.48, 0.036, black);
      diffuser(side * 4.35, height - 0.06, end * 4.5, 4.95, 1.8);
    }
  }

  fixtures(models, put, solids, contact);
  contact(0, 0, 0, 7.8, 3.05);
  // A single solid gives the printed grid, placement rays and contacts the same top.
  printedBox(cuttingMat.position, cuttingMat.width, cuttingMat.height, cuttingMat.depth, mat(laminate), true);
  // Task lamp: bent square arm and a single faceted shade.
  const lamp = island.bench - 1.01;
  contact(lamp, 0.83, -0.598, 0.52, 0.52);
  cylinder(lamp, 0.854, -0.598, 0.155, 0.048, black);
  box(lamp, 1.22, -0.598, 0.04, 0.73, 0.04, black);
  box(lamp + 0.245, 1.58, -0.598, 0.53, 0.04, 0.04, black);
  const tilt = [-0.48, 0, 0.55];
  put(new CylinderGeometry(0.07, 0.159, 0.18, 8), [lamp + 0.5, 1.51, -0.598], tilt, black);
  put(new CylinderGeometry(0.16, 0.16, 0.014, 8), [lamp + 0.55, 1.438, -0.561], tilt, '#fff2c0', null, false, false);

  // The visible notebook is loaded separately by MacBook.jsx.
  solids.push(...laptopSolids, ...registerSolids);
  contact(register.x, counter.top, register.z, 0.7, 0.92);
  contact(island.laptop, island.top, notebook.z, 1.14, 0.92);

  // The open paint box has a shallow insert and an upright lid.
  box(island.paint, 0.856, -0.43, 1.04, 0.052, 0.14, black);
  box(island.paint, 1.032, -0.548, 1.06, 0.356, 0.035, '#d9cdb6');
  box(island.paint, 0.86, -0.354, 1.06, 0.058, 0.014, '#d9cdb6');
  for (const s of [-1, 1]) box(island.paint + s * 0.524, 0.86, -0.436, 0.012, 0.058, 0.19, '#d9cdb6');

  // Revolve the wall, dark lining and rolled lip into the existing paint batch.
  for (const spec of [bin, storeBin]) {
    const { x, z, radius: r, height: h, wall, base } = spec;
    const bottom = r * 0.8;
    const band = (color, ...profile) => {
      const points = profile.map(([radius, y]) => new Vector2(radius, y));
      put(new LatheGeometry(points, binSides, PI / binSides), [x, 0, z], null, color, null, true, true, false);
    };
    band('#546461', [bottom, 0], [bottom, base], [r, h - 0.07]);
    band('#1f292b', [r - wall, h], [bottom - wall, base], [0, base]);
    band('#a5b4ad', [r, h - 0.07], [r + 0.016, h - 0.06], [r + 0.016, h - 0.01], [r, h], [r - wall, h]);
    contact(x, 0, z, 1.9, 1.9);
    solids.push(...binParts(spec));
  }

  // The kit rack and six lit bays share a single cabinet in the rear right.
  const { shelf, display, z } = collection;
  for (const [x, w] of [[shelf, 1.82], [display, 2.66]]) {
    box(x, 1.414, z - 0.28, w - 0.12, 1.932, 0.056, '#1b1c20');
    for (const side of [-1, 1]) box(x + side * (w / 2 - 0.03), 1.414, z, 0.06, 1.932, 0.6, black);
    box(x, 0.224, z, w, 0.448, 0.6, black);
    box(x, 2.48, z, w, 0.20, 0.6, black);
    contact(x, 0, z, w * 1.6, 1.55);
  }
  for (let i = 0; i < 4; i++) box(shelf, 0.57 + i * 0.46, z, 1.7, 0.047, 0.6, black);
  box(display, 1.44, z, 0.05, 1.93, 0.59, black);
  for (let i = 0; i < 4; i++) {
    const y = 0.475 + i * 0.604;
    box(display, y, z, 2.54, 0.047, 0.6, black);
  }
  // Bake the strip lights' soft falloff onto the back rather than adding six lights.
  const wash = print(128, 64, (c, w, h) => {
    c.scale(1, 1.28);
    const glow = c.createRadialGradient(w / 2, -10, 1, w / 2, -10, 73);
    glow.addColorStop(0, '#584936');
    glow.addColorStop(0.52, '#2a2724');
    glow.addColorStop(1, '#111216');
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
  });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      panel(wash, display + side * 0.647, 0.777 + i * 0.604, z - 0.25, 1.245, 0.557, null, false);
      put(new BoxGeometry(1.08, 0.016, 0.048), [display + side * 0.64, 1.04 + i * 0.604, z + 0.199],
        null, '#ffe5b6', null, false, false, false);
    }
  }

  // Photo corner. The camera sits between two octagonal softboxes.
  const { x: px, z: pz } = photo;
  box(px, 0.407, pz, 2.45, 0.814, 1.16, white, metal);
  box(px, 0.828, pz, 2.46, 0.028, 1.17, white);
  box(px, 1.66, pz - 0.57, 2.46, 1.65, 0.045, white);
  contact(px, 0, pz, 4.2, 2.5);
  for (const dir of [-1, 1]) {
    const x = px + 1.52 * dir;
    cylinder(x, 0.035, pz + 0.5, 0.27, 0.07, black);
    cylinder(x, 1, pz + 0.5, 0.031, 2, black);
    const tilt = [PI / 2, 0, dir * 0.75];
    put(new CylinderGeometry(0.54, 0.2, 0.4, 8), [x, 2.09, pz + 0.5], tilt, black);
    put(new CylinderGeometry(0.49, 0.49, 0.012, 8), [x - dir * 0.14, 2.09, pz + 0.65], tilt, white, null, false, false);
  }
  const pitch = [tripod.pitch, 0, 0];
  box(...tripod.body, 0.36, 0.24, 0.19, black, null, pitch);
  cylinder(...tripod.barrel, 0.11, tripod.barrelLength, '#16181b', [PI / 2 + tripod.pitch, 0, 0]);
  panel(print(96, 60, (c, w, h) => {
    c.fillStyle = '#505e61'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ecebdc'; c.strokeRect(14, 10, 68, 40);
    speckle(c, w, h, 19);
    c.fillStyle = '#f44128'; c.fillRect(83, 5, 6, 6);
  }), ...tripod.screen, 0.25, 0.16, pitch, false);
  for (const side of [-1, 1]) box(px + side * 0.18, 0.57, pz + 1.11, 0.04, 1.2, 0.04, black, null, [0, 0, side * 0.295]);
  box(px, 0.57, pz + 0.93, 0.04, 1.2, 0.04, black, null, [0.295, 0, 0]);

  for (const { material, cast, pieces } of batches.values()) {
    const mesh = new Mesh(mergeGeometries(pieces), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = !material.isMeshBasicMaterial;
    room.add(mesh);
  }
  return room;
}

export function disposeRoom(room) {
  const surfaces = new Set();
  for (const mesh of room.children) {
    mesh.geometry.dispose();
    surfaces.add(mesh.material);
  }
  for (const surface of surfaces) {
    surface.map?.dispose();
    surface.dispose();
  }
}
