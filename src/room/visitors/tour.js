import { MathUtils, Vector3 } from 'three';
import { island, photo } from '../navigation.js';
import { clerk, counter, returns, shop, shopName, specialtyRacks, storeBin } from '../shop/layout.js';
import { around, clear, distance, route, visible } from './routes.js';
import { handleBreak, planBreak, updateBreak } from './snacks.js';

const starts = [
  // x, z, heading, height, walking speed
  [2.04, -1.58, -0.49, 1.69, 1.05],
  [-2.64, -5.12, 0.32, 1.81, 1.16],
  [5.14, -5.64, Math.PI, 1.64, 0.96],
  [5.65, 2.95, -1.8, 1.76, 1.1],
];
const bench = { x: island.bench, y: 0.94, z: 0 };
const shoppers = [
  [11.3, 2.12, Math.PI, 1.72, 1.12],
  [16.3, -1.42, -1.32, 1.82, 1.19],
  [clerk.x, clerk.z, -Math.PI / 2, clerk.height, 1],
];
const shopStops = [
  { id: 'clerk', x: 16, z: clerk.z, look: { ...clerk, y: 1.64 } },
  { id: 'snack', x: 12.85, z: 6.12, look: { x: 13, y: 1.16, z: 7.35 } },
  { id: 'catalog', x: 10.16, z: -4.45, look: { x: 10.24, y: 1.3, z: -5.49 } },
  { id: 'stock', x: 18.26, z: -2, look: { x: 19.43, y: 1.5, z: -2.28 } },
  ...specialtyRacks.map(({ x, z, side }) => ({ id: 'stock', x, z: z + side * 1.23, look: { x, y: 1.31, z } })),
];
const stations = [
  { id: 'mat', x: island.bench, z: -1.53, look: bench },
  { id: 'paint', x: island.paint, z: -1.54, look: { x: island.paint, y: 0.96, z: -0.43 } },
  { id: 'photo', x: photo.x, z: photo.z + 2.45, look: { ...photo, y: 1.24 } },
  { id: 'tools', x: 3.69, z: 0.22, look: { x: 2.58, y: 1.08, z: 0.12 } },
];

export function interests(objects, carried, other) {
  const stops = [...stations], clutter = [], goods = [];
  let binFull = false;
  for (const o of objects) {
    if (o === carried || o === other) continue;
    const { x, y, z } = o.pos;
    if (o.empty && Math.abs(x - storeBin.x) < storeBin.radius && Math.abs(z - storeBin.z) < storeBin.radius &&
      y > storeBin.height - 0.19 && y < storeBin.height + 0.2) binFull = true;
    if (y < 0.35 && o.size[0] > 0.25) clutter.push(around(o.pos, o.size[0] / 2 + 0.33));
    if (o.carry) goods.push(o);
    if (o.type === 'sample' && y >= 1 && x < counter.x - 1) {
      stops.push({ id: o.key, object: o, x, z: z + 1.14, look: { x, y: y + 0.12, z } });
    }
    if (!['box', 'model', 'manual', 'sprue'].includes(o.type)) continue;
    const look = { x, y: y + o.size[1] / 2, z };
    const stop = { id: o.key, look, object: o };
    if (o.rack || o.shelf) stops.push({ ...stop, x, z: z + 1.26 });
    else if (Math.abs(x) < 3.05 && Math.abs(z) < 0.96) stops.push({ ...stop, x, z: -1.54 });
    else {
      const options = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dz]) =>
        ({ ...stop, x: x + dx * 1.05, z: z + dz * 1.05 }));
      const spot = options.find(p => clear(p));
      if (spot) stops.push(spot);
    }
  }
  if (objects.some(o => o.shop)) stops.push(...shopStops);
  return { stops, clutter, goods, binFull };
}

