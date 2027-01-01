import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, Ray, Vector3 } from 'three';
import { cuttingMat, island } from '../src/room/navigation.js';
import { createPhysics, dt, physicsReady } from '../src/room/physics.js';
import { at, canJoin, joinSections, keyFor, objectsInRoom, offset, sprues, targetAt, tiltedPose, tiltedSize,
  unpackRemaining } from '../src/room/sandbox.js';
import { approachFit, fitSites, joinedPose, modelFrame, modelShape, nearestFit, pieceFrame } from '../src/room/fitting.js';
import { dockPrompt, screenBounds } from '../src/room/prompts.js';
import { frameBudget, renderDpr } from '../src/render/quality.js';
import { EMPTY_KIT, normalizeKit, readProgress } from '../src/workbench/kit.js';

await physicsReady;
const box = (key, x, y, z) => ({ key, type: 'box', size: [0.6, 0.18, 0.42], pos: at(x, y, z) });
const simulate = (sim, duration) => {
  for (let i = 0; i < Math.ceil(duration / dt); i++) sim.step(dt);
};
const forward = { x: 0, y: 0, z: -1 };

test('adaptive rendering ignores idle time, scales back under load and recovers gradually', () => {
  const sample = frameBudget();
  const run = (count, fps, active = true) =>
    Array.from({ length: count }, () => sample(1 / fps, active)).filter(level => level !== undefined);
  assert.deepEqual(run(90, 8, false), []);
  assert.deepEqual(run(14, 20), [2]);
  assert.deepEqual(run(14, 20), [3]);
  assert.deepEqual(run(200, 60), []);
  assert.deepEqual(run(110, 60), [2]);
  assert.equal(renderDpr(1920, 1200, 1), 1);
  assert.equal(renderDpr(800, 536, 2), 2);
  assert.ok(renderDpr(1920, 1200, 1, 2) < 1);
  assert.equal(renderDpr(640, 400, 1, 3), 1);
});

test('throwing transfers momentum to a different body, spins and settles on the floor', t => {
  const sim = createPhysics();
  t.after(() => sim.dispose());
  const a = box('a', 0, 0.2, 1);
  const b = box('b', 0, 0, -0.8);
  sim.sync([a, b]);
  sim.release('a', null, { ...forward, y: -0.14 });
  simulate(sim, 0.2);
  assert.ok(Math.abs(sim.pose(a).q[1]) > 0.05);
  simulate(sim, 4);
  assert.ok(sim.pose(b).z < -1.1);
  assert.ok(Math.abs(sim.pose(b).y) < 0.65);
  const settled = sim.pose(b);
  simulate(sim, 0.5);
  assert.deepEqual(sim.pose(b), settled);
  assert.ok(sim.changes().b);
});

test('retracting the held cutter clears a loose part, then dropping it restores contact', t => {
  const sim = createPhysics();
  t.after(() => sim.dispose());
  const tool = { key: 'cutter', type: 'cutter', size: [0.15, 0.035, 0.31], pos: at(0, 0.01, -0.3) };
  const piece = { key: 'part', type: 'part', size: [0.09, 0.025, 0.07], pos: at(0, 0.003, 0) };
  sim.sync([piece, tool], [tool.key]);
  const targets = new Map([[tool.key, at(0, 0.01, 0.32)]]);
  for (let i = 0; i < 90; i++) sim.step(dt, targets);
  assert.ok(Math.abs(sim.pose(piece).z) < 0.003);
  assert.ok(sim.pose(tool).z > 0.3);
  sim.reset(tool.key, at(0, 0.09, 0.08));
  sim.release(tool.key, null);
  simulate(sim, 1);
  assert.ok(sim.pose(tool).y > 0.01 || Math.abs(sim.pose(piece).z) > 0.003);
});

test('a stack settles onto furniture and lifting its support wakes the other body', t => {
  const sim = createPhysics([{ width: 3, height: 0.12, depth: 2, position: [0, 0.77, 0] }]);
  t.after(() => sim.dispose());
  const bottom = box('bottom', 0, 0.84, 0);
  const top = box('top', 0, 1.1, 0);
  sim.sync([top, bottom]);
  simulate(sim, 3);
  assert.ok(Math.abs(sim.pose(top).y - 1.01) < 0.01);
  sim.sync([top, bottom], ['bottom']);
  for (let i = 0; i < 130; i++) sim.step(dt, new Map([['bottom', at(1.2, 0.83, 0)]]));
  simulate(sim, 1);
  assert.ok(sim.pose(top).y < 0.9);
  const hit = sim.cast({ origin: new Vector3(1.2, 2, 0), direction: new Vector3(0, -1, 0),
    at(d, v) { return v.set(1.2, 2 - d, 0); } });
  assert.equal(hit.object, undefined);
});

