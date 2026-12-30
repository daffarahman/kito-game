import { Euler, Group, MathUtils, Mesh, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { offset } from './sandbox.js';
import { handGeometry } from './handGeometry.js';

const broad = new Set(['box', 'lid', 'manual', 'sprue', 'stock', 'paintPack', 'catalog', 'sample', 'model']);
const up = new Vector3(0, 1, 0);
const contact = new Vector3(), palm = new Vector3(), inverse = new Quaternion();
const dimensions = (object, player) => player.shapes.get(object.key)?.size ?? object.size;

export function needsSupport(object, player) {
  return broad.has(object?.type) && dimensions(object, player)[0] >= 0.45;
}

const jawTip = new Vector3(0, 0.018, -0.149);

// Pivot at the jaws. Approach along the rail and slightly away from the
// part, choosing the end nearest the player's right hand.
export function cutterPose(tray, slot, camera, stroke = 0) {
  const rotation = tray.q ? new Quaternion(...tray.q) : new Quaternion().setFromAxisAngle(up, tray.yaw);
  const gate = offset(tray, slot.x, 0.019, slot.z - slot.d * 0.37);
  const eye = camera.position.clone().sub(gate).applyQuaternion(inverse.copy(rotation).invert());
  // Work from the visible face, including a sprue lying upside down.
  if (eye.y < 0) {
    rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI));
    eye.y *= -1;
  }
  const rail = new Vector3(1, 0, 0).applyQuaternion(rotation);
  const right = new Vector3(1, 0.5, 0).applyQuaternion(camera.quaternion);
  const side = rail.dot(right) < 0 ? -1 : 1;
  // When the gate is nearer than the part, lifting the tool would project
  // the blades back over the part. Follow the sightline out toward the rail.
  const slope = MathUtils.clamp(-eye.z / Math.max(eye.y, 0.01), 0, 3.5);
  const lift = 0.04 + (1 - stroke) * 0.027;
  const tip = new Vector3(0, lift, -(lift + 0.02) * slope).applyQuaternion(rotation).add(gate);
  const angle = side * 2.1;
  // Lower the handles at grazing angles to keep the wrist clear too.
  const pitch = -0.34 / (1 + slope * 7);
  const q = rotation.multiply(new Quaternion().setFromEuler(new Euler(pitch, angle, 0, 'YXZ')));
  const base = tip.sub(jawTip.clone().applyQuaternion(q));
  return { x: base.x, y: base.y, z: base.z, yaw: tray.yaw + angle, q: q.toArray() };
}

// The paint ray and physical contact point stay fixed. Keep the displayed
// brush and its grip to the right of that ray, even mid-stroke or mid-zoom.
export function clearBrushAim(node, [width, height, length], camera, cursor, screenWidth) {
  const slope = (cursor.x + 2 * 18 / screenWidth) / camera.projectionMatrix.elements[0];
  const radius = width / 2 * Math.hypot(1, slope);
  let shift = 0;
  for (const end of [-length / 2, length / 2]) {
    contact.set(0, height / 2, end).applyQuaternion(node.quaternion).add(node.position)
      .applyMatrix4(camera.matrixWorldInverse);
    shift = Math.max(shift, -contact.z * slope + radius - contact.x);
  }
  if (shift) node.position.add(contact.set(shift, 0, 0).applyQuaternion(camera.quaternion));
}

