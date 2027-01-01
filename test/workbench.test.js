import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, Mesh, Raycaster, Vector3 } from 'three';
import { loadModel } from '../scripts/models/load.mjs';
import { createServer } from 'vite';
import { createTrays } from '../models/trays.js';
import { detachParts, EMPTY_KIT, nextPart, readKit, readPlace, readProgress, readSavedPaints, removalGroup,
  SAVED_PAINTS_KEY, saveKit, savePaints, savePlace } from '../src/workbench/kit.js';
import { coating, FINISHES, paintPart, partPaint, validCoating } from '../src/workbench/finishes.js';
import { createHistory, editHistory } from '../src/workbench/history.js';
import { listenForTaps } from '../src/workbench/taps.js';
import { buildUrl, displayArea, moveBuild, newCopy, readCollection, readSelection,
  readShelfOrder, rememberSelection, roomUrl, saveCopy, saveShelfOrder, shelfPage, shelves } from '../src/collection.js';
import { createSave, importSave, parseSave, previewSave } from '../src/saves.js';
import { paintInventory, paintKey, paintKits, readPaintInventory } from '../src/paintKits.js';
import { drawManualCover, kitGold, kitInfo } from '../src/kitCover.js';
import { sprues } from '../src/room/sandbox.js';
import { gateGeometry, numberFlags, sprueGates, sprueGeometry } from '../src/room/sprueGeometry.js';
import { span, depth, tabWidth } from '../src/room/sprueLayout.js';
import { pieceFrame } from '../src/room/fitting.js';
import { bookMesh, bookPrint, cartonMesh, cartonPrint, lidMesh } from '../src/room/shop/packaging.js';
import { blisterParts, miniCard } from '../src/room/shop/minis.js';

// Load the real catalog, including its image and geometry URL imports.
const vite = await createServer({ server: { middlewareMode: true, watch: null },
  appType: 'custom', optimizeDeps: { noDiscovery: true } });
const { models, findModel } = await vite.ssrLoadModule('/models/index.js').finally(() => vite.close());

test('each kit has a matching paint guide', () => {
  const editions = models.map(kitInfo);
  assert.equal(new Set(editions.map(e => e.paint)).size, models.length);
  for (const { title, paint } of editions) {
    assert.doesNotMatch(title, /\//);
    assert.equal(paintKits.find(k => k.id === paint)?.jars.length, 8);
  }
});

test('packaging prints whole photos at their original aspect ratios', t => {
  const canvas = { getContext: () => context };
  const photos = [];
  const context = {
    canvas, clearRect() {}, save() {}, restore() {}, fillRect() {}, fillText() {},
    measureText: () => ({ width: 0 }),
    drawImage(image, ...rect) { if (image.aspect) photos.push([image.aspect, rect]); },
  };
  globalThis.document = { createElement: () => canvas };
  t.after(() => { delete globalThis.document; });
  const wide = { aspect: 2 }, feature = { aspect: 4 / 3 };
  for (const model of models) {
    photos.length = 0;
    canvas.width = 560;
    canvas.height = 360;
    drawManualCover(context, model, wide);
    cartonPrint(model, wide, {}).dispose();
    bookPrint(model, feature).dispose();
    miniCard(model, wide, {}).dispose();
    assert.equal(photos.length, 4);
    for (const [aspect, rect] of photos) {
      assert.equal(rect.length, 4, 'no source cropping');
      assert.equal(rect[2] / rect[3], aspect, model.slug);
    }
  }
});

test('manual covers print just the model title and assembly heading on white', () => {
  for (const model of models) {
    const labels = [], fills = [];
    drawManualCover({
      canvas: { width: 560, height: 360 }, drawImage() {},
      fillRect() { fills.push(this.fillStyle); },
      measureText: () => ({ width: 0 }),
      fillText: text => labels.push(text),
    }, model, {});
    assert.deepEqual(labels, [kitInfo(model).title, 'Assembly manual'], model.slug);
    assert.deepEqual(fills, ['#ffffff'], model.slug);
  }
});

test('box fronts and both edge labels print only the title and parts count', t => {
  const labels = [];
  const canvas = { getContext: () => context };
  const context = {
    canvas, clearRect() {}, save() {}, restore() {}, drawImage() {}, fillRect() {},
    measureText: () => ({ width: 0 }),
    fillText: text => labels.push(text),
  };
  globalThis.document = { createElement: () => canvas };
  t.after(() => { delete globalThis.document; });
  for (const model of models) {
    const label = [kitInfo(model).title, model.partIds.length + ' parts'];
    labels.length = 0;
    cartonPrint(model, {}, {}).dispose();
    assert.deepEqual(labels, [...label, ...label, ...label], model.slug);
  }
});

test('round runners, open bays and supported number tabs on every sprue', () => {
  const trays = models.flatMap(model => sprues(model).trays);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  for (const tray of trays) {
    const frame = new Mesh(sprueGeometry(tray));
    const { tabs, numbers } = numberFlags(tray);
    const flags = new Mesh(tabs, frame.material);
    function height(x, z, mesh = frame) {
      ray.ray.origin.set(x, 0.1, z);
      return ray.intersectObject(mesh, false)[0]?.point.y;
    }
    const crown = height(0, -depth / 2);
    assert.equal(height(-0.262, depth / 2, flags), undefined, 'bottom runner stays clear');
    assert.ok(crown > tray.height / 2 + 0.003 && crown < tray.height / 2 + 0.004);
    assert.ok(height(0, -depth / 2 - 0.003) < crown - 0.001);
    assert.equal(height(0, -depth / 2 - 0.005), undefined);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      assert.equal(height(x * span / 2, z * depth / 2), undefined);
      assert.ok(height(x * (span / 2 - 0.006), z * (depth / 2 - 0.006)));
    }
    for (const [i, slot] of tray.slots.entries()) {
      const { x, z, w, d, top, label, code, size } = slot;
      assert.equal(height(x, z), undefined, code);
      assert.ok(height(label, top), code);
      const face = height(label, top + 0.0095, flags);
      assert.ok(face > tray.height / 2 && face < tray.height / 2 + 0.001, code);
      assert.ok(slot.gate.x - label > tabWidth(code) / 2 + 0.003, code);
      for (const side of [-1, 1]) {
        const edge = label + side * (tabWidth(code) / 2 - 0.0001);
        assert.ok(Math.abs(height(edge, top + 0.0164, flags) - face) < 1e-7, code);
      }
      assert.ok(w >= size[0] + 0.02 && d >= size[2] + 0.033 && size[1] < tray.height, code);
      assert.ok(Math.abs(x) + w / 2 <= span / 2 + 1e-8 && top + d <= depth / 2 + 1e-8);
      for (const b of tray.slots.slice(0, i)) {
        assert.ok(Math.abs(x - b.x) >= (w + b.w) / 2 - 1e-8 ||
          Math.abs(z - b.z) >= (d + b.d) / 2 - 1e-8, code + ' overlaps ' + b.code);
      }
    }
    numbers.dispose();
    tabs.dispose();
    frame.geometry.dispose();
    frame.material.dispose();
  }
});

