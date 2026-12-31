import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Ray, Vector3 } from 'three';
import { furniture, fullRoom, installPiece, movePiece, newCareer, orderPiece, packPiece, sellPacked, stored, validCareer } from '../src/economy.js';
import { armchairs, arrayAt, clearPose, collection, findTarget, furnitureAim, photo, pieceBoxes, placementIssue, positionAt,
  printSlots, roomObstacles, shelfPlacement, shelfSwitches, spawn, targets, viewpoints, walk, workshopCamp } from '../src/room/navigation.js';
import { seatTarget, seatedView } from '../src/room/playerSeats.js';
import { at, boxHome, objectsInRoom, relocateContents } from '../src/room/sandbox.js';
import { binParts, bottles } from '../src/room/furniture.js';
import { bin, notebook, roomBins, seats } from '../src/room/navigation.js';
import { door, storeBin } from '../src/room/shop/layout.js';
import { tripodCamera } from '../src/room/tripod.js';
import { clear, route, visitorWalls } from '../src/room/visitors/routes.js';
import { seatsFor } from '../src/room/visitors/seating.js';
import { createTour } from '../src/room/visitors/tour.js';
import { dockPrompt } from '../src/room/prompts.js';
import { createPhysics, physicsReady } from '../src/room/physics.js';
import { deliverySpot, jobStock } from '../src/room/shop/jobs.js';

const valid = c => validCareer(c, [{ slug: 'sopwith-camel' }], new Set());
const loaded = c => JSON.parse(JSON.stringify(c));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b);

test('moving the workbench chair leaves bench and laptop interaction zones in place', () => {
  const fixed = room => targets([], [], [], room).filter(zone => ['bench', 'laptop'].includes(zone.kind));
  assert.deepEqual(fixed({ bench: { id: 'stool', x: -4, z: 3, turn: 1 } }), fixed({}));
});

test('putting a chair where deliveries arrive leaves the next carton accessible', () => {
  const { x, z } = deliverySpot();
  const room = { bench: { id: 'stool', x, z, turn: 0 } };
  assert.equal(placementIssue(room, 'bench', room.bench), '');
  const [box] = jobStock([], { room, delivery: 'bag' }, {});
  assert.ok(Math.abs(box.pos.x - x) >= 0.8);
  assert.deepEqual(box.pos, deliverySpot(room));
});

test('a ray into the room selects the actual furniture instance', async t => {
  await physicsReady;
  const physics = createPhysics([{ position: [-4, 0.5, 2], width: 1, height: 1, depth: 1, furniture: 'north1' }]);
  t.after(() => physics.dispose());
  physics.step(1 / 30);
  const ray = new Ray(new Vector3(-4, 2, 2), new Vector3(0, -1, 0));
  assert.equal(physics.cast(ray, 5, true).furniture, 'north1');
});

test('the cutting mat, laptop and lamp ride a rotated desk and can be moved separately', () => {
  const start = newCareer();
  const next = movePiece(start, 'desk1', { x: -4, z: 3, turn: 1 });
  assert.ok(valid(loaded(next)));
  for (const key of ['lamp', 'mat', 'laptop']) {
    const original = start.room[key], moved = next.room[key];
    near(moved.x, -4 + original.z);
    near(moved.z, 3 - (original.x - start.room.desk1.x));
    assert.equal(moved.turn, 1);
    assert.equal(packPiece(next, key), next);
    const loose = movePiece(next, key, { x: 0, z: -3, turn: 2 });
    assert.ok(valid(loaded(loose)));
    assert.equal(loose.room[key].surface, undefined);
    assert.equal(movePiece(loose, key, { x: 0, z: 0, turn: 1, surface: 'desk1' }), loose);
  }
  const { kit: box } = relocateContents('desk1', start.room.desk1, next.room.desk1, [{ key: 'kit', pos: boxHome }], []);
  const expected = positionAt('mat', next.room.mat, boxHome);
  near(box.x, expected.x);
  near(box.z, expected.z);
  const laptop = positionAt('laptop', next.room.laptop, notebook);
  const eye = new Vector3(laptop.x + 2, laptop.y, laptop.z);
  assert.equal(findTarget(new Ray(eye, new Vector3(-1, 0, 0)), targets([], [], [], next.room)).kind, 'laptop');
  assert.ok(roomObstacles(next.room).every(([l,r,b,f]) => !(l < 0 && r > 0 && b < 0 && f > 0)));
  const packed = packPiece(next, 'desk1');
  assert.ok(valid(loaded(packed)));
  near(deliverySpot(packed.room).y, 0.02);
  near(positionAt('laptop', packed.room.laptop, notebook).y, laptop.y - 0.83);
  assert.equal(sellPacked(next, 'desk'), next);
  const sold = sellPacked(packed, 'desk');
  assert.equal(sold.cash, 25);
  assert.equal(sellPacked(sold, 'desk'), sold);
  assert.ok(valid(loaded(sold)));
});

