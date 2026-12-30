import React, { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';
import PlayAnywhere from '../offline/PlayAnywhere.jsx';
import { displayArea, shelves } from '../collection.js';
import { useOffline } from '../offline/OfflineProvider.jsx';
import { mates, readProgress, sectionsOf } from '../workbench/kit.js';
import { at, boxHome, cutterHome, emptyTrash, joinSections, keyFor, layoutKey, objectsInRoom, offset, readLayout,
  recoverKit, sprues, unpackRemaining } from './sandbox.js';
import { cardboardBoxes, scatterBoxes } from './cardboard.js';
import { tidyRoom } from './tidy.js';
import { joinedPose } from './fitting.js';
import Laptop from './Laptop.jsx';
import { createBoxAudio } from './boxAudio.js';
import World from './World.jsx';
import PhotoDialog from './PhotoDialog.jsx';
import Dialogue from './visitors/Dialogue.jsx';
import { Panel } from './Library.jsx';
import { seatedView, taken } from './playerSeats.js';
import { createInput } from './Player.jsx';
import { bottles } from './furniture.js';
import { FINISHES, paintPart } from '../workbench/finishes.js';
import { paintKits } from '../paintKits.js';
import { usePreferences } from './GraphicsSettings.jsx';
import { island, shelfSwitches, viewpoints } from './navigation.js';
import { models } from '../../models/index.js';
import { dispense, snackKey, stock } from './shop/stock.js';
import { shopName } from './shop/layout.js';
import { FullscreenButton } from '../ui/FullscreenButton.jsx';
import { mobileDisplay } from '../ui/fullscreen.js';
import './room.css';

const Workbench = lazy(() => import('../workbench/Workbench.jsx'));

function Stick({ input }) {
  const stick = useRef();
  function move(e) {
    const el = e.currentTarget;
    if (!el.hasPointerCapture(e.pointerId)) return;
    const rect = el.getBoundingClientRect();
    const vec = input.current.stick.set((e.clientX - rect.left - rect.width / 2) / 34,
      (e.clientY - rect.top - rect.height / 2) / 34).clampLength(0, 1);
    stick.current.style.transform = 'translate(' + vec.x * 29 + 'px,' + vec.y * 29 + 'px)';
    input.current.mouse.set(0, 0);
    input.current.invalidate?.();
  }
  function release() {
    input.current.stick.set(0, 0);
    stick.current.style.transform = '';
  }
  return <div className="joystick" aria-label="Walk" onPointerDown={(e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    move(e);
  }} onPointerMove={move} onLostPointerCapture={release}><span ref={stick} /></div>;
}

const caption = entry => (entry.name || entry.model.name) + (entry.number > 1 ? ' #' + entry.number : '');

function label(obj) {
  if (!obj) return '';
  if (obj.shop) return obj.name;
  switch (obj.type) {
    case 'cutter': return 'Sprue cutter';
    case 'paint': return obj.jar.name + ' · Paint jar';
    case 'brush': return obj.load ? 'Brush · ' + obj.load.name : 'Clean brush';
    case 'brushes': return 'Brush pot';
    case 'manual': return 'Manual';
    case 'lid': return 'Box lid';
    case 'sprue': return 'Sprue ' + obj.tray.letter + ' · ' + obj.tray.name;
    case 'part': return obj.slot.code + ' · ' + obj.item.model.parts[obj.slot.id].name;
    case 'box': return obj.open ? 'Box' : caption(obj.item);
    case 'model': return obj.ids.length === obj.item.model.partIds.length ? caption(obj.item)
      : sprues(obj.item.model).codes[obj.ids[0]] + ' · ' + obj.ids.length + ' parts';
  }
}

function repack(held, obj) {
  return obj?.open && held.item === obj.item && (held.type === 'manual' || held.type === 'sprue');
}

function atPaintBench(aim) {
  return aim?.kind === 'paintBox' || aim?.kind === 'paint';
}

function prompt(aim, held, other) {
  const obj = aim?.object;
  if (held) {
    if (held.type === 'cutter' && aim?.slot) return 'Drag down to cut ' + aim.slot.code;
    if (held.type === 'cutter' && obj?.type === 'part' && !other) return 'Take ' + obj.slot.code;
    if (held.type === 'brush') {
      if (obj?.type === 'paint') return 'Dip in ' + obj.jar.name;
      if (aim?.kind === 'paintBox') return aim.control.action;
      if (obj?.type === 'model') return held.load ? 'Paint part' : 'Dip in a jar first';
      if (obj?.type === 'brushes' && !obj.tool) return 'Return brush';
    }
    if (repack(held, obj)) return 'Put back in box';
    if (held.type === 'lid' && obj?.type === 'box' && obj.item === held.item) return 'Close box';
    if (held.type === 'box' && !held.open && aim?.kind === 'shelf') return 'Return box';
    if (held.type === 'model' && displayArea(held.item) === 'display') return 'Place model';
    return 'Place';
  }
  if (obj?.tool) return 'Take brush';
  if (obj) return aim.inside ? 'Take out' : 'Pick up';
  if (aim?.control?.action) return aim.control.action;
  if (aim?.kind === 'switch') return aim.control.label;
  if (aim?.kind === 'photo') return 'Take photo';
  return '';
}

function special(obj, held, reading) {
  if (!obj) return '';
  switch (obj.type) {
    case 'brushes': return !held && obj.tool ? 'Lift pot' : '';
    case 'model': return held ? '' : 'Paint close up';
    case 'box': return obj.open ? held ? '' : 'Lift box' : obj.rack ? '' : 'Open box';
    case 'manual': return reading ? 'Close manual' : 'Read manual';
    default: return '';
  }
}

function fitHint(held, fit) {
  if (fit) return fit.aligned ? 'Aligning parts' : 'Aim at the white square';
  const { model } = held.item;
  const { codes } = sprues(model);
  const matches = model.partIds.filter(id => !held.ids.includes(id) && held.ids.some(other => mates(model, id, other)));
  return matches.length ? 'Fits ' + matches.slice(0, 4).map(id => codes[id]).join(' · ') + (matches.length > 4 ? ' …' : '') : '';
}

export default function Workshop({ item, game, building, entryMode, collectionRoute, focusId, route,
  onBuild, onHome, onImport, imported, onAdd, onUpdate, onSaveColor, onOpenPaint, onSaveBuild, onSelect }) {
  const { online, saved } = useOffline();
  const available = entry => online || saved.has(entry.model.geometry);
  const [failed, setFailed] = useState(false);
  const [aim, setAim] = useState(null);
  const [touch, setTouch] = useState(mobileDisplay);
  const [locked, setLocked] = useState(false);
  const [layout, setLayout] = useState(() => scatterBoxes(readLayout(item)));
  const [standingPose, setStandingPose] = useState(null);
  const [hands, setHands] = useState([null, null]);
  const [loads, setLoads] = useState({});
  const paintKit = paintKits.find(k => k.id === game.paints.active);
  const [prefs, setPrefs] = usePreferences();
  const [mode, setMode] = useState('build');
  const [tray, setTray] = useState('A');
  const [rack, setRack] = useState(0);
  const [cabinet, setCabinet] = useState(0);
  const [notice, setNotice] = useState('');
  const [stroke, setStroke] = useState(0);
  const [page, setPage] = useState(null);
  const [files, setFiles] = useState(false);
  const [laptopOpen, setLaptopOpen] = useState(false);
  const [dialogue, setDialogue] = useState(null);
  const resumeLook = useRef(false);
  const [admitted, setAdmitted] = useState(false);
  const timer = useRef();
  const input = useRef(null);
  const sound = useRef(null);
  if (!input.current) input.current = createInput();
  const p = input.current;
  const groups = useMemo(() => shelves(game.collection, game.order), [game.collection, game.order]);
  const boxes = useMemo(() => groups.shelf.slice(rack * 8, rack * 8 + 8), [groups, rack]);
  const display = useMemo(() => groups.display.slice(cabinet * 6, cabinet * 6 + 6), [groups, cabinet]);
  const props = useMemo(() => objectsInRoom(game.collection, boxes, display, layout, item, bottles, paintKit, loads)
    .concat(stock(models, layout), cardboardBoxes(layout)), [game.collection, boxes, display, layout, item, paintKit, loads]);
  // Keep default positions available to the laptop's recovery controls only.
  const objects = useMemo(() => props.filter(obj => layout[obj.key] !== null), [props, layout]);
  const [carried, other] = hands.map(key => objects.find(o => o.key === key));
  const switches = useMemo(() => [
    ...shelfSwitches('shelf', rack, Math.ceil(groups.shelf.length / 8)),
    ...shelfSwitches('display', cabinet, Math.ceil(groups.display.length / 6)),
  ], [rack, cabinet, groups.shelf.length, groups.display.length]);
  const { trays } = sprues(item.model);
  const seat = !building ? null : mode === 'stickers' ? 'paint' : mode;
  const focus = carried || aim?.object;
  const cutting = carried?.type === 'cutter' && aim?.slot;
  const reading = !!page && focus?.key === page.key;
  const pack = focus?.type === 'paintPack' ? focus.kit : null;
  const price = pack && !game.paints.owned.includes(pack.id) ? pack.price : 0;
  const openPack = price ? 'Open · ' + price + ' credits' : 'Open at bench';
  const unpack = pack && carried && atPaintBench(aim);
  const action = touch && !carried && aim?.kind === 'laptop' ? 'Open laptop'
    : unpack ? openPack : prompt(aim, carried, other);
  const extra = carried && aim?.kind === 'sit' ? aim.control.action : pack ? (unpack || (!carried && pack === paintKit) ? '' : openPack) : special(focus, carried, reading);
  const [photoOpen, setPhotoOpen] = useState(false);
  const paused = failed || files || laptopOpen || photoOpen;
  const busy = paused || !!dialogue;
  const selected = carried?.item ?? aim?.object?.item ?? item;
  const sections = sectionsOf(selected.kit).length;
  const connection = carried && aim?.fit?.site.held === carried ? aim.fit : null;
  const hint = carried?.ids && !connection?.ready ? fitHint(carried, connection) : '';

  useLayoutEffect(() => {
    if (seat && p.seatedKit?.id !== item.id) p.seatedKit = item;
  }, [seat, item, p]);
  useLayoutEffect(() => {
    if (building || failed) { setDialogue(null); setPhotoOpen(false); }
    if (building || failed || collectionRoute) stand();
  }, [building, failed, collectionRoute]);

  useEffect(() => {
    sound.current?.mute(prefs.muted);
  }, [prefs.muted]);
  useEffect(() => {
    try { localStorage.setItem(layoutKey, JSON.stringify(layout)); } catch { /* Session only. */ }
  }, [layout]);
  useEffect(() => () => { sound.current?.dispose(); clearTimeout(timer.current); }, []);
  function play(effect) {
    if (prefs.muted) return;
    sound.current ??= createBoxAudio();
    sound.current?.[effect]();
  }
  function say(message) {
    clearTimeout(timer.current);
    setNotice(message);
    timer.current = setTimeout(() => setNotice(''), 2250);
  }
  useLayoutEffect(() => {
    if (collectionRoute) {
      const entry = game.collection.find(entry => entry.id === focusId);
      const displayIndex = groups.display.indexOf(entry);
      const area = route.searchParams.get('area');
      const station = area === 'bench' ? 'bench' : (area === 'display' || (!area && displayIndex >= 0)) ? 'display' : 'shelf';
      if (entry) {
        setRack(Math.floor(groups.shelf.indexOf(entry) / 8));
        if (displayIndex >= 0) setCabinet(Math.floor(displayIndex / 6));
      }
      p.pose = { ...viewpoints[station] };
      p.invalidate?.();
      onHome();
    }
    setAdmitted(building && available(item));
    setMode(entryMode ?? 'build');
  }, [route, building, entryMode, collectionRoute, focusId]);
  useEffect(() => {
    if (building && available(item)) setAdmitted(true);
  }, [building, online, saved, item.model.geometry]);
  useEffect(() => {
    setRack(n => Math.min(n, Math.max(0, Math.ceil(groups.shelf.length / 8) - 1)));
    setCabinet(n => Math.min(n, Math.max(0, Math.ceil(groups.display.length / 6) - 1)));
  }, [groups]);
  function open(entry, tool = 'build') {
    if (!available(entry)) return say('Download this kit from the laptop first');
    if (tool !== 'build' && !entry.kit.fitted.length) return say('Fit a part first');
    onBuild(entry, tool);
  }
  function changePaint() {
    const { active, owned } = game.paints;
    if (owned.length < 2) return say('More paint sets in store aisle 06 · Turn left inside');
    const id = owned[(owned.indexOf(active) + 1) % owned.length];
    onOpenPaint(id);
    if (!building) say(paintKits.find(kit => kit.id === id).name + ' opened at the paint bench');
    play('liftLid');
  }
  function openPaintBox(obj) {
    const { kit, key, home } = obj;
    if (!game.paints.owned.includes(kit.id) && game.paints.credits < kit.price) return say('Not enough credits');
    onOpenPaint(kit.id);
    // Restock the carton once its eight jars are in the bench insert.
    p.physics.reset(key, home);
    patch({ [key]: null });
    if (carried === obj) setHands([null, other?.key]);
    play('liftLid');
    say(kit.name + ' opened at the paint bench');
  }
  function returnPaintBoxes() {
    const changes = {};
    for (const obj of props) {
      if (obj.type !== 'paintPack' || hands.includes(obj.key)) continue;
      p.physics.reset(obj.key, obj.home);
      changes[obj.key] = null;
    }
    patch(changes);
    say('Paint boxes returned to aisle 06');
  }
  function clearBins() {
    const { workshop, store } = p.physics.trashContents();
    const contents = workshop.concat(store);
    if (!contents.length) return contents;
    setLayout(previous => emptyTrash(previous, contents));
    if (contents.some(o => o.key === page?.key)) setPage(null);
    if (contents.some(o => o.key === aim?.object?.key)) setAim(null);
    if (contents.some(o => o.type === 'brush')) {
      setLoads(previous => {
        const next = { ...previous };
        for (const o of contents) if (o.type === 'brush') delete next[o.key];
        return next;
      });
    }
    p.invalidate?.();
    return contents;
  }
  function tidy() {
    const contents = clearBins();
    const people = [p.pose, ...(p.tour?.residents ?? [])];
    patch(tidyRoom(props, p.physics, hands, contents, people));
    setAim(null);
    p.invalidate?.();
  }
  function kitRecovery(entry) {
    const changes = recoverKit(layout, entry);
    return Object.keys(changes).length ? () => patch(changes) : null;
  }
  function patch(changes) {
    setLayout(previous => {
      const copy = { ...previous };
      for (const [key, value] of Object.entries(changes)) {
        if (value) copy[key] = value;
        else delete copy[key];
      }
      return copy;
    });
  }
  useLayoutEffect(() => {
    p.tossSnack = (product, pos, velocity) => {
      const key = snackKey(product, layout, true);
      p.physics.launch(key, velocity);
      patch({ [key]: pos });
    };
  }, [layout, p]);
  function saveRest(changes, leaving) {
    if (!Object.keys(changes).length) return;
    if (leaving) {
      try { localStorage.setItem(layoutKey, JSON.stringify({ ...layout, ...changes })); } catch { /* Session only. */ }
    } else patch(changes);
  }
  function gather(entry) {
    const changes = {};
    let count = 0;
    for (const obj of objects) {
      if (obj.item !== entry || obj.type !== 'part' || hands.includes(obj.key)) continue;
      const pos = at(island.bench - 0.72 + count % 10 * 0.16, 1.04 + Math.floor(count / 50) * 0.07,
        0.56 - Math.floor(count / 10) % 5 * 0.19);
      changes[obj.key] = pos;
      p.physics.reset(obj.key, pos);
      count++;
    }
    patch(changes);
    say(count ? 'Loose parts returned to the mat' : 'No loose parts');
  }
  function take(key, entry, off = other?.key) {
    setHands([key, off]);
    if (entry) onSelect(entry.id);
    p.reach = 1.15;
    play('takeManual');
  }
  function pickup(obj, inside) {
    if (!obj || p.physics.borrowed(obj.key)) return;
    const pos = p.physics.pose(obj);
    if (inside) {
      if (inside.tray && !available(obj.item)) return say('Download this kit from the laptop first');
      const key = keyFor(obj.item, inside.type, inside.tray?.letter);
      patch({ [key]: offset(pos, 0, 0.14, 0) });
      take(key, obj.item);
      return;
    }
    if (obj.rack || obj.shelf) patch({ [obj.key]: pos });
    take(obj.key, obj.item);
  }
  function getBrush(pot) {
    const key = pot.tool;
    patch({ [key]: offset(p.physics.pose(pot), 0, 0.31, 0) });
    take(key);
  }
  function restorePaintTools() {
    const changes = {};
    for (const obj of props) {
      if (obj.type === 'paint' && obj.kitId === paintKit.id) {
        p.physics.reset(obj.key, obj.home);
        changes[obj.key] = null;
      }
      if (obj.type === 'brushes') {
        changes[obj.brushKey] = null;
        const pos = at(obj.key === 'brushes:0' ? island.paint - 0.7 : island.bench + 1.42, 0.835, 0.122);
        p.physics.reset(obj.key, pos);
        changes[obj.key] = null;
      }
    }
    setLoads({});
    patch(changes);
    say('Brushes and open paint kit returned');
  }
  function release(obj, throwing = false, both = false) {
    if (!obj) return;
    const held = both ? [carried, other].filter(Boolean) : [obj];
    for (const [i, o] of held.entries()) {
      const { goal, direction } = p.sample(o);
      const shift = held.length > 1 ? (i ? 1 : -1) * (held[0].size[0] + held[1].size[0] + 0.09) / 4 : 0;
      p.physics.release(o.key, goal && offset(goal, shift, 0, 0), throwing ? direction : null);
      if (throwing && o.inside) {
        const loose = unpackRemaining(o.item, p.physics.pose(o), layout);
        p.physics.spill(o.key, loose);
        patch(loose);
      }
    }
    setHands([null, both ? null : other?.key]);
  }
  function unbox(obj) {
    if (obj.rack || obj.open) return carried ? release(obj) : pickup(obj);
    const pos = p.physics.pose(obj);
    if (obj === carried) release(obj);
    const key = keyFor(obj.item, 'lid');
    patch({ [obj.key]: pos, [key]: offset(pos, 0, 0.125, 0) });
    take(key, obj.item);
    play('liftLid');
    p.tour?.react('open', obj, pos);
  }
  function cut(hit) {
    const { object, slot } = hit;
    const { item: entry } = object;
    const { kit } = entry;
    if (carried?.type !== 'cutter' || !slot || kit.cut?.includes(slot.id) || kit.fitted.includes(slot.id)) return;
    const key = keyFor(entry, 'part', slot.id);
    patch({ [key]: offset(p.physics.pose(object), slot.x, 0.045, slot.z) });
    onSaveBuild(entry.id, entry.model, { ...kit, cut: [...(kit.cut ?? []), slot.id] });
    play('snip');
    p.tour?.react('cut', object, p.physics.pose(object));
    say(slot.code + ' free · ' + entry.model.parts[slot.id].name);
  }
  function fit() {
    // Recheck the live poses for keyboard, touch and HUD actions alike.
    const match = p.peek()?.fit;
    if (!match?.ready || match.site.held !== carried) return say('Bring the part close to a matching joint');
    const { target, from, to } = match.site;
    const build = joinSections(carried, target);
    if (!build) return;
    const entry = carried.item;
    const { model } = entry;
    const { codes } = sprues(model);
    const pos = joinedPose(match.site, build.ids, p.physics.pose(target));
    p.physics.reset(build.key, pos);
    patch({ [carried.key]: null, [target.key]: null, [build.key]: pos });
    onSelect(entry.id);
    onSaveBuild(entry.id, model, build.kit);
    setHands([null, other?.key]);
    play('snap');
    const complete = readProgress(model, build.kit).completed;
    p.tour?.react(complete ? 'complete' : 'fit', target, pos);
    say(complete ? 'Model complete' : codes[from] + ' joined to ' + codes[to]);
  }
  function capturePhoto() {
    const canvas = p.capture('tripod');
    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  }
  function closePhoto() {
    setPhotoOpen(false);
    if (resumeLook.current && !document.pointerLockElement) p.toggleLock();
  }
  function answer(index) {
    const next = dialogue.choose(index);
    if (!next) {
      p.tour?.endTalk();
      if (resumeLook.current && !document.pointerLockElement) p.toggleLock();
    }
    setDialogue(next);
  }
  function sit(hit) {
    if (standingPose || !hit?.stop) return;
    // A guest may have claimed the cushion since the prompt appeared.
    if (taken(hit.stop, p.tour?.residents)) return say('This seat is taken');
    setStandingPose(p.pose);
    p.pose = seatedView(hit.stop);
    p.held.clear();
    p.stick.set(0, 0);
    p.mouse.set(0, 0);
    setAim(null);
    p.invalidate?.();
  }
  function stand() {
    if (!standingPose) return;
    // Return to the walkable spot we came from, keeping the current view.
    p.pose = { ...standingPose, yaw: p.pose.yaw, pitch: p.pose.pitch };
    setStandingPose(null);
    p.mouse.set(0, 0);
    setAim(null);
    p.invalidate?.();
  }
  function use(hit) {
    const obj = hit?.object;
    if (hit?.kind === 'paintBox' && (!carried || carried.type === 'brush')) return changePaint();
    if (carried) {
      if (carried.type === 'paintPack' && atPaintBench(hit)) return openPaintBox(carried);
      if (carried.type === 'brush' && obj?.type === 'paint') {
        const point = new Vector3().copy(offset(p.physics.pose(obj), 0, 0.097, 0));
        p.dab = { key: carried.key, start: performance.now(), point };
        setLoads(previous => ({ ...previous, [carried.key]: obj.jar }));
        play('land');
        return;
      }
      if (carried.type === 'brush' && obj?.type === 'brushes' && !obj.tool) {
        patch({ [carried.key]: null });
        setLoads(previous => ({ ...previous, [carried.key]: null }));
        setHands([null, other?.key]);
        return;
      }
      if (carried.type === 'brush' && obj?.type === 'model') {
        if (!carried.load) return say('Dip the brush into a paint jar first');
        const contact = p.aimedPart(obj);
        if (!contact) return say('Aim directly at a fitted part');
        p.dab = { key: carried.key, start: performance.now(), point: contact.point };
        const { id, model, kit } = obj.item;
        onSaveBuild(id, model, paintPart(kit, model, contact.object.userData.partId, carried.load));
        p.tour?.react('painted', obj, p.physics.pose(obj));
        play('snap');
        return;
      }
      if (hit?.fit?.ready) return fit();
      if (carried.type === 'cutter' && obj?.type === 'part' && !other) {
        take(obj.key, obj.item, carried.key);
        return;
      }
      if (repack(carried, obj) || (carried.type === 'lid' && obj?.type === 'box' && obj.item === carried.item)) {
        patch({ [carried.key]: null }); setHands([null, other?.key]); play('land'); return;
      }
      if (carried.type === 'box' && !carried.open && hit?.kind === 'shelf') {
        patch({ [carried.key]: null });
        setRack(Math.floor(groups.shelf.indexOf(carried.item) / 8));
      } else {
        if (carried.type === 'model' && displayArea(carried.item) === 'display') {
          const { goal } = p.sample(carried);
          if (goal) p.tour?.react('display', carried, goal);
        }
        return release(carried);
      }
      play('land');
      setHands([null, other?.key]);
      return;
    }
    if (obj?.tool) return getBrush(obj);
    if (obj) return pickup(obj, hit.inside);
    switch (hit?.kind) {
      case 'sit': return sit(hit);
      case 'visitor':
      case 'sleeper':
      case 'clerk':
        if (!p.tour) return say('Hi! Welcome to ' + shopName + '.');
        resumeLook.current = !!document.pointerLockElement;
        setDialogue(p.tour.talk(hit.person, hit.kind === 'sleeper'));
        return;
      case 'machine': {
        const { key, pos } = dispense(hit.control, layout);
        patch({ [key]: pos });
        take(key);
        play('land');
        return;
      }
      case 'switch': return hit.control.area === 'shelf' ? setRack(hit.control.page) : setCabinet(hit.control.page);
      case 'photo':
        resumeLook.current = !!document.pointerLockElement;
        return setPhotoOpen(true);
      case 'laptop': return touch ? setLaptopOpen(true) : say('Aim at a button on the screen');
    }
  }
  function act(op, hit) {
    const obj = carried || hit?.object;
    if (/^shop:(clerk:|counter:|reading$)/.test(obj?.key)) input.current.tour?.wakeClerk();
    switch (op) {
      case 'stand': return stand();
      case 'throw': return release(carried, true);
      case 'laptop': return say('The laptop is between the cutting mat and the paint jars');
      case 'escape':
      case 'both': return release(carried || other, false, true);
      case 'swap':
        setHands([other?.key, carried?.key]);
        return;
      case 'rotate': case 'rotateBack': case 'tilt': case 'tiltBack': {
        if (!carried) return;
        const turn = p.turns.get(carried.key) ?? { yaw: 0, pitch: 0 };
        const axis = op.startsWith('tilt') ? 'pitch' : 'yaw';
        turn[axis] += (op.endsWith('Back') ? -1 : 1) * Math.PI / 8;
        p.turns.set(carried.key, turn);
        p.invalidate?.();
        return;
      }
      case 'cut': return cut(hit);
      case 'use':
        if (carried?.type === 'cutter' && hit?.slot) return touch ? cut(hit) : say('Hold and drag down over the part');
        return use(hit);
      case 'special':
        if (hit?.kind === 'sit') return sit(hit);
        if (obj?.type === 'model' && !carried) return open(obj.item, 'paint');
        if (!carried && obj?.tool) return pickup(obj);
        if (obj?.type === 'paintPack') return openPaintBox(obj);
        if (obj?.type === 'box') return unbox(obj);
        if (carried?.ids) return fit();
        if (obj?.type === 'manual') setPage(page?.key === obj.key ? null :
          { key: obj.key, index: Math.max(0, obj.item.model.partIds.findIndex(id => !obj.item.kit.fitted.includes(id))) });
        return;
      case 'prev': case 'next':
        if (page && page.key === obj?.key) {
          const n = obj.item.model.partIds.length;
          setPage({ ...page, index: (page.index + (op === 'prev' ? -1 : 1) + n) % n });
        }
    }
  }
  function carryBuild() {
    const key = keyFor(item, 'model');
    if (!layout[key]) patch({ [key]: boxHome });
    if (carried && carried.key !== key) release(carried);
    take(key, item, other?.key === key ? null : other?.key);
    onHome();
  }

  const control = (op, key, text) => <button type="button" onClick={() => {
    if (touch && (op === 'use' || op === 'special')) p.confirmTarget?.(op, aim);
    else act(op, aim);
  }}>
    {key && <kbd>{key}</kbd>}<span>{text}</span></button>;
  const displayed = !carried && focus?.type === 'model' && displayArea(focus.item) === 'display';
  const title = cutting ? aim.slot.code + ' · ' + aim.object.item.model.parts[aim.slot.id].name
    : label(!carried && aim?.inside ? aim.inside : focus);
  return <div className="studio" data-seated={!!seat} data-locked={locked} data-touch={touch}
    onPointerDownCapture={event => {
      setTouch(event.pointerType !== 'mouse' || mobileDisplay());
    }}>
    {!failed && <World {...{ item, objects, switches, aim, input, carried, other, seat, available, paintKit, touch }}
      bins={seat === 'build' ? { trays, active: tray } : null} progress={stroke} page={page}
      paused={paused} speaker={dialogue?.person} sensitivity={prefs.sensitivity} graphics={prefs} onAction={act} onTarget={setAim} onLock={setLocked}
      onRest={saveRest} onStroke={setStroke} onStep={() => play('step')} onLand={() => play('land')} onError={() => setFailed(true)} />}
    {!building && <main className="field-hud" aria-label="Kito workshop">
      <div hidden className="visitor-bubble" role="status" ref={node => { p.bubble = node; }} />
      {!failed && <Laptop {...{ input, touch, prefs, setPrefs, game, onImport, groups, onAdd, onUpdate, available }}
        expanded={laptopOpen} onExpand={setLaptopOpen}
        onEmptyTrash={clearBins} onTidy={tidy} kitRecovery={kitRecovery}
        current={item} onReturnPaintBoxes={returnPaintBoxes} onRestorePaint={restorePaintTools} onGather={gather} onRecover={() => {
          p.physics.reset('cutter', cutterHome);
          patch({ cutter: cutterHome }); say('Cutter returned');
        }} hold={entry => {
          setLaptopOpen(false);
          patch({ [keyFor(entry, 'box')]: boxHome });
          take(keyFor(entry, 'box'));
        }} />}
      {!busy && <div className="reticle" ref={node => { p.reticle = node; }}
        data-brush={carried?.type === 'brush'} data-active={!!(aim?.object || aim?.control || (!carried && action))} />}
      {!busy && <div className="fit-marker" hidden ref={node => { p.marker = node; }} />}
      {failed && <div className="field-error">The room needs WebGL. Choose a kit to build with the keyboard.
        <select aria-label="Kit" value={item.id} onChange={e => open(game.collection.find(entry => entry.id === e.target.value))}>
          {game.collection.map(entry => <option key={entry.id} value={entry.id}>{caption(entry)}</option>)}
        </select>
        <button onClick={() => open(item)}>Build {caption(item)}</button>
        <button onClick={() => setFiles(true)}>Saves and downloads</button>
      </div>}
      {files && <Panel title="Save files" close={() => setFiles(false)}><PlayAnywhere game={game} onImport={onImport} /></Panel>}
      {(notice || imported) && <div className="import-notice hud-text" role="status">{imported ? 'Collection imported' : notice}</div>}
      {!busy && <>
        <div className="field-top hud-text">
          {!locked && <FullscreenButton compact />}
          {other && <button onClick={() => act('swap', aim)}>Left · {label(other)}</button>}
          <button hidden ref={node => { p.zoomLabel = node; }} aria-label="Reset zoom" title="Reset zoom (0)"
            onClick={() => p.resetZoom?.()} />
          {!displayed && selected && (focus?.type === 'sprue' || cutting || focus?.type === 'part' || focus?.type === 'model') &&
            <span>{selected.kit.fitted.length}/{selected.model.partIds.length} fitted{sections > 1 && ' · ' + sections + ' sections'}</span>}
        </div>
        <div className="room-actions">
          {focus && <div key={focus.key} className="object-prompt" data-reading={reading} ref={node => { p.prompt = node; }}>
            {reading ? <div>
              {control('prev', 'Z', 'Previous')}{control('next', 'C', 'Next')}
              {control('special', 'X', 'Close')}{control('use', 'E', carried ? 'Place' : 'Pick up')}
            </div> : <>
            {!displayed && <strong>{title}</strong>}
            {pack && <small>{FINISHES[pack.jars[0].finish].label} · {Math.round(pack.jars[0].opacity * 100)}% opacity
              {' · '}{price ? game.paints.credits + ' left' : pack === paintKit ? 'At bench' : 'Owned'}</small>}
            {carried?.type === 'brush' && !carried.load && aim?.object?.type !== 'paint' && <small>Dip into a jar, then aim at a fitted part</small>}
            {!carried && focus.type === 'paint' && <small>Take a brush from the pot to paint</small>}
            {hint && <small>{hint}</small>}
            {!cutting && focus.type === 'sprue' && !carried && <small>Use the orange cutter to free parts</small>}
            {!cutting && carried?.type === 'cutter' && !aim?.object && <small>Aim at a sprue part</small>}
            <div>{cutting && touch ? control('use', '', 'Cut ' + aim.slot.code)
              : cutting ? <span className="cut-meter" style={{ '--cut': stroke * 100 + '%' }}>{action}</span>
              : connection?.ready ? control('special', 'X / E', 'Fit to ' + sprues(selected.model).codes[connection.site.to])
              : <>{control('use', 'E', action)}{extra && control('special', 'X', extra)}</>}</div>
            </>}
          </div>}
          <div className="field-bottom hud-text">
            {standingPose && control('stand', 'Space', 'Stand up')}
            {carried && <>{control('throw', 'T', 'Throw')}{control('rotate', 'R', 'Turn')}{control('tilt', 'V', 'Tilt')}</>}
            {(carried || other) && control('swap', 'Q', 'Swap hands')}
            {other && carried && control('both', 'G', 'Drop both')}
            {!focus && action && control('use', 'E', action)}
          </div>
        </div>
        <Stick input={input} />
      </>}
    </main>}
    {!building && photoOpen && <PhotoDialog capture={capturePhoto} filename="Kito-workshop.png" close={closePhoto} />}
    {!building && dialogue && <Dialogue page={dialogue} onChoose={answer} />}
    {building && !admitted && !available(item) && <Panel title={caption(item)} close={onHome}>
      <p>Connect to open this kit. Download it from the laptop to play offline.</p></Panel>}
    {building && (admitted || available(item)) && <Suspense fallback={null}>
      <Workbench key={item.id} {...{ item, onSaveBuild, onSaveColor, paintKit }} onPaints={game.paints.owned.length > 1 ? changePaint : null}
        onStation={setMode} onTray={setTray} room={input} graphics={prefs} onCarry={carryBuild} requireCut={!failed}
        entryMode={entryMode ?? 'build'} muted={prefs.muted} savedColors={game.savedColors} onBack={onHome} />
    </Suspense>}
  </div>;
}
