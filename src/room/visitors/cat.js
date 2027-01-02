import { MathUtils } from 'three';
import { cushionHeight, spawn } from '../navigation.js';
import { around, clear, distance, route, visible } from './routes.js';
import { seats } from './seating.js';

const { clamp, damp, lerp, smoothstep } = MathUtils;
const angle = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const meow = 'meow meow';
const haunts = [
  { x: 3.97, z: 1.74 }, { x: 2.7, z: -1.65 }, { x: -1.25, z: 2.05 },
  { x: -4.9, z: -1.5 }, { x: -3.6, z: 3.84 }, { x: 4.94, z: -3.1 },
  { x: 9.92, z: 2.54 }, { x: 13.7, z: 5.82 }, { x: 16.02, z: 2.28 },
  { x: 15.1, z: -4.38 }, { x: 11.38, z: -4.22 },
];

export function chatWithCat(cat) {
  const questions = ['How’s your day going?', 'Have you seen my cutter?', 'Are you hungry?',
    'Do you like the new chairs?', 'Which kit should I build next?', 'Do you live here?'];
  function page(index) {
    cat.reply = 1;
    return { person: cat, line: meow, choices: [questions[index], questions[index + 1], 'See you later.'],
      choose(i) { return i === 0 || i === 1 ? page((index + 2) % questions.length) : null; } };
  }
  return page(0);
}

