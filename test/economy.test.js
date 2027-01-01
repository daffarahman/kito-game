import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { buyKit, careerKey, contractPay, finishJob, fullRoom, installPiece, kitPrice, legacyCareer, loadCareer,
  movePiece, newCareer, orderPiece, packPiece, paintSet, publishPhoto, sell, sellPacked, shopSale, startJob, stored, ownsBuild } from '../src/economy.js';
import { createSave, parseSave, previewSave, importSave, clearGame } from '../src/saves.js';
import { paintInventory, paintKits } from '../src/paintKits.js';
import { newCopy, readCollection, saveCopy } from '../src/collection.js';
import { stock } from '../src/room/shop/stock.js';
import { jobAction, jobStock, freightKey, objective, restockKey, stockKey } from '../src/room/shop/jobs.js';
import { counter, featureRack, rack } from '../src/room/shop/layout.js';
import { armchairs, deskSlots, printIds, roomObstacles, walk, workshopCamp } from '../src/room/navigation.js';
import { boxHome, keyFor, readLayout } from '../src/room/sandbox.js';
import { cardboardBoxes, scatterBoxes } from '../src/room/cardboard.js';
import { seatTarget } from '../src/room/playerSeats.js';
import { createTour, interests } from '../src/room/visitors/tour.js';

const vite = await createServer({ server: { middlewareMode: true, watch: null },
  appType: 'custom', optimizeDeps: { noDiscovery: true } });
const { models } = await vite.ssrLoadModule('/models/index.js').finally(() => vite.close());

function storage(t) {
  const items = new Map();
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => old ? Object.defineProperty(globalThis, 'localStorage', old) : delete globalThis.localStorage);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    get length() { return items.size; },
    key: i => [...items.keys()][i], getItem: k => items.get(k) ?? null,
    setItem: (k,v) => items.set(k,v), removeItem: k => items.delete(k),
  } });
  return items;
}

test('a fresh workshop has tools but no model kit or cash', t => {
  storage(t);
  const collection = readCollection(models);
  const c = loadCareer(models, collection);
  const owned = collection.filter(entry => ownsBuild(c, entry));
  assert.deepEqual(c.kits, []);
  assert.deepEqual(owned, []);
  assert.equal(c.cash, 0);
  assert.deepEqual(c.owned, ['desk', 'bin']);
  assert.deepEqual(deskSlots.filter(key => c.room[key]), ['desk1']);
  assert.ok(printIds.every(key => !c.room[key]));
  for (const key of ['mat', 'lamp', 'laptop']) assert.equal(c.room[key].surface, 'desk1');
  assert.equal(c.room.paint.surface, undefined);
  const initial = readLayout(owned[0], c.room);
  assert.deepEqual(initial, {});
  const layout = scatterBoxes(initial, () => 0.5, false);
  const cartons = cardboardBoxes(layout);
  assert.ok(cartons.length && cartons.every(box => box.room === 1));
});

test('model kits start at $100 and cost $25 more per additional 25 parts', () => {
  const price = parts => kitPrice({ partIds: Array(parts) });
  assert.equal(price(1), 100);
  assert.equal(price(50), 100);
  assert.equal(price(51), 125);
  assert.equal(price(75), 125);
  assert.equal(price(76), 150);
  assert.equal(price(125), 175);
});

test('every kit costs money and shares a wallet with paint and furniture', () => {
  for (const model of models) {
    const c = newCareer();
    const short = { ...c, cash: kitPrice(model) - 1 };
    assert.equal(buyKit(short, model), short);
    assert.equal(paintSet(c, 'metal'), c);
    assert.equal(orderPiece(c, 'bag'), c);
    const first = buyKit({ ...c, cash: 65 + 2 * kitPrice(model) }, model);
    const paid = buyKit(first, model);
    assert.equal(paid.cash, 65);
    assert.deepEqual(paid.kits, [model.slug]);
    const painted = paintSet(paintSet(paintSet(paid, 'metal'), 'basic'), 'metal');
    const delivered = orderPiece(painted, 'bag');
    assert.equal(delivered.cash, 0);
    assert.equal(delivered.delivery, 'bag');
    assert.deepEqual(delivered.room, c.room);
    assert.equal(installPiece(delivered, 'tent'), delivered);
    assert.equal(orderPiece(delivered, 'stool'), delivered);
    const installed = installPiece(delivered, 'bag2');
    assert.deepEqual(installed.room, { ...c.room, bag2: 'bag' });
    assert.equal(stored(installed, 'bag'), 0);
    const moved = installPiece(orderPiece(packPiece(installed, 'bag2'), 'bag'), 'bag4');
    assert.equal(moved.cash, 0);
    assert.deepEqual(moved.room, { ...c.room, bag4: 'bag' });
  }
});

