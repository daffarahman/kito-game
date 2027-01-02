import { clerk } from '../shop/layout.js';
import { roomObstacles } from '../navigation.js';
import { distance, route, visible, visitorWalls } from './routes.js';
import { shortage } from './requests.js';

// Use the same walk, collision avoidance and dialogue camera as ordinary
// visitors. Only the cashier can cross the staff side of the counter.
export function createApproach(people, attendant, placed, walls, detours, random) {
  const staff = visitorWalls(placed, true);
  // Players can stand closer to a bench than a visitor's walking margin.
  const sight = roomObstacles(placed);
  function inSight(player, point) {
    // A seated player is inside their own chair's footprint.
    return visible(player, point, player.stop ? sight.filter(([l, r, b, f]) =>
      player.x <= l || player.x >= r || player.z <= b || player.z >= f) : sight);
  }
  const wallsFor = person => person.clerk ? staff : walls;
  let caller, last, invitation, notify, returning = false, collecting = false;
  let delay, clerkDelay = 0, pickupDelay = 0, elapsed = 0, planning = 0, previousGaps, low;

  function clearCall() {
    if (!caller) return;
    if (invitation) {
      notify(null);
      if (collecting) pickupDelay = 30;
    }
    invitation = null;
    caller.calling = false;
    caller.waveAt = null;
    caller.path = [];
    caller.wait = 0;
    caller.stop = null;
    if (caller.clerk) {
      returning = true;
      clerkDelay = 80 + random() * 45;
    } else last = caller;
    caller = null;
    delay = 30 + random() * 35;
    planning = 0;
  }

  function select(context, time, player) {
    const { career, ready } = context;
    if (ready && pickupDelay > 0) return;
    if (career.vacancies !== previousGaps) {
      previousGaps = career.vacancies;
      low = shortage(previousGaps);
    }
    if (!ready && low && clerkDelay <= 0 &&
        (low.missing.length >= 2 || career.vacancies.length >= 3)) return attendant;
    if (delay > 0 && !ready) return;
    const free = people.filter(p => !p.clerk && !p.customer && !p.camping && !p.build && !p.parcel && !p.snack &&
      !p.pet && !p.sit && !p.handleAt && p.react <= time && !p.stop?.fetch && p.stop?.order == null);
    if (ready) return free.find(p => p.name === career.contract.name);
    const nearby = free.filter(p => p !== last && distance(p, player) < 11);
    const pool = nearby.length ? nearby : free;
    return pool[Math.floor(random() * pool.length)];
  }

  function walkOver(p, player, room) {
    const fixed = wallsFor(p);
    const blocks = detours(p, player, room.clutter);
    // Prefer the player's field of view. Try either shoulder at a wall or bench.
    for (const turn of [0.28, -0.28, 0.86, -0.86, 1.55, -1.55, 2.32, -2.32, Math.PI]) {
      const yaw = (player.yaw ?? 0) + turn;
      const stop = { x: player.x - 1.65 * Math.sin(yaw), z: player.z - 1.65 * Math.cos(yaw), look: player };
      if (!inSight(player, stop)) continue;
      const path = route(p, stop, blocks, fixed);
      if (!path) continue;
      p.stop = stop;
      p.path = path;
      return;
    }
  }

  function step(dt, time, player, room, context, speaker) {
    if (!context) return;
    delay ??= 7 + random() * 9;
    if (returning) {
      attendant.lastInteraction = time;
      if (distance(attendant, clerk) < 0.02) {
        returning = false;
        attendant.path = [];
      } else if (!attendant.path.length && (planning -= dt) <= 0) {
        planning = 0.9;
        attendant.stop = clerk;
        attendant.path = route(attendant, clerk, detours(attendant, player, room.clutter), staff) ?? [];
      }
    }
    if (speaker) return;
    const { career, ready, free } = context;
    if (!ready) pickupDelay = 0;
    if (!free || career.job || (career.contract && !ready) || (caller && collecting !== ready)) {
      clearCall();
      return;
    }
    delay -= dt;
    clerkDelay -= dt;
    pickupDelay -= dt;
    if (!caller) {
      if (returning) return;
      caller = select(context, time, player);
      if (!caller) return;
      collecting = ready;
      caller.calling = true;
      caller.path = [];
      caller.stop = caller.comment = caller.inspect = null;
      caller.wait = 0;
      elapsed = planning = 0;
    }
    const p = caller;
    elapsed += dt;
    if (p.clerk) p.lastInteraction = time;
    if (p.sit || p.rest || p.react > time) return;
    const close = distance(p, player) < 2.35 && inSight(player, p);
    if (invitation) {
      if (!close || elapsed > 22) clearCall();
      else p.stop.look = player;
      return;
    }
    if (elapsed > 50) return clearCall();
    if (close && (!p.path.length || distance(p, player) <= 1.72)) {
      p.path = [];
      p.stop = { look: player };
      p.waveAt = time;
      elapsed = 0;
      const lines = ready ? ['Is it ready?', 'How did it turn out?'] : p.clerk
        ? ['Can you help me restock?', 'Got a minute for the shop?']
        : ['Hey, got a minute?', 'Could you give me a hand?', 'Are you free for a job?'];
      const text = lines[Math.floor(random() * lines.length)];
      invitation = { person: p, text };
      notify = context.onInvite;
      notify(invitation);
    } else if ((planning -= dt) <= 0 && (!p.path.length || distance(player, p.stop) > 2.15)) {
      planning = 0.85;
      walkOver(p, player, room);
    }
  }

  return { step, wallsFor, end(person) { if (person === caller) clearCall(); },
    get invitation() { return invitation; }, get away() { return returning || !!attendant?.calling; } };
}
