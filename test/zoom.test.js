import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { deskZoomLimit, listenForPinch, roomZoomLimit, wheelScale, zoomDesk, zoomKey, zoomRoom } from '../src/render/zoom.js';
import { normalizePlace } from '../src/workbench/kit.js';

test('a pinch across the laptop and room zooms around its midpoint on the room canvas', () => {
  const canvas = new EventTarget(), screen = new EventTarget();
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 200 });
  const touch = (surface, type, pointerId, clientX) => surface.dispatchEvent(Object.assign(new Event(type),
    { pointerId, pointerType: 'touch', clientX, clientY: 50 }));
  const changes = [];
  let starts = 0;
  const stop = listenForPinch(canvas, (scale, point) => changes.push([scale, point.x, point.y]), () => starts++, screen);
  touch(screen, 'pointerdown', 1, 150);
  touch(canvas, 'pointerdown', 2, 250);
  touch(screen, 'pointermove', 1, 50);
  touch(screen, 'pointercancel', 1, 50);
  touch(canvas, 'pointermove', 2, 300);
  stop();
  touch(screen, 'pointerdown', 3, 120);
  touch(canvas, 'pointermove', 2, 340);
  assert.equal(starts, 1);
  assert.deepEqual(changes, [[2, -0.25, 0.5]]);
});

test('magnifying an off-centre detail in the workshop keeps the brush on the same ray', () => {
  const camera = new PerspectiveCamera(56, 1.7);
  const pose = { pitch: -0.54, yaw: 2.44 };
  const cursor = new Vector2(-0.36, -0.31);
  function direction(zoom) {
    camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const ray = new Raycaster();
    ray.setFromCamera(cursor, camera);
    return ray.ray.direction;
  }
  const before = direction(1);
  for (const level of [2, roomZoomLimit, 3, 1]) {
    zoomRoom(pose, camera, camera.zoom, level, cursor, pitch => pitch);
    assert.ok(direction(level).distanceTo(before) < 1e-9);
  }
});

test('the lens stays on the paint surface without moving closer, including with a shifted tray', () => {
  const camera = new PerspectiveCamera(53, 1.6);
  camera.position.set(6, 4, 7);
  const orbit = { target: new Vector3(), update() {
    camera.lookAt(this.target);
    camera.updateMatrixWorld();
  } };
  orbit.update();
  camera.setViewOffset(1000, 625, -106, 0, 1000, 625);
  const anchor = new Vector3(0.2, 1.4, 2.1);
  const before = anchor.clone().project(camera);
  const eye = camera.position.clone();
  zoomDesk(camera, orbit, deskZoomLimit, anchor);
  assert.ok(anchor.clone().project(camera).distanceTo(before) < 1e-9);
  assert.equal(orbit.panSpeed, 1 / deskZoomLimit);
  zoomDesk(camera, orbit, 1, anchor);
  assert.ok(camera.position.distanceTo(eye) < 1e-9);
});

test('the lens survives a save while old views and invalid magnifications use the default', () => {
  const read = (lens) => normalizePlace({ partIds: [] }, [{ letter: 'A' }],
    { view: { target: [0, 0, 0], direction: [1, 0, 0], zoom: 0.7, lens } }).view;
  assert.equal(read(12).lens, 12);
  assert.equal(read().zoom, 0.7);
  for (const lens of [null, NaN, -1, Infinity, 100]) assert.deepEqual(read(lens), read());
});

test('zoom shortcuts leave browser shortcuts alone and opposite wheel steps cancel', () => {
  assert.equal(zoomKey({ key: '=', ctrlKey: true }), undefined);
  assert.equal(zoomKey({ key: '0' }), 0);
  assert.equal(zoomKey({ key: '+' }) * zoomKey({ key: '-' }), 1);
  assert.ok(Math.abs(wheelScale({ deltaY: -3, deltaMode: 1 }) * wheelScale({ deltaY: 96 }) - 1) < 1e-9);
});
