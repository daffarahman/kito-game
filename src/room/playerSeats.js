import { fullRoom } from '../economy.js';
import { positionAt, placedSlots, cushionHeight, doorTent, loungeMats, loveseat, loveseatSeats, sofaSeats, sofaSections, workshopCamp } from './navigation.js';
import { clerkChair, mats, tent } from './shop/layout.js';
import { distance } from './visitors/routes.js';
import { benchStop, cashierSeat, seatInRoom, seats } from './visitors/seating.js';

// Use the same cushion and approach positions as the visitors. The two
// seats nearest the bend in the sectional share their legroom.
function target(stop, action, pieces) {
  return { kind: 'sit', stop, control: { action }, pieces };
}

const chairs = [...seats, cashierSeat, benchStop].map(stop => {
  const { chair } = stop;
  if (sofaSeats.includes(chair)) return target(stop, 'Sit on sofa', sofaSections);
  if (loveseatSeats.includes(chair)) return target(stop, 'Sit on loveseat', [loveseat]);
  return target(stop, 'Sit in chair', [chair]);
});

const bags = [...workshopCamp.mats, ...mats, ...loungeMats].map(mat => target({ ...mat, mat }, 'Sit on sleeping bag',
  [{ w: 0.86, d: 2.05, ...mat }]));
// Keep the player's view near the entrance while visitors sit farther back.
for (const shelter of [workshopCamp.tent, doorTent, tent]) {
  const side = shelter !== workshopCamp.tent;
  bags.push(target({ x: shelter.x + (side ? -0.22 : -0.13), z: shelter.z + (side ? 0.13 : -0.22),
    yaw: (side ? -Math.PI / 2 : Math.PI) + 0.12, shelter }, 'Sit on sleeping bag', [shelter]));
}

const choicesByRoom = new WeakMap();
function choicesFor(room) {
  if (!choicesByRoom.has(room)) {
    const move = choices => choices.flatMap(choice => {
      const { stop, control, pieces } = choice;
      const part = stop.chair ?? stop.mat ?? stop.shelter;
      return placedSlots(room, part).map(slot =>
        target(seatInRoom(stop, room, slot), control.action, pieces.map(p => positionAt(slot, room[slot], p))));
    });
    choicesByRoom.set(room, { bags: move(bags), chairs: move(chairs) });
  }
  return choicesByRoom.get(room);
}

function contains({ x, z, w, d }, point) {
  return Math.abs(point.x - x) <= w / 2 && Math.abs(point.z - z) <= d / 2;
}

export function taken(stop, people = []) {
  return people.some(person => {
    if (stop.chair === clerkChair) return person.clerk && (person.sit > 0 || person.rest > 0);
    if (stop.shelter && stop.shelter === person.stop?.shelter) return true;
    if (stop.chair) return distance(person, stop.chair) < 0.56 ||
      (person.stop?.chair && distance(person.stop, stop) < 0.8);
    return distance(person, stop) < 0.62 || (stop.mat && stop.mat === person.stop?.mat);
  });
}

// Test the first physical surface under the pointer. Loose items, people,
// walls and counters in front of a seat retain their own interactions.
export function seatTarget(hit, pose, people, room = fullRoom) {
  if (pose.stop || !hit || hit.object || hit.distance > 3.25) return null;
  const point = hit.point;
  let closest = null, best = Infinity;
  const { bags, chairs } = choicesFor(room);
  for (const choice of point.y <= 0.16 ? bags : chairs) {
    const { stop, pieces } = choice;
    if (!pieces.some(piece => contains(piece, point))) continue;
    const location = stop.chair ?? stop;
    if (distance(pose, location) > 3.15) continue;
    const d = distance(point, location);
    if (d < best) { closest = choice; best = d; }
  }
  return closest && !taken(closest.stop, people) ? closest : null;
}

export function seatedView(stop) {
  const { x, z, yaw = 0 } = stop.chair ?? stop;
  // Visitors look along +Z, while the first-person camera looks along -Z.
  return { stop, x, z, yaw: yaw + Math.PI, pitch: -0.12,
    y: stop.chair ? cushionHeight + 0.74 : stop.shelter ? 0.74 : 0.82 };
}