export function createCat(random = Math.random, perches = seats, walls) {
  const cat = { cat: true, name: 'Cat', x: spawn.x + 1.36, y: 0, z: 1.6, yaw: Math.PI / 2, height: 0.43,
    speed: 0, phase: 0, sit: 0, glance: 0, tilt: 0, arch: 0, reply: 0, path: [], wait: 1.5,
    stop: null, jump: null, visible: false, step };
  let nextVoice = 0.65, nextPet = 1, friend = null, blocked = 0, trips = 0, perchTime = 0;
  const met = new Set();

  function turn(to, dt) {
    const delta = wrap(angle(cat, to) - cat.yaw);
    cat.yaw += clamp(delta, -dt * 5, dt * 5);
    return delta;
  }

  function wander(group, clutter) {
    const obstacles = [...clutter, ...group.map(p => around(p, 0.47))];
    const near = group.filter(p => !p.clerk && distance(p, cat) < 6);
    const curious = near[Math.floor(random() * near.length)];
    let goal;
    if (trips < 2) goal = haunts[trips];
    else if (trips === 4) goal = haunts[6];
    else if (trips === 2 || (trips % 3 === 0 && random() < 0.69)) {
      const available = perches.filter(s => !group.some(p =>
        (p.stop?.chair && distance(s, p.stop) < 0.8) || distance(p, s.chair) < 0.65));
      goal = available[Math.floor(random() * available.length)];
    } else if (curious && random() < 0.34) {
      goal = { x: curious.x + Math.sin(curious.yaw + 0.7) * 0.77, z: curious.z + Math.cos(curious.yaw + 0.7) * 0.77 };
    }
    trips++;
    goal ??= haunts[Math.floor(random() * haunts.length)];
    const path = distance(cat, goal) > 0.48 && route(cat, goal, obstacles, walls);
    if (!path) { cat.wait = 0.8; return; }
    cat.path = path;
    cat.stop = goal;
  }

  function leap(up) {
    const { chair } = cat.stop;
    const cushion = { x: chair.x, z: chair.z, y: cushionHeight };
    cat.jump = { t: 0, up, from: { x: cat.x, y: cat.y, z: cat.z }, to: up ? cushion : { ...cat.stop, y: 0 } };
  }
  function jump(dt) {
    const j = cat.jump;
    const t = j.t = Math.min(1, j.t + dt / 0.51);
    cat.x = lerp(j.from.x, j.to.x, t);
    cat.z = lerp(j.from.z, j.to.z, t);
    cat.y = lerp(j.from.y, j.to.y, t) + 1.26 * t * (1 - t);
    if (t < 1) return;
    cat.jump = null;
    if (j.up) perchTime = 9 + random() * 12;
    else { cat.stop = null; cat.wait = 1; }
  }

  // Roll once per encounter, never once per frame. A visitor keeps their
  // itinerary while stopping to scratch the cat between the ears.
  function encounter(dt, time, player, people, speaker, clutter) {
    if (friend) {
      const pet = friend.pet;
      pet.elapsed += dt;
      if (speaker === friend || speaker === cat || friend.react > time) pet.elapsed = Math.max(pet.elapsed, 3.7);
      pet.bend = smoothstep(pet.elapsed, 0.52, 1.4) * (1 - smoothstep(pet.elapsed, 3.7, 4.55));
      pet.stroke = Math.sin(pet.elapsed * 6.5);
      if (pet.elapsed > 4.55) {
        friend.lowered = 0;
        friend.pet = null;
        friend = null;
        cat.wait = 0.75;
        nextPet = time + 9 + random() * 9;
      }
      return;
    }
    for (const p of people) if (distance(cat, p) > 1.7) met.delete(p);
    if (speaker || time < nextPet || cat.jump || cat.y || cat.sit || (cat.stop?.chair && !cat.path.length)) return;
    for (const p of people) {
      const d = distance(cat, p);
      if (d < 0.58 || d > 0.86 || met.has(p) || p.customer || p.clerk || p.calling || p.build || p.parcel || p.snack || p.rest || p.sit ||
          p.stop?.chair || p.stop?.rest || p.handleAt || p.react > time || distance(p, player) < 0.55 ||
          !visible(cat, p, walls) || !visible(cat, p, clutter)) continue;
      met.add(p);
      if (random() > 0.55) continue;
      friend = p;
      p.pet = { elapsed: 0, bend: 0, stroke: 0, distance: d };
      p.comment = null;
      break;
    }
  }

  function step(dt, time, player, people, clutter, speaker) {
    const group = [player, ...people];
    encounter(dt, time, player, people, speaker, clutter);
    const talking = speaker === cat;
    let sit = false, travel = 0;
    if (cat.jump) jump(dt);
    else if (talking || friend) {
      turn(talking ? player : friend, dt);
      sit = cat.sit > 0.4;
    } else if (cat.y) {
      const { chair } = cat.stop;
      const delta = wrap(chair.yaw - cat.yaw);
      cat.yaw += clamp(delta, -dt * 4, dt * 4);
      perchTime -= dt;
      sit = Math.abs(delta) < 0.1 && perchTime > 0;
      if (perchTime <= 0 && !cat.sit && !group.some(p => distance(p, cat.stop) < 0.56) &&
          visible(cat, cat.stop, clutter)) leap(false);
    } else if (cat.path.length) {
      const next = cat.path[0];
      const d = distance(cat, next), delta = turn(next, dt);
      const pace = Math.min(0.81, cat.path.length === 1 ? 0.18 + d * 2 : 1);
      cat.speed = damp(cat.speed, pace * Math.max(0, Math.cos(delta)), 7, dt);
      const amount = Math.abs(delta) < 0.91 ? Math.min(d, dt * cat.speed) : 0;
      const t = amount / (d || 1);
      const to = { x: lerp(cat.x, next.x, t), z: lerp(cat.z, next.z, t) };
      const blocker = group.find(p => distance(p, to) < 0.49 && distance(p, to) < distance(p, cat));
      if (blocker || (!visible(cat, to, clutter) && clear(cat, clutter))) {
        blocked += dt;
        if (blocked > 0.72) {
          cat.stop = null;
          cat.path = [];
          cat.wait = 0.45;
          blocked = 0;
        }
      } else {
        blocked = 0;
        cat.x = to.x;
        cat.z = to.z;
        travel = amount;
        if (d - amount < 0.004) {
          cat.path.shift();
          if (!cat.path.length) cat.wait = 1.1 + random() * 3.8;
        }
      }
    } else if (cat.stop?.chair) {
      if (Math.abs(turn(cat.stop.chair, dt)) < 0.08) leap(true);
    } else {
      cat.wait -= dt;
      if (cat.wait <= 0) wander(group, clutter);
    }
    if (!travel) cat.speed = damp(cat.speed, 0, 10, dt);
    cat.phase += travel * Math.PI * 2 / 0.45;
    cat.sit = clamp(cat.sit + (sit ? dt : -dt) * 1.8, 0, 1);
    cat.arch = damp(cat.arch, friend?.pet.bend ?? 0, 7, dt);
    cat.glance = damp(cat.glance, talking || friend || travel ? 0 : 0.46 * Math.sin(time * 1.54), 5, dt);
    const sniff = cat.wait > 0.5 && !cat.y && !travel && Math.sin(time * 1.3) > 0.45;
    cat.tilt = damp(cat.tilt, talking ? -0.56 : friend ? -0.34 : sniff ? 0.66 : 0, 6, dt);
    cat.reply = Math.max(0, cat.reply - dt * 1.85);
    const petMeow = friend && friend.pet.bend > 0.85 && !friend.pet.greeted;
    if (!speaker && (petMeow || (time >= nextVoice && cat.visible && distance(cat, player) < 6.5))) {
      if (friend) friend.pet.greeted = true;
      nextVoice = time + 11 + random() * 13;
      cat.reply = 1;
      return { person: cat, text: meow, priority: 1, until: time + 2.2 };
    }
  }
  return cat;
}