// Work in view space, but use the actual body pose after collisions. The
// visual hands never enter the physics world or intercept the picking ray.
function grasp(mesh, side, object, node, camera, player, offhand) {
  const [w, h, d] = dimensions(object, player);
  const { type } = object;
  let pitch = 0.48, yaw = 0.48, roll = -2.25, grip = 0.1;
  let radius = 0;
  palm.set(0, -3, -9);
  if (type === 'cutter') {
    const stroke = player.stroke || 0;
    contact.set(side * (0.048 - stroke * 0.009), 0.018, 0.087);
    pitch = 0.38;
    yaw = 0.55;
    roll = -1.38;
    grip = 0.58 + stroke * 0.38;
    palm.set(-3.7, -1.8, -9.5);
  } else if (type === 'brush') {
    contact.set(0, h / 2, -0.018);
    pitch = 0.27;
    roll = -1.22;
    grip = 0.84;
    palm.set(-3.1, -3.7, -10.5);
  } else if (type === 'part') {
    contact.set(0, h / 2, 0);
    roll = -1.48;
    grip = 0.86;
    palm.set(-3, -4.6, -11);
  } else if (broad.has(type)) {
    // Intersect a horizontal direction towards the palm with the box.
    // Looking down shouldn't move the fingers away from the near edge.
    const support = type === 'sample' || type === 'model';
    const spread = offhand ? -0.09 : 0.74 * Math.min(1, camera.aspect);
    contact.set(side * spread, 0, support ? 0.22 : 1)
      .applyAxisAngle(up, camera.rotation.y).applyQuaternion(inverse.copy(node.quaternion).invert());
    const length = support ? 2.1 : Math.max(Math.abs(contact.x), Math.abs(contact.z), 0.001);
    contact.set(contact.x * w / (2 * length), 0, contact.z * d / (2 * length));
  } else {
    // The thumb stays on the near side as a jar turns in the hand.
    contact.set(0, Math.min(h * 0.51, 0.1), 0);
    radius = w * 0.46;
    yaw = 0.36;
    roll = -1.28;
    grip = w > 0.13 ? 0.34 : 0.64;
    palm.set(-2.7, -2.5, -11);
  }
  contact.applyQuaternion(node.quaternion).add(node.position).applyMatrix4(camera.matrixWorldInverse);
  contact.x += side * radius;
  // Keep each sleeve on its own side when reaching across the screen.
  const depth = Math.max(0.1, -contact.z);
  // Raise the sleeve smoothly when reaching past the blades to the left.
  if (type === 'cutter' && side > 0) {
    const tip = jawTip.clone().applyQuaternion(node.quaternion).add(node.position).applyMatrix4(camera.matrixWorldInverse);
    const across = MathUtils.smoothstep(tip.x - contact.x, 0, 0.08) * MathUtils.smoothstep(contact.y - tip.y, 0, 0.06);
    pitch -= 0.63 * across;
    yaw += 0.5 * across;
  }
  pitch += Math.atan2(Math.max(0, contact.y), depth);
  yaw += Math.atan2(Math.max(0, -side * contact.x), depth);
  const scale = MathUtils.clamp(depth * 1.28, type === 'cutter' ? 1.05 : 0.46, 1.76) * 0.01;
  mesh.rotation.set(pitch, side * yaw, side * roll, 'YXZ');
  mesh.scale.set(side * scale, scale, scale);
  mesh.morphTargetInfluences[0] = grip;
  palm.multiply(mesh.scale).applyQuaternion(mesh.quaternion);
  mesh.position.subVectors(contact, palm);
}

function rest(mesh, side, camera, stride) {
  // Keep resting fingers inside the player's clearance at walls.
  const depth = 0.14;
  const halfHeight = Math.tan(MathUtils.degToRad(camera.fov / 2)) * depth;
  const scale = 0.00242 * Math.min(1, camera.aspect * 1.38);
  const lift = Math.max(0, 1 - camera.aspect) * 0.22;
  mesh.position.set(side * halfHeight * camera.aspect * 0.8, halfHeight * (-0.98 + lift + stride * 0.025), -depth);
  mesh.rotation.set(0.3 + side * 0.03 + stride * 0.04, side * 0.29, side * 0.33 + 0.05, 'YXZ');
  mesh.scale.set(side * scale, scale, scale);
  mesh.morphTargetInfluences[0] = 0.19;
}

export function createHands() {
  const group = new Group();
  const geometry = handGeometry();
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const arms = [1, -1].map(side => {
    const mesh = new Mesh(geometry, material);
    group.add(mesh);
    return { mesh, side, from: new Vector3(), rotation: new Quaternion(), time: 1 };
  });
  let phase = 0, pace = 0;
  function update(camera, player, carried, other, distance, dt, reduced) {
    group.position.copy(camera.position);
    group.quaternion.copy(camera.quaternion);
    phase += distance * Math.PI / 0.69;
    pace = reduced ? 0 : MathUtils.damp(pace, distance ? 1 : 0, 14, dt);
    const left = other ?? (needsSupport(carried, player) ? carried : null);
    let animating = !distance && pace > 0.01;
    for (const arm of arms) {
      const { mesh, side } = arm;
      const obj = side > 0 ? carried : left;
      const node = obj && player.nodes.get(obj.key);
      const offhand = !!obj && obj === other;
      if (arm.key !== obj?.key || arm.offhand !== offhand) {
        arm.from.copy(mesh.position);
        arm.rotation.copy(mesh.quaternion);
        arm.scale = mesh.scale.y;
        arm.grip = mesh.morphTargetInfluences[0];
        arm.time = arm.from.z < 0 ? 0 : 1;
        arm.key = obj?.key;
        arm.offhand = offhand;
      }
      if (node) grasp(mesh, side, obj, node, camera, player, offhand);
      else rest(mesh, side, camera, side * Math.sin(phase) * pace);

      // Blend in screen space only when changing hands. Once in contact
      // the grip tracks the prop exactly, without a second spring or delay.
      arm.time = reduced || mesh.position.z >= 0 ? 1 : Math.min(1, arm.time + dt / 0.19);
      if (arm.time < 1) {
        const t = MathUtils.smoothstep(arm.time, 0, 1);
        const weight = t * arm.from.z / MathUtils.lerp(mesh.position.z, arm.from.z, t);
        mesh.position.lerp(arm.from, 1 - weight);
        mesh.quaternion.slerp(arm.rotation, 1 - t);
        const scale = MathUtils.lerp(arm.scale, mesh.scale.y, weight);
        mesh.scale.set(side * scale, scale, scale);
        mesh.morphTargetInfluences[0] = MathUtils.lerp(arm.grip, mesh.morphTargetInfluences[0], t);
        animating = true;
      }
    }
    return animating;
  }
  return { group, update, dispose() { geometry.dispose(); material.dispose(); } };
}
