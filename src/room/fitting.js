import { Box3, Euler, Quaternion, Vector3 } from 'three';
import { attachmentPoint } from '../workbench/attachment.js';
import { at, connections, modelWidth, offset } from './sandbox.js';

const up = new Vector3(0, 1, 0);
const joints = new WeakMap();
const fitRadius = 0.06;
const reach = 3.6;
// A few windows and fins are single sheets with no volume.
const minThickness = 0.003;

// A loose piece lies flat in its tray slot. Once joined, its original pivot
// and orientation in the kit determine its location within the assembly.
export function pieceFrame(mesh, slot) {
  const box = mesh.geometry.boundingBox;
  const { x, y, z } = box.getSize(new Vector3());
  const turn = Math.PI / 2;
  const rotation = y <= Math.min(x, z) ? new Euler(0, z > x ? turn : 0, 0)
    : x <= z ? new Euler(0, z > y ? turn : 0, turn, 'YXZ')
      : new Euler(turn, y > x ? turn : 0, 0, 'YXZ');
  // Face paired shells and panels outwards, using the same viewing side
  // as the kit illustrator. A half-turn keeps the footprint unchanged.
  if (slot.eye && new Vector3(...slot.eye).applyEuler(rotation).y < 0) {
    const flip = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
    rotation.setFromQuaternion(flip.multiply(new Quaternion().setFromEuler(rotation)));
  }
  const size = new Vector3(x, y, z).applyEuler(rotation);
  const scale = slot.size[0] / Math.abs(size.x);
  const dimensions = size.toArray().map(side => Math.max(minThickness, Math.abs(side) * scale));
  return { rotation, scale, lift: dimensions[1] / 2, size: dimensions, center: box.getCenter(new Vector3()).negate() };
}

export function modelFrame(parts, ids, item, width = modelWidth, centered = false) {
  const bounds = new Box3(), full = new Box3();
  for (const [id, mesh] of Object.entries(parts)) {
    const box = mesh.geometry.boundingBox.clone().translate(mesh.position);
    full.union(box);
    if (ids.includes(id)) bounds.union(box);
  }
  const size = full.getSize(new Vector3());
  const origin = bounds.getCenter(new Vector3()).negate();
  if (!centered) origin.y = -bounds.min.y;
  const dims = bounds.getSize(new Vector3());
  // Keep small standalone assemblies (e.g. a single wheel) easy to pick up.
  const scale = Math.max(width / Math.max(0.001, size.x, size.z, size.y * 1.5),
    0.056 / Math.max(0.001, dims.x, dims.y, dims.z));
  const yaw = ((item.angle ?? 0) - (item.model.category === 'car' ? 54 : 42)) * Math.PI / 180;
  return { offset: origin, scale, yaw, dims: dims.multiplyScalar(scale) };
}

// Retain the gaps between components. Each box uses its mesh's own pivot,
// assembly scale and turn, before the rigid body's world transform.
export function modelShape(parts, ids, { offset, scale, yaw, dims }) {
  const rotation = new Quaternion().setFromAxisAngle(up, yaw);
  const components = ids.map(id => {
    const mesh = parts[id];
    const position = mesh.geometry.boundingBox.getCenter(new Vector3()).add(mesh.position)
      .add(offset).multiplyScalar(scale).applyQuaternion(rotation);
    const size = mesh.geometry.boundingBox.getSize(new Vector3()).multiplyScalar(scale).toArray();
    return { size: size.map(side => Math.max(minThickness, side)), rotation, position };
  });
  const s = Math.abs(Math.sin(yaw)), c = Math.abs(Math.cos(yaw));
  return { components, size: [c * dims.x + s * dims.z, dims.y, s * dims.x + c * dims.z] };
}

