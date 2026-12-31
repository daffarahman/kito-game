import test from 'node:test';
import assert from 'node:assert/strict';
import { binParts } from '../src/room/furniture.js';
import { bin, spawn } from '../src/room/navigation.js';
import { createPhysics, physicsReady } from '../src/room/physics.js';
import { at, emptyTrash, readLayout, recoverKit } from '../src/room/sandbox.js';
import { door, machines, storeBin } from '../src/room/shop/layout.js';
import { snackKey, snackSize, stock } from '../src/room/shop/stock.js';
import { createTour, interests } from '../src/room/visitors/tour.js';
import { clear } from '../src/room/visitors/routes.js';
import { handleBreak } from '../src/room/visitors/snacks.js';

await physicsReady;
const solids = binParts;

test('both bins have open tops and catch items without deleting them', t => {
  for (const container of [bin, storeBin]) {
    const physics = createPhysics(solids(container));
    t.after(() => physics.dispose());
    const { x, z } = container;
    assert.ok(!clear(container));
    const cup = { type: 'snack', key: 'cup', pos: { x, y: 1.42, z, yaw: 0 }, size: snackSize(0) };
    physics.sync([cup]);
    for (let i = 0; i < 100; i++) physics.step(1 / 30);
    assert.ok(Math.abs(physics.pose(cup).y - container.base) < 0.01);
    assert.ok(physics.changes().cup);
    const contents = physics.trashContents();
    assert.deepEqual(contents.workshop, container === bin ? [cup] : []);
    assert.deepEqual(contents.store, container === storeBin ? [cup] : []);
  }
});

test('trash uses current positions in both bins and skips hands, visitors and nearby objects', t => {
  const physics = createPhysics([...solids(bin), ...solids(storeBin)]);
  t.after(() => physics.dispose());
  const cup = (key, b, x = 0, y = 0.2) => ({ key, shop: true, type: 'snack', size: snackSize(2),
    pos: at(b.x + x, y, b.z) });
  const a = cup('shop:empty:2:1', bin);
  const b = cup('shop:snack:2:2', storeBin);
  const outside = cup('floor', bin, 0.7), over = cup('air', storeBin, 0, 1.15);
  const visitor = cup('visitor', storeBin, 0.25);
  const held = cup('hand', bin, -0.3);
  const tipped = cup('tipped', bin, 0.25, bin.height + 0.04);
  tipped.pos.q = [1, 0, 0, 0]; // Bottom above the rim but centre inside.
  const all = [a, b, outside, over, held, visitor, tipped];
  physics.sync(all, [held.key]);
  assert.ok(physics.lift(visitor));
  assert.deepEqual(physics.trashContents(), { workshop: [a, tipped], store: [b] });
  physics.reset(a.key, at(0, 0.2, 0));
  physics.reset(outside.key, at(bin.x, 0.2, bin.z));
  assert.deepEqual(physics.trashContents(), { workshop: [outside, tipped], store: [b] });
});

test('emptying bins frees disposable keys and keeps deleted props off the map after a reload', t => {
  const pos = at(bin.x, 0.13, bin.z);
  const layout = { 'shop:empty:1:1': pos, 'shop:snack:2:1': pos, 'shop:bar:4': pos,
    'kit:box': pos, 'kit:part:a': pos, 'kit:manual': pos, cutter: at(0, 0.85, 0) };
  const removed = Object.keys(layout).filter(k => k !== 'cutter').map(key => ({ key }));
  const next = emptyTrash(layout, removed);
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => JSON.stringify(next) } });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  });
  const saved = readLayout();
  assert.deepEqual(saved, { 'kit:box': null, 'kit:part:a': null, 'kit:manual': null, cutter: layout.cutter });
  assert.equal(snackKey(1, saved, true), 'shop:empty:1:1');
  assert.equal(snackKey(2, saved), 'shop:snack:2:1');
  const kit = { id: 'kit', kit: { fitted: [], cut: ['a'] } };
  assert.deepEqual(Object.keys(recoverKit(saved, kit)), ['kit:box', 'kit:part:a', 'kit:manual']);
  assert.deepEqual(kit.kit.cut, ['a']);
});

test('shoppers visit the dispensers, lift their own food and drinks and walk to the trash', () => {
  const eaten = new Set(), carried = new Set(), tossed = new Set(), ordered = new Set();
  const broughtInside = new Set(), seated = new Set();
  const tour = createTour(() => 0.42, { tossSnack: product => tossed.add(product) });
  const room = interests([{ shop: true, pos: { x: 12, y: 1, z: 5 } }]);
  // Allow for different routes around the two independent desks.
  for (let i = 0; i < 105 * 30; i++) {
    tour.step(1 / 30, spawn, room);
    for (const p of tour.people) {
      if (p.stop?.order !== undefined && p.handleAt) ordered.add(p.stop.order);
      if (!p.snack) continue;
      assert.ok(!p.parcel);
      if (p.x < door.x && p.snack.started == null && p.speed > 0.4) broughtInside.add(p.snack.product);
      if (p.snack.lift > 0.96) {
        eaten.add(p.snack.product);
        if (p.sit === 1) seated.add(p.snack.product);
      }
      if (p.snack.finished && p.speed > 0.4) carried.add(p.snack.product);
    }
  }
  for (const set of [ordered, broughtInside, seated, eaten, carried, tossed]) {
    assert.ok(set.has(0), 'noodles');
    assert.ok(set.has(1), 'coffee');
    assert.ok(set.has(2) || set.has(3), 'a canned drink');
  }
});

test('a thrown cup or can clears the rim and stays available as a loose empty container', t => {
  for (const { product } of machines) {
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
