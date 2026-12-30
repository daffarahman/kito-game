import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { createCat } from '../src/room/visitors/cat.js';
import { createTour, interests } from '../src/room/visitors/tour.js';
import { cushionHeight, spawn } from '../src/room/navigation.js';
import { taken } from '../src/room/playerSeats.js';
import { seats } from '../src/room/visitors/seating.js';

test('cat meows without a prompt, responds only with meows and pauses for dialogue', () => {
  const cat = createCat(() => 0.5);
  const tour = createTour(() => 0.5, null, cat);
  const room = interests([]);
  const run = seconds => { for (let i = 0; i < seconds * 30; i++) tour.step(1 / 30, spawn, room); };
  cat.visible = true;
  run(1);
  assert.equal(tour.speech.person, cat);
  assert.equal(tour.speech.text, 'meow meow');
  const ray = new Ray(new Vector3(cat.x, 1.4, cat.z), new Vector3(0, -1, 0));
  assert.equal(tour.target(ray, 0.3), null);
  assert.equal(tour.target(ray).person, cat);
  const { x, z } = cat;
  let line = tour.talk(cat);
  for (const index of [0, 1, 1, 0]) {
    assert.equal(line.line, 'meow meow');
    assert.match(line.choices[index], /\?$/);
    const next = line.choose(index);
    assert.notDeepEqual(next.choices, line.choices);
    line = next;
  }
  run(3);
  assert.equal(tour.speaker, cat);
  assert.deepEqual([cat.x, cat.z], [x, z]);
  assert.equal(line.choose(2), null);
  tour.endTalk();
  run(3);
  assert.ok(cat.x > x + 0.5);
});

test('cat hops onto a free cushion, reserves it, and waits for a clear landing before hopping off', () => {
  const cat = createCat(() => 0.2);
  const stop = seats[1];
  Object.assign(cat, { x: stop.x, z: stop.z, stop, yaw: Math.PI });
  const tick = (n, player = spawn) => {
    for (let i = 0; i < n; i++) cat.step(0.05, i * 0.05, player, [], [], null);
  };
  tick(6);
  assert.ok(cat.jump && cat.y > 0);
  tick(58);
  assert.equal(cat.sit, 1);
  assert.equal(cat.y, cushionHeight);
  assert.equal(taken(stop, [cat]), true);
  tick(330, stop);
  assert.equal(cat.y, cushionHeight);
  tick(16);
  assert.equal(cat.y, 0);
  assert.equal(taken(stop, [cat]), false);
});

test('only free-handed visitors stop to pet the cat and both resume their route', () => {
  const cat = createCat(() => 0.1);
  const tour = createTour(() => 0.5, null, cat);
  const guest = tour.people[0];
  const room = interests([]);
  Object.assign(cat, { x: guest.x + 0.73, z: guest.z, wait: 1.2 });
  const busy = { ...guest, snack: {} };
  cat.step(0.05, 1, spawn, [busy], [], null);
  assert.ok(!busy.pet);
  for (let i = 0; i < 90; i++) tour.step(1 / 30, spawn, room);
  assert.ok(guest.pet.bend > 0.95 && guest.lowered > 0.35 && cat.arch > 0.9);
  assert.equal(tour.speech.text, 'meow meow');
  for (let i = 0; i < 140; i++) tour.step(1 / 30, spawn, room);
  assert.equal(guest.pet, null);
  assert.equal(guest.lowered, 0);
  assert.ok(cat.arch < 0.01 && cat.path.length);
});
