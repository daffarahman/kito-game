import { Euler, Quaternion, Vector3 } from 'three';
import { bin, halfRoom, spawn, walkDirection } from './navigation.js';
import { door, enclosure, inBin, leafZ, nearDoor, shop, storeBin } from './shop/layout.js';

// The browser streams a separate WASM file alongside the artwork. Node's
// test runner uses Rapier's self-contained build, which needs explicit init.
let RAPIER, RigidBodyDesc, ColliderDesc;
export const physicsReady = import('#rapier').then(async ({ default: engine }) => {
  await engine.init?.();
  RAPIER = engine;
  ({ RigidBodyDesc, ColliderDesc } = engine);
});
export const dt = 1 / 120;
const mass = { cardboard: 0.32, box: 0.48, lid: 0.09, manual: 0.065, part: 0.014, sprue: 0.085, model: 0.35, cutter: 0.17, paint: 0.09, brushes: 0.28,
  mini: 0.12, stock: 0.42, paintPack: 0.46, sample: 0.24, catalog: 0.18, snack: 0.19, brush: 0.035 };
const up = new Vector3(0, 1, 0);
const zero = { x: 0, y: 0, z: 0 };
// Visitors only intercept thrown props. They can't push a resting build,
// catch a held tool, or steal the aim ray from a part behind them.
const propGroup = 0x0001ffff, flyingGroup = 0x0002ffff, visitorGroup = 0x00040002;
// A retracting cutter must clear newly freed parts without launching them.
// Reserve membership bit 8 for the held tool and omit it from loose parts' mask.
const heldCutterGroup = 0x0008ffff, partGroup = propGroup & ~0x0008;
const playerBit = 0x0010;
function collisionGroups(entry) {
  if (entry.flight) return flyingGroup;
  const group = entry.object.type === 'part' ? partGroup
    : entry.object.type === 'cutter' && entry.held ? heldCutterGroup : propGroup;
  return entry.held || entry.preview ? group & ~playerBit : group;
}

function updateGroups(entry) {
  const groups = collisionGroups(entry);
  const { body } = entry;
  for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(groups);
}

const quaternion = pose => pose.q ? new Quaternion(...pose.q) : new Quaternion().setFromAxisAngle(up, pose.yaw);
const block = (w, h, d, x = 0, y = h / 2, z = 0) => ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z);

function shapes(obj, shape) {
  const [w, h, d] = shape?.size ?? obj.size;
  // Leave a small margin beyond the solver's 1 mm penetration tolerance.
  if (obj.type === 'part') return [block(w, h, d).setContactSkin(0.0018)];
  if (shape?.components) return shape.components.map(({ size, position, rotation }) =>
    block(...size, position.x, position.y, position.z).setRotation(rotation).setContactSkin(0.0018));
  if (['paint', 'brushes', 'snack'].includes(obj.type)) return [ColliderDesc.cylinder(h / 2, w / 2).setTranslation(0, h / 2, 0)];
  if (obj.open && !obj.inside) {
    return [block(w, 0.01, d), ...[-1, 1].flatMap(s => [
      block(0.01, h, d, s * w / 2), block(w, h, 0.01, 0, h / 2, s * d / 2),
    ])];
  }
  if (obj.type === 'cutter') {
    return [block(0.06, h, 0.135, 0, h / 2, -0.088), ...[-1, 1].map(s =>
      block(0.034, h, 0.191, s * 0.038, h / 2, 0.065)
        .setRotation(new Quaternion().setFromAxisAngle(up, s * 0.32)))];
  }
  return [block(w, h, d)];
}

function addRoom(world, solids) {
  const furniture = new Map();
  const fixed = world.createRigidBody(RigidBodyDesc.fixed());
  const add = collider => world.createCollider(collider.setFriction(0.7).setRestitution(0.16), fixed);
  const span = halfRoom * 2;
  add(block(halfRoom + shop.right, 0.3, span, (shop.right - halfRoom) / 2, -0.15));
  add(block(span, 0.3, span, 0, 5.75));
  add(block(0.3, 6, span, -halfRoom - 0.15));
  for (const dimensions of enclosure) add(block(...dimensions));
  for (const s of [-1, 1]) {
    add(block(span, 6, 0.3, 0, 3, s * (halfRoom + 0.15)));
  }
  for (const { width, height, depth, radius, position, rotation, furniture: slot } of solids) {
    const collider = radius ? ColliderDesc.cylinder(height / 2, radius) : block(width, height, depth);
    collider.setTranslation(...position);
    if (rotation) collider.setRotation(new Quaternion().setFromEuler(new Euler(...rotation)));
    const shape = add(collider);
    if (slot) furniture.set(shape.handle, slot);
  }
  return furniture;
}

