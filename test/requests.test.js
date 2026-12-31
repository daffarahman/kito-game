import test from 'node:test';
import assert from 'node:assert/strict';
import { finishJob, jobPay, newCareer, readyToDeliver, sell, shopSale, startJob, validCareer } from '../src/economy.js';
import { clerk, counter, gallery, miniRack, rack, streetDoor } from '../src/room/shop/layout.js';
import { displays, pickupSpot, saleSlot } from '../src/room/shop/aisles.js';
import { jobAction, jobStock, objective, stockKey } from '../src/room/shop/jobs.js';
import { stock } from '../src/room/shop/stock.js';
import { createPhysics, physicsReady } from '../src/room/physics.js';
import { spawn } from '../src/room/navigation.js';
import { seatedView } from '../src/room/playerSeats.js';
import { seats } from '../src/room/visitors/seating.js';
import { distance, route } from '../src/room/visitors/routes.js';
import { makeRequest, requestPage, shortage } from '../src/room/visitors/requests.js';
import { createTour, interests } from '../src/room/visitors/tour.js';

await physicsReady;
const models = Array.from({ length: 8 }, (_, i) => ({
  slug: i ? 'kit-' + i : 'sopwith-camel', name: 'Kit ' + i, coverAspect: 1.6,
  category: i >= 6 ? 'car' : 'aircraft', partIds: ['a', 'b', 'c', 'd'],
}));
const goods = stock(models, {});
const regular = { name: 'Mika' }, cashier = { name: 'Cashier', clerk: true };
const options = { person: regular, career: newCareer(), models, available: () => true, goods, borrowed: () => false };
const roundTrip = c => JSON.parse(JSON.stringify(c));

test('one playable build, paint brief and fixed quote survive reload and pay only at handoff', () => {
  const available = ({ model }) => model === models[3];
  const roll = price => {
    const draws = [0, 0, 0, 0.6, 0, price];
    return makeRequest({ ...options, available }, () => draws.shift());
  };
  const offer = roll(0.9);
  assert.equal(offer.model, models[3]);
  assert.ok(offer.color);
  assert.ok(offer.pay > roll(0.1).pay);
  assert.equal(requestPage(regular, offer).choices.length, 2);
  assert.ok(requestPage(regular, offer).choices[0].includes('+$' + offer.pay));
  const id = 'kit-3.1';
  const career = roundTrip({ ...newCareer(), contract: { name: regular.name, id, color: offer.color, pay: offer.pay } });
  assert.ok(validCareer(career, models, new Set([id])));
  assert.equal(startJob(career, 'freight', models), career);
  assert.equal(makeRequest({ ...options, career }), null);
  const entry = { model: offer.model, id, kit: { fitted: offer.model.partIds, paint: {} } };
  assert.ok(!readyToDeliver(entry, career.contract));
  assert.equal(sell(career, entry), career);
  entry.kit.paint = { a: offer.color, b: offer.color, c: offer.color };
  assert.ok(readyToDeliver(entry, career.contract));
  const pickup = makeRequest({ ...options, career, delivery: entry });
  assert.equal(pickup.pay, offer.pay);
  const paid = sell(career, entry);
  assert.equal(paid.cash, offer.pay);
  assert.equal(paid.contract, null);
  assert.equal(sell(paid, entry), paid);
  assert.notEqual(makeRequest({ ...options, available: () => false }).kind, 'build');
});

test('every marketable slot has a reachable aisle, with checkout and courier stock excluded', () => {
  const room = interests(goods, null, null, {});
  assert.equal(room.forSale.filter(o => o.type === 'mini').length, 105);
  assert.equal(room.forSale.filter(o => o.type === 'sample').length, 14);
  assert.deepEqual(new Set(room.forSale.map(o => o.type)), new Set(['stock', 'sample', 'catalog', 'mini', 'paintPack']));
  for (const o of room.forSale) {
    assert.ok(route({ x: 14, z: 6.6 }, pickupSpot(o.key)), o.key);
    assert.ok(!o.carry);
  }
  for (const key of ['shop:counter:0', 'shop:clerk:plane', 'shop:mini:end:2:3', 'shop:built:2:0', stockKey])
    assert.equal(saleSlot(key), false);
});

for (const [type, fixture] of [['mini', miniRack], ['sample', gallery]]) {
  test('shoppers physically carry a ' + type + ' outside, leaving the exact spot for a paid replacement', t => {
    const item = goods.find(o => o.type === type && displays.get(o.key)?.fixture === fixture);
    const physics = createPhysics([{ width: fixture.w, height: 0.08, depth: fixture.d,
      position: [fixture.x, item.home.y - 0.04, fixture.z] }]);
    t.after(() => physics.dispose());
    let career = newCareer(), paid = false, crossed = false;
    const tour = createTour(() => 0.4, { ...physics, checkout(o) {
      career = shopSale(career, o.key);
      return true;
    } }, null, career.room);
    const room = interests([item], null, null, career.room);
    physics.sync([item]);
    for (let i = 0; i < 1800 && !career.vacancies.length; i++) {
      tour.step(0.05, spawn, room);
      const targets = new Map();
      tour.carry(targets);
      physics.step(0.05, targets);
      if (tour.people.some(p => p.parcel?.paid)) paid = true;
      if (physics.pose(item).z > streetDoor.z) crossed = true;
    }
    assert.ok(paid && crossed);
    assert.deepEqual(career.vacancies, [item.key]);
    const current = () => jobStock(stock(models, {}), career, {}).find(o => o.key === item.key);
    assert.equal(current(), undefined);
    const offer = makeRequest({ ...options, career, person: cashier }, () => 0.9);
    career = roundTrip(startJob(career, offer.kind, models, offer));
    assert.ok(validCareer(career, models, new Set()));
    const replacement = current();
    assert.equal(replacement.type, type);
    assert.ok(replacement.atCheckout && !replacement.hanging);
    assert.equal(jobAction(career.job, replacement, null, rack), null);
    assert.match(objective(career.job, models, replacement, [item.key]), new RegExp(displays.get(item.key).label));
    career = finishJob(career, jobAction(career.job, replacement, null, pickupSpot(item.key)));
    assert.deepEqual(career.vacancies, []);
    assert.equal(career.cash, offer.pay);
    assert.deepEqual(current().pos, item.home);
    if (type === 'mini') assert.ok(current().hanging);
  });
}