function benchPhysics(t) {
  const sim = createPhysics([
    { width: island.width, height: 0.12, depth: island.depth, position: [0, island.top - 0.06, 0] },
    cuttingMat,
  ]);
  t.after(() => sim.dispose());
  return sim;
}

const downAt = (x, z) => new Ray(new Vector3(x, 1.5, z), new Vector3(0, -1, 0));

test('tilting a held box keeps its centre over the target and its lowest corner on the mat', () => {
  const size = [0.75, 0.36, 0.18];
  const goal = at(island.bench, cuttingMat.top, 0, 0.65);
  for (let step = -8; step <= 8; step++) {
    const pitch = step * Math.PI / 8;
    const [, height, depth] = tiltedSize(size, pitch);
    const pose = tiltedPose(goal, pitch, size[1], height);
    const center = offset(pose, 0, size[1] / 2, 0);
    assert.ok(Math.hypot(center.x - goal.x, center.z - goal.z) < 1e-8);
    const corners = [0, size[1]].flatMap(y => [-1, 1].map(s => offset(pose, 0, y, s * size[2] / 2)));
    assert.ok(Math.abs(Math.min(...corners.map(p => p.y)) - cuttingMat.top) < 1e-8);
    if (Math.abs(step) === 4) assert.ok(Math.abs(depth - size[1]) < 1e-8);
  }
});

test('the mat supports thin parts from older saves, flipped parts and stacked parts at the printed surface', t => {
  const sim = benchPhysics(t);
  const [x, , z] = cuttingMat.position;
  const mesh = new Mesh(new PlaneGeometry(1, 0.35).translate(1, 0, 0));
  mesh.geometry.computeBoundingBox();
  const frame = pieceFrame(mesh, { size: [0.088, 0, 0.0308] });
  const part = (key, y) => ({ key, type: 'part', size: [0.1, 0.038, 0.07], pos: at(x, y, z) });
  const bottom = part('old', island.top - 0.002);
  const top = part('flipped', 0.89);
  top.pos.q = [1, 0, 0, 0];
  sim.sync([bottom, top]);
  for (const obj of [bottom, top]) sim.shape(obj.key, frame);
  simulate(sim, 2);
  const edge = x + cuttingMat.width / 2;
  assert.ok(Math.abs(sim.cast(downAt(edge - 0.01, z)).point.y - cuttingMat.top) < 1e-6);
  assert.ok(Math.abs(sim.cast(downAt(edge + 0.01, z)).point.y - island.top) < 1e-6);
  const lower = offset(sim.pose(bottom), 0, frame.lift, 0);
  const upper = offset(sim.pose(top), 0, frame.lift, 0);
  assert.ok(lower.y > cuttingMat.top && lower.y < cuttingMat.top + 0.004);
  assert.ok(upper.y >= lower.y + frame.size[1] && upper.y < lower.y + 0.01);
  assert.equal(sim.cast(downAt(x, z)).object, top);
});

test('a rotated build rests on its individual components and leaves the gap between them clear', t => {
  const sim = benchPhysics(t);
  const parts = {};
  for (const side of [-1, 1]) {
    const mesh = new Mesh(new BoxGeometry(0.2, 0.1, 0.4).translate(0.1, 0, 0));
    mesh.position.x = side * 0.4;
    mesh.geometry.computeBoundingBox();
    parts[side] = mesh;
  }
  const ids = Object.keys(parts);
  const frame = modelFrame(parts, ids, { model: {}, angle: 132 });
  const [x, , z] = cuttingMat.position;
  const obj = { key: 'assembled', type: 'model', pos: at(x, 0.89, z), size: [0.66, 0.235, 0.66] };
  sim.sync([obj]);
  sim.shape(obj.key, modelShape(parts, ids, frame));
  simulate(sim, 2);
  assert.ok(Math.abs(sim.cast(downAt(x, z)).point.y - cuttingMat.top) < 1e-6);
  for (const side of [-1, 1]) {
    const hit = sim.cast(downAt(x, z + side * 0.4 * frame.scale));
    assert.equal(hit.object, obj);
    const bottom = hit.point.y - frame.dims.y;
    assert.ok(bottom >= cuttingMat.top && bottom < cuttingMat.top + 0.003);
  }
});

test('fast small objects cannot tunnel through a thin upright obstacle or the room', t => {
  const sim = createPhysics([{ width: 4, height: 3, depth: 0.025, position: [0, 1.5, 0] }]);
  t.after(() => sim.dispose());
  const part = { key: 'p', type: 'part', size: [0.046, 0.022, 0.035], pos: at(0, 1, 0.3) };
  sim.sync([part]);
  sim.release(part.key, null, forward);
  for (let i = 0; i < 320; i++) {
    sim.step(dt);
    const pos = sim.pose(part);
    assert.ok(pos.z >= 0 && pos.z < 8);
    assert.ok(pos.y > -0.004 && pos.y < 5.6);
  }
});