test('the paint box snaps to a purchased desk with eight jars and leaves loose paint behind', () => {
  const c = installPiece(orderPiece({ ...newCareer(), cash: 50 }, 'desk'), 'desk2', { x: -4, z: -3, turn: 3 });
  const ray = new Ray(new Vector3(-6, 1.58, -3), new Vector3(2, -0.75, 0).normalize());
  const aim = furnitureAim(ray, c.room, { slot: 'paint', turn: 3 });
  assert.equal(aim.issue, '');
  assert.equal(aim.position.surface, 'desk2');
  const next = movePiece(c, 'paint', aim.position);
  assert.ok(valid(loaded(next)));
  const jars = room => objectsInRoom([], [], [], {}, null, bottles, undefined, {}, false, room).filter(o => o.type === 'paint');
  const old = jars(c.room);
  assert.equal(old.length, 8);
  near(old[0].pos.y, 0.052);
  const layout = relocateContents('paint', c.room.paint, next.room.paint, [...old, { key: 'loose', pos: at(0, 0, 4) }], []);
  assert.equal(Object.keys(layout).length, 8);
  for (const jar of jars(next.room)) {
    near(layout[jar.key].x, jar.home.x);
    near(layout[jar.key].y, 0.882);
    near(layout[jar.key].z, jar.home.z);
  }
  const seat = positionAt('paint', next.room.paint, seats.paint);
  near(seat.yaw, 3 * Math.PI / 2);
  assert.ok(seat.x < -5);
});

test('a purchased table carries a laptop, loose kit and small plant together, then releases them when packed', () => {
  const start = { ...newCareer(), cash: 120 };
  const table = installPiece(orderPiece(start, 'cherry'), 'cherry1', { x: -4, z: -3, turn: 0 });
  const onTable = { x: -4, z: -3, turn: 0, surface: 'cherry1' };
  assert.ok(!placementIssue(table.room, 'mat', onTable));
  assert.ok(placementIssue(table.room, 'rubber1', onTable));
  const desk = movePiece(table, 'laptop', { ...onTable, x: -4.5 });
  const ray = new Ray(new Vector3(-3.5, 2, -3), new Vector3(0, -1, 0));
  const aim = furnitureAim(ray, desk.room, { slot: 'pothos1', turn: 0 });
  assert.equal(aim.issue, '');
  assert.equal(aim.position.surface, 'cherry1');
  const planted = installPiece(orderPiece(desk, 'pothos'), 'pothos1', aim.position);
  assert.ok(placementIssue(planted.room, 'aloe1', aim.position));
  assert.ok(placementIssue(planted.room, 'mat', onTable));
  const moved = movePiece(planted, 'cherry1', { x: 3, z: 4, turn: 1 });
  assert.ok(valid(loaded(moved)));
  const { cherry1, laptop, pothos1 } = moved.room;
  near(laptop.z, 4.5);
  near(pothos1.z, 3.5);
  assert.equal(pothos1.turn, 1);
  assert.deepEqual(arrayAt('pothos1', pothos1, [0,0,0]), [3,0.83,3.5]);
  const loose = [{ key: 'kit', pos: at(-4, 0.83, -3) }];
  const { kit } = relocateContents('cherry1', planted.room.cherry1, cherry1, loose, []);
  near(kit.x, 3);
  near(kit.z, 4);
  const packed = packPiece(moved, 'cherry1');
  assert.ok(valid(loaded(packed)));
  assert.equal(packed.room.laptop.surface, undefined);
  assert.deepEqual(arrayAt('pothos1', packed.room.pothos1, [0,0,0]), [3,0,3.5]);
  assert.equal(stored(packPiece(packed, 'pothos1'), 'pothos'), 1);
});

