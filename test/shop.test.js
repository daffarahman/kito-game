import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { findTarget, spawn, targets, walk } from '../src/room/navigation.js';
import { createPhysics, physicsReady } from '../src/room/physics.js';
import { at, layoutKey, readLayout } from '../src/room/sandbox.js';
import { clerk, door, featureRack, machines, milkshakeMachine, rack, returns, shop, specialtyRacks, streetDoor, streetLeafX, kitchen } from '../src/room/shop/layout.js';
import { canDrink, cupTray, dispense, machineAction, snackKey, stock } from '../src/room/shop/stock.js';
import { clear, route, visible } from '../src/room/visitors/routes.js';
import { newCareer, finishJob, shopSale, startJob, validCareer } from '../src/economy.js';
import { jobAction, jobStock } from '../src/room/shop/jobs.js';
import { slideStreetDoor } from '../src/room/visitors/shopping.js';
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
  assert.equal(items.filter(o => o.type === 'stock').length, 44);
  assert.ok(!items.some(o => o.key.startsWith('shop:cars:')));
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

test('the pantry starts empty and each machine needs its own cup before filling', () => {
  assert.ok(!stock(models, {}).some(o => o.type === 'snack' && o.pos.z > 6));
  for (const m of machines) {
    if (m.can) {
      assert.equal(machineAction(m, []), m.action);
      continue;
    }
    assert.match(machineAction(m, []), /^Place/);
    assert.equal(machineAction(m, [m.product]), m.action);
    assert.equal(machineAction(m, [(m.product + 1) % machines.length]), m.prepare);
    const [x, y, z] = cupTray(m);
    assert.equal(x, m.x);
    assert.ok(Math.abs(x - kitchen.x) < kitchen.w / 2 && y > kitchen.top && z < m.z);
  }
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
  assert.equal(all.filter(o => o.key in layout).length, 2 * machines.length);
  assert.equal(new Set(all.map(o => o.key)).size, all.length);
  for (const type of ['stock', 'catalog', 'sample', 'snack']) assert.ok(all.some(o => o.type === type && !o.item));
});

