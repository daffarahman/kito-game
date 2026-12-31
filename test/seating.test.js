import test from 'node:test';
import assert from 'node:assert/strict';
import { cardboardBoxes, scatterBoxes } from '../src/room/cardboard.js';
import { bin, doorTent, loungeMats, register, registerSolids, spawn, workshopCamp } from '../src/room/navigation.js';
import { at, layoutKey, readLayout } from '../src/room/sandbox.js';
import { books, clerk, clerkChair, counter, door, featureRack, gallery, gear, machines, miniRack,
  paintRack, rack, shop, specialtyRacks, storeBin, mats, tent } from '../src/room/shop/layout.js';
import { openRacks, rackGrey } from '../src/room/shop/displays.js';
import { seatTarget, seatedView } from '../src/room/playerSeats.js';
import { clear, distance, route } from '../src/room/visitors/routes.js';
import { findSeat, seats, sit, tentSeats, visitorHeight } from '../src/room/visitors/seating.js';
import { mealDuration, planBreak } from '../src/room/visitors/snacks.js';
import { createTour, interests } from '../src/room/visitors/tour.js';

test('the sectional, sofa and chairs have reachable, reservable seats with room to stand', () => {
  assert.equal(seats.length, 12);
  for (const [index, stop] of seats.entries()) {
    const p = { ...spawn, sit: 0, height: 1.7 };
    assert.ok(clear(stop));
    assert.ok(!clear(stop.chair));
    assert.ok(findSeat(p, [], [p], index));
    assert.equal(p.stop, stop);
    assert.ok(distance(p.path.at(-1), stop) < 0.001);
    const q = { ...spawn };
    assert.ok(findSeat(q, [], [p, q], index));
    assert.ok(distance(q.stop, stop) >= 0.8);
    sit(p, stop, true, 2);
    assert.ok(distance(p, stop.chair) < 0.05);
    assert.ok(visitorHeight(p) < p.height - 0.25);
    sit(p, stop, false, 2);
    assert.equal(visitorHeight(p), p.height);
    assert.equal(distance(p, stop), 0);
  }
});

test('new cartons stay in their room, persist when moved and leave all seats and machines accessible', () => {
  const approaches = machines.map(m => ({ x: m.x, z: m.z - (m.can ? 0.8 : 1.24) }));
  const stops = [...seats, ...approaches, { x: bin.x - 1.4, z: bin.z }, { x: storeBin.x + 0.16, z: storeBin.z - 1.4 }];
  for (const seed of [0, 0.42, 0.999]) {
    const layout = scatterBoxes({}, () => seed);
    const cartons = cardboardBoxes(layout);
    assert.equal(cartons.length, 16);
    assert.equal(cartons.filter(o => o.pos.x < shop.left).length, 8);
    const { clutter } = interests(cartons);
    for (const stop of stops) assert.ok(route(spawn, stop, clutter), JSON.stringify(stop));
    layout[cartons[0].key] = at(4, 0, 4);
    layout[cartons[1].key] = null;
    assert.equal(scatterBoxes(layout), layout);
    assert.equal(cardboardBoxes(layout).length, 15);
  }
});

test('old bin contents move beside the shop door once, leaving later sofa items alone', t => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else delete globalThis.localStorage;
  });
  const old = { cup: at(-7.12, 0.125, 7.12), tool: at(1, 0.84, 0.12), deleted: null };
  const data = new Map([['kito:room-layout-v1', JSON.stringify(old)]]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => data.get(k) ?? null } });
  const moved = readLayout();
  assert.ok(bin.z - bin.radius > door.z + door.half);
  assert.ok(distance(moved.cup, bin) < 0.001);
  assert.deepEqual(moved.tool, old.tool);
  assert.equal(moved.deleted, null);
  data.set(layoutKey, JSON.stringify({ ...moved, onSeat: at(-7.12, 0.45, 7.12) }));
  assert.equal(readLayout().onSeat.x, -7.12);
});