test('the round pedestal centres small decorations and rejects overhanging equipment', () => {
  const room = { round1: { id: 'round', x: -3, z: 2, turn: 1 } };
  const ray = new Ray(new Vector3(-3.3, 2, 2.2), new Vector3(0, -1, 0));
  const spot = furnitureAim(ray, room, { slot: 'fern1', turn: 0 });
  assert.equal(spot.issue, '');
  assert.deepEqual(spot.position, { x: -3, z: 2, turn: 0, surface: 'round1' });
  assert.ok(placementIssue(room, 'laptop', spot.position));
  assert.ok(placementIssue(room, 'fern1', { ...spot.position, x: -3.3 }));
});

test('posters snap to all four walls, clear the doorway and never occupy floor space', () => {
  const start = orderPiece({ ...newCareer(), cash: 10 }, 'kitPrint');
  for (const [turn, vector] of [[0,0,-1],[-1,0,0],[0,0,1],[1,0,0]].entries()) {
    const ray = new Ray(new Vector3(0,2,-2), new Vector3(...vector));
    const aim = furnitureAim(ray, start.room, { slot: 'kitPrint', turn: 0 });
    assert.equal(aim.position.turn, turn);
    assert.equal(aim.issue, '');
    const hung = installPiece(start, 'kitPrint', aim.position);
    assert.ok(valid(loaded(hung)));
    assert.deepEqual(roomObstacles(hung.room), roomObstacles(start.room));
    assert.equal(placementIssue(hung.room, 'timePrint', aim.position), 'Posters overlap');
    assert.equal(movePiece(hung, 'kitPrint', { ...aim.position, y: 8 }), hung);
  }
  const glass = new Ray(new Vector3(1, 2, door.z), new Vector3(1, 0, 0));
  assert.ok(furnitureAim(glass, start.room, { slot: 'kitPrint' }).issue);
});

test('workshop bins move with their contents and the store keeps its original bin', async t => {
  await physicsReady;
  const start = newCareer();
  const moved = movePiece(start, 'bin1', { x: -5, z: 2, turn: 2 });
  const next = installPiece(orderPiece({ ...moved, cash: 15 }, 'bin'), 'bin2', { x: 3, z: 4, turn: 0 });
  const bins = roomBins(next.room);
  assert.equal(bins.length, 2);
  assert.ok(bin.radius < storeBin.radius && bin.height < storeBin.height);
  const [old] = roomBins(start.room);
  const cup = (key, b) => ({ key, type: 'snack', size: [0.09, 0.15, 0.09], pos: at(b.x, 0.1, b.z) });
  const first = cup('first', old);
  first.pos = relocateContents('bin1', start.room.bin1, next.room.bin1, [first], []).first;
  const second = cup('second', bins[1]), shop = cup('shop', storeBin);
  const sim = createPhysics([...bins, storeBin].flatMap(binParts), bins);
  t.after(() => sim.dispose());
  sim.sync([first, second, shop, cup('outside', old)]);
  assert.deepEqual(sim.trashContents(), { workshop: [first, second], store: [shop] });
});

