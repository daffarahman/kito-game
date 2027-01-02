import { binSlots, deskSlots, equipment, itemSlots, pieceId, printIds, rearranged, starterTool, validPlacement } from './room/placement.js';
import { decor } from './room/decor.js';
import { paintInventory, paintKey, paintKits, setPrice, readPaintInventory } from './paintKits.js';
import { readProgress, storageKey } from './workbench/kit.js';
import { copyKey, selectionKey } from './collection.js';
import { displays, matchesPickup, saleSlot } from './room/shop/aisles.js';

export { saleSlot };

export const careerKey = 'kito:career-v1';
const chairs = ['bench', 'north1', 'north2', 'east1', 'east2', 'west1', 'west2'];
export const furniture = [
  ['display', 'Display shelf', 25, itemSlots.display, 'Six open bays for finished builds'],
  ['stool', 'Workbench chair', 35, chairs, 'Compact wood frame', '06'],
  ['bag', 'Sleeping bag', 40, ['bag1','bag2','bag3','bag4'], 'A resting spot for you and your guests'],
  ['shelf', 'Storage cabinet', 60, itemSlots.shelf, 'Shelves for boxed kits'],
  ['table', 'Customer build table', 65, itemSlots.table, 'Customers bring their own kits and tools'],
  ['chair', 'Classic armchair', 80, chairs, 'Fabric and wood', '02'],
  ['deep', 'Deep lounge chair', 90, chairs, 'Wide padded arms', '07'],
  ['leather', 'Leather armchair', 100, chairs, 'Wraparound back', '03'],
  ['high', 'High back chair', 110, chairs, 'The cashier’s favorite', '01'],
  ['photo', 'Photo station', 150, itemSlots.photo, 'Tripod, softboxes and magazine work'],
  ['love', 'Loveseat', 160, itemSlots.couch, 'Two seats with wooden legs', '08'],
  ['studio', 'Studio sofa', 175, itemSlots.couch, 'Two seats on a metal frame', '09'],
  ['club', 'Club sofa', 185, itemSlots.couch, 'Upholstered two-seater', '04'],
  ['sofa', 'Corner sofa', 200, itemSlots.corner, 'Four seats around the corner', '17'],
  ['tent', 'Blue tent', 250, ['tent','door'], 'With a built-in pad and camp supplies'],
  ['glass', 'Glass display cabinet', 350, itemSlots.display, 'Lit bays with glass shelves'],
  ['desk', 'Work desk', 50, deskSlots, 'Room for a cutting mat, paint box or laptop'],
  ['bin', 'Trash bin', 15, binSlots, 'Empty it from the laptop'],
  ...['Just One More Kit', 'But First, Coffee', 'Good Things Take Time'].map((title, i) =>
    [printIds[i], title, 10, itemSlots[printIds[i]], 'Framed poster · Hang on a workshop wall']),
].map(([id, name, cost, slots, detail, mesh]) => ({ id, name, cost, slots, detail, mesh })).concat(decor,
  { id: 'mat', name: equipment.mat, cost: 15, slots: itemSlots.mat.slice(1), detail: 'Extra gridded work surface' },
  { id: 'lamp', name: equipment.lamp, cost: 20, slots: itemSlots.lamp.slice(1), detail: 'Warm light for a workbench' });
const tools = Object.entries(equipment).map(([id, name]) => ({ id, name, slots: [id] }));
export const product = id => furniture.find(f => f.id === id) ?? tools.find(f => f.id === id);
const pose = (id, x, z, surface) => ({ id, x, z, turn: 0, ...(surface && { surface }) });
const starterRoom = {
  desk1: pose('desk', 0.68, 0), bin1: pose('bin', 2.82, 0.15),
  mat: pose('mat', 1.17, 0.07, 'desk1'), laptop: pose('laptop', -0.275, 0.09, 'desk1'),
  lamp: pose('lamp', 0.16, -0.64, 'desk1'), paint: pose('paint', -1.57, 0.58),
};
// Saves from before desks were movable had two adjoining tables and three prints.
const originalRoom = {
  desk1: 'desk', desk2: 'desk', bin1: 'bin',
  mat: pose('mat', 1.17, 0.07, 'desk1'), lamp: pose('lamp', 0.16, -0.64, 'desk1'),
  laptop: pose('laptop', -0.49, 0.07, 'desk2'), paint: pose('paint', -1.52, -0.456, 'desk2'),
  kitPrint: { id: 'kitPrint', x: 1.4, y: 2.54, z: -7.98, turn: 0 },
  timePrint: { id: 'timePrint', x: -1.4, y: 2.54, z: -7.98, turn: 0 },
  coffeePrint: { id: 'coffeePrint', x: -1.18, y: 1.98, z: 7.98, turn: 2 },
};
export const fullRoom = {
  ...originalRoom,
  north1: 'chair', north2: 'chair', east1: 'chair', east2: 'chair', west1: 'deep', west2: 'deep',
  couch: 'love', corner: 'sofa', photo: 'photo', shelf: 'shelf', display: 'glass', table: 'table',
  tent: 'tent', door: 'tent', bag1: 'bag', bag2: 'bag', bag3: 'bag', bag4: 'bag',
};