test('the clerk sits behind the register and gets back up when greeted', () => {
  const tour = createTour(() => 0.42, {});
  const person = tour.people.find(p => p.clerk);
  const room = interests([]);
  const run = seconds => {
    for (let i = 0; i < seconds * 30; i++) tour.step(1 / 30, spawn, room);
  };
  run(24);
  assert.equal(person.sit, 1);
  assert.ok(distance(person, clerkChair) < 0.05);
  tour.greet(spawn);
  run(2);
  assert.equal(person.sit, 0);
  assert.equal(distance(person, clerk), 0);
});

test('a seated diner keeps their order throughout a conversation, then stands before discarding it', () => {
  const tossed = [];
  const tour = createTour(() => 0.42, { tossSnack: product => tossed.push(product) });
  const room = interests([{ shop: true, pos: { x: 12, y: 1, z: 5 } }]);
  const advance = () => tour.step(1 / 30, spawn, room);
  let diner;
  for (let i = 0; i < 60 * 30; i++) {
    advance();
    diner = tour.people.find(p => p.snack?.started != null && p.sit === 1);
    if (diner) break;
  }
  assert.ok(diner && diner.x < shop.left);
  const order = diner.snack;
  assert.ok(tour.talk(diner));
  for (let i = 0; i < (mealDuration + 2) * 30; i++) advance();
  assert.equal(diner.sit, 1);
  assert.equal(diner.snack, order);
  assert.ok(!order.finished);
  tour.endTalk();
  for (let i = 0; i < 60 * 30 && diner.snack; i++) advance();
  assert.equal(diner.sit, 0);
  assert.ok(order.finished && tossed.includes(order.product));
});

test('a full workshop bin sends the visitor back to the shop with their empty', () => {
  const p = { ...spawn, snack: { product: 1, finished: true } };
  assert.ok(planBreak(p, 0, [], [p], new Set([bin])));
  assert.ok(p.stop.discard);
  assert.equal(distance(p.stop.look, storeBin), 0);
});

test('store racks have flush shelf edges, open ends and a solid centre divider', () => {
  const parts = [];
  const record = (x, y, z, w, h, d, color) => parts.push({ x, y, z, w, h, d, color });
  openRacks({ box: record, trim: record, contact() {} });
  assert.ok(parts.every(p => p.color === rackGrey));
  const displays = [rack, featureRack, ...specialtyRacks, books, paintRack, gallery, gear, miniRack];
  for (const part of parts) {
    const inside = displays.some(({ x, z, w, d }) =>
      Math.abs(part.x - x) + part.w / 2 <= w / 2 && Math.abs(part.z - z) + part.d / 2 <= d / 2);
    assert.ok(inside, 'Rack parts must stay within the shelf edges');
  }
  const uprights = parts.filter(p => p.h > 0.1);
  assert.equal(uprights.length, displays.length);
  for (const { x, z, w, d } of displays) {
    const wall = uprights.find(p => p.x === x && p.z === z);
    assert.ok(wall && wall.h > 1);
    assert.ok(w > d ? wall.w > w - 0.01 && wall.d < 0.1 : wall.d > d - 0.01 && wall.w < 0.1);
    assert.ok(parts.some(p => p.x === x && p.z === z && p.w === w && p.d === d));
  }
});

test('each cushion places the player at seated height facing the room and is exclusive', () => {
  for (const [i, stop] of seats.entries()) {
    const hit = { point: { ...stop.chair, y: 0.45 }, distance: 1.6 };
    assert.equal(seatTarget(hit, stop)?.stop, stop);
    assert.equal(seatTarget({ ...hit, object: { type: 'box' } }, stop), null);
    assert.equal(seatTarget({ ...hit, distance: 6 }, stop), null);
    const pose = seatedView(stop);
    assert.ok(pose.y < spawn.y && pose.y > 1);
    assert.ok(Math.cos(pose.yaw - stop.chair.yaw) < -0.999);
    assert.equal(seatTarget(hit, pose), null);
    assert.equal(seatTarget(hit, stop, [{ stop }]), null);
    const visitor = { ...spawn };
    assert.ok(findSeat(visitor, [], [pose, visitor], i));
    assert.ok(distance(visitor.stop, stop) >= 0.8);
  }
});

