import {
  Box3, BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, PlaneGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bin, collection, cuttingMat, halfRoom, island, photo, screen } from './navigation.js';
import { mat, print, samples, shade } from './surfaces.js';
import { workshopWalls } from './workshopWalls.js';
import { buildShop } from './shop/interior.js';
import { shop, storeBin } from './shop/layout.js';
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

// Furniture geometry and Rapier colliders share an open top, walls and a raised floor.
export function binParts({ x, z, radius, height }) {
  const span = radius * 2;
  const parts = [[x, 0.06, z, span, 0.12, span, '#232529']];
  for (const s of [-1, 1]) {
    const offset = s * (radius - 0.03);
    parts.push(
      [x, height / 2, z + offset, span, height, 0.06, '#414348'],
      [x + offset, height / 2, z, 0.06, height, span - 0.12, '#414348'],
      [x, height, z + offset, span + 0.07, 0.072, 0.13, '#86888a'],
      [x + offset, height, z, 0.13, 0.072, span - 0.19, '#86888a'],
    );
  }
  return parts;
}

// One batch per finish. All the fixed meshes are boxes, planes or low-sided
// cylinders. Print surface details such as drawers instead of modelling them.
export function furnish([atlas, brick, stone, boards], art) {
  const room = new Group();
  // The physics world uses the very same dimensions and rotations as the meshes.
  const solids = room.userData.solids = [];
  const { floor, wall, drawers, metal, laminate } = samples(atlas.image);
  const shadow = shade();
  const light = print(256, 88, (c, w, h) => {
    c.fillStyle = '#17191c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = white;
    c.fillRect(6, 9, w - 12, h - 18);
  });
  const batches = new Map();
  const transform = new Object3D();
  function put(geometry, position, rotation, color, map, lit = true, cast = true, physical = true) {
    const { width, height, depth, radiusTop, radiusBottom } = geometry.parameters;
    if (physical && (depth || radiusTop)) solids.push({ position, rotation, width, height, depth, radius: Math.max(radiusTop, radiusBottom) });
    transform.position.set(...position);
    transform.rotation.set(...(rotation || [0, 0, 0]));
    transform.updateMatrix();
    geometry.applyMatrix4(transform.matrix);
    const rgb = new Color(color);
    const data = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i);
    geometry.setAttribute('color', new Float32BufferAttribute(data, 3));
    const key = (map?.uuid || 'solid') + lit + cast;
    if (!batches.has(key)) {
      const Material = lit ? MeshLambertMaterial : MeshBasicMaterial;
      const material = new Material({ map: map || null, vertexColors: true,
        ...(lit && { flatShading: true }), ...(map === shadow && { transparent: true, depthWrite: false }) });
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
  // A single floor keeps the two-metre tiles aligned through the doorway.
  const floorWidth = halfRoom + shop.right;
  floor.repeat.set(floorWidth / 2, span / 2);
  panel(floor, (shop.right - halfRoom) / 2, 0, 0, floorWidth, span, flat);
  panel(wall, 0, height, 0, span, span, front);
  workshopWalls(put, height, brick, stone, boards);
  function trim(x, y, z, w, h, d, color, map) {
    put(new BoxGeometry(w, h, d), [x, y, z], null, color, map, true, false, false);
  }
  buildShop({ panel, box, trim, contact, diffuser, cylinder, wall, metal }, art);
  // Slim suspended light bank above the island, with four ceiling panels.
  diffuser(0, 3.08, 0, 5.96, 1.83);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      box(side * 2.75, 4.36, end * 0.625, 0.036, 2.48, 0.036, black);
      diffuser(side * 4.35, height - 0.06, end * 4.5, 4.95, 1.8);
    }
  }

  // One worktop and two pedestals leave the middle of the island open.
  box(0, island.top - 0.06, 0, island.width, 0.12, island.depth, white, laminate);
  for (const x of [-2.34, 2.34]) {
    box(x, 0.355, 0, 0.77, 0.71, 1.48, white, metal);
    panel(drawers, x, 0.36, 0.742, 0.74, 0.68);
    contact(x, 0, 0, 1.8, 2.4);
  }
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

  // Laptop for transferring saves and managing downloads.
  const laptop = island.laptop;
  box(laptop, 0.846, 0.184, 0.97, 0.03, 0.52, black);
  panel(print(160, 80, (c, w, h) => {
    c.fillStyle = '#414448'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#131416';
    for (let y = 0; y < 5; y++) for (let x = 0; x < 13; x++) c.fillRect(3 + x * 12, 3 + y * 10, 10, 8);
    c.fillRect(55, 56, 50, 22);
  }), laptop, 0.863, 0.184, 0.926, 0.49, flat);
  box(laptop, screen.y - 0.005, screen.z - 0.02, 0.97, 0.602, 0.034, black, null, [screen.tilt, 0, 0]);
  panel(print(8, 8, (c, w, h) => {
    c.fillStyle = '#242424';
    c.fillRect(0, 0, w, h);
  }), screen.x, screen.y, screen.z, screen.w, screen.h, [screen.tilt, 0, 0], false);
  contact(laptop, 0.83, 0.184, 1.14, 0.81);

  // The open paint box has a shallow insert and an upright lid.
  box(island.paint, 0.856, -0.43, 1.04, 0.052, 0.14, black);
  box(island.paint, 1.032, -0.548, 1.06, 0.356, 0.035, '#d9cdb6');
  box(island.paint, 0.86, -0.354, 1.06, 0.058, 0.014, '#d9cdb6');
  for (const s of [-1, 1]) box(island.paint + s * 0.524, 0.86, -0.436, 0.012, 0.058, 0.19, '#d9cdb6');

  // An open bin is just furniture. Its sides and bottom catch ordinary physics bodies.
  for (const container of [bin, storeBin]) {
    contact(container.x, 0, container.z, 1.9, 1.9);
    for (const part of binParts(container)) box(...part);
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
  box(px, 1.24, pz + 1.11, 0.36, 0.24, 0.19, black);
  cylinder(px, 1.24, pz + 0.95, 0.11, 0.2, '#16181b', front);
  panel(print(96, 60, (c, w, h) => {
    c.fillStyle = '#505e61'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ecebdc'; c.strokeRect(14, 10, 68, 40);
    c.strokeRect(40, 25, 16, 10);
    c.fillStyle = '#f44128'; c.fillRect(83, 5, 6, 6);
  }), px, 1.24, pz + 1.208, 0.25, 0.16, null, false);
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