function remarks(kind, o) {
  const car = o?.item?.model.category === 'car';
  const name = o?.item?.name || o?.item?.model.name;
  switch (kind) {
    case 'greet': return ['Hey! Welcome to ' + shopName + '.', 'Hi! I built that yellow Z.', 'Hey! Working on a kit?', 'Hi! Have a look around.'];
    case 'stock': return ['Another one for the workbench?', 'I like the box art.'];
    case 'sample': return ['That paint job came out great.', 'I want to build one of these.'];
    case 'catalog': return ['I kept this issue for the paint guide.', 'Love that cover.'];
    case 'snack': return ['Time for a coffee.', 'Those noodles smell good.'];
    case 'clerk': return ['What’s new this week?', 'Hey, how’s the build going?'];
    case 'hit':
      if (o.type === 'paint') return ['Hey! This is my good shirt!', 'Do I have paint on me?'];
      if (o.type === 'model') return ['Ow! Is the model okay?!', car ? 'Hit and run!' : 'That was a crash landing!'];
      return ['Ow! What was that for?', 'Hey! Watch it!', 'Oof! A little warning?'];
    case 'miss': return ['Whoa, heads up!', 'That nearly got me!', 'Easy there!'];
    case 'open': return ['Ooh, fresh sprues!', 'Can I see the manual?', 'I love opening a new kit.'];
    case 'cut': return ['Nice clean cut.', 'Careful with the tiny ones!'];
    case 'fit': return ['That clicked right in!', 'It’s taking shape!', 'That seam lines up nicely.'];
    case 'painted': return ['I like that color!', 'Let it dry before the next coat.', 'That really brings out the detail.'];
    case 'complete': return ['You got the last piece in!', 'That deserves a photo!', car ? 'Can we take it for a spin?' : 'Ready for takeoff!'];
    case 'display': return ['Great spot for it!', 'I’m coming back for another look.', 'That belongs on display.'];
    case 'model':
      if (o.ids.length < o.item.model.partIds.length) return [o.ids.length + ' pieces already!', 'Can I watch you finish it?'];
      return [car ? 'Look at those wheels!' : 'Look at that wingspan!', 'You built all of this?', 'I love the detail on this one.'];
    case 'box': return o.open ? ['So many little parts!', 'Where’s the manual?'] :
      ['Ooh, ' + name + '!', 'I’d build this one next.', 'Love the box art.'];
    case 'manual': return ['Which way up does this go?', 'That’s a lot of steps.'];
    case 'sprue': return ['How do you cut those so neatly?', 'Those pieces are tiny.'];
    case 'photo': return ['Good light for a close-up.', 'Say cheese!'];
    case 'paint': return ['I’d go with the blue.', 'What color are you thinking?'];
    case 'tools': return ['That’s a lot of brushes.', 'Got a spare brush?'];
    default: return ['What are we building today?', 'Mind if I watch?'];
  }
}

const angle = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = MathUtils.clamp;