test('thin raised part numbers fit both faces of the tab, including three-digit codes', () => {
  for (const code of ['01', '23', '45', '67', '89', '100', '125']) {
    const tray = { height: 0.012, slots: [{ label: 0, top: -0.0095, code }] };
    const { tabs, numbers } = numberFlags(tray);
    tabs.computeBoundingBox();
    numbers.computeBoundingBox();
    const { min, max } = numbers.boundingBox;
    assert.ok(min.y > 0 && min.y < tabs.boundingBox.min.y - 0.0004, code);
    assert.ok(max.y < tray.height && max.y > tabs.boundingBox.max.y + 0.0004, code);
    assert.ok(min.x > tabs.boundingBox.min.x && max.x < tabs.boundingBox.max.x, code);
    assert.ok(min.z > tabs.boundingBox.min.z && max.z < tabs.boundingBox.max.z, code);
    assert.ok(numbers.attributes.position.array.every(Number.isFinite));
    tabs.dispose();
    numbers.dispose();
  }
});

test('sprues give major parts more room and keep mirrored sets together across copies', () => {
  const model = findModel('space-shuttle-nasa-transport');
  const [first] = sprues(model).trays;
  assert.deepEqual(sprues({ ...model }).trays[0], first);
  const shell = first.slots.find(s => s.id === 'carrier-shell-l');
  const window = first.slots.find(s => s.id === 'carrier-window-l-2');
  assert.ok(shell.size[0] > 5 * window.size[0]);
  assert.ok(shell.w > 3 * window.w && window.w >= 0.05);
  const wings = sprues(findModel('messerchmit-bf-109')).trays[1];
  const left = wings.slots.find(s => s.id === 'lower-wing-l');
  const right = wings.slots.find(s => s.id === 'lower-wing-r');
  assert.ok(left.x < 0 && right.x > 0 && Math.abs(left.z - right.z) < 0.01);
  assert.ok(wings.bars.some(([x, , end]) => x === 0 && end === 0));
});

test('the removed lid keeps the same print as the box, separate from its edge labels', () => {
  const carton = cartonMesh(), lid = lidMesh(), book = bookMesh();
  for (const shape of [carton, lid, book]) {
    const { uv, normal } = shape.attributes;
    const front = [], edges = [];
    for (let i = 0; i < uv.count; i++) {
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
      if (!normal.getZ(i)) edges.push(uv.getY(i));
      if (normal.getZ(i) > 0) front.push(uv.getX(i), uv.getY(i));
    }
    const bottom = Math.min(...front.filter((_, i) => i % 2 === 1));
    assert.ok(edges.every(y => y < bottom));
    if (shape === carton) assert.deepEqual(front, Array.from(lid.attributes.uv.array));
    shape.dispose();
  }
});

