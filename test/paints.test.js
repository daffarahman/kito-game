import assert from 'node:assert/strict';
import test from 'node:test';
import { Ray, Vector3 } from 'three';
import { openPaintKit, paintInventory, paintKits } from '../src/paintKits.js';
import { bottles, paintAt } from '../src/room/furniture.js';
import { collection, seats, shelfPlacement } from '../src/room/navigation.js';
import { at, objectsInRoom } from '../src/room/sandbox.js';
import { createPhysics, physicsReady } from '../src/room/physics.js';
import { paintBoxPosition, paintRack } from '../src/room/shop/layout.js';
import { stock } from '../src/room/shop/stock.js';
import { validCoating } from '../src/workbench/finishes.js';

test('paint kits are purchased once and an unknown or unaffordable kit cannot be opened', () => {
  let inventory = paintInventory(['bogus'], 'wash');
  assert.deepEqual(inventory.owned, ['basic']);
  assert.equal(inventory.active, 'basic');
  assert.equal(openPaintKit(inventory, 'bogus'), inventory);
  assert.equal(openPaintKit({ ...inventory, credits: 0 }, 'wash').active, 'basic');
  for (const kit of paintKits) {
    const previous = inventory;
    inventory = openPaintKit(inventory, kit.id);
    assert.equal(inventory.active, kit.id);
    assert.equal(inventory.credits, previous.credits - kit.price);
    assert.deepEqual(openPaintKit(inventory, kit.id), inventory);
  }
});

test('all 12 paint boxes can be picked up independently and leave no target on an empty shelf', async t => {
  await physicsReady;
  const sim = createPhysics(paintRack.levels.map(y => ({ width: paintRack.w, height: 0.082,
    depth: paintRack.d, position: [paintRack.x, y - 0.041, paintRack.z] })));
  t.after(() => sim.dispose());
  const models = Array(8).fill({ name: 'Kit', coverAspect: 1.6 });
  const packs = stock(models, {}).filter(o => o.type === 'paintPack');
  assert.equal(packs.length, 12);
  sim.sync(packs);
  for (let i = 0; i < 40; i++) sim.step(1 / 30);
  for (const [i, kit] of paintKits.entries()) {
    const [x, y, z] = paintBoxPosition(i);
    const eye = new Vector3(x + 1.4, 1.58, z);
    const ray = new Ray(eye, new Vector3(x, y, z).sub(eye).normalize());
    const pack = sim.cast(ray).object;
    assert.equal(pack.kit, kit);
    assert.equal(sim.cast(ray, 0.1), null);
    sim.sync(packs, [pack.key]);
    assert.ok(!sim.cast(ray)?.object);
    sim.sync(packs);
  }
  const pos = at(1, 0.84, 0);
  const key = packs[0].key;
  assert.equal(stock(models, { [key]: pos }).find(o => o.key === key).pos, pos);
});

test('every jar matches its paint and finish', () => {
  const paints = new Set();
  assert.equal(paintKits.length, 12);
  for (const kit of paintKits) {
    assert.equal(kit.jars.length, 8);
    for (const [j, jar] of kit.jars.entries()) {
      const origin = new Vector3().copy(seats.paint);
      const sight = new Ray(origin, new Vector3(...bottles[j].pos).sub(origin).normalize());
      assert.equal(paintAt(sight, kit), jar.color);
      assert.ok(jar.name && validCoating(jar));
      assert.ok(jar.opacity > 0 && jar.opacity <= 1);
      paints.add(jar.color);
    }
  }
  assert.equal(paints.size, 96);
});

test('changing kits packs the insert, preserves loose jars and keeps each brush load independent', () => {
  const oldJar = at(2, 0.84, 0);
  const layout = { 'paint:0': oldJar, 'brush:0': at(-1, 1, 0), 'brush:1': at(1, 1, 0) };
  const loads = { 'brush:0': paintKits[0].jars[0], 'brush:1': paintKits[2].jars[3] };
  const props = objectsInRoom([], [], [], layout, null, bottles, paintKits[2], loads);
  assert.equal(props.filter(o => o.type === 'paint').length, 9);
  assert.equal(props.find(o => o.key === 'paint:0').pos, oldJar);
  assert.ok(props.filter(o => o.type === 'brushes').every(o => !o.tool));
  for (const key of Object.keys(loads)) assert.equal(props.find(o => o.key === key).load, loads[key]);
});

test('a shelf placement follows aim and rotation without returning to a numbered slot', () => {
  for (const dx of [-0.93, -0.55, 0.51, 0.9]) {
    const x = collection.display + dx;
    const pose = shelfPlacement({ x, y: 1.95, z: collection.z }, 0.23, [0.44, 0.1, 0.25]);
    assert.equal(pose.x, x);
    assert.equal(pose.y, 1.708);
    assert.equal(pose.yaw, 0.23);
  }
  assert.equal(shelfPlacement({ x: 0, y: 0.83, z: 0 }, 0, [0.66, 0.2, 0.4]), null);
});
