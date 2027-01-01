import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { island, spawn } from '../src/room/navigation.js';
import { createPhysics, dt, physicsReady } from '../src/room/physics.js';
import { at } from '../src/room/sandbox.js';
import { door } from '../src/room/shop/layout.js';

await physicsReady;

const desk = { furniture: 'desk1', width: 4, depth: 2, height: 0.12, position: [0, island.top - 0.06, -2] };
const carton = () => ({ key: 'carton', type: 'cardboard', size: [0.5, 0.42, 0.55], pos: at(0, 0, -1) });

function room(t, solids, pose = at(0, spawn.y, 0)) {
  const sim = createPhysics(solids);
  t.after(() => sim.dispose());
  function advance(seconds, { jump, ...input } = {}) {
    let moving;
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      moving = sim.step(dt, undefined, { pose, ...input, jump: jump && i === 0 });
    }
    return moving;
  }
  return { sim, pose, advance };
}

test('walking accelerates relative to the view, limits diagonal speed and brakes on release', t => {
  const { pose, advance, sim } = room(t);
  pose.yaw = Math.PI / 2;
  advance(0.05, { forward: 1 });
  assert.ok(pose.x < -0.01 && pose.x > -0.05 && Math.abs(pose.z) < 0.001);
  advance(0.95, { forward: 1 });
  const before = pose.x;
  advance(0.3);
  assert.ok(pose.x < before && Math.abs(pose.x + 2.18) < 0.03);
  assert.equal(sim.playerMoving, false);
  const diagonal = room(t);
  diagonal.advance(1, { forward: 1, right: 1 });
  diagonal.advance(0.3);
  assert.ok(Math.abs(Math.hypot(diagonal.pose.x, diagonal.pose.z) + pose.x) < 0.02);
});

test('a sleeping carton can be aimed at, pushed and saved without the player intercepting rays', t => {
  const { pose, sim, advance } = room(t);
  const box = carton();
  sim.sync([box]);
  assert.equal(advance(3), false);
  const eye = new Vector3().copy(pose);
  const ray = new Ray(eye, new Vector3(0, 0.2, -1).sub(eye).normalize());
  assert.equal(sim.cast(ray).object, box);
  advance(0.8, { forward: 1 });
  const pushed = sim.pose(box).z;
  assert.ok(pushed < -1.9 && pushed < pose.z - 0.45);
  assert.equal(advance(3), false);
  assert.ok(sim.changes(true).carton.z < pushed);
});

test('jump survives a short frame, ignores a second press in the air and lands under gravity', t => {
  const { pose, sim, advance } = room(t);
  advance(0.1);
  sim.step(dt / 2, undefined, { pose, jump: true });
  assert.ok(sim.playerMoving);
  advance(0.44);
  assert.equal(sim.grounded, false);
  assert.ok(pose.y > spawn.y + 0.85 && pose.y < spawn.y + 1);
  advance(0.55, { jump: true });
  assert.ok(sim.grounded && Math.abs(pose.y - spawn.y) < 0.01);
  advance(0.2, { jump: true });
  assert.ok(pose.y > spawn.y + 0.5);
});

test('the desk blocks walking, allows sliding and supports landing and jumping again', t => {
  const { pose, sim, advance } = room(t, [desk]);
  advance(1, { forward: 1 });
  const edge = pose.z;
  assert.ok(edge < -0.7 && edge > -0.85);
  advance(0.4, { right: 1, forward: 1 });
  assert.ok(pose.x > 0.4 && Math.abs(pose.z - edge) < 0.01);
  advance(0.76, { forward: 1, jump: true });
  advance(0.5);
  assert.ok(sim.grounded && pose.z < -1.25 && Math.abs(pose.y - spawn.y - island.top) < 0.01);
  advance(0.2, { jump: true });
  assert.ok(pose.y > spawn.y + island.top + 0.5);
});

test('a player resting on a loose box lets it sleep and can jump from it', t => {
  const { sim, pose, advance } = room(t, [], at(0, spawn.y + 0.8, -1));
  const box = carton();
  sim.sync([box]);
  assert.equal(advance(4), false);
  assert.ok(sim.grounded && !sim.playerMoving);
  assert.ok(Math.abs(pose.y - spawn.y - box.size[1]) < 0.02);
  advance(0.2, { jump: true });
  assert.ok(!sim.grounded && pose.y > spawn.y + 0.9);
});

test('held items and the old location of a furniture preview stay clear of the player', t => {
  const { sim, pose, advance } = room(t, [desk]);
  const box = carton();
  box.pos = at(0, 0.25, -0.6);
  sim.sync([box], [box.key]);
  sim.previewFurniture('desk1', {});
  advance(1, { forward: 1 });
  assert.ok(pose.z < -1.9 && Math.abs(sim.pose(box).z - box.pos.z) < 0.001);
  sim.step(dt); // Leave the standing view.
  sim.previewFurniture(null, {});
  const back = at(0, spawn.y, 0);
  sim.step(0.1, undefined, { pose: back });
  assert.ok(Math.abs(back.z) < 0.001 && sim.grounded);
});

test('the sliding shop door opens before the player reaches it', t => {
  const { sim, pose } = room(t, [], at(door.x - 2.5, spawn.y, door.z));
  for (let i = 0; i < 60; i++) {
    sim.slideDoor(1 / 30, pose, []);
    sim.step(1 / 30, undefined, { pose, right: 1 });
  }
  assert.ok(pose.x > door.x + 1 && sim.grounded);
});