test('four $25 delivery jobs pay for the cheapest kit on the workshop mat', t => {
  storage(t);
  let paid = newCareer();
  for (let i = 0; i < 4; i++) {
    const job = startJob(paid, 'freight', models);
    paid = finishJob(finishJob(job, 'unpack'), 'freight');
  }
  assert.deepEqual(paid.kits, []);
  const first = models.toSorted((a, b) => kitPrice(a) - kitPrice(b))[0];
  assert.equal(kitPrice(first), 100);
  const bought = buyKit(paid, first);
  const owned = readCollection(models).filter(entry => ownsBuild(bought, entry));
  assert.deepEqual(owned.map(entry => entry.id), [first.slug]);
  assert.equal(bought.cash, 0);
  assert.deepEqual(readLayout(owned[0], bought.room)[keyFor(owned[0], 'box')], boxHome);
});

test('shop work checks physical stock, destinations and one payout per job', () => {
  let c = startJob(newCareer(), 'freight', models);
  const goods = () => jobStock(stock(models, {}), c, {});
  const key = id => goods().find(o => o.key === id);
  assert.ok(key(freightKey));
  assert.equal(key(stockKey), undefined);
  assert.equal(finishJob(c, 'freight'), c);
  c = finishJob(c, jobAction(c.job, key(freightKey), null, counter));
  assert.equal(key(freightKey), undefined);
  assert.equal(jobAction(c.job, key(stockKey), null, counter), null);
  c = finishJob(c, jobAction(c.job, key(stockKey), null, featureRack));
  assert.equal(c.cash, 25);
  assert.equal(finishJob(c, 'freight'), c);
  assert.equal(startJob(c, 'restock', models), c);
  c = startJob({ ...c, vacancies: [restockKey] }, 'restock', models);
  assert.equal(key(restockKey).name.includes('Hellcat'), true);
  assert.equal(jobAction(c.job, key(restockKey), null, counter), null);
  c = finishJob(c, jobAction(c.job, key(restockKey), null, rack));
  c = startJob(c, 'find', models);
  const requested = goods().find(g => g.type === 'stock' && g.kit.slug === c.job.slug);
  assert.equal(jobAction(c.job, requested, null, rack), null);
  c = finishJob(c, jobAction(c.job, requested, null, counter));
  c = startJob(c, 'coffee', models);
  const cup = { key: 'shop:snack:1:1' };
  assert.equal(jobAction(c.job, cup, { person: { cat: true } }, rack), null);
  assert.equal(jobAction(c.job, { key: 'shop:clerk:coffee' }, { person: {} }, rack), null);
  c = finishJob(c, jobAction(c.job, cup, { person: {} }, rack));
  assert.equal(c.cash, 55);
  assert.equal(c.orders, 4);
  assert.equal(c.job, null);
});

test('successive sales survive cancellation and reload, with one replacement and payment per gap', t => {
  const items = storage(t);
  const first = 'shop:rack:1:1:4', second = 'shop:rack:1:0:3';
  let c = startJob(shopSale(newCareer(), first), 'restock', models);
  c = shopSale(c, second);
  const goods = () => jobStock(stock(models, {}), c, {});
  c = { ...c, job: null };
  assert.ok(!goods().some(o => o.key === first || o.key === second));
  items.set(careerKey, JSON.stringify(startJob(c, 'restock', models)));
  c = loadCareer(models, readCollection(models));
  assert.deepEqual(c.vacancies, [first, second]);
  for (const key of [first, second]) {
    if (!c.job) c = startJob(c, 'restock', models);
    const box = goods().find(o => o.restock);
    assert.equal(box.key, key);
    assert.match(objective(c.job, models, box), /at checkout$/);
    assert.match(objective(c.job, models, box, [null, key]), /^Swap hands/);
    assert.match(objective(c.job, models, box, [key]), /Model Kits rack$/);
    assert.deepEqual(interests([{ ...box, pos: box.home }]).forSale, []);
    c = finishJob(c, jobAction(c.job, box, null, rack));
    assert.ok(interests(goods()).forSale.some(o => o.key === key));
  }
  assert.deepEqual(c.vacancies, []);
  assert.equal(c.cash, 20);
  assert.equal(startJob(c, 'restock', models), c);
});

