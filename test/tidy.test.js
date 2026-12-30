import test from 'node:test';
import assert from 'node:assert/strict';
import { at } from '../src/room/sandbox.js';
import { cardboardBoxes, scatterBoxes, stackBoxes } from '../src/room/cardboard.js';
import { createPhysics, physicsReady } from '../src/room/physics.js';
import { stock } from '../src/room/shop/stock.js';
import { tidyRoom } from '../src/room/tidy.js';

await physicsReady;
const models = Array.from({ length: 8 }, (_, i) => ({ name: 'Kit ' + i, coverAspect: 1.6 }));

test('Tidy up rehangs mini kits, restores stock and clears disposable items without touching either hand or couriers', t => {
  const physics = createPhysics([]);
  t.after(() => physics.dispose());
  const layout = { 'shop:empty:0:1': at(0, 1, 0), 'shop:snack:1:1': at(2, 1, 4), 'shop:snack:3:1': at(3, 1, 4) };
  const goods = stock(models, layout);
  const mini = goods.find(o => o.type === 'mini');
  const carton = goods.find(o => o.carry);
  const hand = goods.find(o => o.type === 'catalog');
  const sample = goods.find(o => o.type === 'sample');
  const all = [mini, carton, hand, sample, ...goods.filter(o => !o.home)];
  const hands = [hand.key, 'shop:snack:3:1'];
  physics.sync(all, [mini.key, ...hands]);
  physics.release(mini.key);
  physics.sync(all, hands);
  assert.ok(physics.lift(carton));
  physics.reset(sample.key, at(1, 0, 3));
  physics.reset(mini.key, at(1, 1, 0));
  const changes = tidyRoom(all, physics, hands, [], []);
  for (const key of [mini.key, sample.key, 'shop:empty:0:1', 'shop:snack:1:1']) assert.equal(changes[key], null);
  for (const key of [...hands, carton.key]) assert.ok(!(key in changes));
  assert.ok(physics.borrowed(carton.key));
  assert.ok(Math.abs(physics.pose(sample).x - sample.home.x) < 0.001);
  for (let i = 0; i < 55; i++) physics.step(1 / 30);
  assert.ok(Math.abs(physics.pose(mini).y - mini.home.y) < 0.001);
});

test('stacks are stable in both rooms, avoid occupied spots, and skip binned or held boxes and ongoing builds', () => {
  const boxes = cardboardBoxes(scatterBoxes({}, () => 0.3));
  const occupant = stackBoxes(boxes, [])[boxes[0].key];
  const kit = [{ key: 'open', type: 'box', open: true }, { key: 'closed', type: 'box' }, { key: 'work', type: 'model' }];
  const physics = { borrowed: () => false, reset() {}, pose: () => at(1, 0.83, 0) };
  const changes = tidyRoom([...boxes, ...kit], physics, [boxes[0].key], [boxes[1]], [occupant]);
  assert.deepEqual(Object.keys(changes).length, boxes.length - 1);
  assert.equal(changes.closed, null);
  for (const key of ['open', 'work', boxes[0].key, boxes[1].key]) assert.ok(!(key in changes));
  const piles = new Map();
  for (const box of boxes.slice(2)) {
    const { x, y, z, yaw } = changes[box.key];
    assert.equal(x >= 8, box.room === 1);
    assert.ok(Math.hypot(x - occupant.x, z - occupant.z) >= 0.9);
    assert.equal(yaw, 0);
    const key = x + '/' + z;
    if (!piles.has(key)) piles.set(key, []);
    piles.get(key).push({ y, size: box.size });
  }
  for (const pile of piles.values()) {
    pile.sort((a, b) => a.y - b.y);
    assert.ok(pile.length <= 3);
    assert.equal(pile[0].y, 0);
    for (let i = 1; i < pile.length; i++) {
      assert.equal(pile[i].y, pile[i - 1].y + pile[i - 1].size[1]);
      assert.ok(pile[i].size[0] <= pile[i - 1].size[0]);
    }
  }
});