const purchases = room => Object.keys(room).filter(slot => !starterTool(slot)).map(slot => pieceId(room[slot]));

export function newCareer() {
  return { intro: true, cash: 0, kits: [], sold: [], photos: [], owned: purchases(starterRoom), room: structuredClone(starterRoom), delivery: null,
    job: null, vacancies: [], orders: 0, contract: null, colors: ['basic'], active: 'basic' };
}

export function legacyCareer(models, paints) {
  return { ...newCareer(), intro: false, cash: paints.credits, kits: models.map(m => m.slug),
    room: structuredClone(fullRoom), owned: purchases(fullRoom), colors: paints.owned, active: paints.active };
}

export function upgradeRoom(c) {
  if (!Array.isArray(c?.owned) || !c.room || typeof c.room !== 'object' || Array.isArray(c.room) ||
      Object.keys(originalRoom).some(key => Object.hasOwn(c.room, key))) return c;
  return { ...c, owned: [...purchases(originalRoom), ...c.owned], room: { ...structuredClone(originalRoom), ...c.room } };
}

export function validCareer(c, models, ids) {
  const list = (a, valid) => Array.isArray(a) && a.every(valid) && new Set(a).size === a.length;
  const slug = s => models.some(m => m.slug === s);
  const count = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e9;
  const palette = paintInventory(c?.colors, c?.active);
  if (!c || (c.intro !== undefined && typeof c.intro !== 'boolean') ||
      !count(c.cash) || !count(c.orders) || !list(c.kits, slug) ||
      !list(c.sold, id => ids.has(id)) || !list(c.photos, id => ids.has(id)) ||
      !Array.isArray(c.colors) || c.colors.length !== palette.owned.length ||
      (c.spares !== undefined && !list(c.spares, id => c.colors.includes(id))) ||
      !palette.owned.every((id,i) => id === c.colors[i]) || c.active !== palette.active) return false;
  if (!Array.isArray(c.owned) || !c.owned.every(id => product(id)?.cost) || !c.room || Array.isArray(c.room) ||
      !tools.every(tool => c.room[tool.id]?.id === tool.id) ||
      typeof c.room !== 'object' || !Object.entries(c.room).every(([slot,entry]) => starterTool(slot) || product(pieceId(entry))?.slots.includes(slot)) ||
      !Object.entries(c.room).every(([slot,entry]) => validPlacement(c.room, slot, entry)) ||
      furniture.some(f => stored(c, f.id) < 0 || c.owned.filter(id => id === f.id).length > f.slots.length) ||
      (c.delivery !== null && (!product(c.delivery) || stored(c, c.delivery) < 1))) return false;
  if (c.vacancies !== undefined && !list(c.vacancies, saleSlot)) return false;
  const { job, contract } = c;
  // Saves made before walk-up requests didn't store a quote.
  const quote = n => n === undefined || (Number.isSafeInteger(n) && n > 0 && n <= 500);
  if (!quote(job?.pay) || !quote(contract?.pay)) return false;
  if (job?.slot !== undefined && (job.kind !== 'restock' || !c.vacancies?.includes(job.slot))) return false;
  if (job?.batch !== undefined && !validBatch(c, job)) return false;
  if (job?.item !== undefined && (job.kind !== 'find' || !saleSlot(job.item) || c.vacancies?.includes(job.item))) return false;
  if (job !== null && (!job || typeof job.kind !== 'string' || !Object.hasOwn(jobs, job.kind) ||
      !slug(job.slug) || typeof job.unpacked !== 'boolean')) return false;
  return contract === null || !!(contract && ids.has(contract.id) && !slug(contract.id) && !c.sold.includes(contract.id) &&
    typeof contract.name === 'string' && contract.name.length < 48 &&
    (contract.color === null || paintKits[0].jars.some(j => j.color === contract.color)));
}