test('shop miniatures share their vertices and plain brown-gold finish at both distances', async () => {
  const { scene, scenes, parser } = await loadModel('showcase.glb');
  assert.equal(scene.children.length, models.length);
  assert.equal(scenes[1].children.length, models.length);
  for (const model of models) {
    const mesh = scene.getObjectByName(model.slug);
    assert.ok(mesh?.geometry.index.count > 0, model.slug);
    assert.equal(mesh.geometry.attributes.color.count, mesh.geometry.attributes.position.count);
    const gold = new Color(kitGold).toArray();
    assert.ok(mesh.geometry.attributes.color.array.every((v, i) => Math.abs(v - gold[i % 3]) < 1e-6), model.slug);
    assert.deepEqual(parser.json.asset.extras[model.slug], model.credit);
    const far = scenes[1].getObjectByName(model.slug + '-far').geometry;
    assert.equal(far.attributes.position, mesh.geometry.attributes.position);
    assert.equal(far.attributes.color, mesh.geometry.attributes.color);
    assert.ok(far.index.count > 0 && far.index.count < mesh.geometry.index.count / 3);
    assert.ok(far.index.array.every(i => i < far.attributes.position.count));
    const packaged = blisterParts(model, mesh.geometry, far.index);
    assert.notEqual(packaged.toy.attributes.position, mesh.geometry.attributes.position);
    assert.equal(packaged.far.attributes.position, packaged.toy.attributes.position);
    assert.equal(packaged.far.attributes.color, packaged.toy.attributes.color);
    assert.deepEqual(packaged.far.index.array, far.index.array);
    assert.notEqual(packaged.far.index, far.index);
    Object.values(packaged).forEach(part => part.dispose());
  }
});

for (const model of models) {
  test(model.slug + ' can go from a boxed kit to a complete exhibit with all meshes present', async () => {
    const { scene, parser } = await loadModel(model.slug + '/kit.glb');
    assert.ok(parser.json.extensionsRequired.includes('EXT_meshopt_compression'));
    assert.equal(scene.children.length, model.partIds.length);
    assert.equal(model.cover, '/models/' + model.slug + '/cover.webp');
    assert.equal(model.feature, '/models/' + model.slug + '/feature.webp');
    assert.equal(model.trays, '/models/' + model.slug + '/trays.webp');
    const kit = { fitted: [] };
    const entry = { model, kit };
    const parts = Object.fromEntries(scene.children.map(mesh => [mesh.name, mesh]));
    for (const tray of sprues(model).trays) {
      for (const slot of tray.slots) {
        const mesh = parts[slot.id];
        const dims = mesh.geometry.boundingBox.getSize(new Vector3()).toArray()
          .map(v => Math.round(v * 1000)).sort((a, b) => b - a);
        assert.deepEqual(model.dimensions[slot.id], dims, slot.id);
        const { size } = pieceFrame(mesh, slot);
        assert.ok(size[0] < slot.w && size[1] <= tray.height && size[2] < slot.d, slot.id);
      }
      const gates = sprueGates(tray, parts);
      const intact = gateGeometry(gates, tray.slots), empty = gateGeometry(gates, []);
      assert.ok(intact.attributes.position.array.every(Number.isFinite));
      assert.ok(empty.index.count > 0 && empty.index.count < intact.index.count);
      intact.dispose();
      empty.dispose();
    }
    assert.equal(displayArea(entry), 'shelf');
    for (const id of model.partIds) {
      assert.equal(nextPart(model, kit.fitted), id);
      const mesh = scene.getObjectByName(id);
      assert.ok(mesh?.geometry.attributes.position.count, 'Missing mesh ' + id);
      const { position, normal } = mesh.geometry.attributes;
      assert.equal(position.count, normal.count);
      assert.ok(normal.normalized);
      assert.ok(Math.abs(Math.hypot(normal.getX(0), normal.getY(0), normal.getZ(0)) - 1) < 0.001);
      kit.fitted.push(id);
      assert.equal(displayArea(entry), kit.fitted.length === model.partIds.length ? 'display' : 'bench');
    }
    assert.equal(nextPart(model, kit.fitted), undefined);
  });

  test(model.slug + ' assigns every part exactly one tray slot in assembly order', () => {
    const { trays, codes } = createTrays(model);
    assert.ok(trays.length > 1 && trays.every(({ ids }) => ids.length > 0));
    assert.deepEqual(trays.flatMap(({ ids }) => ids), model.partIds);
    assert.equal(new Set(Object.values(codes)).size, model.partIds.length);
    model.partIds.forEach((id, i) => assert.equal(codes[id], String(i + 1).padStart(2, '0')));
  });
}

const skyline = findModel('nissan-skyline-r34-gtr');
const { trays, codes } = createTrays(skyline);
test('Skyline numbers run across the six tray groups', () => {
  assert.deepEqual(trays.map((tray) => tray.ids.length), [7, 18, 16, 26, 27, 28]);
  assert.equal(codes.underbody, '01');
  assert.equal(codes.tailpipe, '07');
  assert.equal(codes['tyre-fl'], '97');
  assert.equal(codes['cap-rr'], '122');
});

