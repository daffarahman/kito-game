import test from 'node:test';
import assert from 'node:assert/strict';
import { binParts } from '../src/room/furniture.js';
import { bin, spawn } from '../src/room/navigation.js';
import { createPhysics, physicsReady } from '../src/room/physics.js';
import { storeBin } from '../src/room/shop/layout.js';
import { snackKey, snackSize, stock } from '../src/room/shop/stock.js';
import { createTour, interests } from '../src/room/visitors/tour.js';
import { clear } from '../src/room/visitors/routes.js';
import { handleBreak } from '../src/room/visitors/snacks.js';

await physicsReady;
const solids = container => binParts(container).map(([x, y, z, width, height, depth]) =>
  ({ position: [x, y, z], width, height, depth }));

test('both bins have open tops and catch items without deleting them', t => {
  for (const container of [bin, storeBin]) {
    const physics = createPhysics(solids(container));
    t.after(() => physics.dispose());
    const { x, z } = container;
    assert.ok(!clear(container));
    const cup = { type: 'snack', key: 'cup', pos: { x, y: 1.42, z, yaw: 0 }, size: snackSize(0) };
    physics.sync([cup]);
    for (let i = 0; i < 100; i++) physics.step(1 / 30);
    assert.ok(Math.abs(physics.pose(cup).y - 0.12) < 0.01);
    assert.ok(physics.changes().cup);
  }
});

test('shoppers visit the dispensers, lift their own food and drinks and walk to the trash', () => {
  const eaten = new Set(), carried = new Set(), tossed = new Set(), ordered = new Set();
  const tour = createTour(() => 0.42, { tossSnack: product => tossed.add(product) });
  const room = interests([{ shop: true, pos: { x: 12, y: 1, z: 5 } }]);
  for (let i = 0; i < 2700; i++) {
    tour.step(1 / 30, spawn, room);
    for (const p of tour.people) {
      if (p.stop?.order !== undefined && p.handleAt) ordered.add(p.stop.order);
      if (!p.snack) continue;
      assert.ok(!p.parcel);
      if (p.snack.lift > 0.96) eaten.add(p.snack.product);
      if (p.snack.finished && p.speed > 0.4) carried.add(p.snack.product);
    }
  }
  for (const set of [ordered, eaten, carried, tossed]) {
    assert.ok(set.has(0), 'noodles');
    assert.ok(set.has(1), 'coffee');
    assert.ok(set.has(2) || set.has(3), 'a canned drink');
  }
});

test('a thrown cup or can clears the rim and stays available as a loose empty container', t => {
  for (const product of [0, 1, 2, 3]) {
    const physics = createPhysics(solids(storeBin));
    t.after(() => physics.dispose());
    const p = { x: storeBin.x, z: storeBin.z - 1.4, yaw: 0, height: 1.7,
      stop: { discard: true }, product, snack: { product, finished: true, lift: 0, toss: 1 } };
    const layout = {};
    handleBreak(p, 0, { tossSnack(product, pos, velocity) {
      const key = snackKey(product, layout, true);
      layout[key] = pos;
      physics.launch(key, velocity);
    } });
    const item = stock(Array(8).fill({ name: 'Kit', coverAspect: 1.6 }), layout).find(o => o.empty);
    assert.equal(item.product, product);
    physics.sync([item]);
    for (let i = 0; i < 120; i++) physics.step(1 / 30);
    const pos = physics.pose(item);
    assert.ok(Math.abs(pos.x - storeBin.x) < 0.54 && Math.abs(pos.z - storeBin.z) < 0.54 && pos.y < 0.4);
    assert.equal(p.snack, null);
  }
});