export function loadCareer(models, collection) {
  try {
    const saved = localStorage.getItem(careerKey);
    if (saved) {
      const c = upgradeRoom(JSON.parse(saved));
      return validCareer(c, models, new Set(collection.map(entry => entry.id))) ? c : newCareer();
    }
    const legacy = [selectionKey, copyKey, paintKey, 'kito:room-layout-v1', 'kito:room-layout-v2',
      'kito:room-layout-v3', ...models.flatMap(m => [storageKey(m), m.previousStorageKey])]
      .some(k => k && localStorage.getItem(k) !== null) || collection.length > models.length;
    if (legacy) return legacyCareer(models, readPaintInventory());
  } catch { /* The in-memory career works with storage disabled. */ }
  return newCareer();
}

export function ownsBuild(c, entry) {
  return (entry.id !== entry.model.slug || c.kits.includes(entry.id)) && !c.sold.includes(entry.id);
}

export function paintSet(c, id) {
  const kit = paintKits.find(p => p.id === id);
  if (!kit) return c;
  const price = c.colors.includes(id) ? 0 : kit.price;
  if (price > c.cash) return c;
  const colors = paintInventory([...c.colors, id], id).owned;
  return { ...c, cash: c.cash - price, colors, active: id };
}

// Reopening a set at the bench is always free. Only checkout buys a second row.
export function buyPaint(c, id) {
  if (!c.colors.includes(id)) return paintSet(c, id);
  const spares = c.spares ?? [];
  if (spares.includes(id) || c.cash < setPrice) return c;
  return { ...c, active: id, cash: c.cash - setPrice, spares: [...spares, id] };
}

export const kitPrice = model => 100 + Math.ceil(Math.max(0, model.partIds.length - 50) / 25) * 25;
export const buildPay = model => Math.min(150, 25 + model.partIds.length);
export const contractPay = (model, painted) => buildPay(model) + (painted ? 50 : 0);
export const salePrice = model => buildPay(model) - 10;
export const photoPay = 35;

export function buyKit(c, model) {
  const price = kitPrice(model);
  if (price > c.cash) return c;
  const kits = c.kits.includes(model.slug) ? c.kits : [...c.kits, model.slug];
  return { ...c, kits, cash: c.cash - price };
}

export function stored(c, id) {
  const slots = product(id)?.slots ?? [];
  return c.owned.filter(k => k === id).length - slots.filter(k => pieceId(c.room[k]) === id).length;
}

export function orderPiece(c, id, buyNew = false) {
  const f = product(id);
  if (!f?.cost || c.delivery) return c;
  const packed = !buyNew && stored(c, id) > 0;
  if (!packed && (c.cash < f.cost || c.owned.filter(k => k === id).length >= f.slots.length)) return c;
  return { ...c, cash: c.cash - (packed ? 0 : f.cost), owned: packed ? c.owned : [...c.owned, id], delivery: id };
}

export function installPiece(c, slot, position) {
  const id = c.delivery;
  if (!product(id)?.slots.includes(slot) || stored(c, id) < 1 || pieceId(c.room[slot]) === id) return c;
  const entry = position ? { ...position, id } : id;
  if (!validPlacement(c.room, slot, entry)) return c;
  return { ...c, delivery: null, room: { ...c.room, [slot]: entry } };
}

export function movePiece(c, slot, position) {
  if (!Object.hasOwn(c.room, slot)) return c;
  const entry = { ...position, id: pieceId(c.room[slot]) };
  if (!validPlacement(c.room, slot, entry)) return c;
  return { ...c, room: rearranged(c.room, slot, entry) };
}

export function packPiece(c, slot) {
  if (!c.room[slot] || starterTool(slot)) return c;
  return { ...c, room: rearranged(c.room, slot, null) };
}

