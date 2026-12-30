import { MathUtils } from 'three';
import { armchairs, cushionHeight, loungeSeats, sofaSeats } from '../navigation.js';
import { clerk, clerkChair } from '../shop/layout.js';
import { distance, route } from './routes.js';

const { clamp, lerp, smoothstep } = MathUtils;

// Approach from the aisle and turn to face the room before backing into the chair.
// A stop reserves its chair from the moment the route is accepted until stand-up.
export const seats = [...armchairs, ...sofaSeats, ...loungeSeats].map(chair => {
  const dx = Math.sin(chair.yaw), dz = Math.cos(chair.yaw);
  const reach = loungeSeats.includes(chair) ? 0.96 : 0.9;
  return { chair, x: chair.x + reach * dx, z: chair.z + reach * dz,
    look: { x: chair.x + 6 * dx, y: 1.06, z: chair.z + 6 * dz } };
});
export const cashierSeat = { ...clerk, chair: clerkChair };

export function findSeat(p, blocks, people, first) {
  for (let i = 0; i < seats.length; i++) {
    const stop = seats[(first + i) % seats.length];
    if (people.some(q => q !== p && q.stop && (q.stop.chair === stop.chair || distance(q.stop, stop) < 0.8))) continue;
    const path = route(p, stop, blocks);
    if (!path) continue;
    p.stop = stop;
    p.path = path;
    p.wait = 0;
    return true;
  }
  return false;
}

// The same displacement drives the skeleton, hands, dialogue camera and hit tests.
// Step backwards before bending the knees, then reverse that motion to stand.
export function sit(p, stop, down, dt) {
  const { chair } = stop;
  p.sit = clamp(p.sit + (down ? dt : -dt) / 1.2, 0, 1);
  const slide = smoothstep(p.sit, 0, 1);
  p.x = lerp(stop.x, chair.x + 0.04 * Math.sin(chair.yaw), slide);
  p.z = lerp(stop.z, chair.z + 0.04 * Math.cos(chair.yaw), slide);
  p.lowered = (p.height * 0.54 - cushionHeight - 0.13) * smoothstep(p.sit, 0.25, 1);
}

export function visitorHeight(p) {
  if (p.cat) return p.y + p.height;
  return p.height * (1 - 0.42 * (p.rest || 0) - 0.34 * (p.sleep || 0)) - (p.lowered || 0);
}
