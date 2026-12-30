import { Box3, Matrix4, Vector3 } from 'three';
import { armchairs, cushionHeight, doorTent, island, loungeChairs, loungeMats, loveseat, sofa, sofaSections, workshopCamp } from './navigation.js';
import { clerk, clerkChair, gear, kitchen, mats, returns, tent, vending } from './shop/layout.js';

// These files are sheets of models exported in different units. Use the
// original node transforms before fitting each piece to its in-game footprint.
export function fixtures(sources, put, solids, contact) {
  const [tables, machines, supplies, shelter, chair] = sources;
  for (const source of sources) source.scene.updateMatrixWorld(true);
  const maps = new Map();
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
      put(shape, [x,y,z], null, '#ffffff', map, !glow, !glow, false);
    }
  }
  function solid(x, y, z, width, height, depth) {
    solids.push({ position: [x,y,z], width, height, depth });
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
  for (const side of [-1,1]) table(12, { x: side*island.width/4, z: 0, w: island.width/2, d: island.depth, top: island.top }, true);
  table(13, kitchen);
  table(14, returns);
  place(machines, ['Material_001-material'], vending.x, 0, vending.z, Math.PI/2, vending.w, 2.28, vending.d, true);
  solid(vending.x, 1.14, vending.z, vending.w, 2.28, vending.d);

  for (const seat of [...armchairs, ...loungeChairs, loveseat, clerkChair]) {
    const { x, z, w, d, h, yaw } = seat;
    const highBack = seat === clerkChair;
    const wide = seat === loveseat, deep = loungeChairs.includes(seat);
    const names = highBack ? ['Armchair_01_Fabric_08_0', 'Armchair_01_Wood_07_0']
      : wide ? ['Armchair_08_Fabric_11_0', 'Armchair_08_Wood_10_0']
      : deep ? ['Armchair_07_Fabric_09_0', 'Armchair_07_Wood_10_0']
      : ['Armchair_02_Fabric_06_0', 'Armchair_02_Wood_07_0'];
    contact(x, 0, z, w + 0.65, d + 0.6);
    place(chair, names, x, 0, z, yaw + Math.PI, w, h, d);
    // Keep the cushion usable for loose props. Match the narrower back and raised armrests.
    function part(across, forward, bottom, top, width, depth) {
      const s = Math.sin(yaw), c = Math.cos(yaw);
      solid(x + across*c + forward*s, (bottom + top)/2, z - across*s + forward*c,
        yaw ? depth : width, top - bottom, yaw ? width : depth);
    }
    const width = yaw ? d : w, depth = yaw ? w : d;
    part(0, 0, highBack || wide ? 0.12 : 0.19, cushionHeight, width - 0.06, depth - 0.03);
    part(0, 0.145 - depth/2, cushionHeight, h, highBack || wide || deep ? width - 0.06 : 0.62, 0.15);
    for (const side of [-1, 1]) {
      part(side * (width/2 - 0.085), -0.02, 0.39, highBack || wide ? 0.59 : deep ? 0.62 : 0.67, 0.15, depth - 0.08);
      for (const end of [-1, 1]) part(side * (width/2 - 0.18), end * 0.24, 0, 0.23, 0.06, 0.06);
    }
  }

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
  pitch(tent, 0);
  pitch(doorTent, 0);
  pitch(workshopCamp.tent, -Math.PI/2);
  for (const { x, z, yaw = 0, w = 0.86, d = 2.05 } of [...mats, ...workshopCamp.mats, ...loungeMats, clerk]) {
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
  unpack(['Backpack_Backpack_0'], pack, Math.PI - 0.35);
  unpack(['Farol_farol_0', 'Handle_farol_0'], lantern, Math.PI + 0.3, true);
  place(supplies, ['Water_Water_0'], pack.x, 0, pack.z-0.41, 0, 0.1, 0.31, 0.1);
  solid(pack.x, 0.155, pack.z-0.41, 0.1, 0.31, 0.1);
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
