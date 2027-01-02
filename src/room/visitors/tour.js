import { Box3, MathUtils, Ray, Vector3 } from 'three';
import { fullRoom, saleSlot } from '../../economy.js';
import { itemSlots, tableSlots, installed, origins, pieceBoxes, positionAt, clearPose, roomBins, collection, island, loungeMats, photo, workshopCamp } from '../navigation.js';
import { clerk, counter, gear, kitchen, mats, miniRack, returns, shop, shopName, specialtyRacks, storeBin } from '../shop/layout.js';
import { around, clear, distance, route, visible, visitorWalls } from './routes.js';
import { cashierSeat, findSeat, seatsFor, seatInRoom, sit, sitInTent, tentSeats, visitorHeight } from './seating.js';
import { binStops, handleBreak, mealDuration, planBreak, updateBreak } from './snacks.js';
import { chatWithCat } from './cat.js';
import { onShelf, outside, shopTrip, slideStreetDoor } from './shopping.js';
import { startDialogue } from './dialogue.js';
import { createApproach } from './approach.js';

const starts = [
  // x, z, heading, height, walking speed
  [2.04, -1.58, -0.49, 1.69, 1.05],
  [-2.34, -4.29, 0.32, 1.81, 1.16],
  [5.14, -5.64, Math.PI, 1.64, 0.96],
  [5.65, 2.95, -1.8, 1.76, 1.1],
];
const bench = { x: island.bench, y: 0.94, z: 0 };
const shoppers = [
  [11.3, 2.12, Math.PI, 1.72, 1.12],
  [15.96, 0.36, -1.32, 1.82, 1.19],
];
export const clerkIdleTime = 180;
const shopStops = [
  { id: 'clerk', x: counter.x - 1.18, z: clerk.z, look: { ...clerk, y: 1.64 } },
  { id: 'snack', x: kitchen.x, z: kitchen.z - 1.34, look: { ...kitchen, y: 1.16 } },
  { id: 'catalog', x: 10.16, z: -4.45, look: { x: 10.24, y: 1.3, z: -5.49 } },
  { id: 'mini', x: miniRack.x, z: miniRack.z + 1.02, look: { ...miniRack, y: 1.3 } },
  { id: 'camp', x: 17.22, z: -0.45, look: { ...gear, y: 1.5 } },
  ...specialtyRacks.map(({ x, z, side }) => ({ id: 'stock', x, z: z + side * 1.23, look: { x, y: 1.31, z } })),
];
const stations = [
  { id: 'mat', x: island.bench, z: -1.53, look: bench },
  { id: 'paint', x: island.paint, z: -1.54, look: { x: island.paint, y: 0.96, z: -0.43 } },
  { id: 'photo', x: photo.x, z: photo.z + 2.45, look: { ...photo, y: 1.24 } },
  { id: 'tools', x: 3.69, z: 0.22, look: { x: 2.58, y: 1.08, z: 0.12 } },
];

// Each pair browses its own room between visits to the sleeping bags.
function camp(room, bags, stops, shelters, extra = []) {
  const beds = [...bags, ...extra].map(mat => {
    const { x, z, yaw = 0 } = mat;
    return seatInRoom({ ...mat, mat, yaw, look: { x: x + 2 * Math.sin(yaw), z: z + 2 * Math.cos(yaw), y: 0.4 } }, room);
  });
  return beds.slice(0, bags.length).map((bed, index) => ({ bed, index, beds, stops, tent: shelters[index % shelters.length] }));
}
const workshopStops = [
  ...stations,
  { id: 'display', x: collection.display, z: collection.z + 1.52, look: { x: collection.display, z: collection.z, y: 1.18 } },
  { id: 'shelf', x: collection.shelf, z: collection.z + 1.52, look: { x: collection.shelf, z: collection.z, y: 1.37 } },
  { id: 'returns', x: returns.x, z: returns.z - 1.23, look: { ...returns, y: returns.top } },
];
function stopsFor(list, room) {
  return list.flatMap(stop => {
    const key = stop.id === 'returns' ? 'table' : stop.id === 'tools' ? 'mat' : stop.id;
    const slots = key === 'mat' || key === 'paint' ? [key] : (itemSlots[key] ?? [key]).filter(slot => room[slot]);
    return slots.map(slot => {
      const at = point => positionAt(slot, room[slot], point);
      return { ...at(stop), look: at(stop.look) };
    });
  });
}
function campersFor(room) {
  const pads = [...workshopCamp.mats, ...loungeMats].filter(mat => installed(room, mat));
  const stops = stopsFor(workshopStops, room);
  return [
    ...camp(room, mats, shopStops, tentSeats.filter(s => s.x > shop.left)),
    ...camp(room, pads.slice(0, 2), stops, tentSeats.filter(s => s.x < shop.left && installed(room, s.shelter))
      .map(stop => seatInRoom(stop, room)), pads.slice(2)),
  ];
}
const arrivals = campers => [
  ...starts, ...shoppers,
  ...campers.map(({ bed, index }) => [bed.x, bed.z, 0, index ? 1.67 : 1.78, 1.1]),
  [clerk.x, clerk.z, -Math.PI / 2, clerk.height, 1],
];
const names = ['Mika', 'Ren', 'Aya', 'Jo', 'Nina', 'Leo', 'Yui', 'Ken', 'Emi', 'Tom', 'Cashier'];

