import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { Box3, Euler, Matrix4, Vector3 } from 'three';
import { loadModel } from '../scripts/models/load.mjs';
import { fixtures } from '../src/room/fixtures.js';
import { decor } from '../src/room/decor.js';
import { pieceBoxes } from '../src/room/placement.js';
import { createCat } from '../src/room/visitors/cat.js';
import { createCatRig } from '../src/room/visitors/catRig.js';
import { createRig } from '../src/room/visitors/rig.js';
import { createTour } from '../src/room/visitors/tour.js';

// Three fetches embedded textures through blob URLs. Decode those in Node
// so a broken texture fails the test before the room reaches a browser.
globalThis.self = globalThis;
globalThis.createImageBitmap = async blob => {
  const image = sharp(await blob.arrayBuffer());
  const { info } = await image.raw().toBuffer({ resolveWithObject: true });
  return info;
};

async function load(file) {
  const { scene, parser } = await loadModel(file + '.glb');
  assert.ok(parser.json.extensionsRequired.includes('EXT_meshopt_compression'));
  assert.equal(parser.json.animations, undefined);
  const nodes = {};
  scene.traverse(node => {
    nodes[node.name] = node;
    if (node.isMesh) assert.ok(node.material.map?.image.width > 0, file);
  });
  return { scene, nodes };
}

test('the optimized room still has each named piece and its base texture', async () => {
  const sources = await Promise.all(['tables', 'vending', 'camping', 'tent', 'seating'].map(name => load('room/' + name)));
  const textures = new Set();
  const collect = (geometry, position, rotation, color, map) => {
    geometry.computeBoundingBox();
    assert.ok(!geometry.boundingBox.isEmpty());
    assert.ok(geometry.boundingBox.max.toArray().every(Number.isFinite));
    textures.add(map.image);
  };
  fixtures(sources, collect, [], () => {});
  for (const couch of ['club', 'studio']) {
    fixtures(sources, collect, [], () => {}, { bench: 'stool', east1: 'leather', couch });
  }
  const used = sources.flatMap(({ nodes }) => Object.values(nodes).filter(n => n.isMesh));
  assert.equal(used.length, 28);
  assert.ok(used.every(mesh => textures.has(mesh.material.map.image)));
  const { scene } = await load('room/carton');
  assert.ok(scene.getObjectByProperty('isMesh', true).geometry.attributes.uv);
});

test('the decor export contains only the seven tables and six plants, with shared finishes and masked leaves', async () => {
  const sources = await Promise.all(['tables', 'vending', 'camping', 'tent', 'seating', 'decor'].map(name => load('room/' + name)));
  const { scene } = sources.at(-1);
  assert.deepEqual(scene.children.map(n => n.name).sort(), decor.map(f => f.mesh).sort());
  assert.equal(scene.children.filter(n => n.name.startsWith('Table_')).length, 7);
  assert.equal(scene.children.filter(n => n.name.startsWith('Plants')).length, 6);
  const maps = new Set(), leaves = new Set(), solids = [], room = {};
  for (const [i, f] of decor.entries()) {
    room[f.slots[0]] = { id: f.id, x: i, z: -3, turn: 1, ...(f.id === 'fern' && { surface: 'oak1' }) };
  }
  let slot;
  fixtures(sources, (shape, xyz, rotation, color, map) => {
    if (!slot) return;
    maps.add(map);
    if (map.userData.cutout) leaves.add(slot);
    assert.equal(xyz[1], slot === 'fern1' ? 0.83 : 0);
    assert.equal(rotation[1], Math.PI / 2);
  }, solids, () => {}, room, key => { slot = key; });
  assert.equal(maps.size, 2);
  assert.equal(leaves.size, 6);
  for (const f of decor) {
    const parts = solids.filter(part => part.furniture === f.slots[0]);
    assert.ok(parts.length);
    const top = Math.max(...parts.map(s => s.position[1] + s.height/2));
    const base = f.id === 'fern' ? 0.83 : 0;
    assert.ok(Math.abs(top - base - (f.size.h ?? 0.83)) < 1e-6);
  }
});

test('large furniture meshes and their collision surfaces rotate together around the preview centre', async () => {
  const sources = await Promise.all(['tables', 'vending', 'camping', 'tent', 'seating'].map(name => load('room/' + name)));
  const room = {
    corner: { id: 'sofa', x: -4, z: 3, turn: 1 },
    tent: { id: 'tent', x: 5, z: -4, turn: 2 },
    couch: { id: 'club', x: -3, z: -4, turn: 3 },
    table: { id: 'table', x: 4, z: 3, turn: 1 },
  };
  const bounds = {}, solids = [];
  let slot;
  fixtures(sources, (geometry, position, rotation) => {
    if (!slot) return;
    geometry.computeBoundingBox();
    const matrix = new Matrix4().makeRotationFromEuler(new Euler(...rotation)).setPosition(...position);
    (bounds[slot] ??= new Box3()).union(geometry.boundingBox.applyMatrix4(matrix));
  }, solids, () => {}, room, key => { slot = key; });
  for (const [key, entry] of Object.entries(room)) {
    const footprint = new Box3();
    for (const { x, z, w, d } of pieceBoxes(key, entry)) {
      footprint.expandByPoint(new Vector3(x - w/2, 0, z - d/2));
      footprint.expandByPoint(new Vector3(x + w/2, 3, z + d/2));
    }
    const colliders = solids.filter(s => s.furniture === key);
    assert.ok(colliders.length > 0, key);
    for (const axis of ['x', 'z']) for (const edge of ['min', 'max']) {
      assert.ok(Math.abs(bounds[key][edge][axis] - footprint[edge][axis]) < 0.001, key);
    }
    assert.ok(colliders.every(s => footprint.containsPoint(new Vector3(...s.position))), key);
  }
});

test('the laptop retains both hinge groups and its full display texture', async () => {
  const { nodes } = await load('room/laptop');
  const parts = Object.values(nodes);
  assert.equal(parts.filter(n => n.name.includes('_display') && !n.isMesh).length, 2);
  const wallpaper = parts.find(n => n.material?.emissiveMap).material.emissiveMap.image;
  assert.equal(wallpaper.width, 1024);
  assert.equal(wallpaper.height, 1024);
});

test('the cat and all four visitors can be posed without embedded animation clips', async () => {
  const { people } = createTour();
  for (const [i, name] of ['female', 'female-alt', 'male', 'male-alt', 'cat'].entries()) {
    const { scene } = await load('characters/' + name);
    const subject = name === 'cat' ? createCat() : people[i];
    const rig = name === 'cat' ? createCatRig(scene, subject) : createRig(scene, subject);
    rig.animate(1, true, true);
    rig.scene.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(rig.scene, true);
    const height = bounds.max.y - bounds.min.y;
    assert.ok(Math.abs(height - subject.height) < 0.03, name + ' ' + height);
    rig.dispose();
  }
});
