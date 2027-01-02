import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { spawn } from '../src/room/navigation.js';
import { food } from '../src/room/shop/layout.js';
import { createTour, interests } from '../src/room/visitors/tour.js';

function setup() {
  const tour = createTour(() => 0.42, { lift: () => false });
  const room = interests([]);
  const advance = seconds => {
    for (let i = 0; i < seconds * 10; i++) tour.step(0.1, spawn, room);
  };
  advance(0.1);
  return { tour, advance };
}

test('aiming picks the nearest visible body and follows the sleeping bags in both rooms', () => {
  const { tour } = setup();
  const [first, second] = tour.people;
  const ray = new Ray(new Vector3(first.x, 1.45, first.z + 2), new Vector3(0, 0, -1));
  Object.assign(second, { x: first.x, z: first.z + 1 });
  assert.equal(tour.target(ray).person, second);
  assert.equal(tour.target(ray, 0.3), null);
  for (const p of tour.people.filter(p => p.camping)) {
    for (const offset of p.sleep ? [-0.7, 0, 0.73] : [0, 0.68]) {
      const origin = new Vector3(p.x, 1.6, p.z + Math.cos(p.yaw) * offset);
      assert.equal(tour.target(new Ray(origin, new Vector3(0, -1, 0))).person, p);
    }
    assert.equal(tour.target(new Ray(new Vector3(p.x, 5.8, p.z), new Vector3(0, -1, 0))), null);
  }
});

test('walkers stop for a chat, keep their route, and resume while other visitors keep moving', () => {
  const { tour, advance } = setup();
  const walker = tour.people[1], other = tour.people[2];
  const { x, z, stop } = walker, before = other.x;
  const page = tour.talk(walker);
  assert.match(page.choices[0], /headed/);
  advance(4);
  assert.equal(tour.speaker, walker);
  assert.equal(tour.speech, null);
  assert.equal(walker.stop, stop);
  assert.deepEqual([walker.x, walker.z, walker.speed], [x, z, 0]);
  assert.notEqual(other.x, before);
  const first = page.choose(0);
  assert.deepEqual(first.choices, page.choices.slice(1));
  const last = first.choose(0);
  assert.equal(last.choices.length, 1);
  assert.equal(last.choose(0), null);
  tour.endTalk();
  advance(2);
  assert.ok(Math.hypot(walker.x - x, walker.z - z) > 0.1);
});

test('whispering and leaving preserve a nap, waking a camper leads to seated dialogue', () => {
  const { tour, advance } = setup();
  const sleeper = tour.people.find(p => p.sleep);
  const page = tour.talk(sleeper), whisper = page.choose(1);
  advance(50);
  assert.equal(sleeper.sleep, 1);
  assert.equal(whisper.choose(1), null);
  tour.endTalk();
  const again = tour.talk(sleeper);
  assert.notEqual(again.line, page.line);
  const awake = again.choose(0);
  assert.equal(awake.choices.length, 3);
  advance(3);
  assert.equal(sleeper.sleep, 0);
  assert.equal(sleeper.rest, 1);
  tour.endTalk();
  advance(1);
  assert.equal(sleeper.sleep, 0);
  const sitting = tour.talk(sleeper);
  assert.ok(!sitting.choices.includes(page.choices[0]));
  assert.equal(sitting.choose(-1), null);
});

test('cashier keeps sleeping until asked to wake and stays awake for a long conversation', () => {
  const { tour, advance } = setup();
  const clerk = tour.people.find(p => p.clerk);
  clerk.lastInteraction = -200;
  advance(5);
  assert.ok(tour.cashierAsleep);
  const sleep = tour.talk();
  advance(1);
  assert.ok(tour.cashierAsleep);
  const awake = sleep.choose(0);
  assert.match(awake.line, /help|shift/);
  advance(185);
  assert.equal(clerk.rest, 0);
  tour.endTalk();
  assert.equal(clerk.lastInteraction, tour.time);
  clerk.lastInteraction = -200;
  advance(5);
  assert.ok(tour.cashierAsleep);
  assert.match(tour.talk(clerk, true).line, /help|shift/);
  advance(3);
  assert.equal(clerk.rest, 0);
});

test('a chat cannot time out a delivery or finish an interrupted meal', () => {
  const { tour, advance } = setup();
  const p = tour.people[0];
  p.parcel = { object: { name: 'Test kit' }, destination: { x: 5 }, since: tour.time };
  const delivery = tour.talk(p);
  assert.match(delivery.choose(0).line, /Test kit/);
  advance(40);
  assert.ok(tour.time - p.parcel.since < 0.01);
  tour.endTalk();
  p.parcel = null;
  for (const [product, name] of food.entries()) {
    p.snack = { product, started: tour.time, lift: 0, toss: 0 };
    const meal = tour.talk(p);
    assert.ok(meal.choices[0].includes(product ? name : 'noodles'));
    advance(8);
    assert.ok(!p.snack.finished && tour.time - p.snack.started < 0.01);
    tour.endTalk();
  }
});

test('recent reactions take priority, then the current exhibit and a fresh topic are available', () => {
  const { tour, advance } = setup();
  const p = tour.people[0];
  tour.react('miss', { type: 'box' }, spawn, p);
  assert.match(tour.talk(p).choices[0], /Sorry/);
  advance(4);
  tour.endTalk();
  p.stop = { object: { type: 'sample', kit: { name: 'Sopwith Camel' } } };
  const page = tour.talk(p);
  assert.match(page.line, /Sopwith Camel/);
  tour.endTalk();
  assert.notEqual(tour.talk(p).choices[1], page.choices[1]);
  tour.endTalk();
  p.stop = { id: 'display' };
  assert.match(tour.talk(p).choices[0], /arrange/);
  tour.endTalk();
  tour.react('display', { item: { id: 'test', model: { name: 'Sopwith Camel', category: 'aircraft' } } }, spawn, p);
  assert.match(tour.talk(p).line, /finished|last piece/);
});

test('builders can explain the current part, discuss their kit and talk about taking it home', () => {
  const tour = createTour(() => 0, { lift: () => false });
  const p = tour.people[4];
  const kit = { category: 'car', partIds: ['body', 'wheel'], parts: { wheel: { name: 'Front wheel' } } };
  p.build = { object: { kit, name: 'Test car' }, stage: 'work', elapsed: 3, count: 2, interval: 1 };
  const chat = tour.talk(p);
  assert.match(chat.choose(0).line, /1 of 2 pieces fitted.*Front wheel/);
  tour.endTalk();
  p.build.stage = 'leave';
  const done = tour.talk(p);
  assert.match(done.line, /Test car.*home/);
  assert.match(done.choose(0).line, /shelf/);
});