test('removal follows all installed dependencies once, even across trays', () => {
  const full = skyline.partIds;
  assert.deepEqual(removalGroup(skyline, full, 'tyre-fl'),
    ['tyre-fl', 'rim-fl', 'spokes-fl', 'hub-fl', 'cap-fl']);
  assert.deepEqual(removalGroup(skyline, full, 'cap-fl'), ['cap-fl']);
  assert.deepEqual(removalGroup(skyline, full.slice(0, 5), 'tyre-fl'), []);
  assert.equal(removalGroup(skyline, full, 'underbody').length, full.length);
  const cascade = removalGroup(skyline, [...full].reverse(), 'boot');
  assert.equal(cascade.filter((id) => id === 'blade').length, 1);
  assert.ok(!cascade.includes('bonnet'));
  for (const model of models) {
    for (const part of model.partIds) {
      const group = removalGroup(model, model.partIds, part);
      const remaining = model.partIds.filter((id) => !group.includes(id));
      assert.ok(remaining.every((id) => model.parts[id].needs.every((need) => remaining.includes(need))));
    }
  }
});

test('a removal, paint change or full disassembly is undone as one edit', () => {
  const painted = { ...EMPTY_KIT, fitted: skyline.partIds, paint: { 'tyre-fl': '#129856' } };
  const remove = (kit) => detachParts(kit, removalGroup(skyline, kit.fitted, 'tyre-fl'));
  let state = createHistory(painted);
  const edit = (update) => { state = editHistory(state, { type: 'edit', update }); };
  const step = (type) => { state = editHistory(state, { type }); };
  edit(remove);
  const removed = state.kit;
  assert.equal(removed.fitted.length, painted.fitted.length - 5);
  assert.equal(removed.paint, painted.paint);
  edit(() => EMPTY_KIT);
  step('undo');
  assert.equal(state.kit, removed);
  step('undo');
  assert.equal(state.kit, painted);
  step('redo');
  assert.equal(state.kit, removed);
  edit((kit) => kit);
  assert.equal(state.future.length, 1);
  edit((kit) => ({ ...kit, paint: { ...kit.paint, underbody: '#eeeeee' } }));
  assert.equal(state.future.length, 0);
  step('undo');
  assert.equal(state.kit, removed);
});

test('rapid edits to one sticker property coalesce without merging unrelated changes', () => {
  let state = createHistory(EMPTY_KIT);
  for (const [time, group] of [[0, 'a:text'], [50, 'a:text'], [80, 'a:color'], [820, 'a:color']]) {
    state = editHistory(state, { type: 'edit', time, group, update: (kit) => ({ ...kit, decals: [{ time }] }) });
  }
  assert.equal(state.past.length, 3);
  assert.equal(state.past[1].kit.decals[0].time, 50);
  for (let i = 0; i < 200; i++) state = editHistory(state, { type: 'edit', update: (kit) => ({ ...kit }) });
  assert.equal(state.past.length, 150);
});

test('disassembly restores the saved place on undo without tracking ordinary camera moves', () => {
  const kit = { ...EMPTY_KIT, fitted: ['underbody'] };
  const place = { tray: 'F', spread: 23, scroll: { F: 0.36 } };
  const reset = { tray: 'A', spread: 0, scroll: {} };
  let state = editHistory(createHistory(kit), { type: 'edit', update: () => EMPTY_KIT, place });
  assert.equal(state.past.at(-1).place, place);
  state = editHistory(state, { type: 'undo', place: reset });
  assert.equal(state.kit, kit);
  assert.equal(state.future.at(-1).place, reset);
  state = editHistory(state, { type: 'redo', place });
  assert.equal(state.kit, EMPTY_KIT);
  assert.equal(state.past.at(-1).place, place);
});

test('two-finger and cancelled gestures never turn into taps or double-tap resets', () => {
  const canvas = new EventTarget();
  let taps = 0;
  let resets = 0;
  const dispose = listenForTaps(canvas, () => { taps++; return false; }, () => { resets++; });
  function pointer(type, x = 10, id = 1) {
    const event = Object.assign(new Event('pointer' + type), {
      pointerId: id, isPrimary: id === 1, button: 0, pointerType: 'touch', clientX: x, clientY: 5,
    });
    canvas.dispatchEvent(event);
  }
  pointer('down'); pointer('move', 50); pointer('up');
  pointer('down'); pointer('down', 40, 2); pointer('up', 40, 2); pointer('up');
  pointer('down'); pointer('cancel'); pointer('up');
  assert.equal(taps, 0);
  pointer('down'); pointer('up', 13);
  pointer('down'); pointer('up');
  assert.equal(taps, 2);
  assert.equal(resets, 1);
  dispose();
  pointer('down'); pointer('up');
  assert.equal(taps, 2);
});

function mockStorage(t) {
  const items = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    get length() { return items.size; },
    key: (index) => Array.from(items.keys())[index],
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  return items;
}