function poseOf(body) {
  const { x, y, z } = body.translation();
  const rot = new Quaternion().copy(body.rotation());
  const yaw = new Euler().setFromQuaternion(rot, 'YXZ').y;
  return { x, y, z, yaw, q: rot.toArray() };
}

function moved(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 0.003 ||
    1 - Math.abs(quaternion(a).dot(quaternion(b))) > 0.0002;
}

// Pull the body toward the hand with bounded velocities. It stays dynamic so
// it can push a stack, collide with the desk and be deflected by another body.
function guide(body, goal, speed) {
  const delta = new Vector3().copy(goal).sub(body.translation());
  const rotation = quaternion(goal).multiply(new Quaternion().copy(body.rotation()).invert());
  const angular = new Vector3(rotation.x, rotation.y, rotation.z).multiplyScalar(rotation.w < 0 ? -38 : 38);
  if (delta.lengthSq() < 0.000002 && angular.lengthSq() < 0.002) {
    body.setLinvel(zero, false);
    body.setAngvel(zero, false);
    return false;
  }
  body.setLinvel(delta.multiplyScalar(24).clampLength(0, speed), true);
  body.setAngvel(angular.clampLength(0, 10), true);
  return true;
}

const walkSpeed = 2.18, jumpSpeed = 4.25;
const halfHeight = 0.85, halfWidth = 0.22, bevel = 0.08;

function createPlayer(world, pose) {
  const feet = Math.max(0, (pose.y ?? spawn.y) - spawn.y);
  const body = world.createRigidBody(RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true)
    .setTranslation(pose.x, feet + halfHeight, pose.z));
  // Round the edges so the box slides over sleeping bags and along corners.
  // The motor handles braking. Friction against a wall mustn't arrest a fall.
  const collider = world.createCollider(ColliderDesc.roundCuboid(
    halfWidth - bevel, halfHeight - bevel, halfWidth - bevel, bevel)
    .setMass(4).setCollisionGroups((playerBit << 16) | 0xffff)
    .setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
    .setRestitution(0).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min), body);
  const force = new Vector3();
  const player = { body, pose, grounded: false, moving: true, jump: false, drive, afterStep };

  function drive(direction) {
    const velocity = body.linvel();
    const acceleration = player.grounded ? 20 : 5;
    force.set(direction.x * walkSpeed - velocity.x, 0, direction.z * walkSpeed - velocity.z);
    body.resetForces(false);
    if (force.lengthSq() > 0.000001) {
      force.clampLength(0, acceleration * dt).multiplyScalar(body.mass() / dt);
      // Small corrections on top of a light prop must let the stack sleep.
      body.addForce(force, !!(direction.x || direction.z));
    }
  }

  function supported(velocity) {
    if (body.isSleeping()) return player.grounded;
    if (Math.abs(velocity.y) > 0.25) return false;
    let grounded = false;
    world.contactPairsWith(collider, other => {
      world.contactPair(collider, other, (manifold, flipped) => {
        // Only a surface supporting our feet can grant another jump.
        if (manifold.numSolverContacts() && manifold.normal().y * (flipped ? 1 : -1) > 0.65) grounded = true;
      });
    });
    return grounded;
  }

  function afterStep() {
    const velocity = body.linvel();
    player.grounded = supported(velocity);
    if (player.jump && player.grounded) {
      body.applyImpulse({ x: 0, y: body.mass() * jumpSpeed, z: 0 }, true);
      player.grounded = false;
    }
    player.jump = false;
    const { x, y, z } = body.translation();
    pose.x = x;
    pose.y = spawn.y + y - halfHeight;
    pose.z = z;
    player.moving = !player.grounded || Math.hypot(velocity.x, velocity.z) > 0.005;
  }
  return player;
}

