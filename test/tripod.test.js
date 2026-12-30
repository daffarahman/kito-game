import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { photo } from '../src/room/navigation.js';
import { modelWidth } from '../src/room/sandbox.js';
import { tripod, tripodCamera } from '../src/room/tripod.js';

test('the booth shoots from the front of the barrel along its physical axis', () => {
  const camera = tripodCamera();
  const forward = new Vector3(0, Math.sin(tripod.pitch), -Math.cos(tripod.pitch));
  const barrel = new Vector3(...tripod.barrel);
  const glass = barrel.clone().addScaledVector(forward, tripod.barrelLength / 2);
  assert.ok(camera.position.distanceTo(glass) < 1e-9);
  assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(forward) < 1e-9);
  for (const point of [tripod.screen, tripod.body, tripod.barrel]) {
    assert.ok(camera.worldToLocal(new Vector3(...point)).z > 0);
  }
});

test('a centered kit fits the tripod frame with the right side and top upright', () => {
  const camera = tripodCamera();
  assert.equal(camera.aspect, 3 / 2);
  const project = (x, y, z) => new Vector3(photo.x + x, y, photo.z + z).project(camera);
  const center = project(0, 0.96, 0);
  assert.ok(Math.hypot(center.x, center.y) < 1e-9);
  for (const x of [-modelWidth / 2, modelWidth / 2]) {
    for (const z of [-0.23, 0.23]) {
      for (const y of [0.842, 1.077]) {
        const point = project(x, y, z);
        assert.ok(point.toArray().every(n => Math.abs(n) < 1));
        assert.equal(Math.sign(point.x), Math.sign(x));
        assert.equal(Math.sign(point.y), Math.sign(y - 0.96));
      }
    }
  }
});
