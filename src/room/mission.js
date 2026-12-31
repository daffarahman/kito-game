import { MathUtils, Ray, Vector3 } from 'three';
import { screenBounds } from './prompts.js';
import { at, offset } from './sandbox.js';
import { displays } from './shop/aisles.js';
import { canServe } from './shop/jobs.js';
import { visitorHeight } from './visitors/seating.js';

// Aiming at any eligible visitor overrides the suggested one.
export function recipient(guide, people, pose, aimed) {
  if (guide.client) return people.find(p => !p.outside && p.name === guide.client);
  if (canServe(aimed)) return aimed;
  let nearest, best = Infinity;
  for (const p of people) {
    if (!canServe(p)) continue;
    const distance = Math.hypot(p.x - pose.x, p.z - pose.z);
    if (distance < best) { nearest = p; best = distance; }
  }
  return nearest;
}

function targets(guide, player, hit) {
  if (guide.areas) return guide.areas;
  if (guide.object) return [{ pos: player.physics.pose(guide.object), size: guide.object.size }];
  if (guide.serve || guide.client) {
    const person = recipient(guide, player.tour?.people ?? [], player.pose, hit?.person);
    if (person) {
      const height = visitorHeight(person);
      return [{ pos: at(person.x, height * 0.5, person.z, person.yaw), size: [0.52, height * 0.5, 0.36] }];
    }
  }
  return [];
}

// Project in camera space first. Perspective division would reverse the turn
// direction for a target behind the player.
export function missionPoint(camera, { width, height }, point, top, bottom = height - 24) {
  const v = new Vector3().copy(point).applyMatrix4(camera.matrixWorldInverse);
  const depth = -v.z;
  if (depth <= camera.near) {
    return { x: v.x < 0 ? 24 : width - 24, y: height / 2, side: v.x < 0 ? 'left' : 'right' };
  }
  v.applyMatrix4(camera.projectionMatrix);
  const x = (1 + v.x) * width / 2, y = (1 - v.y) * height / 2;
  const side = x < 16 ? 'left' : x > width - 16 ? 'right' : y < top ? 'up' : y > height - 16 ? 'down' : null;
  if (side === 'left' || side === 'right') return { x: side === 'left' ? 24 : width - 24, y: height / 2, side };
  if (side) return { x: MathUtils.clamp(x, 30, width - 30), y: side === 'up' ? top : bottom, side };
  return { x, y, depth };
}

function corners(bounds) {
  const l = Math.round(bounds.left) - 3, r = Math.round(bounds.right) + 3;
  const t = Math.round(bounds.top) - 3, b = Math.round(bounds.bottom) + 3;
  const n = Math.min(16, Math.round(Math.min(r - l, b - t) / 4));
  return `M${l + n} ${t}H${l}v${n}M${r - n} ${t}H${r}v${n}M${l + n} ${b}H${l}v-${n}M${r - n} ${b}H${r}v-${n}`;
}

const ray = new Ray();

function obstructionLabel(object, center, camera, distance) {
  const display = displays.get(object?.key);
  if (display && distance < 4) {
    const { home, fixture, side } = display;
    if (Math.hypot(center.x - home.x, center.z - home.z) < 0.1 &&
        (camera.position.z - fixture.z) * side < 0) return 'Other side';
  }
  return Math.max(1, Math.round(distance)) + ' m';
}

export function showMission(player, guide, hit, camera, size, top) {
  const { arrow, physics } = player;
  const aimed = guide.object && hit?.object === guide.object;
  const bottom = size.height - 24 - (guide.held && player.prompt ? player.prompt.offsetHeight : 0);
  let path = '', pin;
  ray.origin.copy(camera.position);
  for (const { pos, size: dimensions } of targets(guide, player, hit)) {
    const center = offset(pos, 0, dimensions[1] / 2, 0);
    const point = missionPoint(camera, size, center, top, bottom);
    if (point.side) {
      pin ??= point;
      continue;
    }
    const distance = ray.direction.subVectors(center, camera.position).length();
    ray.direction.normalize();
    // Don't frame unrelated stock on this side of a shelf, or project a
    // giant rectangle if a corner has crossed the camera's near plane.
    const block = !aimed && physics.cast(ray, Math.max(0, distance - 0.08));
    if ((block && (!guide.object || block.object !== guide.object)) ||
        point.depth <= camera.near + Math.hypot(...dimensions) / 2) {
      if (!pin || pin.side) pin = { ...point, label: obstructionLabel(guide.object, center, camera, distance) };
      continue;
    }
    const bounds = screenBounds(camera, size, pos, dimensions);
    path += corners(bounds);
    if (!pin || pin.side || pin.label) pin = { x: point.x, y: bounds.top - 19 };
  }
  if (player.corners.getAttribute('d') !== path) player.corners.setAttribute('d', path);
  arrow.hidden = !pin || hit?.kind === 'job' || aimed || pin.y < top;
  if (arrow.hidden) return;
  const label = pin.label ?? '';
  if (arrow.textContent !== label) arrow.textContent = label;
  if (arrow.dataset.side !== (pin.side ?? 'down')) arrow.dataset.side = pin.side ?? 'down';
  arrow.style.transform = `translate3d(${Math.round(pin.x)}px,${Math.round(pin.y)}px,0)`;
}
