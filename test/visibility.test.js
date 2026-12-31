import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BoxGeometry, InstancedMesh, Matrix4, Object3D, PerspectiveCamera, Sphere, Vector3 } from 'three';
import { createRoomView, distant } from '../src/room/visibility.js';
import { door, miniSize } from '../src/room/shop/layout.js';
import { stock } from '../src/room/shop/stock.js';
import { createStockInstances } from '../src/room/shop/stockInstances.js';
import { tripodCamera } from '../src/room/tripod.js';
import { photo } from '../src/room/navigation.js';

function looking(x, z, yaw) {
  const camera = new PerspectiveCamera(56, 16 / 9, 0.04, 34);
  camera.position.set(x, 1.58, z);
  camera.rotation.y = yaw;
  camera.updateMatrixWorld();
  return camera;
}

test('the partition clips distant stock in either direction without closing the glass doorway', () => {
  const view = createRoomView();
  for (const side of [1, -1]) {
    const camera = looking(door.x - side * 4, door.z, -side * Math.PI / 2);
    view.update(camera);
    const x = door.x + side * 4;
    for (const [y, z, expected] of [
      [1, door.z, true], [1, door.z + 3.1, true], [1, door.z + 4, false],
      [1, door.z - 4, false], [4.4, door.z, false], [0.1, door.z, true],
    ]) {
      const center = new Vector3(x, y, z);
      assert.equal(view.intersectsSphere(new Sphere(center, 0.2)), expected);
      assert.equal(view.intersectsBox(new Box3().setFromCenterAndSize(center, new Vector3(0.4, 0.4, 0.4))), expected);
    }
    assert.ok(view.intersectsSphere(new Sphere(new Vector3(door.x, 1, door.z), 0.3)));
    assert.equal(view.intersectsSphere(new Sphere(new Vector3(camera.position.x - side, 1, door.z), 0.3)), false);
  }
});

test('a wall hides the miniatures, a close view shows a subset, and the same card can move between rooms', () => {
  const models = Array.from({ length: 8 }, () => ({ name: 'Kit', coverAspect: 1.6 }));
  const cards = stock(models, {}).filter(o => o.type === 'mini' && o.pos.yaw === 0);
  const view = createRoomView();
  const visible = ({ pos }) => view.intersectsSphere(new Sphere(
    new Vector3(pos.x, pos.y + miniSize[1] / 2, pos.z), Math.hypot(...miniSize) / 2));
  view.update(looking(3, -4, -Math.PI / 2));
  assert.equal(cards.filter(visible).length, 0);
  assert.ok(visible({ pos: { x: 4, y: 1.2, z: -4 } }));
  view.update(looking(13.27, -0.1, 0));
  const count = cards.filter(visible).length;
  assert.ok(count > 0 && count < cards.length / 2);
  view.update(tripodCamera());
  assert.ok(visible({ pos: { ...photo, y: 0.84 } }));
  assert.equal(cards.filter(visible).length, 0);
});

test('distant meshes return to full detail on zoom and stay stable around the threshold', () => {
  const camera = looking(0, 0, 0);
  const center = new Vector3(0, camera.position.y, -5);
  assert.equal(distant(camera, center, 0.26, false), true);
  camera.zoom = 4;
  assert.equal(distant(camera, center, 0.26, true), false);
  camera.zoom = 1;
  center.z = -2.45;
  for (const far of [false, true]) assert.equal(distant(camera, center, 0.26, far), far);
});