test('the Nice Milk handle dispenses a hazelnut shake and the empty mug survives a reload', () => {
  const { x, y, z, d, overhang, product } = milkshakeMachine;
  const ray = new Ray(new Vector3(x, y, 5.9), new Vector3(0, 0, 1));
  assert.equal(findTarget(ray, targets([], []), z - d / 2 - overhang - 5.9)?.control, milkshakeMachine);
  const { key, pos } = dispense(milkshakeMachine, {});
  const emptyKey = snackKey(product, {}, true);
  const items = stock(models, { [key]: pos, [emptyKey]: at(4, 0, 1), 'shop:snack:8:1': pos });
  const shake = items.find(o => o.key === key), empty = items.find(o => o.key === emptyKey);
  assert.match(shake.name, /Nice Milk.*hazelnut/);
  assert.ok(canDrink(shake) && !canDrink(empty));
  assert.ok(shake.size[1] > empty.size[1]);
  assert.equal(empty.name, 'Empty milkshake mug');
  assert.equal(empty.pos.x, 4);
  assert.equal(items.some(o => o.product === 8), false);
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

test('the street entrance faces the aisle and keeps the player inside even when open', () => {
  const { x, z, half } = streetDoor;
  assert.equal(x, (shop.left + shop.right) / 2);
  assert.ok(kitchen.x - kitchen.w / 2 > x + half);
  assert.ok(!stock(models, {}).some(o => o.key.startsWith('shop:bar:')));
  const player = { x, z: z - 1.5, yaw: Math.PI };
  for (let i = 0; i < 30; i++) walk(player, 0, 1, 0.1);
  assert.equal(player.z, z - 0.25);
  assert.equal(slideStreetDoor(0, [player], 1), 0);
  const opened = slideStreetDoor(0, [{ ...player, customer: 'exit' }], 1);
  assert.equal(opened, 1);
  assert.ok(streetLeafX(1, opened) - streetLeafX(-1, opened) >= half * 3 - 0.001);
  assert.equal(slideStreetDoor(opened, [], 1), 0);
});

test('a customer enters, carries a real box past checkout, then leaves one paid restock job', t => {
  const sim = createPhysics(rack.levels.map(y => shelf(rack, y)));
  t.after(() => sim.dispose());
  let sold;
  const tour = createTour(() => 0.42, {
    lift: sim.lift, release: sim.release,
    checkout: box => { sold = box; return true; },
    returnStock: () => assert.fail('unexpected return'),
  }, null, {});
  const p = tour.people.find(q => q.customer);
  const goods = stock(models, {}).filter(o => o.key.startsWith('shop:rack:1:'));
  const room = interests(goods, null, null, {});
  sim.sync(goods);
  assert.equal(room.forSale.length, 12);
  assert.ok(p.outside);
  let entered = false, paid = false, crossed = false;
  for (let i = 0; i < 90 / dt && !sold; i++) {
    tour.step(dt, spawn, room);
    const targets = new Map();
    tour.carry(targets);
    sim.step(dt, targets);
    if (p.z < streetDoor.z && tour.streetOpening === 1) entered = true;
    if (!p.parcel) continue;
    const box = p.parcel.object;
    assert.ok(sim.borrowed(box.key));
    assert.ok(!(box.key in sim.changes()));
    if (p.parcel.paid) paid = true;
    if (p.z > streetDoor.z && sim.pose(box).z > streetDoor.z) crossed = true;
  }
  assert.ok(entered && paid && crossed && sold && p.outside);
  const catalog = models.map((m, i) => ({ ...m, slug: i ? 'model-' + i : 'sopwith-camel' }));
  const career = shopSale(newCareer(), sold.key);
  assert.equal(shopSale(career, sold.key), career);
  assert.equal(shopSale(career, 'shop:counter:1'), career);
  const item = c => jobStock(stock(catalog, {}), c, {}).find(o => o.key === sold.key);
  assert.equal(item(career), undefined);
  const pending = startJob(career, 'restock', catalog);
  assert.ok(validCareer(JSON.parse(JSON.stringify(pending)), catalog, new Set()));
  assert.equal(pending.job.slot, sold.key);
  assert.equal(item({ ...pending, job: null }), undefined);
  const box = item(pending);
  assert.ok(box.pos.x > 17);
  assert.equal(jobAction(pending.job, goods.find(o => o.key !== sold.key), null, rack), null);
  const complete = finishJob(pending, jobAction(pending.job, box, null, rack));
  assert.deepEqual(complete.vacancies, []);
  assert.equal(complete.cash, 10);
  assert.deepEqual(item(complete).pos, sold.home);
});

test('a shopper builds a private kit, pauses to chat, follows the table, bins the box and leaves', t => {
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
  assert.equal(guest.build.stage, 'work');
  assert.equal(guest.build.object, borrowed);
  assert.ok(Math.abs(guest.z - returns.z) < 1);
  assert.ok(!sim.borrowed(borrowed.key));
  assert.ok(Math.abs(sim.pose(borrowed).x - borrowed.home.x) < 0.02);
  tour.greet({ x: 15.8, z: clerk.z });
  assert.equal(tour.speech.person.clerk, true);
  assert.match(tour.speech.text, /^(Hi|Hey)/);
  assert.equal(tour.speech.person.x, clerk.x);

  const elapsed = guest.build.elapsed;
  const chat = tour.talk(guest);
  assert.ok(chat.choose(0).line);
  for (let i = 0; i < 60; i++) tour.step(dt, spawn, room);
  assert.equal(guest.build.elapsed, elapsed);
  tour.endTalk();
  const again = tour.talk(guest);
  assert.notEqual(again.line, chat.line);
  assert.notEqual(again.choices[0], chat.choices[0]);
  tour.endTalk();
  tour.step(dt, spawn, room);
  assert.ok(guest.build.elapsed > elapsed);

  const againstWall = { position: { x: -2, z: -7.5, turn: 0 } };
  const preview = tour.previewBuilders('table', againstWall, spawn).get(guest);
  assert.equal(againstWall.issue, undefined);
  assert.equal(preview.face, -1);
  assert.ok(preview.z > -7);
  const saved = tour.saveBuilds();
  const moved = createTour(() => 0.42, sim, null, { table: { id: 'table', x: -4, z: 3, turn: 1 } });
  moved.resumeBuilds(saved);
  const builder = moved.people[4];
  assert.equal(builder.build.elapsed, guest.build.elapsed);
  assert.equal(builder.build.object, borrowed);
  assert.ok(Math.abs(builder.x + 4) < 1);
  assert.ok(Math.abs(builder.z - 3) < 1);
  assert.equal(Math.abs(builder.yaw), Math.PI / 2);

  const stages = new Set();
  for (let frame = 0; frame < 120 / dt && !guest.outside; frame++) {
    tour.step(dt, spawn, room);
    if (guest.build) stages.add(guest.build.stage);
    const hands = new Map();
    tour.carry(hands);
    sim.slideDoor(dt, spawn, visitors);
    sim.step(dt, hands);
  }
  assert.deepEqual([...stages], ['work', 'bin', 'toss', 'leave']);
  assert.ok(guest.outside);
  assert.equal(guest.build, null);
});
