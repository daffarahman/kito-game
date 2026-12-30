import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { renderDpr } from '../src/render/quality.js';
import { spawn } from '../src/room/navigation.js';
import { createPhysics, dt, physicsReady } from '../src/room/physics.js';
import { at, boxHome } from '../src/room/sandbox.js';
import { around, clear, distance, route, visible } from '../src/room/visitors/routes.js';
import { createTour, interests } from '../src/room/visitors/tour.js';

await physicsReady;

const model = {
  key: 'car:model', type: 'model', pos: boxHome, size: [0.6, 0.2, 0.4],
  ids: ['body', 'door'], item: { id: 'car', model: { category: 'car', partIds: ['body', 'door'] } },
};

test('routes go around the island, stations and temporary obstructions', () => {
  const start = { x: 0, z: 3 }, end = { x: 0, z: -3 };
  const prop = around({ x: 3.5, z: 1.5 }, 0.8);
  assert.equal(visible(start, end), false);
  const path = route(start, end, [prop]);
  assert.ok(path.length > 1);
  let prev = start;
  for (const p of path) {
    assert.ok(visible(prev, p) && visible(prev, p, [prop]));
    prev = p;
  }
  assert.deepEqual(prev, end);
  for (const [x, z] of [[0, 0], [-5.8, -6], [5, -7], [8, 0]]) assert.equal(route(start, { x, z }), null);
});

test('visitors keep moving after crossing paths without clipping or crowding the player', () => {
  let seed = 128;
  const tour = createTour(() => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const { people } = tour, room = interests([]);
  const idle = people.map(() => 0);
  for (let i = 0; i < 9000; i++) {
    const before = people.map(({ x, z }) => ({ x, z }));
    tour.step(1 / 30, spawn, room);
    people.forEach((p, j) => {
      assert.ok(clear(p) && distance(p, spawn) > 0.88);
      for (const q of people) if (p !== q) assert.ok(distance(p, q) >= 0.68);
      const travel = distance(before[j], p);
      assert.ok(travel <= p.pace / 30 + 1e-6);
      idle[j] = travel > 0.0001 ? 0 : idle[j] + 1;
      assert.ok(idle[j] < 12 * 30, 'stalled on a route');
    });
  }
});

test('visitors notice actual builds, reprioritize new actions and recover after a hit', () => {
  const tour = createTour(() => 0);
  const room = interests([model]);
  const p = tour.people[0];
  p.visible = true;
  for (let i = 0; i < 12; i++) tour.step(0.1, spawn, room);
  assert.match(tour.speech.text, /wheels/);
  assert.ok(p.tilt > 0 && p.lean > 0);
  assert.ok(!interests([model], model).stops.some(s => s.object === model));
  tour.react('fit', model, model.pos);
  assert.match(tour.speech.text, /clicked/);
  tour.react('complete', model, model.pos);
  assert.match(tour.speech.text, /last piece/);
  tour.react('hit', model, spawn, p);
  tour.react('cut', model, model.pos);
  assert.equal(tour.speech.person, p);
  assert.equal(p.flinch, 1);
  assert.match(tour.speech.text, /Ow/);
  const sight = new Ray(new Vector3(p.x, 1.5, p.z + 2), new Vector3(0, 0, -1));
  assert.ok(tour.obscures(sight, 4));
  assert.ok(!tour.obscures(sight, 1));
  for (let i = 0; i < 40; i++) tour.step(0.1, spawn, room);
  assert.equal(tour.speech, null);
  assert.equal(p.flinch, 0);
});

test('a throw reacts once on impact or a close pass, never on a wide miss or normal drop', t => {
  for (const [x, throwing, expected] of [[0, true, ['hit']], [0.59, true, ['miss']], [1.2, true, []], [0, false, []]]) {
    const sim = createPhysics();
    t.after(() => sim.dispose());
    const visitor = { x: 0, z: 0, height: 1.7 };
    const jar = { key: 'paint', type: 'paint', size: [0.092, 0.114, 0.092], pos: at(x, 1.2, 2) };
    const reactions = [];
    sim.sync([jar]);
    sim.visitors([visitor], (person, kind, object) => {
      assert.equal(person, visitor);
      assert.equal(object, jar);
      reactions.push(kind);
    });
    sim.release(jar.key, null, throwing ? { x: 0, y: 0, z: -1 } : null);
    for (let i = 0; i < 240; i++) sim.step(dt);
    assert.deepEqual(reactions, expected);
    assert.ok(!sim.cast(new Ray(new Vector3(0, 1, 1), new Vector3(0, 0, -1)), 2));
  }
});

test('the observer follows the newly joined section, even when its key changes', () => {
  const tour = createTour(() => 0.42);
  const watcher = tour.people[0];
  watcher.visible = true;
  tour.step(0.1, spawn, interests([]));
  const build = { ...model, key: 'car:model:door', pos: at(-0.1, 0.84, 0) };
  const room = interests([build]);
  tour.react('fit', model, build.pos);
  for (let i = 0; i < 38; i++) tour.step(0.1, spawn, room);
  assert.equal(watcher.stop.object, build);
  assert.ok(watcher.path.length);
  tour.react('miss', model, { x: 1, z: 2 }, watcher);
  tour.step(0.1, spawn, room);
  assert.ok(Number.isFinite(watcher.tilt));
});

test('native resolution preserves every device pixel even under load', () => {
  for (const dpr of [1, 1.25, 2, 3]) {
    assert.equal(renderDpr(2560, 1440, dpr, 3, 'native'), dpr);
  }
});

test('fixed render resolutions stay put under load, and Auto retains adaptive quality', () => {
  for (const h of [240, 360, 480, 720]) {
    assert.equal(Math.round(900 * renderDpr(1440, 900, 2, 3, h)), h);
  }
  assert.ok(renderDpr(1440, 900, 2, 3, 0) < renderDpr(1440, 900, 2, 0, 0));
});