export function createTour(random = Math.random, physics) {
  const pick = list => list[Math.floor(random() * list.length)];
  const people = (physics ? [...starts, ...shoppers] : starts).map(([x, z, yaw, height, pace], i) => ({
    x, z, yaw, height, pace, phase: i * 1.7, speed: 0, tilt: 0, glance: 0, lean: 0,
    path: [], wait: 0, blocked: 0, react: 0, flinch: 0, visible: false,
  }));
  const attendant = physics && people.at(-1);
  if (physics) {
    people[4].nextTrip = 0;
    people[5].nextTrip = 14;
    if (physics.tossSnack) {
      for (const [i, product, delay] of [[5, 0, 0], [3, 1, 0], [1, 2, 25], [4, 3, 44]]) {
        people[i].product = product;
        people[i].nextBreak = delay;
      }
    }
    attendant.clerk = true;
  }
  let time = 0, speech = null, nextChat = 0, lastLine;
  function speak(person, kind, object, priority) {
    const lines = remarks(kind, object);
    const text = pick(lines.filter(line => line !== lastLine)) ?? lines[0];
    lastLine = text;
    speech = { person, text, priority, until: time + 3.6 };
    nextChat = time + 6.5 + random() * 3;
  }
  function greet(player) {
    attendant.focus = player;
    attendant.react = time + 3.6;
    speak(attendant, 'greet', null, 4);
  }
  function react(kind, object, point, person) {
    const thrown = kind === 'hit' || kind === 'miss';
    const priority = thrown ? 3 : ['complete', 'display'].includes(kind) ? 2 : 1;
    if (!thrown && speech && (speech.priority > priority || (speech.priority === priority && speech.until > time + 2.35))) return;
    if (!person) {
      const score = p => distance(p, point) + (p.visible ? 0 : 4);
      person = people.filter(p => !p.clerk && !p.parcel && !p.snack && distance(p, point) < 6.5).sort((a, b) => score(a) - score(b))[0];
      if (!person) return;
    }
    person.react = time + 3.6;
    person.focus = point;
    person.flinch = thrown ? 1 : 0;
    person.inspect = ['fit', 'complete', 'painted', 'display'].includes(kind) && distance(person, point) > 2.3
      ? object.item.id : null;
    speak(person, kind, object, priority);
  }
  function detours(p, player, clutter) {
    return [...clutter, around(player, 0.97), ...people.filter(q => q !== p).map(q => around(q, 0.71))];
  }
  function giveWay(p, blocker, player, room) {
    // Walkers can meet inside each other's planning margin. Step out to
    // the right before replanning, so neither waits forever.
    const dx = p.x - blocker.x, dz = p.z - blocker.z;
    const scale = 1 / Math.max(0.01, Math.hypot(dx, dz));
    const blocks = detours(p, player, room.clutter);
    for (const side of [1, -1, 0]) {
      const back = side ? 0.38 : 0.84;
      const away = { x: p.x + (dx * back - dz * side) * scale, z: p.z + (dz * back + dx * side) * scale };
      if (!clear(away) || !visible(p, away) || !clear(away, blocks)) continue;
      const path = route(away, p.stop, blocks);
      if (path) return [away, ...path];
    }
    return [];
  }
  // A visitor can borrow one of the front-row boxes, then bring it back
  // from the workshop later. Only touch stock still on those two surfaces.
  function errand(p, room, blocks) {
    if (p.parcel) {
      p.stop = p.parcel.destination;
      p.path = route(p, p.stop, blocks) ?? [];
      p.wait = 0.65;
      return true;
    }
    if (p.nextTrip == null || p.nextTrip > time) return false;
    p.nextTrip = time + 10;
    const choices = [];
    for (const object of room.goods) {
      const { home, pos, carry } = object;
      const slot = { x: returns.x + (home.x < 13 ? -1 : 1) * 0.8, y: returns.top, z: returns.z - 0.13, yaw: Math.PI };
      const outgoing = distance(home, pos) < 0.08 && Math.abs(pos.y - home.y) < 0.05;
      if (!outgoing && (distance(pos, slot) > 0.22 || Math.abs(pos.y - slot.y) > 0.06)) continue;
      const desk = { x: slot.x, z: slot.z - 0.91, look: slot };
      const shelf = { ...carry, look: home };
      const start = outgoing ? shelf : desk;
      const destination = outgoing ? desk : shelf;
      if (outgoing && room.goods.some(o => distance(o.pos, slot) < 0.65)) continue;
      if (people.some(q => q !== p && (
        q.parcel?.object.key === object.key || q.stop?.fetch === object.key ||
        (q.stop && distance(q.stop, start) < 0.92) ||
        (q.parcel && distance(q.parcel.destination, destination) < 0.7)
      ))) continue;
      choices.push({ ...start, fetch: object.key, destination, outgoing });
    }
    choices.sort((a, b) => distance(p, a) - distance(p, b));
    for (const stop of choices) {
      const path = route(p, stop, blocks);
      if (!path) continue;
      p.stop = stop;
      p.path = path;
      return true;
    }
    return false;
  }
  function handleStock(p, room) {
    if (p.stop.fetch) {
      const object = room.goods.find(o => o.key === p.stop.fetch);
      const { destination, outgoing } = p.stop;
      p.stop = null;
      p.wait = 0.8;
      if (!object || distance(object.pos, p) > 1.05 || !physics.lift(object)) return;
      // Occasionally toss a returning carton into the shop's open floor.
      const toss = !outgoing && p === people[5] && random() < 0.45;
      p.parcel = { object, since: time, raise: 0, destination: toss ?
        { x: 10.14, z: 3.24, look: { x: 15, z: 4.86, y: 1.2 }, toss } : destination };
    } else if (p.parcel) {
      const { look, toss } = p.parcel.destination;
      const a = angle(p, look);
      physics.release(p.parcel.object.key, look, toss ? { x: Math.sin(a) * 0.56, y: 0.04, z: Math.cos(a) * 0.56 } : null, p);
      p.parcel = null;
      p.nextTrip = time + 18 + 12 * random();
    }
  }
  function carry(targets) {
    for (const p of people) if (p.parcel) {
      const reach = 0.43;
      const lifting = p.handleAt && !p.parcel.destination.toss ? clamp((time - p.handleAt + 0.62) * 2, 0, 1) : 0;
      const height = MathUtils.lerp(p.height * 0.54, p.parcel.destination.look.y + 0.035, lifting);
      p.parcel.raise = Math.max(0, height - p.height * 0.54);
      targets.set(p.parcel.object.key, {
        x: p.x + Math.sin(p.yaw) * reach, z: p.z + Math.cos(p.yaw) * reach,
        y: height + 0.015 * Math.sin(p.phase * 2), yaw: p.yaw + Math.PI,
      });
    }
  }
  function dropParcels() {
    for (const p of people) if (p.parcel) physics.release(p.parcel.object.key);
  }
  function plan(p, player, room) {
    const blocks = detours(p, player, room.clutter);
    if (!p.parcel && (p.snack || !room.binFull) && planBreak(p, time, blocks, people)) return;
    if (errand(p, room, blocks)) return;
    const options = room.stops.filter(s => s.id !== p.last && distance(p, s) > 1 &&
      !people.some(q => q !== p && q.stop && distance(q.stop, s) < 1.12));
    const models = options.filter(s => s.object?.type === 'model');
    // Fitting replaces two objects with a new section. Find it by kit and
    // location once the new physics objects have been installed.
    const preferred = p.inspect && models.filter(s => s.object.item.id === p.inspect)
      .sort((a, b) => distance(a.look, p.focus) - distance(b.look, p.focus))[0];
    p.inspect = null;
    p.path = [];
    for (let tries = 0; tries < 10; tries++) {
      const wander = !options.length || tries > 5 || random() < 0.24;
      const stop = !tries && preferred ? preferred : wander ? { x: random() * 13 - 6.5 + (p.x > shop.left ? 13 : 0), z: random() * 13 - 6.5 }
        : pick(models.length && random() < 0.63 ? models : options);
      const path = route(p, stop, blocks);
      if (!path) continue;
      p.stop = stop;
      p.path = path;
      p.last = stop.id;
      return;
    }
    p.wait = 0.5;
  }
  function step(dt, player, room) {
    if (!time) {
      const onMat = room.stops.filter(s => s.object && distance(s.look, bench) < 1);
      const first = onMat.find(s => s.object.type === 'model') ?? onMat[0] ?? stations[0];
      people[0].stop = first;
      people[0].wait = 5.6;
      people[0].comment = 0.9;
      people[1].stop = stations[1];
      people[1].path = [stations[1]];
      const display = room.stops.find(s => s.object?.shelf);
      if (display) {
        people[2].stop = display;
        people[2].path = route(people[2], display, detours(people[2], player, room.clutter)) ?? [];
      }
    }
    time += dt;
    if (speech && time >= speech.until) speech = null;
    for (const p of people) {
      const reacting = p.react > time;
      if (p.snack) updateBreak(p, time);
      if (p.clerk) {
        p.stop = { look: distance(player, p) < 4.5 ? player :
          { x: counter.x, y: 1.18, z: Math.sin(time * 0.46) > 0 ? 2.18 : 4.5 } };
      } else if (!reacting) {
        if (p.parcel && time - p.parcel.since > 35) {
          physics.release(p.parcel.object.key);
          p.parcel = null;
          p.nextTrip = time + 15;
          p.path = [];
        }
        if (p.handleAt && time >= p.handleAt) {
          p.handleAt = 0;
          if (p.stop.order != null || p.stop.discard) handleBreak(p, time, physics);
          else handleStock(p, room);
        }
        p.wait -= dt;
        if (p.stop?.object) {
          const current = room.stops.find(s => s.id === p.stop.id);
          if (!current || distance(current, p.stop) > 0.48) { p.path = []; p.wait = 0; }
          else p.stop = current;
        }
        if (!p.handleAt && (p.inspect || (!p.path.length && (p.wait <= 0 || (!p.snack && distance(player, p) < 0.85))))) {
          p.comment = null;
          plan(p, player, room);
        }
        if (p.comment && time >= p.comment && time >= nextChat && p.visible && p.wait > 1) {
          speak(p, p.stop.object?.type ?? p.stop.id, p.stop.object, 0);
          p.comment = null;
        }
      }
      const next = reacting ? null : p.path[0];
      const look = reacting ? p.focus : next ?? p.stop?.look;
      const turn = look ? wrap(angle(p, look) - p.yaw) : 0;
      p.yaw += clamp(turn, -dt * 3.6, dt * 3.6);
      const range = next ? distance(p, next) : 0;
      const speed = next ? Math.min(p.pace, p.path.length > 1 ? Infinity : range * 4) * Math.max(0, Math.cos(turn)) : 0;
      p.speed += clamp(speed - p.speed, -dt * 5, dt * 3.1);
      if (next && Math.abs(turn) < 1.05) {
        const travel = Math.min(range, p.speed * dt);
        const t = range ? travel / range : 1;
        const to = { x: p.x + (next.x - p.x) * t, z: p.z + (next.z - p.z) * t };
        const closing = (q, r) => distance(q, to) < r && distance(q, to) < distance(q, p);
        const blocker = closing(player, 0.9) ? player : people.find(q => q !== p && closing(q, 0.69));
        if (blocker) {
          p.speed = 0;
          p.blocked += dt;
          if (p.blocked > 0.28) {
            p.path = giveWay(p, blocker, player, room);
            p.blocked = p.wait = 0;
          }
        } else {
          p.x = to.x;
          p.z = to.z;
          p.blocked = 0;
          p.phase += travel * Math.PI * 2 / (p.height * 0.67);
          if (range === travel || (p.path.length === 1 && range - travel < 0.015)) {
            p.path.shift();
            if (!p.path.length) {
              p.wait = p.stop.look ? 4.6 + 3 * random() : 0.65 + random();
              if (p.stop.fetch || p.parcel || p.stop.order != null || p.stop.discard) p.handleAt = time + 0.97;
              else if (p.stop.eat) {
                p.snack.started = time + 0.66;
                p.wait = 6.58;
              }
              else p.comment = p.stop.look ? time + 0.7 : null;
            }
          }
        }
      }
      const studying = look && !next;
      const pitch = studying ? Math.atan2(p.height * 0.91 - (look.y ?? 1.53), distance(p, look)) : 0;
      p.glance = MathUtils.damp(p.glance, clamp(turn, -0.61, 0.61), 10, dt);
      const tilt = p.snack?.lift ? (p.snack.product === 0 ? 0.41 : -0.12) * p.snack.lift : pitch;
      p.tilt = MathUtils.damp(p.tilt, clamp(tilt, -0.36, 0.63), 5, dt);
      p.lean = MathUtils.damp(p.lean, studying ? 1 : 0, 4, dt);
      p.flinch = Math.max(0, p.flinch - dt * 1.55);
    }
  }
  // Avoid highlighting a box through the head of the visitor you're looking at.
  const point = new Vector3();
  function obscures(ray, distance) {
    return people.some(p => {
      const depth = (p.x - ray.origin.x) * ray.direction.x + (p.z - ray.origin.z) * ray.direction.z;
      const t = depth / (1 - ray.direction.y ** 2);
      if (t <= 0.48 || t >= distance) return false;
      ray.at(t, point);
      return point.y > 0 && point.y < p.height && Math.hypot(point.x - p.x, point.z - p.z) < 0.25;
    });
  }
  return { people, react, greet, carry, dropParcels, step, obscures, get speech() { return speech; }, get time() { return time; } };
}