function localPoint(obj, parts) {
  if (obj.type === 'part') {
    const mesh = parts[obj.slot.id];
    const { center, rotation, scale, lift } = pieceFrame(mesh, obj.slot);
    return point => point.clone().sub(mesh.position).add(center).multiplyScalar(scale).applyEuler(rotation)
      .addScaledVector(up, lift);
  }
  const frame = modelFrame(parts, obj.ids, obj.item, obj.size[0]);
  return point => point.clone().add(frame.offset).multiplyScalar(frame.scale).applyAxisAngle(up, frame.yaw);
}

// Refine the manual's supporting point from both surfaces. Cache this in
// kit space so moving, dropping or rotating a section never rescans triangles.
function joint(a, b) {
  if (!joints.has(a)) joints.set(a, new WeakMap());
  const cache = joints.get(a);
  if (!cache.has(b)) {
    const near = attachmentPoint(a.position, [b]);
    const source = attachmentPoint(near, [a]);
    cache.set(b, { source, destination: attachmentPoint(source, [b]) });
  }
  return cache.get(b);
}

export function fitSites(held, other, objects, parts) {
  const sites = [];
  const hand = localPoint(held, parts);
  for (const target of objects) {
    if (target === other) continue;
    const links = connections(held, target);
    if (!links.length) continue;
    const local = localPoint(target, parts);
    for (const { from, to } of links) {
      const { source, destination } = joint(parts[from], parts[to]);
      sites.push({ held, target, from, to, source: hand(source), socket: local(destination), destination, parts });
    }
  }
  return sites;
}

function worldPoint(pose, local) {
  return new Vector3().copy(offset(pose, local.x, local.y, local.z));
}

// Project a tilted collider onto world up. Its origin may now sit well
// above the surface, especially for a wing standing on its edge.
function bottomOffset(q, [w, h, d]) {
  if (!q) return 0;
  const axis = up.clone().applyQuaternion(new Quaternion(...q).invert());
  return (Math.abs(axis.x) * w + (Math.abs(axis.y) - axis.y) * h + Math.abs(axis.z) * d) / 2;
}

// Compare distances to individual joints, including when the cursor is just
// outside a thin part's collider. The hand must also reach the joint in 3D.
export function nearestFit(sites, sight, hit, pose, heldSize) {
  let nearest = null;
  for (const site of sites) {
    const point = worldPoint(pose(site.target), site.socket);
    const depth = point.clone().sub(sight.origin).dot(sight.direction);
    if (depth <= 0 || point.distanceTo(sight.origin) > reach) continue;
    if (hit && hit.object !== site.target && hit.distance + 0.025 < depth) continue;
    const miss = sight.distanceToPoint(point);
    if (miss > 0.28 || (nearest && (miss > nearest.miss || (miss === nearest.miss && depth >= nearest.depth)))) continue;
    const aligned = miss <= fitRadius;
    // Tall sections need enough clearance for the bottom of their collider.
    const held = pose(site.held);
    const source = worldPoint(held, site.source);
    const size = heldSize ?? site.held.size;
    const clearance = Math.max(0.16, source.y - held.y + bottomOffset(held.q, size) + 0.065);
    const ready = aligned && source.distanceTo(point) <= clearance;
    nearest = { site, point, depth, miss, aligned, ready };
  }
  return nearest;
}

// Guide the dynamic body just above the joint, leaving room for contact.
export function approachFit(fit, yaw, q, size = fit.site.held.size) {
  const source = fit.site.source.clone();
  if (q) source.applyQuaternion(new Quaternion(...q));
  else source.applyAxisAngle(up, yaw);
  const goal = fit.point.clone().sub(source);
  const pos = at(goal.x, Math.max(fit.point.y + bottomOffset(q, size) + 0.032, goal.y + 0.075), goal.z, yaw);
  if (q) pos.q = q;
  return pos;
}

// Preserve the target joint as the bounds of the combined model expand.
export function joinedPose(site, ids, pose) {
  const frame = modelFrame(site.parts, ids, site.target.item);
  const local = site.destination.clone().add(frame.offset).multiplyScalar(frame.scale).applyAxisAngle(up, frame.yaw);
  const shift = site.socket.clone().sub(local);
  return offset(pose, shift.x, Math.max(0, shift.y), shift.z);
}