test('workbench positions are independent of existing kit saves and other kits', (t) => {
  mockStorage(t);
  const kit = { fitted: ['underbody'], paint: { underbody: '#426784' },
    opacity: { underbody: 0.8 }, decals: [] };
  saveKit(skyline, kit);
  const place = readPlace(skyline, trays);
  assert.equal(place.spread, 0);
  assert.equal(place.tray, 'A');
  Object.assign(place, { spread: 21, tray: 'F', mode: 'stickers',
    view: { direction: [1, 0, 0], zoom: 0.8, target: [1.5, -0.2, 0] } });
  place.scroll.B = 0.6;
  place.scroll.F = 0.25;
  savePlace(skyline, place);
  assert.deepEqual(readKit(skyline), kit);
  assert.deepEqual(readPlace(skyline, trays), place);
  const other = findModel('nissan-z-proto');
  assert.equal(readPlace(other, createTrays(other).trays).spread, 0);
});

test('detached paint, opacity and stickers survive reopening, but unknown anchors do not', (t) => {
  mockStorage(t);
  const decal = { id: 'sticker', partId: 'arch-fl', shape: 'square', color: '#123456',
    orientation: [0, 0, 0, 1], center: [0.1, 0, 0], scale: 1 };
  const kit = { fitted: ['underbody'], paint: { 'arch-fl': '#def012' },
    opacity: { 'arch-fl': 0.45 }, decals: [decal] };
  saveKit(skyline, { ...kit, decals: [decal, { ...decal, id: 'bad', partId: 'missing' }] });
  assert.deepEqual(readKit(skyline), kit);
});

test('unusable settings fall back safely and never resume a live camera', (t) => {
  const items = mockStorage(t);
  const defaults = readPlace(skyline, trays);
  savePlace(skyline, { mode: 'photo', spread: -2, tray: 'J', scroll: { B: 'oops' },
    view: { direction: [0, 0, 0], zoom: -2, target: [0, 0, 0] } });
  assert.deepEqual(readPlace(skyline, trays), defaults);
  savePlace(skyline, { spread: 300, scroll: { A: 9 }, mode: 'paint' });
  const place = readPlace(skyline, trays);
  assert.equal(place.spread, 61);
  assert.equal(place.scroll.A, 1);
  assert.equal(place.mode, 'paint');
  items.set([...items.keys()][0], 'invalid json');
  assert.deepEqual(readPlace(skyline, trays), defaults);
});