const model = { slug: 'sample', coverAspect: 1.5, partIds: ['a', 'b'],
  parts: { a: { needs: [] }, b: { needs: ['a'] } } };
const entry = { id: 'sample', model, kit: EMPTY_KIT };
test('a single box exposes the manual, then a sprue, then only loose or fitted components', () => {
  const layout = { [keyFor(entry, 'box')]: at(0, 0, 0), [keyFor(entry, 'lid')]: at(2, 0, 0) };
  const room = (item = entry) => objectsInRoom([item], [item], [], layout, item);
  assert.equal(room().filter(obj => obj.type === 'box').length, 1);
  assert.equal(room().find(obj => obj.type === 'box').inside.type, 'manual');
  layout[keyFor(entry, 'manual')] = at(3, 0, 0);
  assert.equal(room().find(obj => obj.type === 'box').inside.tray.letter, 'A');
  layout[keyFor(entry, 'sprue', 'A')] = at(0, 0, 1);
  const kit = normalizeKit(model, { ...EMPTY_KIT, cut: ['b', 'b', 'a', 'unknown'] });
  assert.deepEqual(kit.cut, ['a', 'b']);
  const loose = room({ ...entry, kit }).filter(obj => obj.type === 'part');
  assert.equal(loose.length, 2);
  assert.ok(canJoin(loose[1], loose[0]));
  assert.ok(canJoin(loose[0], loose[1]));
  const next = room({ ...entry, kit: { ...kit, fitted: ['a'] } });
  assert.equal(next.filter(obj => obj.type === 'part').length, 1);
  assert.ok(canJoin(next.find(obj => obj.type === 'part'), next.find(obj => obj.type === 'model')));
});

test('discarded contents stay out of the open box even when it spills', () => {
  const home = at(0, 0, 0);
  const layout = { 'sample:box': home, 'sample:lid': null, 'sample:manual': null, 'sample:sprue:A': null,
    'brush:0': null };
  const room = objectsInRoom([entry], [], [], layout, entry);
  const box = room.find(o => o.type === 'box');
  assert.ok(box.open);
  assert.equal(box.inside, undefined);
  assert.deepEqual(unpackRemaining(entry, home, layout), {});
  assert.deepEqual(room.find(o => o.type === 'brushes').tools, ['brush:1']);
});

const branch = { ...model, partIds: ['a', 'b', 'c', 'd'],
  parts: { ...model.parts, c: { needs: ['b'] }, d: { needs: ['c'] } } };
const branchKit = { ...EMPTY_KIT, cut: branch.partIds };
function pieces(kit, layout = {}) {
  const copy = { ...entry, model: branch, kit };
  return objectsInRoom([copy], [], [], layout, copy).filter(obj => obj.ids);
}

test('independent sections survive reloading and only a joined kit is complete', () => {
  const [a, , c, d] = pieces(branchKit);
  assert.equal(joinSections(a, d), null);
  assert.equal(joinSections(a, a), null);
  assert.equal(joinSections(a, pieces(branchKit)[1]), null);
  const end = joinSections(c, d);
  assert.deepEqual(end.kit.fitted, ['c', 'd']);
  const [root, middle, section] = pieces(normalizeKit(branch, end.kit));
  assert.deepEqual(section.ids, ['d', 'c']);
  const start = joinSections(root, middle);
  const saved = normalizeKit(branch, JSON.parse(JSON.stringify(start.kit)));
  assert.equal(readProgress(branch, saved).completed, false);
  const [first, second] = pieces(saved, { [end.key]: at(1, 0, 0), [start.key]: at(2, 0, 0) });
  assert.equal(first.pos.x, 1);
  assert.equal(second.pos.x, 2);
  for (const result of [joinSections(first, second), joinSections(second, first)]) {
    assert.equal(result.key, end.key);
    assert.deepEqual(result.kit.fitted, branch.partIds);
    const all = normalizeKit(branch, result.kit);
    assert.equal(pieces(all, { [result.key]: at(1, 0, 0) }).length, 1);
    assert.ok(readProgress(branch, all).completed);
  }
});

