import { Box3, Frustum, Matrix4, Plane, Vector3 } from 'three';
import { door } from './shop/layout.js';

// The glass doors are the only sight line through the partition. Keep the
// opening slightly oversized so the trim and objects crossing it stay visible.
const left = door.z - door.half - 0.08, right = door.z + door.half + 0.08;
const top = door.height + 0.08;
const opening = new Box3(new Vector3(door.x - 0.08, 0, left), new Vector3(door.x + 0.08, top, right));

export function createRoomView() {
  const frustum = new Frustum(), projection = new Matrix4();
  const sides = [new Plane(), new Plane(), new Plane(), new Plane()];
  const corner = new Vector3();
  let direction, throughDoor;
  function update(camera) {
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = camera.position;
    const dx = door.x - eye.x;
    direction = Math.abs(dx) < 0.1 ? 0 : Math.sign(dx);
    throughDoor = frustum.intersectsBox(opening);
    if (!direction || !throughDoor) return;
    // Four inward-facing planes through the eye and the doorway edges.
    const distance = Math.abs(dx);
    sides[0].normal.set(direction * (eye.z - left), 0, distance);
    sides[1].normal.set(direction * (right - eye.z), 0, -distance);
    sides[2].normal.set(direction * eye.y, distance, 0);
    sides[3].normal.set(direction * (top - eye.y), -distance, 0);
    for (const plane of sides) plane.constant = -plane.normal.normalize().dot(eye);
  }
  function intersectsSphere(sphere) {
    if (!frustum.intersectsSphere(sphere)) return false;
    if ((sphere.center.x - door.x) * direction <= sphere.radius) return true;
    if (!throughDoor) return false;
    for (const plane of sides) if (plane.distanceToPoint(sphere.center) < -sphere.radius) return false;
    return true;
  }
  function intersectsBox(box) {
    if (!frustum.intersectsBox(box)) return false;
    const { min, max } = box;
    if (direction === 0 || (direction > 0 ? min.x <= door.x : max.x >= door.x)) return true;
    if (!throughDoor) return false;
    for (const plane of sides) {
      const { x, y, z } = plane.normal;
      corner.set(x > 0 ? max.x : min.x, y > 0 ? max.y : min.y, z > 0 ? max.z : min.z);
      if (plane.distanceToPoint(corner) < 0) return false;
    }
    return true;
  }
  return { update, intersectsSphere, intersectsBox };
}

// Switch at roughly 70 pixels across at 720p. Hysteresis keeps the mesh
// stable while walking near the threshold, and optical zoom restores detail.
export function distant(camera, center, width, wasDistant) {
  const threshold = width * camera.zoom * (wasDistant ? 9 : 10);
  return center.distanceToSquared(camera.position) > threshold * threshold;
}
