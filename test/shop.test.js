import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { findTarget, spawn, targets, walk } from '../src/room/navigation.js';
import { createPhysics, physicsReady } from '../src/room/physics.js';
import { at, layoutKey, readLayout } from '../src/room/sandbox.js';
import { clerk, door, featureRack, machines, rack, returns, shop, specialtyRacks } from '../src/room/shop/layout.js';
import { dispense, stock } from '../src/room/shop/stock.js';
import { clear, route, visible } from '../src/room/visitors/routes.js';
import { createTour, interests } from '../src/room/visitors/tour.js';

await physicsReady;
const models = Array.from({ length: 8 }, (_, i) => ({ name: 'Kit ' + i, coverAspect: 1.6, category: i >= 6 ? 'car' : 'aircraft' }));
const dt = 1 / 30;
const shelf = (f, y) => ({ width: f.w, depth: f.d, height: 0.08, position: [f.x, y - 0.04, f.z] });

test('strafe from spawn enters the store, walls, counter and fixtures still stop walking', () => {
  const p = { ...spawn };
  for (let i = 0; i < 100; i++) walk(p, 1, 0, 0.1);
  assert.ok(p.x > 10 && p.z < door.z + door.half);
  for (let i = 0; i < 120; i++) walk(p, 1, 0, 0.1);
  assert.ok(p.x < 17 && p.x > 16.5);
  const path = route(spawn, { x: 16, z: -4.49 });
  let prev = spawn;
  for (const next of path) {
    assert.ok(clear(next) && visible(prev, next));
    prev = next;
  }
  assert.equal(prev.x, 16);
  assert.ok(!visible({ x: 7, z: -1 }, { x: 9, z: -1 }));
  assert.equal(route(spawn, clerk), null);
});

test('new rack stock is reachable from the aisles and leaves routes to every machine', t => {
  const displays = [...specialtyRacks, featureRack];
  const surfaces = displays.flatMap(f => f.levels.map(y => shelf(f, y)));
  surfaces.push(shelf(featureRack, featureRack.top + 0.046));
  const sim = createPhysics(surfaces);
  t.after(() => sim.dispose());
  const items = stock(models, {}).filter(o => /^shop:(vintage|space|cars|picks):/.test(o.key));
  assert.equal(items.filter(o => o.type === 'stock').length, 56);
  assert.equal(items.filter(o => o.type === 'sample').length, 4);
  sim.sync(items);
  for (let i = 0; i < 45; i++) sim.step(dt);
  for (const display of displays) {
    assert.ok(!clear(display));
    for (const side of display.side ? [display.side] : [-1, 1]) {
      assert.ok(route(spawn, { x: display.x, z: display.z + side * 1.23 }));
    }
  }
  for (const o of items) {
    const { x, y, z, yaw } = o.pos;
    const eye = new Vector3(x, spawn.y, z + Math.sign(Math.cos(yaw)) * 1.1);
    const target = new Vector3(x, y + o.size[1] / 2, z);
    assert.ok(clear(eye), o.key);
    assert.equal(sim.cast(new Ray(eye, target.sub(eye).normalize()), 3.65)?.object?.key, o.key);
  }
  for (const m of machines) assert.ok(route(spawn, { x: m.x, z: m.z - 1.15 }));
});

test('both sliding leaves block props, open for visitors and let a throw cross the threshold', t => {
  const sim = createPhysics();
  t.after(() => sim.dispose());
  const obj = { key: 'sample', type: 'sample', pos: at(6.8, 1.2, door.z), size: [0.7, 0.2, 0.5] };
  sim.sync([obj], [obj.key]);
  sim.step(dt);
  const through = z => sim.cast(new Ray(new Vector3(6, 1.6, z), new Vector3(1, 0, 0)), 4);
  assert.ok(through(door.z - 0.6) && through(door.z + 0.6));
  for (let i = 0; i < 20; i++) {
    sim.slideDoor(dt, spawn, [{ x: 9, z: door.z }]);
    sim.step(dt);
  }
  assert.equal(sim.opening, 1);
  assert.equal(through(door.z), null);
  assert.ok(through(door.z - 2));
  sim.release(obj.key, null, { x: 1, y: 0, z: 0 });
  for (let i = 0; i < 16; i++) sim.step(dt);
  assert.ok(sim.pose(obj).x > shop.left + 1);
  for (let i = 0; i < 30; i++) {
    sim.slideDoor(dt, spawn, []);
    sim.step(dt);
  }
  assert.equal(sim.opening, 0);
  assert.ok(through(door.z + 0.5));
});

