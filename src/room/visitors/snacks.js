import { MathUtils } from 'three';
import { bin } from '../navigation.js';
import { machines, milkshakeMachine, storeBin } from '../shop/layout.js';
import { snackSize } from '../shop/stock.js';
import { route } from './routes.js';
import { findSeat } from './seating.js';

const smooth = MathUtils.smoothstep;
const mix = MathUtils.lerp;

export function binStops(p, bins, fullBins) {
  const distance = b => Math.hypot(b.x - p.x, b.z - p.z);
  return bins.filter(b => !fullBins.has(b)).sort((a, b) => distance(a) - distance(b)).flatMap(b => {
    const look = { ...b, y: b.height };
    if (b !== storeBin) return [[-1, 0], [0, 1], [1, 0], [0, -1]].map(([dx, dz]) =>
      ({ x: b.x + 1.3 * dx, z: b.z + 1.3 * dz, look, discard: true }));
    return [0.16, 0.92].map(dx => ({ x: b.x + dx, z: b.z - 1.4, look, discard: true }));
  });
}

// Three mouthfuls with a pause between them. Stand up before going to the bin.
const interval = 4;
export const mealDuration = interval * 3;
export function planBreak(p, time, blocks, people, fullBins = new Set(), available, walls, bins = [bin, storeBin]) {
  const meal = p.snack;
  if (!meal && (!(p.nextBreak <= time) || fullBins.size === bins.length)) return false;
  let stops;
  if (meal?.finished) {
    stops = binStops(p, bins, fullBins);
  } else if (meal) {
    // Spread the first orders across both walls. If every chair is taken or
    // unreachable, carry the order to a clear spot and finish it standing.
    if (findSeat(p, blocks, people, [3, 1, 4, 6, 8][meal.product], available, walls)) return true;
    stops = [
      { x: 4.85, z: 0.17 }, { x: 4.56, z: -3.4 }, { x: -3.9, z: 2.6 },
      { x: 15.88, z: 3.36 }, { x: 10.02, z: 3.8 }, { x: 15.78, z: 6.05 },
    ].map(({ x, z }) => ({ x, z, look: { x: x - 1.5, z: z - 1.5, y: 1.36 }, eat: true }));
  } else {
    const machine = machines[p.product];
    // A visitor may already be approaching the other dispenser.
    // Try either shoulder before walking away from the drinks counter.
    stops = [0, -0.38, 0.38].map(dx => ({
      x: machine.x + dx, z: machine.z - (machine.can ? 0.8 : 1.24),
      order: machine.product, look: machine,
    }));
  }
  for (const stop of stops) {
    if (people.some(q => q !== p && q.stop?.look && Math.hypot(q.stop.x - stop.x, q.stop.z - stop.z) < 0.78)) continue;
    const path = route(p, stop, blocks, walls);
    if (!path) continue;
    p.stop = stop;
    p.path = path;
    p.wait = 0;
    return true;
  }
  if (!meal) return false;
  p.stop = null;
  p.wait = 1;
  return true;
}

export function snackPose(p) {
  const { product, lift, toss } = p.snack;
  const noodles = product === 0;
  const h = p.height;
  // Keep the glass upright and bring the straw to the lips.
  if (product === milkshakeMachine.product) {
    return { x: mix(-0.16, -0.027, lift), y: mix(0.636, 0.807, lift) * h - (p.lowered || 0) + 0.18 * toss,
      z: mix(0.355, 0.145, lift) + 0.125 * toss, tilt: -0.29 * lift, noodles, lift };
  }
  // Coordinates are local to the visitor. The cup pivots toward the mouth as the elbow folds.
  const x = mix(noodles ? 0.16 : -0.16, noodles ? 0.064 : -0.027, lift);
  const y = mix(0.636, noodles ? 0.741 : 0.871, lift) * h - (p.lowered || 0) + 0.18 * toss;
  const z = mix(0.355, noodles ? 0.278 : 0.138, lift) + 0.125 * toss;
  const tilt = noodles ? -0.08 * lift : -1.08 * lift;
  return { x, y, z, tilt, noodles, lift };
}

export function handleBreak(p, time, physics) {
  if (p.stop.order != null) {
    p.snack = { product: p.stop.order, lift: 0, toss: 0 };
    p.wait = 0.6;
  } else if (p.stop.discard && p.snack?.finished) {
    const pose = snackPose(p);
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const pos = { x: p.x + c * pose.x + s * pose.z, y: pose.y - snackSize(p.snack.product, true)[1] / 2,
      z: p.z - s * pose.x + c * pose.z, yaw: p.yaw };
    // Aim the ballistic arc at the bin centre, high enough to clear the near rim.
    const target = p.stop.look ?? storeBin;
    const flight = 0.53;
    physics.tossSnack(p.snack.product, pos, {
      x: (target.x - pos.x) / flight, y: 9.81 * flight / 2, z: (target.z - pos.z) / flight,
    });
    p.snack = null;
    p.product = (p.product + 1) % machines.length;
    p.nextBreak = time + 72;
    p.wait = 0.75;
  }
}

export function updateBreak(p, time) {
  const meal = p.snack;
  if (meal.started != null && !meal.finished) {
    const elapsed = time - meal.started;
    const t = elapsed % interval;
    meal.lift = smooth(t, 0.2, 1.1) * (1 - smooth(t, 1.72, 2.62));
    if (elapsed >= mealDuration) {
      meal.lift = 0;
      meal.finished = true;
    }
  }
  meal.toss = p.stop?.discard && p.handleAt ? smooth(time, p.handleAt - 0.42, p.handleAt) : 0;
}
