import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { Box3 } from 'three';
import { loadModel } from '../scripts/models/load.mjs';
import { fixtures } from '../src/room/fixtures.js';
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
  fixtures(sources, (geometry, position, rotation, color, map) => {
    geometry.computeBoundingBox();
    assert.ok(!geometry.boundingBox.isEmpty());
    assert.ok(geometry.boundingBox.max.toArray().every(Number.isFinite));
    textures.add(map.image);
  }, [], () => {});
  const used = sources.flatMap(({ nodes }) => Object.values(nodes).filter(n => n.isMesh));
  assert.equal(used.length, 22);
  assert.ok(used.every(mesh => textures.has(mesh.material.map.image)));
  const { scene } = await load('room/carton');
  assert.ok(scene.getObjectByProperty('isMesh', true).geometry.attributes.uv);
});

test('the laptop retains both hinge groups and the full wallpaper crop', async () => {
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