test('every catalog item can be placed off its preset, turned, saved, moved and packed without a second charge', () => {
  assert.ok(Object.entries(fullRoom).every(([key, entry]) => !placementIssue(fullRoom, key, entry)));
  for (const f of furniture) for (const slot of f.slots) {
    const start = newCareer();
    const packed = packPiece(start, slot);
    const delivery = orderPiece({ ...packed, cash: packed === start ? f.cost : 0 }, f.id);
    const wall = printSlots.includes(slot);
    const pos = wall ? { x: -7.98, y: 2, z: 0, turn: 1 } : { x: -4.93, z: -2.83, turn: 1 };
    const installed = loaded(installPiece(delivery, slot, pos));
    assert.deepEqual(installed.room[slot], { ...pos, id: f.id }, slot);
    assert.ok(valid(installed));
    assert.equal(stored(installed, f.id), 0);
    const moved = movePiece(installed, slot, wall ? { x: 4.89, y: 2.5, z: 7.98, turn: 2 } : { x: 4.89, z: -3.2, turn: 2 });
    assert.equal(moved.room[slot].x, 4.89, slot);
    assert.ok(valid(loaded(moved)));
    const redelivery = orderPiece(packPiece(moved, slot), f.id);
    assert.equal(redelivery.cash, 0);
    assert.equal(redelivery.delivery, f.id);
    assert.deepEqual(redelivery.owned, delivery.owned);
    assert.equal(sellPacked(redelivery, f.id), redelivery);
  }
});

test('two purchases of each catalog item survive a reload, and can be packed and resold separately', () => {
  for (const { id, cost, slots } of furniture) {
    let career = { ...newCareer(), cash: 2 * cost };
    const empty = slots.filter(slot => !career.room[slot]);
    assert.ok(empty.length >= 2, id);
    for (const [i, x] of [-4, 4].entries()) {
      const slot = empty[i];
      const pose = printSlots.includes(slot) ? { x, y: 2, z: -7.98, turn: 0 } : { x, z: x, turn: 0 };
      career = loaded(installPiece(orderPiece(career, id), slot, pose));
      assert.deepEqual(career.room[slot], { ...pose, id }, id);
      assert.ok(valid(career), id);
    }
    assert.equal(career.cash, 0, id);
    assert.equal(stored(career, id), 0);
    const packed = packPiece(career, empty[0]);
    assert.equal(stored(packed, id), 1);
    const sold = sellPacked(packed, id);
    assert.equal(sold.cash, Math.floor(cost / 2));
    assert.ok(valid(sold), id);
    assert.deepEqual(sold.room[empty[1]], career.room[empty[1]]);
  }
});

test('the cashier can sell a new poster while another is packed, or redeliver for free', () => {
  let c = orderPiece({ ...newCareer(), cash: 20 }, 'kitPrint');
  c = { ...c, delivery: null };
  assert.equal(orderPiece(c, 'kitPrint').cash, 10);
  const second = orderPiece(c, 'kitPrint', true);
  assert.equal(second.cash, 0);
  assert.equal(stored(second, 'kitPrint'), 2);
  assert.ok(valid(loaded(second)));
  const hung = installPiece(second, 'kitPrint', { x: 2, z: -7.98, y: 2, turn: 0 });
  const next = orderPiece(hung, 'kitPrint');
  assert.equal(next.delivery, 'kitPrint');
  assert.equal(next.cash, 0);
});

test('purchased mats and lamps ride a second desk without moving the originals', () => {
  let c = { ...newCareer(), cash: 85 };
  c = installPiece(orderPiece(c, 'desk'), 'desk2', { x: -4, z: 4, turn: 0 });
  c = installPiece(orderPiece(c, 'mat'), 'mat2', { x: -4, z: 4, turn: 0, surface: 'desk2' });
  c = installPiece(orderPiece(c, 'lamp'), 'lamp2', { x: -5.2, z: 3.4, turn: 0, surface: 'desk2' });
  const moved = movePiece(c, 'desk2', { x: 4, z: 4, turn: 1 });
  assert.ok(valid(moved));
  assert.equal(moved.cash, 0);
  for (const key of ['mat', 'lamp']) {
    assert.deepEqual(moved.room[key], newCareer().room[key]);
    assert.equal(moved.room[key + '2'].turn, 1);
    assert.equal(packPiece(moved, key), moved);
    assert.equal(stored(packPiece(moved, key + '2'), key), 1);
  }
});

