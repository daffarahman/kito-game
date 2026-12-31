import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { findTarget, spawn, targets, walk, workshopCamp } from '../src/room/navigation.js';
import { createPhysics, physicsReady } from '../src/room/physics.js';
import { at } from '../src/room/sandbox.js';
import { clerk, counter, gear, mats, miniRack, shop, tent } from '../src/room/shop/layout.js';
import { stock } from '../src/room/shop/stock.js';
import { clear, route } from '../src/room/visitors/routes.js';
import { clerkIdleTime, createTour, interests } from '../src/room/visitors/tour.js';

await physicsReady;
const models = Array.from({ length: 8 }, (_, i) => ({ name: 'Kit ' + i, coverAspect: 1.6, category: i >= 6 ? 'car' : 'aircraft' }));
const dt = 1 / 30;

test('all retail stock, both sides of the peg rack and the camping displays share the original shop', () => {
  for (const { pos } of stock(models, {})) {
    assert.ok(pos.x > shop.left && pos.x < shop.right && pos.z > shop.back && pos.z < shop.front && pos.y >= 0);
  }
  for (const display of [miniRack, tent, gear]) assert.ok(!clear(display));
  for (const stop of [...mats, { x: gear.x-1.29, z: gear.z }, { x: 9.43, z: miniRack.z },
    ...[-1,1].map(side => ({ x: miniRack.x, z: miniRack.z + side*1.01 }))]) {
    assert.ok(route(spawn, stop), JSON.stringify(stop));
  }
});

test('the player can walk behind checkout from either end and pass beside the sleeping bag', () => {
  const lane = (counter.x + counter.w/2 + clerk.x - 0.43) / 2;
  for (const end of [-1, 1]) {
    const p = { x: 16.4, z: clerk.z + end * 2.6, yaw: 0 };
    const step = 0.05;
    while (p.x < lane && p.x < 18.5) {
      const x = p.x;
      walk(p, 1, 0, step);
      assert.ok(p.x > x);
    }
    for (let i = 0; i < 52; i++) walk(p, 0, end, step);
    assert.ok(Math.abs(p.z - clerk.z) < 0.01);
    const behind = p.x;
    for (let i = 0; i < 30; i++) walk(p, -1, 0, step);
    assert.ok(p.x > counter.x + counter.w/2);
    for (let i = 0; i < 52; i++) walk(p, 0, end, step);
    assert.ok((p.z - clerk.z) * end < -counter.d/2);
    for (let i = 0; i < 40; i++) walk(p, -1, 0, step);
    assert.ok(p.x < counter.x - counter.w/2 && p.x < behind);
  }
});

test('turning around at spawn looks directly at the workshop tent', () => {
  const { x, z, w, d } = workshopCamp.tent;
  const dx = x - spawn.x, dz = z - spawn.z;
  assert.ok(dx * Math.sin(spawn.yaw) + dz * Math.cos(spawn.yaw) > 0);
  assert.ok(Math.abs(dx * Math.cos(spawn.yaw) - dz * Math.sin(spawn.yaw)) < 0.1);
  const player = { ...spawn, yaw: spawn.yaw + Math.PI };
  for (let i = 0; i < 50; i++) walk(player, 0, 1, 0.1);
  assert.ok(Math.abs(player.x - x) < w / 2 && player.z < z - d / 2 && player.z > z - d / 2 - 0.4);
});