test('fit picks the nearest reachable joint and requires both close aim and physical proximity', () => {
  const [a, held, c, d] = pieces(branchKit);
  const meshes = Object.fromEntries(branch.partIds.map((id, index) => {
    const mesh = new Mesh(new BoxGeometry(1, 1, 1));
    mesh.geometry.computeBoundingBox();
    mesh.position.x = index;
    return [id, mesh];
  }));
  const sites = fitSites(held, null, [a, held, c, d], meshes);
  assert.deepEqual(sites.map(site => site.to), ['a', 'c']);
  assert.deepEqual(fitSites(held, c, [a, held, c, d], meshes).map(site => site.to), ['a']);
  const ray = new Ray(new Vector3(0, 1, 0), new Vector3(0, -1, 0));
  const aim = (list, hit) => nearestFit(list, ray, hit, obj => obj.pos);
  const tilt = { ...at(0, 0, 0), q: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.1).toArray() };
  for (const site of sites) {
    const { x, y, z } = site.socket;
    site.target.pos = offset(tilt, (site.to === 'c' ? 0.01 : 0.05) - x, -y, -z);
  }
  held.pos = at(0, 0.8, 0);
  const far = aim(sites);
  assert.ok(far.aligned && !far.ready);
  assert.equal(far.site.target, c);
  held.pos = approachFit(far, 0.5);
  assert.ok(aim(sites).ready);
  assert.equal(aim(sites, { object: d, distance: 0.6 }), null);
  assert.ok(Number.isFinite(joinedPose(far.site, ['b', 'c'], c.pos).x));
  ray.origin.x = 0.16;
  assert.equal(aim(sites).aligned, false);
  ray.origin.set(0, 4, 0);
  assert.equal(aim(sites), null);
  ray.origin.set(2, 1, 0);
  assert.equal(aim(sites), null);
});

test('throwing an open box releases only the remaining contents with the velocity of the box', t => {
  const sim = createPhysics();
  t.after(() => sim.dispose());
  const layout = { [keyFor(entry, 'box')]: at(0, 1.1, 0), [keyFor(entry, 'lid')]: at(3, 0, 0),
    [keyFor(entry, 'manual')]: at(4, 0, 0) };
  const objects = () => objectsInRoom([entry], [entry], [], layout, entry);
  const carton = objects().find(obj => obj.type === 'box');
  sim.sync(objects(), [carton.key]);
  sim.release(carton.key, null, forward);
  const loose = unpackRemaining(entry, sim.pose(carton), layout);
  assert.deepEqual(Object.keys(loose), [keyFor(entry, 'sprue', 'A')]);
  sim.spill(carton.key, loose);
  Object.assign(layout, loose);
  sim.sync(objects());
  simulate(sim, 0.15);
  assert.ok(sim.pose(objects().find(obj => obj.type === 'sprue')).z < -0.5);
  assert.ok(sim.pose(objects().find(obj => obj.type === 'manual')).x > 3.9);
});

test('aiming resolves the correct gate on a tilted and rotated sprue, excluding cut parts', () => {
  const tray = sprues(model).trays[0];
  const pose = { ...at(2, 0.8, 1), q: new Quaternion().setFromAxisAngle(new Vector3(1, 2, 0).normalize(), 1.7).toArray() };
  const slot = tray.slots[1];
  const point = new Vector3().copy(offset(pose, slot.x, 0.03, slot.z));
  const object = { type: 'sprue', tray, item: entry };
  assert.equal(targetAt({ pose, point, object }).slot.id, 'b');
  const direction = new Vector3(-0.8, -0.6, 0).applyQuaternion(new Quaternion(...pose.q));
  const entryPoint = new Vector3().copy(offset(pose, slot.x + slot.w / 2 - 0.001, tray.height / 2, slot.z))
    .addScaledVector(direction, -tray.height / 1.2);
  assert.equal(targetAt({ pose, point: entryPoint, object }, direction).slot, slot);
  object.item = { ...entry, kit: { ...EMPTY_KIT, cut: ['b'] } };
  assert.equal(targetAt({ pose, point, object }).slot, undefined);
});

test('manual controls stay outside the projected book, including at oblique angles', () => {
  const size = { width: 766, height: 560 };
  const camera = new PerspectiveCamera(56, size.width / size.height, 0.04, 28);
  camera.position.set(0, 1.58, 1.05);
  camera.lookAt(0, 0.83, 0.51);
  camera.updateMatrixWorld();
  for (const yaw of [0, 0.2, 0.4, 1.1, 2.35]) {
    const bounds = screenBounds(camera, size, at(0, 0.83, 0.51, yaw), [0.47, 0.014, 0.303]);
    const { top, left } = dockPrompt(bounds, size, 382, 43, 12);
    assert.ok(top + 43 < bounds.top || top > bounds.bottom);
    assert.ok(left >= 0 && left + 382 <= size.width && top > 0 && top + 43 <= size.height);
  }
  const screenshot = { left: 103, right: 728, top: 110, bottom: 530 };
  assert.ok(dockPrompt(screenshot, size, 382, 43, 12).top + 43 < screenshot.top);
  assert.equal(dockPrompt({ ...screenshot, top: 0, bottom: 380 }, size, 382, 43, 12).side, 'below');
});