export function createPhysics(solids = [], bins = [bin]) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = dt;
  world.maxCcdSubsteps = 4;
  world.numSolverIterations = 8;
  const furniture = addRoom(world, solids);
  let opening = 0;
  const leaves = [-1, 1].map(side => {
    const body = world.createRigidBody(RigidBodyDesc.kinematicPositionBased()
      .setTranslation(door.x, 0, leafZ(side, 0)));
    world.createCollider(block(0.06, door.height, door.half), body);
    return { body, side };
  });
  function slideDoor(dt, player, visitors) {
    const open = nearDoor(player) || visitors.some(nearDoor);
    const next = open ? Math.min(1, opening + dt * 2.7) : Math.max(0, opening - dt * 1.5);
    if (next === opening) return;
    opening = next;
    active = true;
    for (const { body, side } of leaves) {
      body.setNextKinematicTranslation({ x: door.x, y: 0, z: leafZ(side, opening) });
    }
  }
  const entries = new Map();
  const contents = new Map();
  const events = new RAPIER.EventQueue(true);
  const guests = new Map();
  const flights = new Set();
  let onThrow;
  function visitors(people, react) {
    for (const e of flights) endFlight(e);
    for (const body of guests.values()) world.removeRigidBody(body);
    guests.clear();
    onThrow = react;
    for (const person of people) {
      const body = world.createRigidBody(RigidBodyDesc.kinematicPositionBased()
        .setTranslation(person.x, person.height / 2, person.z));
      body.userData = person;
      world.createCollider(ColliderDesc.capsule(person.height / 2 - 0.24, 0.24)
        .setCollisionGroups(visitorGroup).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
      guests.set(person, body);
    }
  }
  let accumulator = 0, elapsed = 0;
  let active = true;
  let player;

  function attach(entry) {
    active = true;
    const { body, object, shape } = entry;
    while (body.numColliders()) world.removeCollider(body.collider(0), true);
    const pieces = shapes(object, shape);
    const weight = object.open && !object.inside ? 0.11 : mass[object.type];
    for (const desc of pieces) {
      world.createCollider(desc.setCollisionGroups(collisionGroups(entry))
        .setMass(weight / pieces.length).setFriction(0.68)
        .setRestitution(object.type === 'part' ? 0.34 : 0.21), body);
    }
    body.wakeUp();
  }

  function sync(objects, held = [], placement) {
    active = true;
    const live = new Set(objects.map(o => o.key));
    for (const [key, e] of entries) {
      if (!live.has(key)) { flights.delete(e); world.removeRigidBody(e.body); entries.delete(key); }
    }
    for (const object of objects) {
      const { key, pos } = object;
      let e = entries.get(key);
      const signature = [object.size, object.open, !!object.inside].join('/');
      if (!e) {
        const desc = (object.hanging ? RigidBodyDesc.fixed() : RigidBodyDesc.dynamic()).setTranslation(pos.x, pos.y, pos.z).setRotation(quaternion(pos))
          .setLinearDamping(0.11).setAngularDamping(0.62).setCcdEnabled(true);
        const body = world.createRigidBody(desc);
        body.userData = key;
        e = { object, body, signature };
        entries.set(key, e);
        attach(e);
        const velocity = contents.get(key);
        if (velocity) {
          body.setLinvel(velocity.linear, true);
          body.setAngvel(velocity.angular, true);
          contents.delete(key);
        }
      } else {
        const previous = e.object;
        e.object = object;
        if (signature !== e.signature) { e.signature = signature; attach(e); }
        const returned = (object.rack && !previous.rack) || (object.shelf && !previous.shelf);
        if (returned || ((object.rack || object.shelf) && moved(previous.pos, pos))) reset(key, pos);
      }
      // A layout refresh may have replaced or repositioned the scene node.
      e.renderedAsleep = false;
      const preview = !!placement && (object.rack === placement.slot || object.shelf === placement.slot ||
        Object.hasOwn(placement.contents, key));
      if (preview !== !!e.preview) {
        e.preview = preview;
        updateGroups(e);
      }
      const heldNow = e.courier || held.includes(key);
      if (heldNow !== !!e.held) {
        e.held = heldNow;
        // A card stays clipped to its peg until a hand takes it.
        if (heldNow && e.body.isFixed()) e.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        // Let bristles enter a jar or touch a model without tipping it over.
        if (object.type === 'brush') e.body.collider(0).setSensor(heldNow);
        if (heldNow) { e.place = null; endFlight(e); }
        updateGroups(e);
        e.body.setGravityScale(heldNow || e.place ? 0 : 1, true);
        // Contacts can be sleeping as a group when their support is lifted.
        const position = new Vector3().copy(e.body.translation());
        for (const other of entries.values()) {
          if (other.body.isSleeping() && position.distanceToSquared(other.body.translation()) < 1) other.body.wakeUp();
        }
      }
    }
  }
  function lift(object, purchase = false) {
    const e = entries.get(object.key);
    if (!e || e.held || e.flight || e.place || !object.shop || moved(poseOf(e.body), object.pos)) return false;
    e.held = e.courier = true;
    updateGroups(e);
    if (e.body.isFixed()) e.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    // A purchased kit follows its customer's hands through the exterior
    // wall. The same wall still contains player-held and thrown objects.
    if (purchase) e.body.collider(0).setSensor(true);
    e.body.setGravityScale(0, true);
    active = true;
    return true;
  }
  function reset(key, pos, hanging = false) {
    active = true;
    const e = entries.get(key);
    if (!e) return;
    e.place = null;
    endFlight(e);
    if (hanging && !e.body.isFixed()) e.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    e.body.setTranslation(pos, true);
    e.body.setRotation(quaternion(pos), true);
    e.body.setLinvel(zero, true);
    e.body.setAngvel(zero, true);
    e.body.setGravityScale(1, true);
  }
  function release(key, goal, direction, thrower) {
    active = true;
    const e = entries.get(key);
    if (!e) return;
    const { body } = e;
    e.held = e.courier = false;
    if (body.collider(0).isSensor()) body.collider(0).setSensor(false);
    endFlight(e);
    updateGroups(e);
    e.place = goal && !direction ? { goal: { ...goal, y: goal.y + 0.025 }, until: elapsed + 0.62 } : null;
    body.setGravityScale(e.place ? 0 : 1, true);
    body.setLinvel(zero, true);
    body.setAngvel(zero, true);
    if (!direction) return;
    if (guests.size) {
      flights.add(e);
      e.flight = { until: elapsed + 1.6, closest: 0.85, thrower };
      updateGroups(e);
    }
    // Apply an impulse at the centre of mass and a spin around two axes.
    const speed = 9.2 - 3 * body.mass();
    const impulse = new Vector3().copy(direction).multiplyScalar(speed);
    impulse.y += 1.1;
    body.applyImpulse(impulse.multiplyScalar(body.mass()), true);
    body.setAngvel({ x: -3.3 + direction.y * 2, y: 4.6, z: 1.8 + direction.x }, true);
  }
  function endFlight(e) {
    if (!e.flight) return;
    flights.delete(e);
    e.flight = null;
    updateGroups(e);
  }
  function contact(a, b, started) {
    if (!started) return;
    const one = world.getCollider(a)?.parent()?.userData;
    const two = world.getCollider(b)?.parent()?.userData;
    const guest = guests.has(one) ? one : two;
    const e = entries.get(guest === one ? two : one);
    if (guests.has(guest) && e?.flight && guest !== e.flight.thrower && !e.flight.hit) {
      // Keep the collider through contact resolution so the object bounces.
      e.flight.hit = true;
      e.flight.until = elapsed + 0.18;
      onThrow(guest, 'hit', e.object, e.flight.thrower);
    }
  }
  function checkPass(e) {
    const flight = e.flight;
    if (flight.hit) {
      if (elapsed >= flight.until) endFlight(e);
      return;
    }
    const { x, y, z } = e.body.worldCom();
    for (const guest of guests.keys()) {
      if (guest === flight.thrower) continue;
      const range = Math.hypot(x - guest.x, z - guest.z, Math.max(0, y - guest.height + (guest.lowered || 0), -y));
      if (y > 0.28 && range < flight.closest) {
        flight.closest = range;
        flight.guest = guest;
        flight.time = elapsed;
      }
    }
    const passed = flight.guest && elapsed - flight.time > 0.085;
    if (passed || elapsed > flight.until || y < 0.08 || !e.body.isMoving()) {
      if (flight.guest) onThrow(flight.guest, 'miss', e.object, flight.thrower);
      endFlight(e);
    }
  }
  // When an open carton leaves the hand, each remaining insert inherits its
  // velocity at that point, including the angular contribution from the throw.
  function spill(key, items) {
    const { body } = entries.get(key);
    for (const [id, position] of Object.entries(items)) {
      contents.set(id, { linear: body.velocityAtPoint(position), angular: body.angvel() });
    }
  }
  function step(delta, targets = new Map(), controls) {
    // Sitting and scripted relocations replace the pose. Never carry momentum
    // or a queued jump into another view.
    if (controls?.pose !== player?.pose) {
      if (player) world.removeRigidBody(player.body);
      player = controls ? createPlayer(world, controls.pose) : null;
      active = true;
    }
    if (controls?.jump) player.jump = true;
    if (player && (player.jump || controls.right || controls.forward)) player.moving = true;
    if (!active && !targets.size && !player?.moving) return false;
    const direction = player && walkDirection(player.pose.yaw, controls.right ?? 0, controls.forward ?? 0);
    accumulator += Math.min(delta, 0.1);
    let moving = accumulator < dt && targets.size > 0;
    while (accumulator >= dt) {
      elapsed += dt;
      accumulator -= dt;
      player?.drive(direction);
      for (const [key, target] of targets) {
        const e = entries.get(key);
        if (e?.held && guide(e.body, target, 5.7)) moving = true;
      }
      for (const e of entries.values()) {
        if (e.place && (elapsed > e.place.until || !guide(e.body, e.place.goal, 6.4))) {
          e.place = null;
          e.body.setGravityScale(1, true);
          e.body.setLinvel(zero, true);
          e.body.setAngvel(zero, true);
        }
      }
      if (flights.size) for (const [guest, body] of guests) {
        // The room can sleep between throws. Don't impart the velocity of
        // an entire walk to the first prop after resuming simulation.
        const sit = guest.rest || 0, sleep = guest.sleep || 0;
        const drop = (guest.lowered || 0) / 2;
        const pos = { x: guest.x, y: guest.height * (0.5 - 0.19 * sit - 0.205 * sleep) - drop, z: guest.z };
        body.collider(0).setHalfHeight(guest.height * (0.5 - 0.19 * (sit - sleep)) - drop - 0.24);
        if (guest.camping || guest.clerk) {
          body.setRotation(new Quaternion().setFromEuler(new Euler(-Math.PI / 2 * sleep, guest.yaw, 0, 'YXZ')), false);
        }
        body.setTranslation(pos, false);
      }
      world.step(events);
      player?.afterStep();
      events.drainCollisionEvents(contact);
      for (const e of flights) checkPass(e);
    }
    for (const e of entries.values()) {
      if (e.place || (!e.held && !e.body.isFixed() && !e.body.isSleeping()) || (e.held && e.body.isMoving())) moving = true;
    }
    active = moving;
    return moving;
  }
  function cast(ray, reach = 24, fixedOnly = false) {
    const hit = world.castRayAndGetNormal(new RAPIER.Ray(ray.origin, ray.direction), reach, true,
      undefined, propGroup, undefined, player?.body, collider => fixedOnly ? collider.parent()?.isFixed() : !entries.get(collider.parent()?.userData)?.held);
    if (!hit) return null;
    const entry = entries.get(hit.collider.parent()?.userData);
    return { furniture: furniture.get(hit.collider.handle), object: entry?.object, pose: entry && poseOf(entry.body), distance: hit.timeOfImpact,
      point: ray.at(hit.timeOfImpact, new Vector3()), normal: hit.normal };
  }
  function trashContents() {
    const workshop = [], store = [];
    // Body origins are on the original bottom face, even for overturned props.
    // Use the live centre of mass so reaching into a bin immediately saves an item.
    for (const { body, held, object } of entries.values()) {
      if (held) continue;
      const center = body.worldCom();
      if (bins.some(container => inBin(center, container))) workshop.push(object);
      else if (inBin(center, storeBin)) store.push(object);
    }
    return { workshop, store };
  }
  function changes(sleepingOnly = false) {
    const result = {};
    for (const [key, e] of entries) {
      if (e.held || e.place || e.body.isFixed() || (sleepingOnly && !e.body.isSleeping())) continue;
      const pos = poseOf(e.body);
      if (moved(e.object.pos, pos)) result[key] = pos;
    }
    return result;
  }
  return {
    sync, reset, release, spill, step, cast, changes, trashContents, visitors, lift, slideDoor,
    get grounded() { return !!player?.grounded; },
    get playerMoving() { return !!player?.moving; },
    previewFurniture(slot, placed) {
      for (const [handle, key] of furniture) {
        const hidden = slot && (key === slot || placed[key]?.surface === slot);
        world.getCollider(handle).setCollisionGroups(hidden ? propGroup & ~playerBit : propGroup);
      }
      active = true;
    },
    launch(key, linear) { contents.set(key, { linear, angular: { x: -4.8, y: 2.1, z: 1.2 } }); },
    get opening() { return opening; },
    borrowed: key => !!entries.get(key)?.courier,
    pose: obj => entries.has(obj.key) ? poseOf(entries.get(obj.key).body) : obj.pos,
    shape(key, shape) {
      const entry = entries.get(key);
      if (entry && entry.shape !== shape) { entry.shape = shape; attach(entry); }
    },
    render(nodes, force = false) {
      for (const [key, entry] of entries) {
        const node = nodes.get(key);
        if (!node) continue;
        const { body } = entry;
        const asleep = body.isFixed() || body.isSleeping();
        if (!force && asleep && entry.renderedAsleep) continue;
        entry.renderedAsleep = asleep;
        node.position.copy(body.translation());
        node.quaternion.copy(body.rotation());
      }
    },
    dispose() { events.free(); world.free(); },
  };
}