test('a second workstation stays usable after packing the first', () => {
  for (const kind of ['shelf', 'display', 'photo']) {
    const copy = kind + '2';
    const room = { [copy]: { id: kind, x: 4, z: 4, turn: 1 } };
    const stations = targets([], [], [], room).filter(z => z.kind === kind);
    assert.deepEqual(stations.map(s => s.station), [copy]);
    assert.ok(Math.abs(stations[0].bounds.getCenter(new Vector3()).x - 4) < 0.2);
  }
  const couch = { id: 'love', x: 4, z: 4, turn: 2 };
  assert.equal(seatsFor({ couch: 'love', couch2: couch }).length - seatsFor({ couch: 'love' }).length, 2);
});

test('the doorway has no exclusion zone, while walls, glass, fixed fixtures and other furniture still block placement', () => {
  const delivered = orderPiece({ ...newCareer(), cash: 80 }, 'chair');
  const here = { x: door.x - 0.58, z: door.z, turn: 0 };
  const c = installPiece(delivered, 'north1', here);
  assert.ok(valid(c));
  const shop = movePiece(c, 'north1', { ...here, x: door.x + 0.58 });
  assert.ok(shop.room.north1.x > door.x);
  assert.ok(valid(shop));
  for (const bad of [{ x: 0, z: 0 }, { x: 21 }, { x: 8 }, { x: NaN }, { turn: 1.5 }, { z: -9 }, { turn: 4 }]) {
    const invalid = { ...here, ...bad };
    assert.equal(installPiece(delivered, 'north1', invalid), delivered);
    assert.equal(movePiece(c, 'north1', invalid), c);
    assert.ok(!valid({ ...c, room: { north1: { ...invalid, id: 'chair' } } }));
  }
  const two = orderPiece({ ...c, cash: 80 }, 'chair');
  assert.equal(installPiece(two, 'north2', here), two);
  const both = installPiece(two, 'north2', { x: 4, z: 2, turn: 2 });
  assert.equal(movePiece(both, 'north2', here), both);
  assert.ok(valid(both));
});

test('walk bounds, safe spawn, player and visitor seating follow a relocated chair', () => {
  const room = { north1: { id: 'chair', x: spawn.x, z: spawn.z, turn: 1 } };
  const walls = visitorWalls(room);
  const blocks = roomObstacles(room);
  assert.ok(clear(armchairs[0], walls));
  assert.ok(!clear(spawn, walls));
  const pose = clearPose(spawn, blocks);
  assert.notEqual(pose, spawn);
  const before = { ...pose };
  walk(pose, 0, -1, 0.1, blocks);
  assert.notDeepEqual(pose, before);
  const [seat] = seatsFor(room);
  assert.ok(route({ x: -4, z: 3 }, seat, [], walls));
  const hit = point => seatTarget({ point: { ...point, y: 0.45 }, distance: 1 }, seat, [], room);
  assert.equal(hit(armchairs[0]), null);
  near(seatedView(hit(spawn).stop).yaw, 1.5 * Math.PI);
  near(seat.chair.x, spawn.x);
  near(seat.chair.z, spawn.z);
  assert.equal(hit(spawn).stop.chair.yaw, seat.chair.yaw);
});