test('a cleared row beats scattered gaps and one carton fills only the agreed slots', () => {
  const row = displays.get('shop:mini:end:1:0').slots;
  const other = 'shop:built:0:1';
  const career = [other, ...row].reduce(shopSale, newCareer());
  const offer = makeRequest({ ...options, person: cashier, career });
  assert.match(offer.line, /whole section of Kito Minis/);
  assert.deepEqual(offer.batch, row);
  let c = roundTrip(startJob(career, offer.kind, models, offer));
  assert.equal(jobPay(c.job), offer.pay);
  assert.ok(validCareer(c, models, new Set()));
  const carton = jobStock(stock(models, {}), c, {}).find(o => o.restock);
  assert.equal(carton.type, 'cardboard');
  assert.equal(jobAction(c.job, carton, null, gallery), null);
  const sale = 'shop:book:0:1';
  c = shopSale(c, sale);
  const next = finishJob(c, jobAction(c.job, carton, null, miniRack));
  assert.equal(next.cash, offer.pay);
  assert.deepEqual(next.vacancies, [other, sale]);
  assert.equal(finishJob(next, 'restock'), next);
  assert.deepEqual(shortage(career.vacancies).missing, row);
  assert.equal(validCareer({ ...c, job: { ...c.job, batch: [row[0], other] } }, models, new Set()), false);
  assert.equal(validCareer({ ...c, job: { ...c.job, pay: -1 } }, models, new Set()), false);
});

test('a pickup protects the requested item and consumes the matching copy actually delivered', () => {
  const minis = goods.filter(o => o.type === 'mini' && o.kit === models[3]);
  const offer = makeRequest({ ...options, goods: minis, available: () => false }, () => 0);
  const career = startJob(newCareer(), offer.kind, models, offer);
  assert.equal(shopSale(career, minis[0].key), career);
  const room = interests(jobStock(stock(models, {}), career, {}), null, null, {});
  assert.ok(!room.forSale.some(o => o.key === offer.item));
  const wrong = goods.find(o => o.type === 'stock' && o.kit === models[3]);
  assert.equal(jobAction(career.job, wrong, null, counter), null);
  const paid = finishJob(career, jobAction(career.job, minis[1], null, counter), minis[1].key);
  assert.deepEqual(paid.vacancies, [minis[1].key]);
  assert.equal(paid.cash, offer.pay);
});

function visit(player = spawn, placed = {}) {
  const tour = createTour(() => 0.34, { lift: () => false }, null, placed);
  const room = interests(goods, null, null, placed);
  const context = { career: newCareer(), free: true, onInvite: i => { context.invitation = i; } };
  function advance(seconds, until = () => false) {
    for (let i = 0; i < seconds * 20 && !until(); i++) tour.step(0.05, player, room, context);
  }
  return { tour, context, advance };
}

test('visitors wait while busy, approach in person, then the same client comes to collect', () => {
  const { tour, context, advance } = visit();
  context.free = false;
  advance(30);
  assert.ok(!tour.invitation);
  context.free = true;
  advance(35, () => tour.invitation);
  const { person } = context.invitation;
  assert.ok(!person.clerk && !person.customer && distance(person, spawn) < 2.35);
  tour.talk(person);
  advance(24);
  assert.equal(tour.invitation.person, person);
  tour.endTalk();
  context.career.contract = { name: person.name, id: 'kit-3.1', color: null };
  advance(70);
  assert.equal(context.invitation, null);
  context.ready = true;
  advance(45, () => tour.invitation);
  assert.equal(tour.invitation.person, person);
  tour.talk(person);
  tour.endTalk();
  advance(15);
  assert.equal(tour.invitation, null);
});

test('a seated player can ignore a request and the visitor moves on without starting work', () => {
  const { tour, context, advance } = visit(seatedView(seats[0]), { north1: 'chair' });
  advance(40, () => tour.invitation);
  const { person } = context.invitation;
  advance(23);
  assert.ok(!tour.invitation && !person.calling);
  assert.deepEqual(context.career, newCareer());
});

test('a shortage waits for the active job, then the cashier walks to the player and back to the register', () => {
  const { tour, context, advance } = visit();
  const row = displays.get('shop:built:1:2').slots;
  context.career = startJob(row.reduce(shopSale, newCareer()), 'coffee', models);
  advance(32);
  assert.ok(!tour.cashierAway && !tour.invitation);
  context.career = finishJob(context.career, 'coffee');
  advance(48, () => tour.invitation);
  const { person } = context.invitation;
  assert.ok(person.clerk && tour.cashierAway && distance(person, spawn) < 2.35);
  tour.talk(person);
  tour.endTalk();
  advance(45, () => !tour.cashierAway);
  assert.ok(!tour.cashierAway && distance(person, clerk) < 0.02);
  assert.equal(context.invitation, null);
});
