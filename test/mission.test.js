import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { missionPoint, recipient, showMission } from '../src/room/mission.js';
import { at } from '../src/room/sandbox.js';
import { displays } from '../src/room/shop/aisles.js';
import { deliverySpot, freightKey, jobAction, jobGuide, jobStock, packageKey, restockCarton, stockKey } from '../src/room/shop/jobs.js';
import { counter, machines, shop, streetDoor } from '../src/room/shop/layout.js';
import { stock } from '../src/room/shop/stock.js';

const models = Array.from({ length: 8 }, (_, i) => ({ slug: 'kit-' + i, name: 'Kit ' + i, coverAspect: 1.6 }));
const goods = (job, layout = {}) => jobStock(stock(models, layout), {
  job, vacancies: job.batch ?? (job.slot ? [job.slot] : []),
}, layout);

test('find points to the reserved product until either hand holds a valid copy', () => {
  const job = { kind: 'find', item: 'shop:rack:1:1:1' };
  const items = goods(job);
  const requested = items.find(o => o.reserved);
  const copy = items.find(o => o.pickup && !o.reserved);
  const wrong = items.find(o => o.type === 'mini' && o.kit === requested.kit);
  const guide = (...hands) => jobGuide(job, models, items, ...hands);
  assert.equal(guide(wrong).object, requested);
  assert.equal(guide(copy).areas[0].pos.z, counter.z);
  assert.match(guide(wrong, copy).goal, /Swap hands/);
  assert.deepEqual(guide(wrong, copy).areas, guide(copy).areas);
  assert.equal(guide().object, requested);
  const legacy = { kind: 'find', slug: requested.kit.slug };
  const box = jobGuide(legacy, models, items).object;
  assert.equal(jobAction(legacy, box, null, counter), 'find');
});

test('single and batch refills mark exactly the empty slots, including nonadjacent gaps', () => {
  const slot = 'shop:book:0:3';
  for (const batch of [undefined, [slot, 'shop:book:0:0', 'shop:book:0:6']]) {
    const job = { kind: 'restock', slot, batch };
    const items = goods(job);
    const { object } = jobGuide(job, models, items);
    assert.equal(object.key, batch ? restockCarton : slot);
    assert.ok(object.atCheckout);
    const { areas } = jobGuide(job, models, items, object);
    assert.deepEqual(areas.map(a => a.pos), (batch ?? [slot]).map(key => displays.get(key).home));
    for (const area of areas) assert.equal(jobAction(job, object, null, area.pos), 'restock');
  }
});

test('shop freight arrives beside the street door while purchases stay in the workshop', () => {
  const job = { kind: 'freight', unpacked: false };
  const items = jobStock(stock(models, {}), { job, delivery: 'chair' }, {});
  const purchase = items.find(o => o.key === packageKey);
  assert.deepEqual(purchase.pos, deliverySpot());
  assert.ok(purchase.pos.x < shop.left);
  const { pos, size } = jobGuide(job, models, items).object;
  assert.ok(pos.x + size[0] / 2 < streetDoor.x - streetDoor.half);
  assert.ok(pos.z + size[2] / 2 < streetDoor.z);
  assert.ok(Math.hypot(pos.x - streetDoor.x, pos.z - streetDoor.z) < 2);
  const nearby = { 'cardboard:6:0': at(11.59, 0, 7.41) };
  assert.deepEqual(jobGuide(job, models, goods(job, nearby)).object.pos, pos);
  const stack = { 'cardboard:5:0': at(12.55, 0, 7.41) };
  const alternate = jobGuide(job, models, goods(job, stack)).object;
  assert.ok(alternate.pos.z + size[2] < stack['cardboard:5:0'].z);
  const moved = at(15, 0, 3);
  assert.deepEqual(jobGuide(job, models, goods(job, { [freightKey]: moved })).object.pos, moved);
  job.unpacked = true;
  assert.deepEqual(jobGuide(job, models, goods(job)).object.pos, pos);
});

test('freight advances from the carton to its loose kit and the correct Staff Picks space', () => {
  const job = { kind: 'freight', unpacked: false };
  const carton = jobGuide(job, models, goods(job)).object;
  assert.equal(carton.key, freightKey);
  assert.equal(jobGuide(job, models, [carton], carton).areas, undefined);
  job.unpacked = true;
  const items = goods(job, { [stockKey]: at(5, 0, -1) });
  const kit = jobGuide(job, models, items).object;
  assert.equal(kit.key, stockKey);
  const { areas } = jobGuide(job, models, items, kit);
  assert.deepEqual(areas[0].pos, displays.get(stockKey).home);
  assert.equal(jobAction(job, kit, null, areas[0].pos), 'freight');
  assert.match(jobGuide(job, models, items, null, kit).goal, /Swap hands/);
});

test('coffee guides preparation, a dropped cup and an eligible visitor', () => {
  const job = { kind: 'coffee' };
  const empty = goods(job, { 'shop:empty:1:1': at(0, 0, 0) });
  assert.equal(jobGuide(job, models, empty).areas[0].pos.x, machines[1].x);
  assert.match(jobGuide(job, models, empty, null, null, [1]).goal, /Pour/);
  const items = goods(job, { 'shop:snack:1:2': at(12, 1, 1) });
  const cup = jobGuide(job, models, items).object;
  assert.equal(cup.key, 'shop:snack:1:2');
  const guide = jobGuide(job, models, items, cup);
  assert.ok(guide.serve);
  const player = at(0, 1.5, 0);
  const nearest = { x: 2, z: 0, name: 'Jo' }, aimed = { x: 3, z: 0, name: 'Ren' };
  const others = ['sleep', 'clerk', 'customer', 'cat', 'outside'].map(key => ({ x: 1, z: 0, [key]: true }));
  const people = [...others, aimed, nearest];
  assert.equal(recipient(guide, people, player), nearest);
  assert.equal(recipient(guide, people, player, aimed), aimed);
  assert.equal(recipient({ client: 'Ren' }, people, player), aimed);
  assert.equal(recipient(guide, others, player), undefined);
});

test('the marker turns the right way behind the camera and tracks live positions without framing obstructions', () => {
  const size = { width: 800, height: 500 };
  const camera = new PerspectiveCamera(56, size.width / size.height, 0.04, 34);
  const project = (x, y, z) => missionPoint(camera, size, new Vector3(x, y, z), 70);
  assert.equal(project(-2, 0, 1).side, 'left');
  assert.equal(project(2, 0, 1).side, 'right');
  assert.equal(project(0, 5, -1).side, 'up');
  assert.equal(project(0, -5, -1).side, 'down');
  const object = { size: [0.4, 0.4, 0.3], pos: at(1, 0, 1) };
  let pos = at(0, 0, -3), path;
  const player = {
    arrow: { dataset: {}, style: {} },
    corners: { getAttribute: () => path, setAttribute: (_, d) => { path = d; } },
    physics: { pose: () => pos, cast: () => ({ object }) },
  };
  const draw = () => showMission(player, { object }, null, camera, size, 70);
  draw();
  assert.match(path, /^M/);
  player.physics.cast = () => ({ object: {} });
  draw();
  assert.equal(path, '');
  assert.equal(player.arrow.textContent, '3 m');
  pos = at(-4, 0, 1);
  draw();
  assert.equal(player.arrow.dataset.side, 'left');
});