export function interests(objects, carried, other, placed = fullRoom) {
  const stops = stopsFor(stations, placed), clutter = [], goods = [], forSale = [];
  const walls = visitorWalls(placed);
  const bins = [...roomBins(placed), storeBin];
  const fullBins = new Set();
  const hasTable = itemSlots.table.some(key => placed[key]);
  for (const o of objects) {
    if (o === carried || o === other) continue;
    const { x, y, z } = o.pos;
    if (o.empty) for (const b of bins) {
      if (Math.abs(x - b.x) < b.radius && Math.abs(z - b.z) < b.radius &&
        y > b.height - 0.19 && y < b.height + 0.2) fullBins.add(b);
    }
    if (y < 0.35 && o.size[0] > 0.25) {
      const radius = o.type === 'cardboard' ? Math.hypot(o.size[0], o.size[2]) / 2 : o.size[0] / 2;
      clutter.push(around(o.pos, radius + 0.33));
    }
    if (!o.restock && !o.reserved && saleSlot(o.key) && onShelf(o)) forSale.push(o);
    if (o.carry && hasTable) goods.push(o);
    if (o.type === 'sample' && !o.restock && y >= 1 && x < counter.x - 1) {
      stops.push({ id: o.key, object: o, x, z: z + 1.14, look: { x, y: y + 0.12, z } });
    }
    if (!['box', 'model', 'manual', 'sprue'].includes(o.type)) continue;
    const look = { x, y: y + o.size[1] / 2, z };
    const stop = { id: o.key, look, object: o };
    if (o.rack || o.shelf) {
      const yaw = o.pos.yaw ?? 0;
      stops.push({ ...stop, x: x + Math.sin(yaw) * 1.26, z: z + Math.cos(yaw) * 1.26 });
    } else {
      const desk = tableSlots.find(slot => {
        if (!placed[slot]) return false;
        const [box] = pieceBoxes(slot, placed[slot]);
        return Math.abs(x - box.x) < box.w/2 && Math.abs(z - box.z) < box.d/2;
      });
      const local = positionAt(desk, placed[desk], { x, z }, true);
      const options = desk ? [-1, 1].map(side => ({ x: local.x, z: origins[desk].z + side * 1.54 }))
        : [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dz]) => ({ x: x + dx * 1.05, z: z + dz * 1.05 }));
      const spot = options.map(p => positionAt(desk, placed[desk], p)).find(p => clear(p, walls));
      if (spot) stops.push({ ...stop, ...spot });
    }
  }
  if (objects.some(o => o.shop)) stops.push(...shopStops);
  return { stops, clutter, goods, forSale, fullBins, bins };
}