test('the workshop has its own accessible camp and its visitors return to rest there', () => {
  const tour = createTour(() => 0.46, { lift: () => false });
  const pair = tour.people.filter(p => p.camping && p.x < shop.left);
  assert.equal(pair.length, 2);
  assert.ok(!clear(workshopCamp.tent));
  for (const bed of workshopCamp.mats) {
    assert.ok(route(spawn, bed));
    const person = pair.find(p => p.x === bed.x && p.z === bed.z);
    assert.ok(Math.cos(person.yaw) < -0.99);
    assert.equal(person.rest, 1);
    assert.equal(person.sleep, bed.rest === 'sleep' ? 1 : 0);
  }
  const room = interests([]);
  const away = new Set(), returned = new Set();
  for (let i=0; i<1500; i++) {
    tour.step(0.1, spawn, room);
    for (const p of pair) {
      assert.ok(p.x < shop.left);
      if (!clear(p)) {
        assert.ok(p.tentProgress > 0 && p.stop.shelter);
        const { entrance, x, z } = p.stop;
        assert.ok(Math.abs(Math.hypot(p.x - x, p.z - z) + Math.hypot(p.x - entrance.x, p.z - entrance.z)
          - Math.hypot(x - entrance.x, z - entrance.z)) < 0.001);
      }
      if (p.speed > 0.3) away.add(p);
      if (away.has(p) && p.rest > 0.95 && p.stop?.mat && Math.hypot(p.x-p.stop.x, p.z-p.stop.z) < 0.03) returned.add(p);
    }
  }
  assert.equal(returned.size, 2);
});

test('the full peg stock hangs until taken, then drops and saves on the shop floor', t => {
  const minis = stock(models, {}).filter(o => o.type === 'mini');
  assert.equal(new Set(minis.map(o => o.key)).size, 105);
  assert.equal(new Set(minis.map(o => o.kit)).size, 8);
  const sim = createPhysics();
  t.after(() => sim.dispose());
  const card = minis.at(-1);
  sim.sync(minis);
  for (let i = 0; i < 15; i++) sim.step(dt);
  assert.deepEqual(sim.changes(), {});
  const { x, y, z } = card.pos;
  const ray = new Ray(new Vector3(x - 0.8, y + 0.2, z), new Vector3(1, 0, 0));
  assert.equal(sim.cast(ray).object, card);
  sim.sync(minis, [card.key]);
  const hand = new Map([[card.key, at(9.5, 1.4, -1, -Math.PI / 2)]]);
  for (let i = 0; i < 45; i++) sim.step(dt, hand);
  assert.ok(Math.abs(sim.pose(card).x - 9.5) < 0.01);
  sim.release(card.key, at(9.5, 0, -1));
  for (let i = 0; i < 120; i++) sim.step(dt);
  const saved = sim.changes(true);
  assert.ok(Math.abs(saved[card.key].y) < 0.01);
  assert.ok(!stock(models, saved).find(o => o.key === card.key).hanging);
});

test('a greeting resets the three-minute nap timer and wakes the cashier on his bag', () => {
  const tour = createTour(() => 0.46, { lift: () => false });
  const room = interests([]);
  const attendant = tour.people.find(p => p.clerk);
  const campers = tour.people.filter(p => p.camping);
  const advance = seconds => {
    for (let i=0; i<seconds*10; i++) tour.step(0.1, spawn, room);
  };
  assert.ok(campers.some(p => p.sleep) && campers.some(p => p.rest && !p.sleep));
  advance(51);
  assert.ok(campers.every(p => !p.rest && !p.sleep));
  advance(109);
  tour.greet(spawn);
  advance(clerkIdleTime - 1);
  assert.equal(attendant.sleep, 0);
  advance(6);
  assert.ok(tour.cashierAsleep && attendant.sleep > 0.98 && Math.abs(attendant.yaw) < 0.01);
  const zones = targets([], []);
  const side = new Ray(new Vector3(clerk.x, 1.6, 0.6), new Vector3(0,-1.4,2.44).normalize());
  const front = new Ray(new Vector3(16, 1.5, clerk.z), new Vector3(1,0,0));
  for (const ray of [side, front]) assert.equal(findTarget(ray, zones, Infinity, true).control.action, 'Wake cashier');
  tour.greet({ x: 16, z: clerk.z });
  advance(3);
  assert.ok(!tour.cashierAsleep && !attendant.rest && !attendant.sleep);
  assert.equal(findTarget(front, zones).control.action, 'Talk to cashier');
  assert.equal(attendant.x, clerk.x);
  assert.equal(attendant.z, clerk.z);
});