export function sellPacked(c, id) {
  const f = product(id);
  if (!f?.cost || stored(c, id) <= Number(c.delivery === id)) return c;
  const owned = c.owned.slice();
  owned.splice(owned.indexOf(id), 1);
  return { ...c, owned, cash: c.cash + Math.floor(f.cost / 2) };
}

export function shopSale(c, key) {
  const vacancies = c.vacancies ?? [];
  if (!saleSlot(key) || vacancies.includes(key) || c.job?.item === key) return c;
  return { ...c, vacancies: [...vacancies, key] };
}

export const jobs = {
  coffee: { name: 'Coffee run', pay: 5, goal: 'Place a cup at the coffee machine, pour and serve a visitor' },
  restock: { name: 'Restock shelves', pay: 10, goal: 'Pick up the replacement at checkout' },
  find: { name: 'Customer pickup', pay: 15, goal: 'Bring the requested item to checkout' },
  freight: { name: 'Unpack delivery', pay: 25, goal: 'Open the carton by the shop’s front door' },
};

function validBatch(c, { slot, batch }) {
  const slots = displays.get(slot)?.slots;
  return slots && Array.isArray(batch) && batch.length > 1 && batch[0] === slot &&
    new Set(batch).size === batch.length && batch.every(key => slots.includes(key) && c.vacancies?.includes(key));
}

export const jobPay = job => job.pay ?? jobs[job.kind].pay;
export const agreedPay = (entry, order) => order.pay ?? contractPay(entry.model, order.color);

export function startJob(c, kind, models, offer = {}) {
  if (!Object.hasOwn(jobs, kind) || c.job || c.contract) return c;
  const job = { kind, slug: offer.slug ?? models[c.orders % models.length].slug, unpacked: false };
  if (offer.pay != null) job.pay = offer.pay;
  if (kind === 'find' && offer.item) {
    if (!saleSlot(offer.item) || c.vacancies?.includes(offer.item)) return c;
    job.item = offer.item;
  }
  if (kind === 'restock') {
    if (!c.vacancies?.length) return c;
    job.slot = offer.slot ?? c.vacancies[0];
    if (!c.vacancies.includes(job.slot)) return c;
    if (offer.batch) {
      if (!validBatch(c, offer)) return c;
      job.batch = offer.batch;
    }
  }
  return { ...c, job };
}

export function finishJob(c, action, delivered = c.job?.item) {
  if (!c.job || !action) return c;
  if (action === 'unpack' && c.job.kind === 'freight' && !c.job.unpacked)
    return { ...c, job: { ...c.job, unpacked: true } };
  if (action !== c.job.kind || (action === 'freight' && !c.job.unpacked)) return c;
  if (c.job.item && !matchesPickup(c.job.item, delivered)) return c;
  const filled = c.job.batch ?? [c.job.slot];
  const vacancies = c.job.slot ? c.vacancies.filter(key => !filled.includes(key)) : c.vacancies;
  const next = { ...c, vacancies, job: null, orders: c.orders + 1, cash: c.cash + jobPay(c.job) };
  return c.job.item ? shopSale(next, delivered) : next;
}

export function paintCount(entry, contract) {
  if (!contract?.color) return 0;
  return entry.kit.fitted.filter(id => entry.kit.paint[id] === contract.color).length;
}

export function readyToDeliver(entry, contract) {
  return !!entry && contract?.id === entry.id && readProgress(entry.model, entry.kit).completed &&
    (!contract.color || paintCount(entry, contract) >= 3);
}

export function sell(c, entry) {
  if (!entry || !ownsBuild(c, entry)) return c;
  const order = c.contract?.id === entry.id ? c.contract : null;
  if (order ? !readyToDeliver(entry, order) : !readProgress(entry.model, entry.kit).completed) return c;
  const pay = order ? agreedPay(entry, order) : salePrice(entry.model);
  return { ...c, cash: c.cash + pay, sold: [...c.sold, entry.id], contract: order ? null : c.contract };
}

export function publishPhoto(c, entry) {
  if (!itemSlots.photo.some(key => c.room[key]) || !entry || !ownsBuild(c, entry) || c.photos.includes(entry.id) ||
      !readProgress(entry.model, entry.kit).completed) return c;
  return { ...c, cash: c.cash + photoPay, photos: [...c.photos, entry.id] };
}