test('a reserved mini pickup stays available when another device sold the same item', t => {
  const items = storage(t);
  const collection = readCollection(models);
  const item = 'shop:mini:09:1:1:3';
  const career = startJob(newCareer(), 'find', models, { item, pay: 18 });
  const file = createSave({ collection, career, order: [], selectedId: collection[0].id });
  const parsed = parseSave(JSON.stringify(file), models);
  const other = 'shop:built:1:1';
  items.set(careerKey, JSON.stringify(shopSale(shopSale(newCareer(), item), other)));
  importSave(previewSave(parsed, models), models);
  const current = loadCareer(models, collection);
  assert.deepEqual(current.job, career.job);
  assert.deepEqual(current.vacancies, [other]);
  assert.equal(finishJob(current, 'find', item).cash, 18);
});

test('empty workshop has open floor, no invisible seats or campers, and a working cashier', () => {
  const chair = armchairs[0];
  const pose = { x: chair.x, z: chair.z + 1, yaw: 0 };
  const hit = { point: { ...chair, y: 0.44 }, distance: 1 };
  assert.equal(seatTarget(hit, pose, [], {}), null);
  assert.ok(seatTarget(hit, pose, [], { north1: 'leather' }));
  walk(pose, 0, 1, 1, roomObstacles({}));
  assert.equal(pose.z, chair.z);
  const visitor = room => createTour(() => 0.3, {}, null, room);
  assert.equal(visitor({}).people.filter(p => p.camping).length, 2);
  assert.equal(visitor({}).people.at(-1).name, 'Cashier');
  const p = visitor({ bag1: 'bag' }).people.find(p => p.stop?.mat === workshopCamp.mats[0]);
  assert.ok(p && !p.camping.tent);
  assert.equal(interests(stock(models, {}), null, null, {}).goods.length, 0);
});

test('commission requires connected parts and requested paint, selling or publishing twice pays nothing', () => {
  const model = models[1];
  const id = model.slug + '.1', color = paintKits[0].jars[0].color;
  const c = { ...newCareer(), room: { photo: 'photo' }, contract: { id, name: 'Mika', color } };
  const kit = { fitted: model.partIds, paint: {} };
  const entry = { id, model, kit };
  assert.equal(sell(c, entry), c);
  kit.paint = Object.fromEntries(model.partIds.slice(0,3).map(key => [key, color]));
  kit.sections = [kit.fitted.slice(0,3), kit.fitted.slice(3)];
  assert.equal(sell(c, entry), c);
  delete kit.sections;
  const photo = publishPhoto(c, entry);
  assert.equal(photo.cash, 35);
  assert.equal(publishPhoto(photo, entry), photo);
  const paid = sell(photo, entry);
  assert.equal(paid.cash, 35 + contractPay(model, true));
  assert.equal(paid.contract, null);
  assert.ok(!ownsBuild(paid, entry));
  assert.equal(sell(paid, entry), paid);
});

test('new games get the opening story, completed and older saves go straight to play', t => {
  const items = storage(t);
  const load = () => loadCareer(models, readCollection(models));
  const career = load();
  assert.equal(career.intro, true);
  items.set(careerKey, JSON.stringify({ ...career, intro: false }));
  assert.equal(load().intro, false);
  delete career.intro;
  items.set(careerKey, JSON.stringify(career));
  assert.ok(!load().intro);
  clearGame(models);
  assert.equal(load().intro, true);
});

test('empty collections survive reload and import, and existing players keep their kits', t => {
  const items = storage(t);
  const collection = readCollection(models);
  const previous = { ...newCareer(), kits: ['sopwith-camel'], cash: 15 };
  items.set(careerKey, JSON.stringify(previous));
  assert.deepEqual(loadCareer(models, collection), previous);
  const paid = finishJob(startJob({ ...newCareer(), intro: false }, 'coffee', models), 'coffee');
  items.set(careerKey, JSON.stringify(paid));
  assert.deepEqual(loadCareer(models, collection), paid);
  const file = createSave({ collection, career: paid, order: [], selectedId: collection[0].id });
  const parsed = parseSave(JSON.stringify(file), models);
  clearGame(models);
  importSave(previewSave(parsed, models), models);
  assert.deepEqual(loadCareer(models, collection), paid);
  items.set(careerKey, '{"cash":500}');
  assert.deepEqual(loadCareer(models, collection), newCareer());
});