test('the corner sofa, tent accessories and sleeping campers move with their furniture', () => {
  const room = { corner: { id: 'sofa', x: -4, z: 4, turn: 1 }, tent: { id: 'tent', x: 4, z: 4, turn: 2 },
    bag1: { id: 'bag', x: 4, z: -2.44, turn: 3 } };
  const sofa = pieceBoxes('corner', room.corner);
  const tent = pieceBoxes('tent', room.tent);
  near(sofa[0].z, 5.05);
  near(tent[1].x, 4 - (workshopCamp.pack.x - workshopCamp.tent.x));
  const tour = createTour(() => 0.5, {}, null, room);
  const camper = tour.people.find(p => p.stop?.mat === workshopCamp.mats[0]);
  near(camper.z, room.bag1.z);
  near(camper.yaw, 2.5 * Math.PI);
  near(camper.camping.tent.x, 4);
  assert.ok(camper.camping.tent.entrance.z > 4);
});

test('the rotated cabinet keeps signs, shelf snapping and loose builds in the same local frame', () => {
  const entry = { id: 'glass', x: -5.4, z: 2.5, turn: 1 };
  const switches = shelfSwitches('display', 1, 2, entry);
  const zones = targets([], [], switches, { display: entry });
  const view = positionAt('display', entry, viewpoints.display);
  const eye = new Vector3(view.x, 1.5, view.z);
  for (const control of switches) {
    const ray = new Ray(eye, new Vector3(...control.position).sub(eye).normalize());
    assert.equal(findTarget(ray, zones).control, control);
  }
  const old = at(collection.display + 0.58, 1.1, collection.z + 0.07);
  const moved = positionAt('display', entry, old);
  const snap = shelfPlacement(moved, moved.yaw, [0.52, 0.2, 0.38], entry);
  near(snap.z, moved.z);
  near(snap.yaw, Math.PI/2);
  assert.equal(shelfPlacement(old, 0, [0.52, 0.2, 0.38], entry), null);
  const pos = { ...old, q: [0, 0, 0, 1] };
  const changes = relocateContents('display', 'glass', entry, [
    { key: 'build', pos }, { key: 'held', pos }, { key: 'below', pos: { ...old, y: 0 } },
  ], ['held']);
  assert.deepEqual(Object.keys(changes), ['build']);
  near(changes.build.x, moved.x);
  near(new Vector3(0,0,1).applyQuaternion(new Quaternion(...changes.build.q)).x, 1);
});

test('the moved tripod looks at the new photo table, and short screens keep prompts below the status bar', () => {
  const entry = { id: 'photo', x: -5, z: 2, turn: 3 };
  const camera = tripodCamera(entry);
  const target = new Vector3(...arrayAt('photo', entry, [photo.x, 0.96, photo.z])).project(camera);
  near(target.x, 0);
  near(target.y, 0);
  const dock = dockPrompt({ left: 336, right: 480, top: 112, bottom: 232 },
    { width: 740, height: 360 }, 294, 85, 12, false, 64);
  assert.equal(dock.side, 'below');
  assert.ok(dock.top >= 64);
});

test('aiming projects the held furniture onto the floor, through open doorways and flush to walls', () => {
  const aim = (x, z, dx, dy, dz, turn = 0) => furnitureAim(
    new Ray(new Vector3(x, 1.5, z), new Vector3(dx, dy, dz).normalize()), {}, { slot: 'north1', turn });
  assert.equal(aim(0, 2, 0, -1.5, -2).issue, '');
  assert.equal(placementIssue(newCareer().room, 'north1', { x: 0, z: 0, turn: 0 }), 'Furniture overlaps');
  const floor = aim(-4, 2, 0, -1.5, -3);
  assert.deepEqual(floor.position, { x: -4, z: -1, turn: 0 });
  assert.equal(floor.issue, '');
  const wall = aim(6, -4, 1, 0, 0, 1);
  assert.equal(wall.issue, '');
  near(wall.position.x, door.x - 0.09 - armchairs[0].d/2);
  assert.ok(aim(6, door.z, 3, -1.5, 0).position.x > door.x);
  assert.ok(aim(1, 1.5, 0, -1, 0).issue);
});
