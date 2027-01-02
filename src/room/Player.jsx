import React, { use, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Euler, MathUtils, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { jobAction, jobVerbs } from './shop/jobs.js';
import { furnitureAim, itemSlots, island, positionAt, roomBins, yawAt, findTarget, seats, shelfPlacement, spawn } from './navigation.js';
import { at, offset, targetAt, tiltedPose, tiltedSize } from './sandbox.js';
import { approachFit, nearestFit } from './fitting.js';
import { frameBudget, renderDpr } from '../render/quality.js';
import { listenForPinch, roomZoomLimit, wheelScale, zoomKey, zoomRoom } from '../render/zoom.js';
import { renderPhoto, useWorkshopRenderer } from '../render/useWorkshopRenderer.js';
import { seatTarget } from './playerSeats.js';
import { visitorHeight } from './visitors/seating.js';
import { tripodCamera } from './tripod.js';
import { createPhysics, physicsReady } from './physics.js';
import { placePrompt } from './prompts.js';
import { showMission } from './mission.js';
import { projectLaptop } from './LaptopScreen.jsx';
import { clearBrushAim, createHands, cutterPose, needsSupport } from './hands.js';

const clampPitch = n => MathUtils.clamp(n, -1.49, 1.28);
const keys = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const actions = { KeyH: 'listen', KeyM: 'arrange', KeyE: 'use', KeyX: 'special', KeyQ: 'swap', KeyG: 'both', KeyT: 'throw',
  KeyR: 'rotate', KeyV: 'tilt', Escape: 'escape', KeyZ: 'prev', KeyC: 'next' };
const isCutter = o => o?.type === 'cutter';

function sameHit(a, b) {
  if (a?.kind === 'placement') return b?.kind === a.kind && b.issue === a.issue;
  if (a?.furniture) return b?.furniture === a.furniture && b.kind === a.kind && a.control === b.control;
  if (a?.fit || b?.fit) return a?.fit?.site === b?.fit?.site &&
    a.fit.ready === b.fit.ready && a.fit.aligned === b.fit.aligned && a.object === b.object;
  return a === b || (a?.object && a.object === b?.object && a.slot === b.slot && a.inside === b.inside);
}

export default function Player({ input, preview, holder, zones, objects, placed, moving: placement, selecting, ghost, job, guide, onTarget, onAction, onLock, speaker,
  seat, paused, sensitivity, carried, other, onStep, onStroke, onRest, solids, setDpr, graphics, touch }) {
  const { camera, gl, scene, invalidate, size } = useThree();
  const draw = useWorkshopRenderer(graphics, setDpr);
  const ray = useMemo(() => new Raycaster(), []);
  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const p = input.current;
  const current = useRef(null);
  const target = useRef(null);
  const travel = useRef(0);
  const previewing = useRef(false);
  use(physicsReady);
  const physics = useMemo(() => createPhysics(solids, roomBins(placed)), [solids, placed]);
  const hands = useMemo(createHands, []);
  useLayoutEffect(() => () => hands.dispose(), [hands]);
  const wasMoving = useRef(true);
  const lastShadow = useRef(0);
  const animating = useRef(false);
  const budget = useMemo(() => frameBudget(), [size.width, size.height, graphics.resolution]);
  const lastSave = useRef(0);
  useLayoutEffect(() => {
    p.physics = physics;
    const save = () => current.current.onRest(physics.changes(), true);
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      p.physics = null;
      physics.dispose();
    };
  }, [p, physics]);
  useLayoutEffect(() => {
    physics.previewFurniture(placement?.slot, placed);
  }, [physics, placement?.slot, placed]);
  useLayoutEffect(() => {
    physics.sync(objects, [carried?.key, other?.key], placement);
    for (const key of p.turns.keys()) {
      if (key !== carried?.key && key !== other?.key) p.turns.delete(key);
    }
    for (const [key, shape] of p.shapes) physics.shape(key, shape);
    wasMoving.current = true;
  }, [physics, objects, carried, other, p, placement?.slot]);

  useLayoutEffect(() => {
    current.current = { seat, paused, placement, selecting, sensitivity, onAction, onLock, carried, other, zones, objects, onStroke, onRest, touch };
    if (touch) p.mouse.set(0, 0);
    if (paused || seat) {
      p.held.clear();
      p.jumpRequested = false;
      p.stick.set(0, 0);
      if (document.pointerLockElement === gl.domElement) document.exitPointerLock();
    }
    invalidate();
  });

  useLayoutEffect(() => {
    const canvas = gl.domElement;
    const screen = p.screen;
    let drag;
    let hovered;
    let cancelTap = false;
    const locked = () => document.pointerLockElement === canvas;
    const active = () => !current.current.paused && !current.current.seat;
    function reset() {
      p.held.clear();
      p.jumpRequested = false;
      if (drag?.cut) { current.current.onStroke(0); p.strokeTarget = null; p.stroke = 0; }
      drag = null;
      p.stick.set(0, 0);
      invalidate();
    }
    function jump() {
      if (!active() || p.pose.stop) return;
      p.jumpRequested = true;
      invalidate();
    }
    function toggleLock() {
      if (locked()) document.exitPointerLock();
      else if (canvas.requestPointerLock) {
        try { canvas.requestPointerLock()?.catch(() => onLock(false)); }
        catch { onLock(false); }
      }
    }
    function lockChange() {
      reset();
      p.mouse.set(0, 0);
      current.current.onLock(locked());
      invalidate();
    }
    function look(dx, dy) {
      const speed = 0.003 * current.current.sensitivity / p.zoom;
      p.pose.yaw -= dx * speed;
      p.pose.pitch = clampPitch(p.pose.pitch - dy * speed);
      p.mouse.set(0, 0);
      invalidate();
    }
    function point(e, hover = false) {
      if (current.current.touch) return;
      const rect = canvas.getBoundingClientRect();
      p.mouse.set((e.clientX - rect.left) * 2 / rect.width - 1, 1 - (e.clientY - rect.top) * 2 / rect.height);
      // The room is rendered on demand. Moving over the same surface with
      // empty hands only changes the aim ray, not a pixel of the scene.
      if (hover && !current.current.placement && !current.current.carried && !animating.current && sameHit(target.current, pick())) return;
      invalidate();
    }
    function laptopTarget() {
      const el = document.elementFromPoint(innerWidth * (p.mouse.x + 1) / 2, innerHeight * (1 - p.mouse.y) / 2);
      return p.screen?.contains(el) ? el : null;
    }
    const tasks = Object.fromEntries(Object.entries(jobVerbs).map(([id, action]) =>
      [id, { kind: 'job', control: { action } }]));
    function pick() {
      const state = current.current;
      ray.setFromCamera(p.mouse, camera);
      if (state.placement) {
        const hit = furnitureAim(ray.ray, placed, state.placement);
        p.buildPreview = p.tour?.previewBuilders(state.placement.slot, hit, p.pose);
        return hit;
      }
      p.buildPreview = null;
      if (!state.carried && !state.selecting && hovered?.isConnected && !hovered.disabled && !screen?.hidden)
        return { kind: 'laptop', furniture: 'laptop', control: hovered };
      const hit = physics.cast(ray.ray, 24, state.selecting);
      const furniture = (state.selecting || !state.carried) && hit?.distance < 5.8 && hit.furniture;
      if (state.selecting) return furniture ? { kind: 'furniture', furniture } : null;
      if (job && state.carried) {
        const visitor = job.kind === 'coffee' && p.tour?.target(ray.ray, hit?.distance);
        if (visitor && jobAction(job, state.carried, visitor, p.pose)) return visitor;
        const task = jobAction(job, state.carried, null, p.pose);
        if (task) return tasks[task];
      }
      if (!state.carried && p.tour) {
        const visitor = p.tour.target(ray.ray, hit?.distance);
        if (visitor) return visitor;
        if (hit?.object && hit.distance > 4.5 && p.tour.obscures(ray.ray, hit.distance)) return null;
      }
      if (hit?.object?.shop && hit.distance > 3.65) return null;
      const spot = seatTarget(hit, p.pose, p.tour?.residents, placed);
      if (spot) return furniture ? { ...spot, furniture } : spot;
      const target = hit?.object ? targetAt(hit, ray.ray.direction) : findTarget(ray.ray, state.zones, hit?.distance, p.tour?.cashierAsleep);
      if (p.tour?.cashierAway && (target?.kind === 'clerk' || target?.kind === 'sleeper')) return null;
      if (furniture) {
        if (furniture === 'laptop' && !p.screen?.hidden) return { kind: 'laptop', furniture };
        if (furniture === 'paint' && target?.kind === 'paintBox') return { ...target, furniture };
        if (target?.kind === 'switch' || (target?.station === furniture && target.kind !== 'bench'))
          return { ...target, furniture };
        return { kind: 'furniture', furniture };
      }
      if (target?.kind === 'laptop' && !state.carried && p.screen?.hidden) return null;
      const fit = nearestFit(p.sites, ray.ray, hit, physics.pose, p.shapes.get(state.carried?.key)?.size);
      return fit ? { ...target, fit } : target;
    }
    function sample(obj, second = false, aim = p.strokeTarget ?? target.current) {
      const bulky = second && needsSupport(obj, p);
      const cursor = second ? new Vector2(-0.62, bulky ? -0.32 : -0.45) : p.mouse;
      ray.setFromCamera(cursor, camera);
      const sight = ray.ray;
      const turn = p.turns.get(obj.key);
      const yaw = p.pose.yaw + (second ? -0.18 : 0) + (turn?.yaw ?? 0);
      const pitch = turn?.pitch ?? 0;
      const dimensions = p.shapes.get(obj.key)?.size ?? obj.size;
      const turned = tiltedSize(dimensions, pitch);
      const hit = physics.cast(sight, 4.6);
      const shelf = itemSlots.display.includes(hit?.furniture) && obj.type === 'model' && !hit.object
        ? shelfPlacement(hit.point, yaw, turned, placed[hit.furniture]) : null;
      const goal = shelf ?? (hit && hit.normal.y > 0.4 ? at(hit.point.x, hit.point.y, hit.point.z, yaw) : null);
      const reach = second ? (bulky ? 1.15 : 0.85) : p.reach;
      const distance = Math.min(hit ? Math.max(0.38, hit.distance - 0.12) : 4, reach);
      const v = sight.at(distance, new Vector3());
      let pose = at(v.x, Math.max(0.02, v.y - turned[1] / 2), v.z, yaw);
      if (goal && distance > hit.distance - 0.25) pose.y = Math.max(pose.y, goal.y + 0.042);
      pose = tiltedPose(pose, pitch, dimensions[1], turned[1]);
      if (obj.type === 'brush' && !second) {
        const stroke = p.dab;
        const t = stroke ? (performance.now() - stroke.start) / 440 : 1;
        const jar = hit?.object?.type === 'paint';
        let tip;
        if (t < 1 && stroke.key === obj.key) {
          tip = stroke.point.clone();
          tip.y += 0.095 * (1 - Math.sin(Math.PI * t));
          invalidate();
        } else if (jar) {
          tip = new Vector3().copy(offset(hit.pose, 0, 0.184, 0));
        } else if (hit?.object?.type === 'model') {
          tip = hit.point.clone().addScaledVector(sight.direction, -0.045);
        } else {
          tip = new Vector3(Math.min(0.068, camera.aspect * 0.08), -0.14, -0.78)
            .applyQuaternion(camera.quaternion).add(camera.position);
        }
        // The brush points down into a jar, and lies at a shallower angle on the model.
        const aiming = jar || hit?.object?.type === 'model' || t < 1;
        const q = new Quaternion().setFromEuler(new Euler(jar ? -1.04 : -0.53 + (aiming ? 0 : pitch),
          (aiming ? p.pose.yaw : yaw) + 1.03, 0, 'YXZ'));
        const base = new Vector3(0, -obj.size[1] / 2, obj.size[2] / 2).applyQuaternion(q).add(tip);
        pose = { ...at(base.x, base.y, base.z, yaw), q: q.toArray() };
      } else if (!second && isCutter(obj) && aim?.slot) {
        const { object, slot } = aim;
        pose = cutterPose(physics.pose(object), slot, camera, p.stroke);
      } else if (!second && isCutter(obj)) {
        const side = new Vector3(Math.min(0.16, camera.aspect * 0.16), -0.12, -0.6)
          .applyQuaternion(camera.quaternion).add(camera.position);
        pose = tiltedPose(at(side.x, side.y, side.z, yaw + 0.58), pitch, dimensions[1], turned[1]);
      }
      return { pose, goal: tiltedPose(goal, pitch, dimensions[1], turned[1]), footprint: goal,
        depthScale: turned[2] / dimensions[2], direction: sight.direction.clone() };
    }
    function action(op, hit = pick()) {
      if (op === 'use' && !current.current.placement && !current.current.selecting) {
        const control = laptopTarget()?.closest('button, input, a, select, label');
        if (control && (!current.current.touch || control === hit?.control)) { control.click(); return; }
      }
      current.current.onAction(op, hit);
      invalidate();
    }
    function down(e) {
      if (!active()) return;
      // Touch starts a look gesture even on a movable object. The only
      // interaction ray on touch is the one through the centre of the view.
      if (current.current.touch || e.pointerType !== 'mouse') {
        if (drag || e.button !== 0) return;
        p.mouse.set(0, 0);
        canvas.setPointerCapture(e.pointerId);
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lookOnly: true };
        invalidate();
        return;
      }
      if (!locked()) point(e);
      const hit = pick();
      const { carried } = current.current;
      if (e.button === 2) {
        reset();
        return action(carried ? 'throw' : 'special', hit);
      }
      if (e.button !== 0 || drag) return;
      const cut = hit?.slot && isCutter(carried);
      if (locked() && !cut) return action('use', hit);
      if (!locked()) canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, distance: 0, hit, cut, moved: false,
        grab: !carried && hit?.object && !e.shiftKey };
      if (cut) {
        p.strokeTarget = hit;
        p.stroke = 0;
        invalidate();
      }
    }
    function stroke(dy) {
      if (drag.done) return;
      drag.distance = Math.max(0, drag.distance + dy);
      p.stroke = Math.min(1, drag.distance / MathUtils.clamp(innerHeight * 0.087, 34, 76));
      current.current.onStroke(p.stroke);
      if (p.stroke === 1) {
        drag.done = true;
        action('cut', drag.hit);
      }
      invalidate();
    }
    function move(e) {
      if (!active() || locked()) return;
      if (!drag) {
        // Leave a short corridor to the prompt so the mouse can reach its buttons.
        const rect = !current.current.carried && p.prompt?.getBoundingClientRect();
        if (rect && e.clientX >= rect.left && e.clientX <= rect.right &&
          e.clientY >= rect.top - (p.prompt.dataset.side === 'below' ? 27 : 0) && e.clientY < rect.bottom + 27) return;
        if (e.pointerType === 'mouse') point(e, true);
        return;
      }
      if (e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved && drag.grab) action('use', drag.hit);
      drag.moved = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (drag.cut) return stroke(dy);
      if (drag.grab) return point(e);
      const speed = e.pointerType === 'mouse' ? 1 : 1.6;
      look(dx * speed, dy * speed);
    }
    function mouseMove(e) {
      if (!locked() || !active()) return;
      if (drag?.cut) stroke(e.movementY);
      else look(e.movementX, e.movementY);
    }
    function up(e) {
      if (drag?.id !== e.pointerId) return;
      const gesture = drag;
      drag = null;
      if (gesture.cut) {
        p.strokeTarget = null;
        p.stroke = 0;
        current.current.onStroke(0);
        invalidate();
        return;
      }
      if (gesture.lookOnly || !active() || (gesture.moved && !gesture.grab)) return;
      point(e);
      action('use');
    }
    function leave(e) {
      if (!drag && !e.relatedTarget?.closest?.('.field-hud')) { p.mouse.set(0, 0); invalidate(); }
    }
    function keydown(e) {
      if (!active() || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('input,select,textarea')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        if (p.pose.stop) action('stand');
        else jump();
        return;
      }
      const factor = zoomKey(e);
      if (factor !== undefined) {
        e.preventDefault();
        zoom(factor, p.mouse);
      } else if (keys.includes(e.code)) {
        e.preventDefault();
        if (p.pose.stop && e.repeat && e.code.startsWith('Key')) return;
        p.mouse.set(0, 0);
        p.held.add(e.code);
        invalidate();
      } else if (!e.repeat) {
        if (e.code === 'KeyF') toggleLock();
        if (actions[e.code]) {
          if (drag?.cut) reset();
          const op = actions[e.code];
          action(e.shiftKey && (op === 'rotate' || op === 'tilt') ? op + 'Back' : op);
        }
      }
    }
    function keyup(e) { p.held.delete(e.code); }
    function zoom(factor, pointer) {
      if (!active()) return;
      const next = factor ? MathUtils.clamp(p.zoom * factor, 1, roomZoomLimit) : 1;
      if (next === p.zoom) return;
      if (factor) zoomRoom(p.pose, camera, p.zoom, next, pointer, clampPitch);
      p.zoom = next;
      invalidate();
    }
    function wheel(e) {
      if (!active()) return;
      e.preventDefault();
      if (!locked()) point(e);
      const { carried } = current.current;
      const body = laptopTarget()?.closest('.laptop-body');
      if (body && !e.shiftKey && !e.ctrlKey) body.scrollTop += e.deltaY;
      else if (carried && !isCutter(carried) && carried.type !== 'brush' && !e.shiftKey && !e.ctrlKey) {
        p.reach = MathUtils.clamp(p.reach + e.deltaY * 0.0018, 0.52, 3.6);
      } else zoom(wheelScale(e), p.mouse);
      invalidate();
    }
    function context(e) { e.preventDefault(); }
    // Keep real DOM taps and native scrolling inside app windows. A swipe
    // starting on a shortcut still turns the camera without launching it.
    function screenDown(e) {
      if (e.pointerType !== 'touch' || !e.isPrimary) return;
      cancelTap = false;
      if (!e.target.closest('.laptop-body') && active()) {
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lookOnly: true };
      }
    }
    function screenMove(e) {
      if (e.pointerId !== drag?.id) return;
      move(e);
      if (drag?.moved) cancelTap = true;
    }
    function screenClick(e) {
      if (cancelTap && e.detail && e.pointerType !== 'mouse') {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    const events = [
      [window, 'keydown', keydown], [window, 'keyup', keyup], [window, 'blur', reset],
      [document, 'pointerlockchange', lockChange], [document, 'mousemove', mouseMove],
      [canvas, 'pointerdown', down], [canvas, 'pointermove', move], [canvas, 'pointerup', up],
      [canvas, 'pointercancel', reset], [canvas, 'pointerleave', leave],
      [canvas, 'wheel', wheel], [canvas, 'contextmenu', context],
    ];
    if (screen) {
      events.push([screen, 'pointerdown', screenDown], [screen, 'pointermove', screenMove],
        [screen, 'pointerup', up], [screen, 'pointercancel', reset], [screen, 'wheel', wheel]);
      screen.addEventListener('click', screenClick, true);
    }
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Workshop. Walk with WASD, look with arrow keys. Space to jump or stand up. E to sit, talk, pick up or place. H to hear a request. X to sit while carrying. X to open. M to move furniture. Plus and minus to zoom, 0 to reset.');
    for (const [node, event, handler] of events) node.addEventListener(event, handler);
    const stopPinch = listenForPinch(canvas, zoom, () => {
      cancelTap = true;
      reset();
      p.mouse.set(0, 0);
    }, screen);
    p.resetZoom = () => zoom(0);
    p.requestJump = jump;
    p.invalidate = invalidate;
    p.toggleLock = toggleLock;
    p.peek = pick;
    p.sample = sample;
    p.aimedPart = obj => {
      const node = p.nodes.get(obj.key);
      if (!node) return null;
      ray.setFromCamera(p.mouse, camera);
      return ray.intersectObject(node).find(hit => hit.object.userData.partId);
    };
    p.action = action;
    p.confirmTarget = (op, expected) => {
      // The player can keep walking or looking with their other thumb.
      // Never pick up a replacement object under a stale button.
      const hit = pick();
      if (active() && sameHit(expected, hit)) action(op, hit);
    };
    p.highlight = () => {
      const next = (locked() || current.current.touch) && active() && !current.current.placement &&
        !current.current.selecting && !current.current.carried && !p.screen?.hidden
        ? laptopTarget()?.closest('button, input, a, select') : null;
      if (hovered !== next) {
        hovered?.removeAttribute('data-aim');
        hovered = next;
        hovered?.setAttribute('data-aim', 'true');
      }
    };
    p.toolAt = (x, y) => {
      const bounds = canvas.getBoundingClientRect();
      ray.setFromCamera(new Vector2((x - bounds.left) * 2 / bounds.width - 1,
        1 - (y - bounds.top) * 2 / bounds.height), camera);
      if (current.current.seat === 'paint') return physics.cast(ray.ray)?.object?.jar;
      return holder.current && ray.intersectObject(holder.current).find(hit => hit.object.name === 'tray')?.object.userData.tray;
    };
    p.capture = (source, station) => {
      const visible = hands.group.visible;
      hands.group.visible = false;
      try {
        return source === 'tripod' ? renderPhoto(gl, scene, tripodCamera(placed[station]), graphics) : draw();
      } finally { hands.group.visible = visible; invalidate(); }
    };
    return () => {
      stopPinch();
      screen?.removeEventListener('click', screenClick, true);
      reset();
      for (const [node, event, handler] of events) node.removeEventListener(event, handler);
    };
  }, [p, gl, scene, camera, draw, graphics, holder, ray, invalidate, onLock, physics, hands, placed, job, seat]);

  useFrame((_, delta) => {
    const level = graphics.resolution ? undefined : budget(delta, animating.current);
    animating.current = false;
    if (level !== undefined) setDpr(renderDpr(size.width, size.height, window.devicePixelRatio, level));
    const dt = Math.min(delta, 0.1);
    const pose = p.pose;
    const key = name => +p.held.has(name);
    const right = key('KeyD') - key('KeyA') + p.stick.x;
    const forward = key('KeyW') - key('KeyS') - p.stick.y;
    if (!seat && !paused && (p.held.size || p.stick.lengthSq())) {
      pose.yaw += (key('ArrowLeft') - key('ArrowRight')) * 1.88 * dt / p.zoom;
      pose.pitch = clampPitch(pose.pitch + (key('ArrowUp') - key('ArrowDown')) * 1.52 * dt / p.zoom);
      if (pose.stop && (right || forward)) current.current.onAction('stand');
      animating.current = true;
      invalidate();
    }
    const station = seat === 'build' ? 'mat' : seat;
    const goal = seat ? positionAt(station, placed[station], seats[seat]) : pose;
    const aspect = size.width / size.height;
    // Frame their face above the dialogue without moving the player or
    // overwriting the view they were using before the conversation.
    let heading = goal.yaw, pitch = goal.pitch, zoom = seat ? 1 : p.zoom;
    if (speaker) {
      const { x, z, yaw, height, sleep = 0 } = speaker;
      const offset = speaker.cat ? 0.14 - speaker.sit * 0.09 : -0.62 * sleep;
      const dx = x - pose.x + Math.sin(yaw) * offset;
      const dz = z - pose.z + Math.cos(yaw) * offset;
      const dy = visitorHeight(speaker) - 0.09 * height - (pose.y ?? 1.53);
      const range = Math.hypot(dx, dz);
      zoom = MathUtils.clamp(Math.hypot(range, dy) * (speaker.cat ? 1.09 : 0.72), 1, speaker.cat ? 4 : 2.6);
      heading = Math.atan2(-dx, -dz);
      pitch = clampPitch(Math.atan2(dy, range) - (speaker.cat ? 0.29 : aspect < 1 ? 0.24 : 0.2) / zoom);
    }
    const fov = seat ? Math.min(115, Math.max(52, MathUtils.radToDeg(2 * Math.atan(0.61 / aspect))))
      : aspect < 1 ? 72 : 56;
    const blend = reduced.matches || !p.ready ? 1 : 1 - Math.exp(-dt * 15);
    p.ready = true;
    const yaw = camera.rotation.y;
    const next = yaw + Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw));
    const mix = (a, b) => {
      if (Math.abs(a - b) < 0.00075) return b;
      if (blend !== 1) { animating.current = true; invalidate(); }
      return MathUtils.lerp(a, b, blend);
    };
    camera.rotation.set(mix(camera.rotation.x, pitch), mix(yaw, next), 0, 'YXZ');
    camera.fov = mix(camera.fov, fov);
    camera.zoom = mix(camera.zoom, zoom);
    if (p.zoomLabel && p.zoomLabel.dataset.zoom !== String(p.zoom)) {
      p.zoomLabel.dataset.zoom = p.zoom;
      p.zoomLabel.hidden = p.zoom === 1;
      p.zoomLabel.textContent = Number(p.zoom.toFixed(1)) + '×';
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const targets = new Map();
    const aimed = !paused && !seat && (p.sites.length || isCutter(carried)) ? p.strokeTarget ?? p.peek() : null;
    const cutting = isCutter(carried) && aimed?.slot;
    const takingPart = isCutter(carried) && aimed?.object?.type === 'part' && !other;
    const fit = aimed?.fit;
    if (preview.current) preview.current.visible = false;
    for (const obj of [carried, other]) {
      if (!obj || seat || placement || selecting) continue;
      const { pose: hand, footprint, depthScale } = p.sample(obj, obj === other, aimed);
      const aligning = obj === carried && fit?.aligned;
      targets.set(obj.key, aligning ? approachFit(fit, hand.yaw, hand.q, p.shapes.get(obj.key)?.size) : hand);
      if (!aligning && obj === carried && footprint && preview.current && !cutting && !takingPart) {
        preview.current.visible = true;
        preview.current.position.copy(footprint);
        preview.current.rotation.y = footprint.yaw;
        preview.current.scale.z = depthScale;
      }
    }
    physics.slideDoor(dt, pose, p.tour?.residents ?? []);
    p.tour?.carry(targets);
    const { x, z } = pose;
    const controls = seat || paused || pose.stop ? null : { pose, right, forward, jump: p.jumpRequested };
    p.jumpRequested = false;
    const moving = physics.step(dt, targets, controls);
    if (physics.grounded && (right || forward)) {
      travel.current += Math.hypot(x - pose.x, z - pose.z);
      if (travel.current > 0.69) { travel.current = 0; onStep(); }
    }
    camera.position.set(mix(camera.position.x, goal.x), mix(camera.position.y, goal.y ?? spawn.y), mix(camera.position.z, goal.z));
    camera.updateMatrixWorld();
    projectLaptop(p.screen, camera, size, seat || paused || placement || selecting, placed.laptop);
    if (p.screen) p.screen.dataset.blocked = String(!!carried || !!placement || selecting);
    p.highlight?.();
    const restore = previewing.current && !ghost;
    if (moving || wasMoving.current || restore) physics.render(p.nodes, restore);
    previewing.current = !!ghost;
    const painting = carried?.type === 'brush' && !seat && !paused && !placement && !selecting;
    const brush = painting && p.nodes.get(carried.key);
    if (brush) {
      if (!moving && !wasMoving.current) brush.position.copy(physics.pose(carried));
      clearBrushAim(brush, carried.size, camera, p.mouse, size.width);
    }
    if (p.reticle) {
      p.reticle.style.transform = painting
        ? 'translate3d(' + p.mouse.x * size.width / 2 + 'px,' + -p.mouse.y * size.height / 2 + 'px,0)' : '';
    }
    hands.group.visible = !seat && !paused && !placement && !selecting;
    if (hands.group.visible && hands.update(camera, p, carried, other, dt, reduced.matches)) {
      animating.current = true;
      invalidate();
    }
    const now = performance.now();
    if ((moving && now - lastShadow.current >= 50) || (!moving && wasMoving.current)) {
      gl.shadowMap.needsUpdate = true;
      lastShadow.current = now;
    }
    if (moving || physics.playerMoving) { animating.current = true; invalidate(); }
    if ((!moving && wasMoving.current) || performance.now() - lastSave.current > 1200) {
      onRest(physics.changes(true));
      lastSave.current = performance.now();
    }
    wasMoving.current = moving;
    const hit = seat || paused ? null : p.strokeTarget ?? aimed ?? p.peek?.();
    if (preview.current && carried && jobAction(job, carried, hit, pose)) preview.current.visible = false;
    if (ghost) {
      ghost.visible = hit?.kind === 'placement' && !!hit.position;
      if (ghost.visible) {
        ghost.position.set(hit.position.x, hit.position.surface ? island.top : hit.position.y ?? 0, hit.position.z);
        ghost.rotation.y = yawAt(hit.position);
        // Show the same local poses that will be committed. The real bodies
        // stay in the old room so cancelling needs no physics rollback.
        for (const [key, local] of Object.entries(placement.contents)) {
          const node = p.nodes.get(key);
          if (!node) continue;
          node.position.copy(local).applyQuaternion(ghost.quaternion).add(ghost.position);
          if (local.q) node.quaternion.fromArray(local.q).premultiply(ghost.quaternion);
          else node.rotation.set(0, local.yaw + ghost.rotation.y, 0);
        }
        if (ghost.userData.issue !== hit.issue) {
          ghost.userData.issue = hit.issue;
          for (const mesh of ghost.children) {
            if (!mesh.material) continue;
            if (mesh.userData.outline) mesh.material.color.set(hit.issue ? '#ff5747' : '#9bf6bd');
            else mesh.material.color.set(hit.issue ? '#ff6460' : '#ffffff');
          }
        }
      }
    }
    if (p.marker) {
      const point = hit?.fit?.point.clone().project(camera);
      p.marker.hidden = !point || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
      if (point) {
        p.marker.style.left = (1 + point.x) * 50 + '%';
        p.marker.style.top = (1 - point.y) * 50 + '%';
        p.marker.dataset.ready = String(hit.fit.ready);
      }
    }
    const anchor = p.prompt;
    const focus = cutting ? hit.object : carried ?? hit?.object ?? other;
    const guiding = guide && p.arrow && p.corners;
    const delivering = carried && guide?.held === carried;
    const topInset = guiding || (anchor && focus && !touch) ? (p.status?.getBoundingClientRect().bottom ?? 0) + 8 : 8;
    if (guiding) showMission(p, guide, hit, camera, size, topInset + 12);
    if (anchor && focus && !touch) {
      anchor.dataset.placed = 'true';
      if (delivering) {
        // Keep the shelf or recipient above the player's hands unobstructed.
        anchor.dataset.side = 'edge';
        anchor.style.transform = 'translate3d(calc(50vw - 50%), calc(100dvh - 100% - 10px), 0)';
      } else if (painting || cutting) {
        // Keep the tool prompt off the jaws and the part during a stroke.
        anchor.dataset.side = 'edge';
        const top = cutting && p.mouse.y > 0.45 ? 'calc(100dvh - 100% - 10px)' : topInset + 'px';
        anchor.style.transform = 'translate3d(calc(50vw - 50%), ' + top + ', 0)';
      } else {
        const onTable = !carried && !focus.rack && !focus.shelf && (focus.type === 'box' || focus.type === 'model');
        placePrompt(anchor, size, camera, physics.pose(focus), p.shapes.get(focus.key)?.size ?? focus.size, onTable, p.bubble, topInset);
      }
    }
    if (!sameHit(target.current, hit)) { target.current = hit; onTarget(hit); }
    gl.domElement.style.cursor = painting ? 'none' : carried || placement || selecting ? 'crosshair'
      : hit?.object || hit?.control || hit?.furniture || hit?.kind === 'photo' ? 'pointer' : 'grab';
  });
  return <primitive object={hands.group} />;
}

export function createInput(start = spawn) {
  return { pose: { ...start }, mouse: new Vector2(), held: new Set(), stick: new Vector2(), jumpRequested: false,
    reach: 1.18, zoom: 1, turns: new Map(), nodes: new Map(), shapes: new Map(), sites: [] };
}