test('the new pads and all three tent interiors work as low seats, clear of the automatic door', () => {
  assert.equal(loungeMats.length, 2);
  for (const mat of [...loungeMats, ...mats, ...workshopCamp.mats]) {
    assert.ok(route(spawn, mat));
    const hit = { point: { x: mat.x, z: mat.z, y: 0.05 }, distance: 2 };
    const choice = seatTarget(hit, mat);
    assert.equal(choice.stop.mat, mat);
    assert.equal(seatTarget(hit, mat, [{ stop: { mat } }]), null);
    assert.ok(seatedView(choice.stop).y < 1);
  }
  for (const shelter of [workshopCamp.tent, doorTent, tent]) {
    const hit = { point: { ...shelter, y: 0.14 }, distance: 2 };
    assert.equal(seatTarget(hit, shelter).stop.shelter, shelter);
    assert.ok(!clear(shelter));
  }
  assert.ok(doorTent.z + doorTent.d / 2 + 0.25 < door.z - door.half);
  assert.ok(route(spawn, { x: door.x + 1, z: door.z }));
});

test('a visitor cannot take a sleeping pad occupied by the player', () => {
  const tour = createTour(() => 0.5, {});
  const room = interests([]);
  const mat = loungeMats[0];
  const pose = seatedView({ ...mat, mat });
  for (let i = 0; i < 1400; i++) {
    tour.step(0.1, pose, room);
    assert.ok(tour.people.every(p => p.stop?.mat !== mat));
  }
});

test('campers duck through each tent opening, sit, chat and come back out', () => {
  const tour = createTour(() => 0.46, {});
  const room = interests([]);
  const seated = new Set(), left = new Set();
  for (let i = 0; i < 600; i++) {
    tour.step(0.1, spawn, room);
    for (const stop of tentSeats) {
      const campers = tour.people.filter(p => p.stop === stop);
      assert.ok(campers.length <= 1);
      const [p] = campers;
      if (!p) {
        if (seated.has(stop)) left.add(stop);
        continue;
      }
      assert.equal(seatTarget({ point: { ...stop, y: 0.1 }, distance: 2 }, stop.entrance, campers), null);
      if (!clear(p)) assert.ok(visitorHeight(p) < 1.35);
      if (p.tentProgress !== 1 || seated.has(stop)) continue;
      assert.ok(p.rest === 1 && distance(p, stop) < 0.01);
      const chat = tour.talk(p);
      assert.match(chat.line, /flap|in here|quiet spot/);
      assert.ok(chat.choose(0).line);
      tour.endTalk();
      seated.add(stop);
    }
  }
  assert.equal(seated.size, 3);
  assert.deepEqual(left, seated);
});

test('campers leave a player’s tent free', () => {
  const tour = createTour(() => 0.46, {});
  const room = interests([]);
  const player = seatedView(tentSeats[0]);
  for (let i = 0; i < 600; i++) {
    tour.step(0.1, player, room);
    assert.ok(tour.people.every(p => p.stop?.shelter !== player.stop.shelter));
  }
});

test('the counter laptop faces the cashier and its keyboard fits on the counter', () => {
  assert.ok(Math.sin(register.yaw) > 0.99 && register.x < clerk.x);
  const [keys, lid] = registerSolids;
  assert.ok(keys.position[0] > lid.position[0]);
  assert.ok(Math.abs(keys.position[0] - counter.x) + keys.depth / 2 < counter.w / 2);
  assert.ok(Math.abs(keys.position[1] - keys.height / 2 - counter.top) < 0.001);
});