function remarks(kind, o) {
  const car = o?.item?.model.category === 'car';
  const name = o?.item?.name || o?.item?.model.name;
  switch (kind) {
    case 'pet': return ['Hey, little one.', 'There you are!', 'Hi, sweetie.'];
    case 'greet': return ['Hey! Welcome to ' + shopName + '.', 'Hi! I built that gold Z.', 'Hey! Working on a kit?', 'Hi! Have a look around.'];
    case 'mini': return ['That one fits in my pocket!', 'I’m collecting the whole series.'];
    case 'camp': return ['That tent looks comfy.', 'I could use a nap.'];
    case 'stock': return ['Another one for the workbench?', 'I like the box art.'];
    case 'sample': return ['That paint job came out great.', 'I want to build one of these.'];
    case 'catalog': return ['I kept this issue for the paint guide.', 'Love that cover.'];
    case 'snack': return ['Time for a coffee.', 'Those noodles smell good.', 'I’m getting a Nice Milk hazelnut shake.'];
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

export function createTour(random = Math.random, physics, cat = null, placed = fullRoom) {
  const [matStop, paintStop] = stopsFor(stations.slice(0, 2), placed);
  const campers = campersFor(placed);
  const visitors = arrivals(campers);
  if (physics?.checkout) visitors.splice(-1, 0,
    [outside.x, outside.z, Math.PI, 1.71, 1.16],
    [outside.x, outside.z, Math.PI, 1.79, 1.22]);
  const available = seatsFor(placed);
  const walls = visitorWalls(placed);
  const pick = list => list[Math.floor(random() * list.length)];
  const people = (physics ? visitors : starts).map(([x, z, yaw, height, pace], i) => ({
    name: names[i], x, z, yaw, height, pace, phase: i * 1.7, speed: 0, tilt: 0, glance: 0, lean: 0,
    path: [], wait: 0, sit: 0, lowered: 0, blocked: 0, react: 0, flinch: 0, visible: false,
  }));
  const residents = cat ? [...people, cat] : people;
  const attendant = physics && people.at(-1);
  for (const p of people.slice(0, starts.length + shoppers.length)) Object.assign(p, clearPose(p, walls));
  if (cat) Object.assign(cat, clearPose(cat, walls));
  if (physics) {
    people[0].nextSeat = 13;
    people[0].preferredSeat = available.length - 1;
    people[2].nextSeat = 4;
    people[2].preferredSeat = 6;
    people[4].nextTrip = 0;
    people[5].nextTrip = 14;
    if (physics.tossSnack) {
      for (const [i, product, delay] of [[5, 0, 0], [3, 1, 0], [1, 2, 10], [4, 3, 44]]) {
        people[i].product = product;
        people[i].nextBreak = delay;
      }
    }
    for (const [i, camper] of campers.entries()) {
      const p = people[starts.length + shoppers.length + i];
      p.camping = camper;
      p.rest = 1;
      p.sleep = camper.bed.rest === 'sleep' ? 1 : 0;
      p.stop = camper.bed;
      p.yaw = p.stop.yaw;
      p.wait = camper.index ? 16 : 7;
      p.nextRest = p.wait;
      p.preferTent = true;
    }
    if (physics.checkout) people.slice(-3, -1).forEach((p, i) => {
      p.name = i ? 'Jun' : 'Sora';
      p.customer = 'enter';
      p.outside = true;
      p.wait = i ? 39 : 5;
    });
    attendant.name = 'Cashier';
    attendant.clerk = true;
    attendant.rest = attendant.sleep = 0;
    attendant.lastInteraction = 0;
  }
  let streetOpening = 0;
  const approach = createApproach(people, attendant, placed, walls, detours, random);
  let time = 0, speech = null, nextChat = 0, lastLine, speaker = null;
  function speak(person, kind, object, priority) {
    if (speaker) return;
    const lines = remarks(kind, object);
    const text = pick(lines.filter(line => line !== lastLine)) ?? lines[0];
    lastLine = text;
    speech = { person, text, priority, until: time + 3.6 };
    nextChat = time + 6.5 + random() * 3;
  }
  function wakeClerk() {
    if (attendant) attendant.lastInteraction = time;
  }
  function talk(person = attendant, wakeNow = false) {
    if (speaker || person?.outside || !residents.includes(person)) return null;
    speaker = person;
    speech = null;
    if (person.cat) return chatWithCat(person);
    person.comment = null;
    if (person.clerk && person.sleep <= 0.3) wakeClerk();
    return startDialogue(person, time, random, () => {
      if (person.clerk) wakeClerk();
      else {
        person.awake = true;
        person.wait = Math.max(person.wait, 6);
      }
    }, wakeNow);
  }
  function endTalk() {
    if (speaker?.clerk && speaker.lastInteraction > time - clerkIdleTime) wakeClerk();
    approach.end(speaker);
    speaker = null;
    nextChat = time + 2;
  }
  function greet(player) {
    wakeClerk();
    attendant.focus = player;
    attendant.react = time + 3.6;
    speak(attendant, 'greet', null, 4);
  }
  function react(kind, object, point, person) {
    if (speaker && person === speaker) return;
    if (person?.clerk) wakeClerk();
    const thrown = kind === 'hit' || kind === 'miss';
    const priority = thrown ? 3 : ['complete', 'display'].includes(kind) ? 2 : 1;
    if (!thrown && speech && (speech.priority > priority || (speech.priority === priority && speech.until > time + 2.35))) return;
    if (!person) {
      const score = p => distance(p, point) + (p.visible ? 0 : 4);
      person = people.filter(p => !p.customer && !p.clerk && !p.rest && !p.sit && !p.build && !p.parcel && !p.snack && !p.pet && distance(p, point) < 6.5).sort((a, b) => score(a) - score(b))[0];
      if (!person) return;
    }
    person.reaction = kind;
    person.react = time + 3.6;
    person.focus = point;
    person.flinch = thrown ? 1 : 0;
    person.inspect = !person.build && !person.camping && ['fit', 'complete', 'painted', 'display'].includes(kind) && distance(person, point) > 2.3
      ? object.item.id : null;
    speak(person, kind, object, priority);
  }
  function detours(p, player, clutter) {
    return [...clutter, around(player, 0.97), ...residents.filter(q => !q.outside && q !== p).map(q => around(q, q.cat ? 0.51 : q.rest ? 1.18 : 0.71))];
  }
  function giveWay(p, blocker, player, room) {
    // Walkers can meet inside each other's planning margin. Step out to
    // the right before replanning, so neither waits forever.
    if (p.customer === 'enter' || p.customer === 'exit') return [];
    const dx = p.x - blocker.x, dz = p.z - blocker.z;
    const scale = 1 / Math.max(0.01, Math.hypot(dx, dz));
    const blocks = detours(p, player, room.clutter);
    const fixed = approach.wallsFor(p);
    for (const side of [1, -1, 0]) {
      const back = side ? 0.38 : 0.84;
      const away = { x: p.x + (dx * back - dz * side) * scale, z: p.z + (dz * back + dx * side) * scale };
      if (!clear(away, fixed) || !visible(p, away, fixed) || !clear(away, blocks)) continue;
      const path = route(away, p.stop.entrance ?? p.stop, blocks, fixed);
      if (path) return [away, ...path];
    }
    return [];
  }
  function deskFor(key, side, face = 1, entry = placed[key]) {
    const x = returns.x + side * 0.82;
    const at = point => positionAt(key, entry, point);
    return { ...at({ x, z: returns.z - face * 0.91, yaw: face === 1 ? 0 : Math.PI }),
      key, side, face, look: at({ x, z: returns.z - face * 0.22, y: returns.top }) };
  }
  // Preview against the proposed layout so a wall can move the builder
  // to the opposite edge before the player confirms the placement.
  function previewBuilders(slot, hit, player) {
    if (!hit.position) return;
    const poses = new Map();
    let obstacles;
    for (const p of people) {
      const job = p.build;
      if (job?.stage !== 'work' || job.key !== slot) continue;
      obstacles ??= visitorWalls({ ...placed, [slot]: hit.position });
      const options = [job.face, -job.face].map(face => deskFor(slot, job.side, face, hit.position));
      const pose = options.find(d => clear(d, obstacles));
      if (!pose) hit.issue ??= 'Leave space for the builder';
      else if (distance(pose, player) < 0.62) hit.issue ??= 'Step back from the builder';
      poses.set(p, pose ?? options[0]);
    }
    return poses;
  }
  function seatBuilder(p, build) {
    const desk = deskFor(build.key, build.side, build.face);
    Object.assign(p, { x: desk.x, z: desk.z, yaw: desk.yaw, stop: desk, build, path: [], wait: 0, speed: 0 });
  }
  function resumeBuilds(saved) {
    for (const [index, build] of saved ?? []) {
      const p = people[index];
      if (build.stage === 'work' && placed[build.key]) {
        if (!clear(deskFor(build.key, build.side, build.face), walls)) build.face *= -1;
        seatBuilder(p, build);
      } else if (build.stage !== 'work') {
        if (build.stage === 'toss') build.stage = 'bin';
        Object.assign(p, clearPose(build.pose, walls), { build });
        if (build.stage === 'leave') p.customer = 'leave';
      }
    }
  }
  function saveBuilds() {
    return people.flatMap((p, i) => p.build ? [[i, { ...p.build, pose: { x: p.x, z: p.z, yaw: p.yaw } }]] : []);
  }
  function errand(p, room, blocks) {
    if (p.parcel) {
      p.stop = p.parcel.destination;
      p.path = route(p, p.stop, blocks, walls) ?? [];
      p.wait = 0.65;
      return true;
    }
    if (!(p.nextTrip <= time)) return false;
    p.nextTrip = time + 10;
    const choices = room.goods.filter(o => onShelf(o) &&
      !people.some(q => q.build?.object.key === o.key || q.parcel?.object.key === o.key || q.stop?.fetch === o.key))
      .sort((a, b) => distance(p, a.carry) - distance(p, b.carry));
    for (const key of itemSlots.table.filter(key => placed[key])) for (const side of [-1, 1]) {
      if (people.some(q => {
        const d = q.build?.stage === 'work' ? q.build : q.parcel?.destination ?? q.stop?.destination;
        return d?.key === key && d.side === side;
      })) continue;
      const destination = [1, -1].map(face => deskFor(key, side, face)).find(d => clear(d, walls) && clear(d, blocks));
      if (!destination) continue;
      for (const object of choices) {
        const stop = { ...object.carry, look: object.home, fetch: object.key, destination };
        const path = route(p, stop, blocks, walls);
        if (!path) continue;
        p.stop = stop;
        p.path = path;
        return true;
      }
    }
    return false;
  }
  function restock(object) {
    physics.release(object.key);
    physics.reset?.(object.key, object.home);
  }
  function handleStock(p, room) {
    if (p.stop.fetch) {
      const object = room.goods.find(o => o.key === p.stop.fetch);
      const { destination } = p.stop;
      p.stop = null;
      p.wait = 0.8;
      if (!object || !onShelf(object) || distance(object.pos, p) > 1.05 || !physics.lift(object)) return;
      p.parcel = { object, since: time, raise: 0, destination };
    } else if (p.parcel) {
      const { object, destination: { key, side, face } } = p.parcel;
      restock(object);
      p.parcel = null;
      const count = object.kit.partIds?.length ?? 24;
      seatBuilder(p, { object, key, side, face, stage: 'work', elapsed: 0, count,
        interval: clamp(32 / count, 0.48, 1.45) });
    }
  }
  function advanceBuild(p, dt, room, player) {
    const job = p.build;
    job.elapsed += dt;
    if (job.stage === 'work') {
      if (job.elapsed < 4 + job.count * job.interval) return;
      job.stage = 'bin';
      p.stop = null;
    }
    if (job.stage === 'bin') {
      p.wait -= dt;
      if (p.path.length || p.wait > 0) return;
      if (p.stop && distance(p, p.stop) < 0.05) {
        job.stage = 'toss';
        job.elapsed = 0;
        return;
      }
      const blocks = detours(p, player, room.clutter);
      for (const stop of binStops(p, room.bins, room.fullBins)) {
        const path = route(p, stop, blocks, walls);
        if (!path) continue;
        p.stop = stop;
        p.path = path;
        return;
      }
      p.wait = 1;
    } else if (job.elapsed >= 1.1) {
      job.stage = 'leave';
      p.customer = 'leave';
      p.stop = null;
      p.wait = 0;
    }
  }
  function carry(targets) {
    for (const p of people) if (p.parcel) {
      const reach = p.parcel.object.type === 'sample' ? 0.54 : 0.43;
      const lifting = !p.customer && p.handleAt && p.parcel.destination ? clamp((time - p.handleAt + 0.62) * 2, 0, 1) : 0;
      const height = p.customer ? p.height * 0.54 :
        MathUtils.lerp(p.height * 0.54, p.parcel.destination.look.y + 0.035, lifting);
      p.parcel.raise = Math.max(0, height - p.height * 0.54);
      targets.set(p.parcel.object.key, {
        x: p.x + Math.sin(p.yaw) * reach, z: p.z + Math.cos(p.yaw) * reach,
        y: height + 0.015 * Math.sin(p.phase * 2), yaw: p.yaw + Math.PI,
      });
    }
  }
  function dropParcels() {
    for (const p of people) if (p.parcel) {
      if (p.customer) physics.returnStock(p.parcel.object);
      else restock(p.parcel.object);
    }
  }
  function plan(p, player, room) {
    const blocks = detours(p, player, room.clutter);
    if (p.customer) return shopTrip(p, room, blocks, physics, random, time, walls);
    if (p.camping) {
      const { beds, stops, tent } = p.camping;
      if (tent && time >= p.nextRest && p.preferTent && tent.shelter !== player.stop?.shelter &&
          !people.some(q => q !== p && q.stop === tent) && visible(tent.entrance, tent, blocks)) {
        const path = route(p, tent.entrance, blocks, walls);
        if (path) {
          p.stop = tent;
          p.path = path;
          return;
        }
      }
      const choices = time >= p.nextRest ? beds : stops;
      const first = Math.floor(random() * choices.length);
      for (let i = 0; i < choices.length; i++) {
        const stop = choices[(first + i) % choices.length];
        if (stop.mat && stop.mat === player.stop?.mat) continue;
        if ((!stop.rest && distance(p, stop) < 1) || people.some(q => q !== p && q.stop === stop)) continue;
        const path = route(p, stop, blocks, walls);
        if (!path) continue;
        p.stop = stop;
        p.path = path;
        return;
      }
      // A retry delay isn't a rest. Don't ease back onto the bag while
      // waiting for a free destination or when another visitor blocks a route.
      p.stop = null;
      p.wait = 0.65;
      return;
    }
    const occupants = player.stop ? [...residents, player] : residents;
    if (!p.parcel && planBreak(p, time, blocks, occupants, room.fullBins, available, walls, room.bins)) return;
    if (errand(p, room, blocks)) return;
    if (!p.inspect && p.nextSeat <= time) {
      const first = p.preferredSeat ?? Math.floor(random() * available.length);
      p.preferredSeat = null;
      p.nextSeat = time + 34 + random() * 24;
      if (findSeat(p, blocks, occupants, first, available, walls)) return;
    }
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
      const path = route(p, stop, blocks, walls);
      if (!path) continue;
      p.stop = stop;
      p.path = path;
      p.last = stop.id;
      return;
    }
    p.stop = null;
    p.wait = 0.5;
  }
  function step(dt, player, room, requests) {
    if (!time) {
      const onMat = room.stops.filter(s => s.object && matStop && distance(s.look, matStop.look) < 1);
      const first = onMat.find(s => s.object.type === 'model') ?? onMat[0] ?? matStop;
      people[0].stop = first;
      people[0].wait = 5.6;
      people[0].comment = 0.9;
      if (paintStop) {
        people[1].stop = paintStop;
        people[1].path = route(people[1], paintStop, [], walls) ?? [];
      }
      const display = room.stops.find(s => s.object?.shelf);
      if (display) {
        people[2].stop = display;
        people[2].path = route(people[2], display, detours(people[2], player, room.clutter), walls) ?? [];
      }
    }
    time += dt;
    approach.step(dt, time, player, room, requests, speaker);
    streetOpening = slideStreetDoor(streetOpening, people, dt);
    if (speech && time >= speech.until) speech = null;
    const meow = cat?.step(dt, time, player, people, room.clutter, speaker);
    if (meow && (!speech || speech.priority < meow.priority)) {
      speech = meow;
      nextChat = meow.until + 1;
    }
    for (const p of people) {
      const talking = p === speaker;
      const reacting = !talking && (p.react > time || !!p.pet);
      if (p.pet) {
        p.lowered = p.height * 0.26 * p.pet.bend;
        if (!p.pet.elapsed && !speech && p.visible) speak(p, 'pet', null, 0);
      }
      // Pause only this visitor's deadlines. Keep the shared clock running
      // so everyone else can finish an errand or walk around the speaker.
      if (talking) {
        if (p.handleAt) p.handleAt += dt;
        if (p.parcel) p.parcel.since += dt;
        if (p.snack?.started != null) p.snack.started += dt;
        if (p.camping) p.nextRest += dt;
        if (p.clerk) p.lastInteraction += dt;
      }
      if (p.stop?.shelter && !p.path.length) {
        const facingOut = Math.abs(wrap(p.yaw - p.stop.yaw)) < 0.08;
        if (!talking && !reacting && (facingOut || p.tentProgress)) sitInTent(p, dt);
      } else if (p.camping) {
        const aligned = p.stop?.rest && Math.abs(wrap(p.yaw - p.stop.yaw)) < 0.08;
        const rest = aligned && !p.path.length && p.wait > 0 && !reacting && p.stop.rest;
        const amount = rest ? Math.min(1, p.wait * 0.75) : 0;
        p.rest = MathUtils.damp(p.rest || 0, amount, 4, dt);
        const dozing = rest === 'sleep' && !p.awake && (!talking || p.sleep > 0.3);
        p.sleep = MathUtils.damp(p.sleep || 0, dozing ? Math.max(0, p.rest * 2 - 1) : 0, 3, dt);
        if (p.rest < 0.005) p.rest = 0;
        if (p.sleep < 0.005) p.sleep = 0;
      }
      if (p.stop?.chair && !p.path.length && (p.wait > 0 || p.sit) && !talking && !reacting) {
        const aligned = Math.abs(wrap(p.yaw - p.stop.chair.yaw)) < 0.08;
        if (aligned || p.sit) {
          p.yaw = p.stop.chair.yaw;
          sit(p, p.stop, p.wait > 0, dt);
          if (p.snack && p.sit === 1 && p.snack.started == null) p.snack.started = time;
        }
        // Start counting the break once seated. Finish standing before taking another route.
        if (p.wait > 0 && p.sit < 1) p.wait += dt;
        if (p.wait <= 0 && !p.sit) p.stop = null;
      }
      if (p.snack && talking) p.snack.lift = MathUtils.damp(p.snack.lift, 0, 6, dt);
      else if (p.snack) updateBreak(p, time);
      if (p.clerk && (!approach.away || p.sit || p.rest)) {
        // Turn along the sleeping bag, sit, then recline. Stand up before
        // turning back to the customer so the legs never swing through the till.
        const idle = time - p.lastInteraction;
        const onBreak = player.stop !== cashierSeat && idle >= 20 && idle < clerkIdleTime && !reacting && !talking && !p.rest;
        if (onBreak || p.sit) {
          const facingCounter = Math.abs(wrap(p.yaw - cashierSeat.chair.yaw)) < 0.08;
          if (facingCounter || p.sit) {
            p.yaw = cashierSeat.chair.yaw;
            sit(p, cashierSeat, onBreak, dt);
          }
        }
        const tired = player.stop !== cashierSeat && !reacting && !p.sit && idle >= clerkIdleTime;
        const aligned = Math.abs(wrap(p.yaw)) < 0.08;
        p.rest = MathUtils.damp(p.rest, tired && aligned ? 1 : 0, 3.4, dt);
        p.sleep = MathUtils.damp(p.sleep, tired && p.rest > 0.83 ? 1 : 0, 3.1, dt);
        if (p.sleep < 0.005) p.sleep = 0;
        if (p.rest < 0.005) p.rest = 0;
        if (onBreak) p.stop = { look: { x: counter.x, y: 1.05, z: counter.z } };
        else if (tired || p.rest > 0.1) p.stop = { look: { x: p.x, y: 0.4, z: p.z + 1 } };
        else p.stop = { look: distance(player, p) < 4.5 ? player :
          { x: counter.x, y: 1.18, z: Math.sin(time * 0.46) > 0 ? 2.18 : 4.5 } };
      } else if (p.build && !p.customer) {
        if (!talking && !reacting) advanceBuild(p, dt, room, player);
      } else if (!p.clerk && !p.calling && !reacting && !talking) {
        if (!p.customer && p.parcel && time - p.parcel.since > 35) {
          restock(p.parcel.object);
          p.handleAt = 0;
          p.stop = null;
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
        const inWay = !p.customer && !p.snack && !p.camping && !p.stop?.chair && distance(player, p) < 0.85;
        if ((!p.build || p.customer) && !p.sit && !p.tentProgress && !p.handleAt && (p.inspect || (!p.path.length && (p.wait <= 0 || inWay)))) {
          p.comment = null;
          plan(p, player, room);
        }
        if (!speaker && p.comment && time >= p.comment && time >= nextChat && p.visible && p.wait > 1) {
          speak(p, p.stop.object?.type ?? p.stop.id, p.stop.object, 0);
          p.comment = null;
        }
      }
      const next = reacting || talking ? null : p.path[0];
      const look = talking && (!p.clerk || approach.away) ? player : p.pet ? cat : reacting && !(p.clerk && p.rest > 0.1) ? p.focus : next ?? p.stop?.look;
      const turn = look ? wrap(angle(p, look) - p.yaw) : 0;
      // Stay on the mat, or keep a parcel clear of the player and shelves.
      if (p.build?.stage !== 'work' && !p.sit && !p.tentProgress && !(talking && !p.clerk && (p.rest || p.parcel))) p.yaw += clamp(turn, -dt * 3.6, dt * 3.6);
      const range = next ? distance(p, next) : 0;
      const speed = next ? Math.min(p.pace, p.path.length > 1 ? Infinity : range * 4) * Math.max(0, Math.cos(turn)) : 0;
      p.speed += clamp(speed - p.speed, -dt * 5, dt * 3.1);
      if (next && Math.abs(turn) < 1.05) {
        const travel = Math.min(range, p.speed * dt);
        const t = range ? travel / range : 1;
        const to = { x: p.x + (next.x - p.x) * t, z: p.z + (next.z - p.z) * t };
        const closing = (q, r) => distance(q, to) < r && distance(q, to) < distance(q, p);
        const crossing = p.customer === 'enter' || p.customer === 'exit';
        const blocker = closing(player, 0.9) ? player : cat && closing(cat, 0.47) ? cat : people.find(q => !q.outside && q !== p && closing(q, q.rest ? 1.14 : crossing ? 0.58 : 0.69));
        if (blocker) {
          p.speed = 0;
          p.blocked += dt;
          // Stagger replanning. If two walkers both sidestep on the
          // same frame they can keep meeting in the opposite lane.
          if (p.blocked > (p.parcel || p.stop?.fetch ? 0.68 : 0.28)) {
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
              if (p.build?.stage === 'bin') p.wait = 0.85;
              else if (p.customer) {
                p.stop.arrived = true;
                p.wait = p.customer === 'pay' ? 1.8 : p.customer === 'browse' ? 1.2 : 0;
                if (p.customer === 'pay') wakeClerk();
              } else if (p.stop.chair) {
                p.wait = p.snack ? mealDuration + 1.4 : 12 + random() * 7;
              } else if (p.stop.rest) {
                p.awake = false;
                p.preferTent = !p.stop.shelter;
                p.wait = 14 + random() * 10;
                p.nextRest = time + p.wait + 18 + 15 * random();
              } else if (p.stop.fetch || p.parcel || p.stop.order != null || p.stop.discard) p.handleAt = time + 0.97;
              else if (p.stop.eat) {
                p.snack.started = time + 0.66;
                p.wait = mealDuration + 1.4;
              }
              else p.comment = p.stop.look ? time + 0.7 : null;
            }
          }
        }
      }
      const studying = look && !next;
      const eye = visitorHeight(p) - 0.09 * p.height;
      const pitch = p.pet ? 0.58 : studying ? Math.atan2(eye - (look.y ?? 1.53), distance(p, look)) : 0;
      p.glance = MathUtils.damp(p.glance, clamp(turn, -0.61, 0.61), 10, dt);
      const tilt = p.snack?.lift ? (p.snack.product === 0 ? 0.41 : -0.12) * p.snack.lift : pitch;
      p.tilt = MathUtils.damp(p.tilt, clamp(tilt, -0.36, 0.63), 5, dt);
      p.lean = MathUtils.damp(p.lean, studying ? 1 : 0, 4, dt);
      p.flinch = Math.max(0, p.flinch - dt * 1.55);
    }
  }
  // Match the rig in local coordinates. Feet extend forward when sitting,
  // and the head moves behind the hips as the torso reclines.
  const targets = people.map(person => ({ kind: 'visitor', person, control: { action: 'Talk to ' + (person.clerk ? 'cashier' : person.name) } }));
  if (cat) targets.push({ kind: 'visitor', person: cat, control: { action: 'Talk to cat' } });
  const point = new Vector3(), local = new Ray(), body = new Box3(), up = new Vector3(0, 1, 0);
  function visitorAt(ray, obstruction = Infinity) {
    let nearest = null, depth = obstruction;
    for (const target of targets) {
      if (target.person.outside) continue;
      const { x, z, yaw, rest = 0, sleep = 0, sit } = target.person;
      local.origin.set(ray.origin.x - x, ray.origin.y, ray.origin.z - z).applyAxisAngle(up, -yaw);
      local.direction.copy(ray.direction).applyAxisAngle(up, -yaw);
      if (target.person.cat) {
        body.min.set(-0.15, cat.y, -0.23);
        body.max.set(0.15, cat.y + cat.height, 0.28);
      } else {
        body.min.set(-0.265, 0, -0.2 - 0.76 * sleep);
        body.max.set(0.265, visitorHeight(target.person), 0.22);
      }
      let d = local.intersectBox(body, point) ? point.distanceTo(local.origin) : Infinity;
      if (!target.person.cat && (rest || sit)) {
        body.min.z = 0.2;
        body.max.set(0.265, sit ? 0.67 : 0.46 - 0.18 * sleep, 0.22 + 0.75 * rest + 0.42 * sit);
        if (local.intersectBox(body, point)) d = Math.min(d, point.distanceTo(local.origin));
      }
      if (d > 0.15 && d < depth) { depth = d; nearest = target; }
    }
    return nearest;
  }
  return {
    previewBuilders, people, residents, cat, react, greet, wakeClerk, carry, dropParcels, saveBuilds, resumeBuilds, step, talk, endTalk,
    target: (ray, distance = Infinity) => visitorAt(ray, Math.min(distance, 4.5)),
    obscures: (ray, distance) => !!visitorAt(ray, distance),
    get streetOpening() { return streetOpening; },
    get speaker() { return speaker; },
    get cashierAsleep() { return attendant?.sleep > 0.3; },
    get cashierAway() { return approach.away; },
    get invitation() { return approach.invitation; },
    get speech() { return speaker ? null : approach.invitation ?? speech; },
    get time() { return time; },
  };
}
