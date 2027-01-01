import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Object3D, PerspectiveCamera, Quaternion, Raycaster, Vector3 } from 'three';
import { clearBrushAim, createHands, cutterPose } from '../src/room/hands.js';

const box = { key: 'kit', type: 'box', size: [0.72, 0.164, 0.4] };
const cutter = { key: 'tool', type: 'cutter', size: [0.15, 0.035, 0.31] };

test('the entire brush clears the aim point during a stroke at every zoom level', () => {
  const camera = new PerspectiveCamera(56, 1.65);
  camera.position.set(1.17, 1.58, 1.3);
  camera.rotation.set(-0.7, 0.28, 0, 'YXZ');
  camera.updateMatrixWorld();
  const node = new Object3D();
  const size = [0.036, 0.032, 0.34];
  for (const zoom of [1, 2, 4, 8]) {
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    for (const x of [-0.55, 0, 0.65]) {
      for (const pitch of [-1.04, -0.53, 0.15]) {
        node.rotation.set(pitch, 1.31, 0, 'YXZ');
        const hit = new Vector3(x, -0.1, 0.92).unproject(camera);
        node.position.set(0, -0.016, 0.17).applyQuaternion(node.quaternion).add(hit);
        clearBrushAim(node, size, camera, { x }, 1060);
        for (const z of [-0.17, 0.17]) {
          for (let i = 0; i < 12; i++) {
            const a = i * Math.PI / 6;
            const point = new Vector3(0.018 * Math.cos(a), 0.016 + 0.018 * Math.sin(a), z);
            const screen = point.applyQuaternion(node.quaternion).add(node.position).project(camera);
            assert.ok((screen.x - x) * 530 >= 18 - 1e-6);
          }
        }
      }
    }
  }
});

function setup(t) {
  const camera = new PerspectiveCamera(56, 1.6, 0.04, 34);
  const nodes = new Map([[box.key, new Object3D()], [cutter.key, new Object3D()]]);
  nodes.get(box.key).position.set(0, -0.08, -1.15);
  nodes.get(cutter.key).position.set(0.16, -0.12, -0.6);
  const player = { nodes, shapes: new Map() };
  const hands = createHands();
  t.after(() => hands.dispose());
  const [right, left] = hands.group.children;
  function frame(main, other, reduced = true) {
    return hands.update(camera, player, main, other, 1 / 60, reduced);
  }
  return { camera, player, right, left, frame };
}

test('the cutter and sleeve leave the selected sprue part visible while zooming and squeezing', t => {
  const { camera, player, right, frame } = setup(t);
  const tool = player.nodes.get(cutter.key);
  const slot = { gate: { x: 0, y: 0.019, z: -0.04 } };
  const tray = { x: 0, y: -0.019, z: 0 };
  const ray = new Raycaster();
  // Conservative bounds in cutter coordinates for both open and closed poses.
  const jaws = new Box3(new Vector3(-0.03, 0, -0.149), new Vector3(0.03, 0.036, -0.01));
  const handles = new Box3(new Vector3(-0.08, 0, -0.01), new Vector3(0.08, 0.036, 0.16));
  for (const [pitch, zoom] of [[0.36, 1], [0.57, 4], [0.8, 8]]) {
    camera.zoom = zoom;
    camera.rotation.x = -pitch;
    camera.position.set(0, 0.7, 0.7 / Math.tan(pitch));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    ray.setFromCamera({ x: 0, y: 0 }, camera);
    ray.far = camera.position.length();
    for (let i = 0; i < 16; i++) {
      tray.yaw = i * Math.PI / 8;
      tray.q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), tray.yaw).toArray();
      for (const stroke of [0, 0.75, 1]) {
        const pose = cutterPose(tray, slot, camera, stroke);
        tool.position.copy(pose);
        tool.quaternion.fromArray(pose.q);
        tool.updateMatrixWorld();
        player.stroke = stroke;
        frame(cutter);
        right.updateWorldMatrix(true, false);
        const local = ray.ray.clone().applyMatrix4(tool.matrixWorld.clone().invert());
        const view = 'angle ' + i + ', zoom ' + zoom + ', stroke ' + stroke;
        assert.ok(!local.intersectsBox(jaws) && !local.intersectsBox(handles), view);
        assert.equal(ray.intersectObject(right).length, 0, view);
      }
    }
  }
});

test('both palms support a box until the left hand has its own tool', t => {
  const { player, right, left, frame } = setup(t);
  frame(box);
  assert.ok(right.visible && left.visible);
  const a = left.position.clone(), b = right.position.clone();
  assert.ok(a.x < 0 && b.x > 0);
  // Follow the rendered body even if a collision pushes it off the aim ray.
  player.nodes.get(box.key).position.x += 0.05;
  frame(box);
  assert.ok(Math.abs(left.position.x - a.x - 0.05) < 1e-6);
  assert.ok(Math.abs(right.position.x - b.x - 0.05) < 1e-6);
  const held = right.position.clone();
  frame(box, cutter);
  assert.ok(right.visible && left.visible);
  assert.ok(right.position.equals(held));
  assert.ok(!left.position.equals(a));
  const grip = left.morphTargetInfluences[0];
  frame(cutter, box);
  assert.equal(right.morphTargetInfluences[0], grip);
  assert.ok(!right.position.equals(held));
  player.stroke = 1;
  frame(cutter, box);
  assert.ok(right.morphTargetInfluences[0] > grip);
});

test('empty hands hide immediately on swaps and drops, even mid-reach', t => {
  const { player, right, left, frame } = setup(t);
  const visible = () => [right.visible, left.visible];
  assert.deepEqual(visible(), [false, false]);
  frame(cutter, null, false);
  assert.deepEqual(visible(), [true, false]);
  frame(null, cutter, false);
  assert.deepEqual(visible(), [false, true]);
  assert.equal(frame(null, null, false), false);
  assert.deepEqual(visible(), [false, false]);
  player.nodes.delete(cutter.key);
  frame(cutter);
  assert.deepEqual(visible(), [false, false]);
});

test('pickup transitions settle, and reduced motion skips reaching', t => {
  const { right, frame } = setup(t);
  assert.equal(frame(cutter, null, false), true);
  for (let i = 0; i < 12; i++) frame(cutter, null, false);
  assert.equal(frame(cutter, null, false), false);
  const held = right.position.clone();
  frame();
  assert.equal(frame(cutter), false);
  assert.ok(right.visible && right.position.equals(held));
});

test('both hands start reaching from the lower corners of a portrait view', t => {
  const { camera, player, right, left, frame } = setup(t);
  camera.aspect = 390 / 844;
  camera.fov = 72;
  camera.rotation.set(-1.2, 0.8, 0, 'YXZ');
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  camera.localToWorld(player.nodes.get(box.key).position);
  frame(box, null, false);
  for (const hand of [right, left]) {
    const p = hand.getWorldPosition(new Vector3()).project(camera);
    assert.ok(Math.abs(p.x) > 0.5 && Math.abs(p.x) < 1 && p.y < -0.5 && p.y > -1);
  }
});
