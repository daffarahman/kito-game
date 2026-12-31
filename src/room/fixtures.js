import { Box3, Color, Matrix4, Vector3 } from 'three';
import { fullRoom, product } from '../economy.js';
import { decor } from './decor.js';
import { arrayAt, positionAt, itemSlots, pieceId, slotFor, yawAt, benchChair, installed, armchairs, cushionHeight, doorTent, deskSlots, origins, loungeChairs, loungeMats, loveseat, sofa, sofaSections, workshopCamp } from './navigation.js';
import { clerk, clerkChair, gear, kitchen, mats, returns, tent, vending } from './shop/layout.js';

// These files are sheets of models exported in different units. Use the
// original node transforms before fitting each piece to its in-game footprint.
export function fixtures(sources, put, solids, shadow, room = fullRoom, select = () => {}) {
  const [tables, machines, supplies, shelter, chair, accents] = sources;
  for (const source of sources) source.scene.updateMatrixWorld(true);
  const maps = new Map();
  let slot;
  function piece(key) { slot = key; select(key); }
  function contact(x, y, z, w, d) {
    const box = positionAt(slot, room[slot], { x, y, z, w, d });
    shadow(box.x, box.y, box.z, box.w, box.d);
  }
  function place(source, names, x, y, z, yaw, width, height, depth, glow = false) {
    const bounds = new Box3(), turn = new Matrix4().makeRotationY(yaw);
    const pieces = names.map(name => {
      const node = source.nodes[name];
      const shape = node.geometry.clone().applyMatrix4(node.matrixWorld).applyMatrix4(turn);
      shape.computeBoundingBox();
      bounds.union(shape.boundingBox);
      const original = node.material.map;
      if (!maps.has(original)) {
        const map = original.clone();
        if (node.material.alphaTest) map.userData.cutout = node.material.alphaTest;
        maps.set(original, map);
      }
      return { shape, map: maps.get(original) };
    });
    const size = bounds.getSize(new Vector3()), center = bounds.getCenter(new Vector3());
    const scale = (height || size.y) / size.y;
    for (const { shape, map } of pieces) {
      shape.translate(-center.x, -bounds.min.y, -center.z);
      shape.scale(width ? width/size.x : scale, scale, depth ? depth/size.z : scale);
      // The upright leaf cards get little direct light under the pendants.
      const color = source === accents && map.userData.cutout ? new Color(1.85, 2, 1.85) : '#ffffff';
      put(shape, arrayAt(slot, room[slot], [x,y,z]), [0, yawAt(room[slot]), 0], color, map, !glow, !glow, false);
    }
  }
  function solid(x, y, z, width, height, depth) {
    const box = positionAt(slot, room[slot], { x, z, w: width, d: depth });
    solids.push({ furniture: slot, position: [box.x,y,box.z], width: box.w, height, depth: box.d });
  }
  function roundSolid(y, radius, height) {
    solids.push({ furniture: slot, position: arrayAt(slot, room[slot], [0, y, 0]), radius, height });
  }
  function table(material, {x, z, w, d, top}, legs = false) {
    place(tables, ['Material_0' + material + '-material'], x, 0, z, Math.PI/2, w, top, d);
    solid(x, top-0.035, z, w, 0.07, d);
    for (const side of [-1,1]) {
      const edge = x + side * (w/2 - 0.105);
      if (legs) for (const end of [-1,1]) solid(edge, top/2, z+end*(d/2-0.1), 0.095, top, 0.095);
      else solid(edge, top/2, z, 0.066, top, d-0.06);
    }
  }
  for (const key of deskSlots) if (room[key]) {
    piece(key);
    const top = origins[key];
    table(12, top, true);
    contact(top.x, 0, top.z, top.w + 1.12, top.d + 1.23);
  }
  for (const { id, slots, mesh } of decor) for (const key of slots) {
    if (!room[key]) continue;
    piece(key);
    const { w, d, h, top, pot } = origins[key];
    const names = [];
    accents.nodes[mesh].traverse(node => { if (node.isMesh) names.push(node.name); });
    place(accents, names, 0, 0, 0, Math.PI, w, h ?? top, d);
    if (pot) {
      contact(0, 0, 0, pot*1.65, pot*1.65);
      const rim = h * 0.43;
      roundSolid(rim/2, pot/2, rim);
      roundSolid((rim+h)/2, w*0.3, h-rim);
      continue;
    }
    contact(0, 0, 0, w + 0.55, d + 0.55);
    if (id === 'round') {
      roundSolid(top-0.02, w/2, 0.04);
      roundSolid(top/2, 0.045, top);
      for (const side of [-1, 1]) {
        solid(0.2*side, 0.06, 0, 0.4, 0.12, 0.055);
        solid(0, 0.06, 0.2*side, 0.055, 0.12, 0.4);
      }
      continue;
    }
    solid(0, top-0.028, 0, w, 0.056, d);
    for (const side of [-1,1]) for (const end of [-1,1]) {
      solid(side*(w/2-0.07), top/2, end*(d/2-0.065), 0.072, top, 0.072);
    }
    if (id === 'cherry' || id === 'cherrySide') solid(0, 0.211, 0, w, 0.056, d);
    if (id === 'iron' || id === 'drawer') solid(0, 0.125, 0, w-0.03, 0.04, d-0.03);
    if (id === 'drawer') solid(0, 0.69, 0, w-0.03, 0.19, d-0.03);
  }
  piece(undefined);
  table(13, kitchen);
  for (const key of itemSlots.table) if (room[key]) {
    piece(key);
    table(14, returns);
    contact(returns.x, 0, returns.z, returns.w + 0.6, returns.d + 0.86);
    piece(undefined);
  }
  place(machines, ['Material_001-material'], vending.x, 0, vending.z, Math.PI/2, vending.w, 2.28, vending.d, true);
  solid(vending.x, 1.14, vending.z, vending.w, 2.28, vending.d);

  const seats = [benchChair, ...armchairs, ...loungeChairs, clerkChair].map(seat => [slotFor(seat), seat]);
  for (const key of itemSlots.couch) seats.push([key, loveseat]);
  for (const [key, seat] of seats) {
    piece(key);
    const id = seat === clerkChair ? 'high' : pieceId(room[key]);
    if (!id) continue;
    const { x, z, w, d, yaw } = seat;
    const highBack = id === 'high';
    const h = highBack ? 1.08 : seat.h;
    const wide = seat === loveseat, deep = loungeChairs.includes(seat);
    const names = Object.keys(chair.nodes).filter(name => name.startsWith('Armchair_' + product(id).mesh + '_') && chair.nodes[name].isMesh);
    const sideways = Math.abs(Math.sin(yaw)) > 0.5;
    contact(x, 0, z, w + 0.65, d + 0.6);
    place(chair, names, x, 0, z, yaw + Math.PI, w, h, d);
    // Keep the cushion usable for loose props. Match the narrower back and raised armrests.
    function part(across, forward, bottom, top, width, depth) {
      const s = Math.sin(yaw), c = Math.cos(yaw);
      solid(x + across*c + forward*s, (bottom + top)/2, z - across*s + forward*c,
        sideways ? depth : width, top - bottom, sideways ? width : depth);
    }
    const width = sideways ? d : w, depth = sideways ? w : d;
    part(0, 0, highBack || wide ? 0.12 : 0.19, cushionHeight, width - 0.06, depth - 0.03);
    part(0, 0.145 - depth/2, cushionHeight, h, highBack || wide || deep ? width - 0.06 : 0.62, 0.15);
    for (const side of [-1, 1]) {
      part(side * (width/2 - 0.085), -0.02, 0.39, highBack || wide ? 0.59 : deep ? 0.62 : 0.67, 0.15, depth - 0.08);
      for (const end of [-1, 1]) part(side * (width/2 - 0.18), end * 0.24, 0, 0.23, 0.06, 0.06);
    }
  }

  for (const key of itemSlots.corner) if (room[key]) {
    piece(key);
    sectional();
  }
  function sectional() {
    place(chair, ['Armchair_17_Fabric_10_0', 'Armchair_17_Wood_10_0'],
      sofa.x, 0, sofa.z, 0, sofa.w, sofa.h, sofa.d);
    for (const { x, z, w, d } of sofaSections) {
      contact(x, 0, z, w + 0.72, d + 0.72);
      solid(x, (cushionHeight + 0.1) / 2, z, w, cushionHeight - 0.1, d);
    }
    const back = sofa.h - cushionHeight, mid = cushionHeight + back / 2;
    solid(sofa.x - 1.46, mid, sofa.z, 0.43, back, sofa.d);
    solid(sofa.x, mid, sofa.z + 1.51, sofa.w, back, 0.43);
    solid(sofa.x - 1.05, 0.57, sofa.z - 1.6, 1.35, 0.24, 0.29);
    solid(sofa.x + 1.58, 0.57, sofa.z + 1.075, 0.29, 0.24, 1.35);
  }

  const bed = ['sleeping_bag_sleeping_bag_0'];
  function pitch({ x, z, w, d }, turn) {
    contact(x, 0, z, w+0.62, d+0.6);
    place(shelter, ['Shelter_tent'], x, 0, z, turn-Math.PI*0.91, w, 1.35, d);
    // Leave the entrance and interior clear so a seated player can hold
    // things and aim through the opening without hitting a solid tent.
    const wall = (across, along, width, depth) => {
      if (turn) solid(x + across, 0.55, z + along, width, 1.1, depth);
      else solid(x + along, 0.55, z + across, depth, 1.1, width);
    };
    for (const side of [-1, 1]) wall(side * 0.81, 0, 0.24, 2.02);
    wall(0, 0.94, 1.4, 0.14);
    solid(x, 1.05, z, w - 0.05, 0.1, d - 0.04);
    solid(x, 0.07, z, turn ? 0.72 : 1.4, 0.14, turn ? 1.4 : 0.72);
    place(supplies, bed, x+0.06*Math.cos(turn), 0.044, z-0.06*Math.sin(turn), turn-Math.PI*0.41,
      turn ? 0.72 : 1.4, 0.103, turn ? 1.4 : 0.72);
  }
  piece(undefined);
  pitch(tent, 0);
  piece('door');
  if (room.door) pitch(doorTent, 0);
  piece('tent');
  if (room.tent) pitch(workshopCamp.tent, -Math.PI/2);
  for (const mat of [...mats, ...workshopCamp.mats, ...loungeMats, clerk].filter(m => installed(room, m))) {
    piece(slotFor(mat));
    const { x, z, yaw = 0, w = 0.86, d = 2.05 } = mat;
    contact(x, 0, z, w + 0.27, d + 0.27);
    place(supplies, bed, x, 0.005, z, yaw, w, 0.046, d);
    solid(x, 0.025, z, w, 0.05, d);
  }

  // Unpacked gear on the workshop floor beside the two sleeping bags.
  const { lantern, pack } = workshopCamp;
  function unpack(names, { x, z, w, h, d }, yaw, glow = false) {
    contact(x, 0, z, 1.9*w, 1.9*d);
    place(supplies, names, x, 0, z, yaw, w, h, d, glow);
    solid(x, h/2, z, w, h, d);
  }
  if (room.tent) {
    piece('tent');
    unpack(['Backpack_Backpack_0'], pack, Math.PI - 0.35);
    unpack(['Farol_farol_0', 'Handle_farol_0'], lantern, Math.PI + 0.3, true);
    place(supplies, ['Water_Water_0'], pack.x, 0, pack.z-0.41, 0, 0.1, 0.31, 0.1);
    solid(pack.x, 0.155, pack.z-0.41, 0.1, 0.31, 0.1);
  }
  piece(undefined);
  const x = gear.x - 0.224, z = gear.z;
  const stock = [
    [['Backpack001_Backpack_0'], 0.61, 0.61, 0.34],
    [['sleeping_bag_01_sleeping_bag_01_0'], 0.77, 0.32, 0.34],
    [['Farol_farol_0', 'Handle_farol_0'], 0.28, 0.58, 0.28],
  ];
  for (const [row, [names, w, h, d]] of stock.entries()) for (let i=0; i<3; i++) {
    const zz = z + (i - 1) * 0.838, base = 0.215 + row*0.71;
    place(supplies, names, x, base, zz, -Math.PI/2, d, h, w);
    solid(x, base+h/2, zz, d, h, w);
    if (row === 2) place(supplies, ['Water_Water_0'], x, base, zz+0.29, 0, 0.14, 0.44, 0.15);
  }
}