test('legacy rooms migrate, careers transfer once, damaged purchases are rejected and reset clears the wallet', t => {
  const items = storage(t);
  assert.deepEqual(loadCareer(models, readCollection(models)), newCareer());
  items.set('kito:room-layout-v3', '{}');
  const legacy = loadCareer(models, readCollection(models));
  assert.deepEqual(legacy.room, fullRoom);
  assert.equal(legacy.intro, false);
  assert.equal(legacy.kits.length, 8);
  assert.equal(legacyCareer(models, paintInventory(['wash'])).cash, 275);
  clearGame(models);
  const copy = newCopy(models[0], readCollection(models));
  saveCopy(copy);
  const career = { ...installPiece(orderPiece({ ...newCareer(), cash: 310 }, 'tent'), 'tent'),
    contract: { id: copy.id, name: 'Jo', color: null } };
  const file = createSave({ collection: readCollection(models), career, order: [], selectedId: copy.id });
  const parsed = parseSave(JSON.stringify(file), models);
  clearGame(models);
  for (let i=0; i<2; i++) {
    importSave(previewSave(parsed, models), models);
    assert.deepEqual(JSON.parse(items.get(careerKey)), career);
  }
  file.career.room.door = 'tent';
  assert.throws(() => parseSave(JSON.stringify(file), models));
  clearGame(models);
  assert.equal(items.size, 0);
});

test('the former fixed island, posters and bin become owned pieces once on upgrade', t => {
  const items = storage(t);
  const old = { ...newCareer(), intro: false, cash: 79, owned: ['stool'], room: { bench: 'stool' } };
  items.set(careerKey, JSON.stringify(old));
  const upgraded = loadCareer(models, readCollection(models));
  assert.equal(upgraded.cash, 79);
  assert.equal(upgraded.room.bench, 'stool');
  assert.equal(upgraded.owned.filter(id => id === 'desk').length, 2);
  assert.equal(upgraded.room.bin1, 'bin');
  assert.ok(printIds.every(slot => upgraded.room[slot]));
  const moved = movePiece(upgraded, 'desk2', { x: -4, z: -2, turn: 3 });
  assert.equal(moved.room.paint.turn, 3);
  items.set(careerKey, JSON.stringify(moved));
  assert.deepEqual(loadCareer(models, readCollection(models)), moved);
});

test('a fresh device imports the moved tools and does not replace a sold desk', t => {
  storage(t);
  const start = { ...newCareer(), intro: false };
  const sold = sellPacked(packPiece(start, 'desk1'), 'desk');
  const career = movePiece(sold, 'laptop', { x: 4, z: 3, turn: 1 });
  const collection = readCollection(models);
  const file = createSave({ collection, career, order: [], selectedId: collection[0].id });
  importSave(previewSave(parseSave(JSON.stringify(file), models), models), models);
  assert.deepEqual(loadCareer(models, collection), career);
});

test('custom placements survive reload and transfer while conflicting imports stay packed', t => {
  const items = storage(t);
  const collection = readCollection(models);
  const reload = () => loadCareer(models, readCollection(models));
  const position = { x: 7.26, z: 2.65, turn: 1 };
  const career = installPiece(orderPiece({ ...newCareer(), cash: 80, intro: false }, 'chair'), 'north1', position);
  assert.equal(career.room.north1.turn, 1);
  items.set(careerKey, JSON.stringify(career));
  assert.deepEqual(reload(), career);
  const file = createSave({ collection, career, order: [], selectedId: collection[0].id });
  const parsed = parseSave(JSON.stringify(file), models);
  clearGame(models);
  importSave(previewSave(parsed, models), models);
  assert.deepEqual(reload(), career);

  const local = { ...career, owned: [...newCareer().owned, 'stool'], room: { ...newCareer().room, bench: { ...position, id: 'stool' } } };
  items.set(careerKey, JSON.stringify(local));
  importSave(previewSave(parsed, models), models);
  assert.deepEqual(reload().room, local.room);
  assert.equal(stored(reload(), 'chair'), 1);
  file.career.room.north1.turn = 8;
  assert.throws(() => parseSave(JSON.stringify(file), models));
});