test('machine actions are local and unobstructed, and each creates a distinct movable product', () => {
  const zones = targets([], []);
  const layout = {};
  for (const machine of machines) {
    const ray = new Ray(new Vector3(machine.x, machine.y, 5.3), new Vector3(0, 0, 1));
    assert.equal(findTarget(ray, zones)?.control, machine);
    assert.equal(findTarget(ray, zones, 0.35), null);
    ray.origin.z = 1;
    assert.notEqual(findTarget(ray, zones)?.control, machine);
    for (let i = 0; i < 2; i++) {
      const { key, pos } = dispense(machine, layout);
      layout[key] = pos;
    }
  }
  const all = stock(models, layout);
  assert.equal(all.filter(o => o.key in layout).length, 8);
  assert.equal(new Set(all.map(o => o.key)).size, all.length);
  for (const type of ['stock', 'catalog', 'sample', 'snack']) assert.ok(all.some(o => o.type === type && !o.item));
});

test('store and workshop positions restore from the same local layout', t => {
  const saved = { 'shop:rack:1:2:1': at(-3, 0, 4), 'build:box': at(14, 0, 2),
    outside: at(21, 0, 2), behind: at(13, 0, -7) };
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(key) { assert.equal(key, layoutKey); return JSON.stringify(saved); },
  } });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  });
  const layout = readLayout();
  assert.deepEqual(Object.keys(layout), ['shop:rack:1:2:1', 'build:box']);
  assert.equal(stock(models, layout).find(o => o.key === 'shop:rack:1:2:1').pos.x, -3);
});

test('a shopper physically carries a carton through the door and sets it down, while the clerk greets the player', t => {
  const sim = createPhysics([shelf(rack, 1.38), shelf(returns, returns.top)]);
  t.after(() => sim.dispose());
  const tour = createTour(() => 0.42, sim);
  const visitors = tour.people;
  const group = stock(models, {}).filter(o => o.carry);
  sim.sync(group);
  const room = interests(group);
  const guest = visitors[4];
  let borrowed, crossed;
  for (let frame = 0; frame < 18 / dt; frame++) {
    tour.step(dt, spawn, room);
    const targets = new Map();
    tour.carry(targets);
    sim.slideDoor(dt, spawn, visitors);
    sim.step(dt, targets);
    if (guest.parcel) {
      borrowed = guest.parcel.object;
      const pos = sim.pose(borrowed);
      if (Math.abs(pos.x - door.x) < 0.15 && pos.y > 0.65) crossed = true;
      assert.ok(!(borrowed.key in sim.changes()));
      if (frame % 15 === 0) sim.sync(group);
    }
  }
  assert.ok(crossed);
  const pos = sim.pose(borrowed);
  assert.ok(Math.abs(pos.z - returns.z) < 0.35 && Math.abs(pos.y - returns.top) < 0.02);
  assert.ok(sim.changes()[borrowed.key]);
  tour.greet({ x: 15.8, z: clerk.z });
  assert.equal(tour.speech.person.clerk, true);
  assert.match(tour.speech.text, /^(Hi|Hey)/);
  assert.equal(tour.speech.person.x, clerk.x);
});

test('the second shopper can return with a box and toss it without reacting to their own throw', t => {
  const sim = createPhysics([shelf(returns, returns.top)]);
  t.after(() => sim.dispose());
  const box = stock(models, {}).find(o => o.carry);
  box.pos = at(returns.x - 0.8, returns.top, returns.z - 0.13, Math.PI);
  const room = interests([box]);
  const tour = createTour(() => 0.42, sim);
  const guest = tour.people[5];
  guest.nextTrip = 0;
  tour.people[4].nextTrip = Infinity;
  sim.sync([box], [box.key]);
  assert.equal(sim.lift(box), false);
  sim.sync([box]);
  const reactions = [];
  sim.visitors(tour.people, person => reactions.push(person));
  let tossed = false;
  for (let frame = 0; frame < 38 / dt; frame++) {
    tour.step(dt, spawn, room);
    const hands = new Map();
    tour.carry(hands);
    sim.slideDoor(dt, spawn, tour.people);
    sim.step(dt, hands);
    const pos = sim.pose(box);
    if (!guest.parcel && pos.x > 11 && pos.y > 0.55) tossed = true;
  }
  assert.ok(tossed);
  assert.ok(!reactions.includes(guest));
  assert.ok(!sim.borrowed(box.key));
});