test('all factory finishes are usable, with distinct materials and original glazing opacity', () => {
  for (const model of models) {
    for (const id of model.partIds) {
      const paint = partPaint(id, model.parts[id], EMPTY_KIT);
      assert.ok(validCoating(paint));
      assert.match(paint.color, /^#[0-9a-f]{6}$/i);
      assert.ok(paint.opacity > 0 && paint.opacity <= 1);
    }
  }
  for (const id of Object.keys(FINISHES)) assert.ok(validCoating(coating(id)));
  for (const [id, type] of Object.entries({ bonnet: 'metallic', 'tyre-fl': 'rubber', 'mirror-glass-l': 'chrome',
    underbody: 'matte', windscreen: 'glass', 'indicator-l': 'gloss' })) {
    assert.equal(partPaint(id, skyline.parts[id]).finish, type);
  }
  assert.equal(partPaint('windscreen', skyline.parts.windscreen).opacity, skyline.parts.windscreen.defaultOpacity);
});

test('changing only the finish or gloss is undoable and survives removal and reload', (t) => {
  mockStorage(t);
  const kit = { ...EMPTY_KIT, fitted: ['underbody'] };
  const factory = partPaint('underbody', skyline.parts.underbody, kit);
  const satin = { ...factory, ...coating('satin') };
  const custom = { ...satin, gloss: 24 };
  const edit = (paint) => ({ type: 'edit', update: (kit) => paintPart(kit, skyline, 'underbody', paint) });
  let state = createHistory(kit);
  assert.equal(editHistory(state, edit(factory)), state);
  state = editHistory(editHistory(state, edit(satin)), edit(custom));
  assert.equal(state.past.length, 2);
  assert.equal(editHistory(state, edit(custom)), state);
  const undo = editHistory(state, { type: 'undo' });
  assert.deepEqual(partPaint('underbody', skyline.parts.underbody, undo.kit), satin);
  const detached = detachParts(editHistory(undo, { type: 'redo' }).kit, ['underbody']);
  assert.equal(paintPart(detached, skyline, 'underbody', satin), detached);
  saveKit(skyline, detached);
  assert.deepEqual(partPaint('underbody', skyline.parts.underbody, readKit(skyline)), custom);
});

test('legacy and malformed finish records keep custom colors and opacity', (t) => {
  mockStorage(t);
  const legacy = { ...EMPTY_KIT, fitted: ['underbody'], paint: { underbody: '#216487' }, opacity: { underbody: 0.54 } };
  for (const finish of [undefined, { finish: 'constructor', gloss: 5 }, { finish: 'matte', gloss: 101 }]) {
    saveKit(skyline, { ...legacy, finishes: { underbody: finish, bonnet: coating('matte') } });
    const restored = readKit(skyline);
    assert.deepEqual(restored, legacy);
    assert.deepEqual(partPaint('underbody', skyline.parts.underbody, restored),
      { color: '#216487', opacity: 0.54, ...coating('plastic') });
  }
});

test('the shared palette keeps variants in order and ignores invalid records', (t) => {
  const storage = mockStorage(t);
  const matte = { color: '#2486bf', ...coating('matte'), opacity: 1 };
  const glass = { ...matte, ...coating('glass'), opacity: 0.3 };
  storage.set(SAVED_PAINTS_KEY, JSON.stringify([null, matte, { ...glass, opacity: 3 }, { ...glass, color: 'red' }]));
  assert.deepEqual(readSavedPaints(), [matte]);
  savePaints([glass, matte, glass]);
  assert.deepEqual(readSavedPaints(), [glass, matte]);
});

test('unboxing repeats at zero fitted parts even with a previous opening, paint or stickers', (t) => {
  const storage = mockStorage(t);
  const empty = { started: false, completed: false };
  assert.deepEqual(readProgress(skyline), empty);
  storage.set('model-kit:' + skyline.slug + ':v1:opened', 'true');
  const kit = { ...EMPTY_KIT, fitted: ['underbody'], paint: { underbody: '#345872' },
    decals: [{ id: 'stripe', partId: 'underbody', shape: 'square', color: '#ffffff',
      orientation: [0, 0, 0, 1], center: [0, 0, 0], scale: 1 }] };
  saveKit(skyline, kit);
  savePlace(skyline, { spread: 17 });
  assert.deepEqual(readProgress(skyline), { started: true, completed: false });
  const detached = detachParts(kit, ['underbody']);
  saveKit(skyline, detached);
  assert.deepEqual(readProgress(skyline), empty);
  assert.deepEqual(readKit(skyline), detached);
  assert.equal(readPlace(skyline, trays).spread, 17);
  saveKit(skyline, { ...kit, fitted: skyline.partIds });
  assert.deepEqual(readProgress(skyline), { started: true, completed: true });
  saveKit(skyline, EMPTY_KIT);
  assert.deepEqual(readProgress(skyline), empty);
});

test('all existing kits share the same display shelf when completed, without creating copies', (t) => {
  mockStorage(t);
  const initial = readCollection(models);
  assert.equal(initial.length, models.length);
  assert.ok(initial.every((item) => displayArea(item) === 'shelf'));
  for (const model of models) {
    const item = initial.find((entry) => entry.id === model.slug);
    assert.equal(item.model, model);
    assert.equal(buildUrl(item), '/build?model=' + model.slug);
    saveKit(model, { ...EMPTY_KIT, fitted: model.partIds.slice(0, -1) });
    assert.equal(displayArea(readCollection([model])[0]), 'bench');
    saveKit(model, { ...EMPTY_KIT, fitted: model.partIds });
  }
  const completed = readCollection(models);
  assert.equal(completed.length, models.length);
  assert.ok(completed.every((item) => displayArea(item) === 'display'));
});

test('the box shelf keeps every copy as builds move to the bench and display', (t) => {
  mockStorage(t);
  const collection = readCollection([skyline]);
  const original = collection[0];
  const started = newCopy(skyline, collection);
  collection.push(started);
  collection.push(newCopy(skyline, collection));
  original.kit = { ...EMPTY_KIT, fitted: skyline.partIds };
  started.kit = { ...EMPTY_KIT, fitted: skyline.partIds.slice(0, 1) };
  const groups = shelves(collection, []);
  assert.deepEqual(groups.shelf.map((item) => item.number), [1, 2, 3]);
  assert.deepEqual(groups.bench, [started]);
  assert.deepEqual(groups.display, [original]);
  assert.equal(roomUrl(started), '/my-collections?area=bench&show=' + started.id);
  assert.equal(roomUrl(started, { area: 'shelf', focus: true }), '/my-collections?area=shelf&item=' + started.id);
});

test('shelf pages loop in both directions and keep the current kit visible after resizing', (t) => {
  mockStorage(t);
  const items = readCollection(models);
  const first = shelfPage(items, items[0].id, 3);
  assert.deepEqual(first.visible, items.slice(0, 3));
  assert.equal(first.adjacent(1), items[3]);
  const last = shelfPage(items, items.at(-1).id, 3);
  assert.equal(first.adjacent(-1), last.visible[0]);
  assert.equal(last.adjacent(1), items[0]);
  for (const size of [1, 2, 3]) {
    const page = shelfPage(items, items[4].id, size);
    assert.ok(page.visible.includes(items[4]));
    assert.equal(page.pages, Math.ceil(items.length / size));
  }
  assert.equal(shelfPage(items, items[0].id, 1).adjacent(-1), items.at(-1));
  assert.equal(shelfPage(items, 'missing', 1).visible[0], items[0]);
  assert.equal(shelfPage([], 'missing', 1).adjacent(1), undefined);
  assert.equal(shelfPage(items.slice(0, 1), items[0].id, 1).adjacent(-1), undefined);
});

test('three Skylines keep independent finishes, decals, display angles, names and manual positions', (t) => {
  mockStorage(t);
  const copies = readCollection([skyline]);
  copies.push(newCopy(skyline, copies));
  copies.push(newCopy(copies[1].model, copies));
  const colors = ['#1455dd', '#ae2410', '#c9aa34'];
  for (const [i, copy] of copies.entries()) {
    const color = colors[i];
    const paint = { color, opacity: 0.6 + i / 10, ...coating('metallic', 55 + i) };
    const decal = { id: 'number', partId: 'bonnet', shape: 'text', text: String(i + 1),
      color, center: [0, 0, 0], orientation: [0, 0, 0, 1], scale: 1 };
    copy.kit = paintPart({ ...EMPTY_KIT, fitted: skyline.partIds, decals: [decal] }, copy.model, 'bonnet', paint);
    copy.angle = 20 * i;
    copy.name = 'Skyline ' + copy.number;
    assert.equal(saveCopy(copy), true);
    assert.equal(saveKit(copy.model, copy.kit), true);
    savePlace(copy.model, { spread: 3 + i });
  }
  rememberSelection(copies[1]);
  const restored = readCollection([skyline]);
  assert.equal(readSelection(restored).id, copies[1].id);
  assert.equal(new Set(restored.map(buildUrl)).size, 3);
  assert.equal(restored.length, 3);
  for (const [i, copy] of restored.entries()) {
    assert.deepEqual(copy, copies[i]);
    assert.equal(readPlace(copy.model, trays).spread, 3 + i);
  }
  saveKit(restored[1].model, EMPTY_KIT);
  const after = readCollection([skyline]);
  assert.deepEqual(after.map(displayArea), ['display', 'shelf', 'display']);
  assert.deepEqual(after[0], copies[0]);
  assert.deepEqual(after[2], copies[2]);
});

test('a fresh copy never imports an older save or its camera from the original kit', (t) => {
  const storage = mockStorage(t);
  const model = models[0];
  storage.set(model.previousStorageKey, JSON.stringify({ fitted: model.partIds.map((id) => model.parts[id].previousPart) }));
  storage.set('kito:copy:corrupt', '{');
  storage.set('kito:copy:missing', JSON.stringify({ slug: 'other', created: 9 }));
  savePlace(model, { spread: 8 });
  const originals = readCollection([model]);
  assert.equal(originals.length, 1);
  assert.ok(originals[0].kit.fitted.length > 0);
  const copy = newCopy(model, originals);
  saveCopy(copy);
  const restored = readCollection([model]);
  assert.equal(restored.length, 2);
  assert.deepEqual(restored[1].kit, EMPTY_KIT);
  assert.equal(readPlace(restored[1].model, createTrays(model).trays).spread, 0);
});

test('shelf order survives reloads and new completions without changing the kits or copy numbers', (t) => {
  mockStorage(t);
  const [aircraft, car] = readCollection([models[0], skyline]);
  const second = newCopy(skyline, [car]);
  saveCopy(second);
  const finish = (item) => saveKit(item.model, { ...EMPTY_KIT, fitted: item.model.partIds });
  finish(aircraft);
  finish(car);
  const reload = () => shelves(readCollection(models), readShelfOrder()).display;
  const initial = reload();
  saveShelfOrder(moveBuild(initial, initial[1], 0));
  assert.deepEqual(reload().map((entry) => entry.id), [car.id, aircraft.id]);
  finish(second);
  assert.deepEqual(reload().map((entry) => entry.id), [car.id, aircraft.id, second.id]);
  saveShelfOrder(moveBuild(reload(), second, 1));
  assert.deepEqual(reload().map((entry) => entry.id), [car.id, second.id, aircraft.id]);
  saveKit(car.model, EMPTY_KIT);
  assert.equal(reload()[0].number, 2);
  finish(car);
  assert.deepEqual(reload().map((entry) => entry.id), [car.id, second.id, aircraft.id]);
});

function portableSave(selectedId = skyline.slug) {
  const file = createSave({ collection: readCollection(models), selectedId, order: readShelfOrder(),
    savedColors: ['#012345'], savedPaints: readSavedPaints() });
  return parseSave(JSON.stringify(file), models);
}

test('every model takes every paint kit, including translucent washes', () => {
  for (const model of models) {
    const id = model.partIds[0];
    for (const kit of paintKits) for (const { name, ...paint } of kit.jars) {
      const painted = paintPart({ ...EMPTY_KIT, fitted: [id] }, model, id, paint);
      assert.deepEqual(partPaint(id, model.parts[id], painted), paint, model.slug + ' / ' + name);
    }
  }
});

test('transfers combine owned paint kits, reject unknown kits and retain older saves', t => {
  const storage = mockStorage(t);
  storage.set(paintKey, JSON.stringify(paintInventory(['wash'], 'wash')));
  const file = portableSave();
  storage.set(paintKey, JSON.stringify(paintInventory(['metal'], 'metal')));
  importSave(previewSave(file, models), models);
  const merged = paintInventory(['wash', 'metal'], 'wash');
  assert.deepEqual(readPaintInventory(), merged);
  assert.throws(() => parseSave(JSON.stringify({ ...file, paintKits: ['unknown'] }), models));
  delete file.paintKits;
  delete file.openKit;
  importSave(previewSave(parseSave(JSON.stringify(file), models), models), models);
  assert.deepEqual(readPaintInventory(), merged);
});

test('portable collections restore copies, display order, finishes, stickers, palettes and manual positions', (t) => {
  const storage = mockStorage(t);
  const copy = newCopy(skyline, readCollection(models));
  const paint = { color: '#012345', opacity: 0.6, ...coating('chrome', 61) };
  const decal = { id: 'number', partId: 'bonnet', shape: 'text', text: '42',
    color: '#ff0000', center: [0, 0, 0], orientation: [0, 0, 0, 1], scale: 1 };
  saveKit(skyline, { ...EMPTY_KIT, fitted: skyline.partIds });
  saveCopy({ ...copy, name: 'Blue', angle: 140 });
  saveKit(copy.model, paintPart({ ...EMPTY_KIT, fitted: skyline.partIds, decals: [decal] }, skyline, 'bonnet', paint));
  savePlace(copy.model, { spread: 12, tray: 'F', scroll: { F: 0.2 }, mode: 'paint',
    view: { direction: [1, 0, 0], zoom: 0.8, target: [1.5, -0.2, 0] } });
  saveShelfOrder([copy.id, skyline.slug]);
  savePaints([paint]);
  const file = portableSave(copy.id);
  assert.equal(file.builds.length, 2);
  assert.doesNotMatch(JSON.stringify(file), /\.glb|storageKey|credit|geometry/);
  storage.clear();
  saveKit(models[0], { ...EMPTY_KIT, fitted: models[0].partIds });
  const preview = previewSave(file, models);
  assert.equal(preview.conflicts.length, 0);
  assert.equal(importSave(preview, models), copy.id);
  const restored = readSelection(readCollection(models));
  assert.equal(restored.name, 'Blue');
  assert.equal(restored.angle, 140);
  assert.deepEqual(restored.kit.decals, [decal]);
  assert.deepEqual(partPaint('bonnet', skyline.parts.bonnet, restored.kit), paint);
  assert.deepEqual(readPlace(restored.model, trays), file.builds[1].place);
  assert.deepEqual(readShelfOrder(), file.order);
  assert.deepEqual(readSavedPaints(), [paint]);
  assert.deepEqual(readKit(models[0]).fitted, models[0].partIds);
  assert.equal(previewSave(file, models).changes.length, 0);
});

test('import keeps both versions by default and replaces only when requested', (t) => {
  mockStorage(t);
  saveKit(skyline, { ...EMPTY_KIT, fitted: ['underbody'] });
  savePlace(skyline, { spread: 3 });
  const file = portableSave();
  saveKit(skyline, { ...EMPTY_KIT, fitted: skyline.partIds });
  savePlace(skyline, { spread: 40 });
  const preview = previewSave(file, models);
  assert.equal(preview.conflicts.length, 1);
  const selected = importSave(preview, models);
  assert.notEqual(selected, skyline.slug);
  const [original, imported] = readCollection([skyline]);
  assert.equal(imported.id, selected);
  assert.equal(readPlace(imported.model, trays).spread, 3);
  assert.equal(readPlace(original.model, trays).spread, 40);
  assert.deepEqual(original.kit.fitted, skyline.partIds);
  assert.throws(() => importSave(preview, models, false), /changed/);
  assert.equal(importSave(previewSave(file, models), models, false), skyline.slug);
  assert.equal(readCollection([skyline]).length, 2);
  assert.deepEqual(readKit(skyline), imported.kit);
});

test('malformed files, invalid IDs, incompatible parts, invalid views and injected keys are rejected before writing', (t) => {
  const storage = mockStorage(t);
  saveKit(skyline, { ...EMPTY_KIT, fitted: ['underbody'] });
  const file = portableSave();
  const before = new Map(storage);
  assert.throws(() => parseSave('not JSON', models));
  for (const change of [
    (f) => f.version++,
    (f) => f.builds.push(f.builds[0]),
    (f) => f.builds[0].slug = 'missing',
    (f) => f.builds[0].id = 'kito:saved-paints',
    (f) => f.builds[0].kit.fitted = ['cap-fl'],
    (f) => f.builds[0].kit.paint.underbody = ['#ffffff'],
    (f) => f.builds[0].kit.decals.push({}),
    (f) => f.builds[0].place.mode = 'photo',
    (f) => f.builds[0].place.spread = -1,
    (f) => f.selectedId = 'unrelated',
    (f) => f.order.push('__proto__'),
    (f) => f.colors.push('red'),
  ]) {
    const invalid = structuredClone(file);
    change(invalid);
    assert.throws(() => parseSave(JSON.stringify(invalid), models));
  }
  assert.deepEqual(storage, before);
});

test('a quota error mid-import rolls back updated and newly created keys', (t) => {
  const storage = mockStorage(t);
  saveKit(skyline, { ...EMPTY_KIT, fitted: skyline.partIds });
  const file = portableSave();
  saveKit(skyline, { ...EMPTY_KIT, fitted: ['underbody'] });
  storage.set('unrelated', 'preserve');
  const before = new Map(storage);
  const write = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    if (key.endsWith(':place')) throw new Error('Full');
    write(key, value);
  };
  assert.throws(() => importSave(previewSave(file, models), models, false), /storage/);
  assert.deepEqual(storage, before);
});