test('a shadow refresh leaves the camera slots intact when only the last box is visible', () => {
  const view = createRoomView(), camera = looking(0, 0, 0);
  view.update(camera);
  const items = ['shelf', 'held'].map(key => ({ key, type: 'stock', size: [0.62, 0.38, 0.16] }));
  const prepare = createStockInstances(items);
  const nodes = new Map(items.map(({ key }) => [key, new Object3D()]));
  nodes.get('shelf').position.set(13, 1, 1);
  const held = nodes.get('held');
  held.position.set(0, 1, -2);
  const geometry = new BoxGeometry();
  const main = new InstancedMesh(geometry, undefined, items.length);
  const casters = new InstancedMesh(geometry, undefined, items.length);
  const matrix = new Matrix4();
  for (const shadow of [false, true, false, true, true, false]) {
    prepare({ main, casters }, nodes, view, camera, shadow);
    assert.equal(main.visible, !shadow);
    assert.equal(casters.visible, shadow);
    assert.equal(main.count, 1);
    main.getMatrixAt(0, matrix);
    assert.deepEqual(new Vector3().setFromMatrixPosition(matrix), held.position);
    if (shadow) {
      assert.equal(casters.count, 2);
      casters.getMatrixAt(0, matrix);
      assert.deepEqual(new Vector3().setFromMatrixPosition(matrix), nodes.get('shelf').position);
    }
  }
  held.position.x = 0.5;
  for (const shadow of [true, false]) {
    prepare({ main, casters }, nodes, view, camera, shadow);
    if (shadow) casters.getMatrixAt(1, matrix);
    else main.getMatrixAt(0, matrix);
    assert.deepEqual(new Vector3().setFromMatrixPosition(matrix), held.position);
  }
});

test('miniature cards and their models stay in the camera batch during shadow updates', () => {
  const view = createRoomView(), camera = looking(0, 0, 0);
  view.update(camera);
  const node = new Object3D();
  const nodes = new Map([['mini', node]]);
  const prepare = createStockInstances([{ key: 'mini', type: 'mini', size: miniSize }]);
  const mesh = () => new InstancedMesh(new BoxGeometry(), undefined, 1);
  const batches = { main: mesh(), cover: mesh(), gloss: mesh(), near: mesh(), far: mesh() };
  for (const z of [-1, -5, 1]) {
    node.position.set(0, 1, z);
    for (const shadow of [true, false]) {
      prepare(batches, nodes, view, camera, shadow);
      for (const batch of [batches.main, batches.cover, batches.gloss]) assert.equal(batch.visible, z < 0);
      assert.equal(batches.near.visible, z === -1);
      assert.equal(batches.far.visible, z === -5);
    }
  }
});

test('zoom only updates the miniature buffers that need new transforms', () => {
  const view = createRoomView(), camera = looking(0, 0, 0);
  const items = ['close', 'middle', 'back'].map(key => ({ key, type: 'mini', size: miniSize }));
  const nodes = new Map(items.map(({ key }, i) => {
    const node = new Object3D();
    node.position.set(0, 1.4, [-1, -4, -7][i]);
    return [key, node];
  }));
  const prepare = createStockInstances(items);
  const mesh = () => new InstancedMesh(new BoxGeometry(), undefined, items.length);
  const batches = { main: mesh(), cover: mesh(), gloss: mesh(), near: mesh(), far: mesh() };
  const versions = () => Object.values(batches).map(batch => batch.instanceMatrix.version);
  function draw(zoom) {
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    view.update(camera);
    prepare(batches, nodes, view, camera, false);
  }
  draw(1);
  assert.deepEqual(versions(), [1, 1, 1, 1, 1]);
  draw(2);
  assert.deepEqual(versions(), [1, 1, 1, 2, 2]);
  assert.equal(batches.near.count, 2);
  const matrix = new Matrix4();
  batches.far.getMatrixAt(0, matrix);
  assert.equal(new Vector3().setFromMatrixPosition(matrix).z, -7);
  draw(4);
  assert.deepEqual(versions(), [1, 1, 1, 3, 2]);
  assert.equal(batches.far.visible, false);
  draw(1);
  draw(1);
  assert.deepEqual(versions(), [1, 1, 1, 3, 3]);
  assert.equal(batches.near.count, 1);
  assert.equal(batches.far.count, 2);
  nodes.get('middle').position.z = -5;
  draw(1);
  assert.deepEqual(versions(), [2, 2, 2, 3, 4]);
});
