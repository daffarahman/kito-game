import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { collection, findTarget, halfRoom, island, photo, plinth, rackPosition, roomObstacles, seats, shelfSwitches, spawn, targets, viewpoints, wakeSpot, walk } from '../src/room/navigation.js';
import { paintAt } from '../src/room/furniture.js';

function sight(p, aim) {
  const origin = new Vector3(p.x, p.y ?? 1.53, p.z);
  const direction = aim ? new Vector3(...aim).sub(origin).normalize()
    : new Vector3(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch));
  return new Ray(origin, direction);
}

test('the opening corner faces the kit with a clear walk to the workbench', () => {
  assert.ok(wakeSpot.x < -6 && wakeSpot.z > 6);
  const box = new Vector3(island.bench, island.top + 0.09, 0.13);
  assert.ok(sight(wakeSpot).distanceToPoint(box) < 0.4);
  const player = { ...wakeSpot };
  const blocks = roomObstacles({});
  for (let i = 0; i < 84; i++) walk(player, 0, 1, 0.1, blocks);
  assert.ok(Math.hypot(player.x - box.x, player.z - box.z) < 1.8);
});

test('the returning player faces the workbench and each viewpoint faces its own station', () => {
  const empty = targets([], []);
  assert.equal(findTarget(sight(spawn), empty)?.kind, 'bench');
  for (const [kind, view] of Object.entries(viewpoints)) {
    assert.equal(findTarget(sight(view), empty)?.kind, kind);
  }
  assert.equal(findTarget(sight(spawn, [island.laptop, 1.015, -0.18]), empty)?.kind, 'laptop');
  assert.equal(findTarget(sight(spawn, [island.paint, 0.92, 0]), empty)?.kind, 'paint');
  assert.equal(findTarget(sight(spawn, [photo.x, 1.24, photo.z + 1.11]), empty)?.kind, 'photo');
  assert.equal(findTarget(sight(spawn, [collection.display, 1.5, collection.z]), empty)?.kind, 'display');
});

test('only multi-page shelves have switches, and their physical signs route to the right page', () => {
  assert.deepEqual(shelfSwitches('shelf', 0, 1), []);
  assert.deepEqual(shelfSwitches('display', 0, 0), []);
  const switches = [...shelfSwitches('shelf', 0, 3), ...shelfSwitches('display', 3, 4)];
  const zones = targets(Array(8).fill({}), Array(6).fill({}), switches);
  assert.deepEqual(switches.map(s => s.page), [2, 1, 2, 0]);
  for (const control of switches) {
    const hit = findTarget(sight(viewpoints[control.area], control.position), zones);
    assert.equal(hit.kind, 'switch');
    assert.equal(hit.control, control);
    assert.equal(hit.item, null);
  }
});

test('all boxes and models can be picked by looking directly at their physical locations', () => {
  const boxes = Array.from({ length: 8 }, (_, id) => ({ id }));
  const models = Array.from({ length: 6 }, (_, id) => ({ id }));
  const zones = targets(boxes, models);
  for (const [i, box] of boxes.entries()) {
    assert.equal(findTarget(sight(viewpoints.shelf, rackPosition(i)), zones)?.item, box);
  }
  for (const [i, model] of models.entries()) {
    const pos = plinth(i);
    pos[1] += 0.12;
    assert.equal(findTarget(sight(viewpoints.display, pos), zones)?.item, model);
  }
});

test('walking is relative to view, diagonal speed is bounded and furniture stops movement', () => {
  const p = { x: 0, z: 2, yaw: Math.PI / 2 };
  walk(p, 0, 1, 0.1);
  assert.ok(Math.abs(p.x + 0.1) < 1e-9);
  p.yaw = 0;
  walk(p, 1, 1, 0.1);
  assert.ok(Math.abs(Math.hypot(p.x + 0.1, p.z - 2) - 0.1) < 1e-9);
  for (let i = 0; i < 80; i++) walk(p, 0, 1, 0.1);
  assert.ok(p.z > island.depth / 2 && p.z < 1.05);
  const edge = p.z;
  walk(p, 1, 1, 0.15);
  assert.ok(p.x > 0 && p.z === edge);
  for (let i = 0; i < 100; i++) walk(p, 1, 0, 0.1);
  assert.equal(p.x, halfRoom - 0.25);
});

test('both aisles lead past the island, and the rear furniture blocks walking', () => {
  for (const side of [-1, 1]) {
    const p = { x: 3.2 * side, z: 2, yaw: 0 };
    for (let i = 0; i < 40; i++) walk(p, 0, 1, 0.1);
    assert.ok(p.z < -1.9);
    for (let i = 0; i < 32; i++) walk(p, -side, 0, 0.1);
    assert.ok(Math.abs(p.x) < 0.01);
    for (let i = 0; i < 20; i++) walk(p, 0, -1, 0.1);
    assert.ok(p.z < -island.depth / 2);
  }
  for (const view of [viewpoints.shelf, viewpoints.display, viewpoints.photo]) {
    const p = { ...view };
    for (let i = 0; i < 40; i++) walk(p, 0, 1, 0.1);
    assert.ok(p.z < view.z && p.z > (view === viewpoints.photo ? photo.z + 1.11 : collection.z + 0.3));
  }
});

test('the simplified paint rack keeps all eight brush colours selectable', () => {
  const colors = new Set();
  for (let i = 0; i < 8; i++) {
    colors.add(paintAt(sight(seats.paint, [island.paint + (i - 3.5) * 0.124, 0.939, -0.43])));
  }
  assert.equal(colors.size, 8);
  assert.ok(!colors.has(undefined));
});
