import { MathUtils } from 'three';
import { placedSlots, positionAt, slotFor, benchChair, armchairs, cushionHeight, doorTent, loungeSeats, sofaSeats, workshopCamp } from '../navigation.js';
import { clerk, clerkChair, tent } from '../shop/layout.js';
import { distance, route } from './routes.js';

const { clamp, lerp, smoothstep } = MathUtils;

// Approach from the aisle and turn to face the room before backing into the chair.
// A stop reserves its chair from the moment the route is accepted until stand-up.
function chairStop(chair) {
  const dx = Math.sin(chair.yaw), dz = Math.cos(chair.yaw);
  const reach = loungeSeats.includes(chair) ? 0.96 : 0.9;
  return { chair, x: chair.x + reach * dx, z: chair.z + reach * dz,
    look: { x: chair.x + 6 * dx, y: 1.06, z: chair.z + 6 * dz } };
}
export const seats = [...armchairs, ...sofaSeats, ...loungeSeats].map(chairStop);
export const benchStop = chairStop(benchChair);
export const cashierSeat = { ...clerk, chair: clerkChair };

// Use ordinary paths up to the entrance. The reserved bag is inside the tent.
export const tentSeats = [workshopCamp.tent, doorTent, tent].map(shelter => {
  const side = shelter !== workshopCamp.tent;
  const x = shelter.x + (side ? 0.12 : 0), z = shelter.z + (side ? 0 : 0.12);
  const yaw = (side ? -Math.PI / 2 : Math.PI) + 0.24;
  const entrance = { x: x + 1.84 * Math.sin(yaw), z: z + 1.84 * Math.cos(yaw) };
  return { x, z, yaw, shelter, entrance, rest: 'sit',
    look: { x: x + 3 * Math.sin(yaw), z: z + 3 * Math.cos(yaw), y: 1.1 } };
});

// Keep the original mat and shelter references for occupancy checks.
export function seatInRoom(stop, room, slot = slotFor(stop.chair ?? stop.shelter ?? stop.mat)) {
  const entry = room[slot];
  if (entry?.turn == null) return stop;
  const at = point => positionAt(slot, entry, point);
  const moved = at(stop);
  for (const key of ['look', 'chair', 'entrance']) if (stop[key]) moved[key] = at(stop[key]);
  return moved;
}

export function seatsFor(room) {
  return [...seats, benchStop].flatMap(stop =>
    placedSlots(room, stop.chair).map(slot => seatInRoom(stop, room, slot)));
}

export function sitInTent(p, dt) {
  const { entrance, x, z, yaw } = p.stop;
  // Face the aisle, duck under the low roof, then settle onto the bag.
  const t = p.tentProgress = clamp((p.tentProgress || 0) + (p.wait > 0 ? dt : -dt) / 3, 0, 1);
  const travel = smoothstep(t, 0.16, 0.87);
  const fromX = p.x, fromZ = p.z;
  p.yaw = yaw;
  p.x = lerp(entrance.x, x, travel);
  p.z = lerp(entrance.z, z, travel);
  p.rest = smoothstep(t, 0.8, 1);
  p.sleep = 0;
  p.duck = smoothstep(t, 0, 0.23) * (1 - p.rest);
  p.lowered = p.height * 0.36 * p.duck;
  p.phase += Math.hypot(p.x - fromX, p.z - fromZ) * (p.wait > 0 ? -1 : 1) * 10;
  if (!t) p.stop = null;
}

export function findSeat(p, blocks, people, first, available = seats, walls) {
  for (let i = 0; i < available.length; i++) {
    const stop = available[(first + i) % available.length];
    if (people.some(q => q !== p && q.stop && (q.stop.chair === stop.chair || distance(q.stop, stop) < 0.8))) continue;
    const path = route(p, stop, blocks, walls);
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
  return p.height * (1 - 0.42 * (p.rest || 0) - 0.34 * (p.sleep || 0)) - (p.lowered || 0) + tentRise(p);
}

// The bag inside a tent sits 10 cm higher than the loose pads.
export const tentRise = p => p.tentProgress ? 0.1 * p.rest : 0;
