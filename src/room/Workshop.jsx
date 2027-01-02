import React, { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';
import PlayAnywhere from '../offline/PlayAnywhere.jsx';
import { displayArea, shelves } from '../collection.js';
import { useOffline } from '../offline/OfflineProvider.jsx';
import { mates, readProgress, sectionsOf } from '../workbench/kit.js';
import { boxHome, brushKeys, cutterHome, emptyTrash, joinSections, keyFor, layoutKey, objectsInRoom, offset, readLayout,
  recoverKit, relocateContents, sprues, unpackRemaining } from './sandbox.js';
import { cardboardBoxes, scatterBoxes } from './cardboard.js';
import { tidyRoom } from './tidy.js';
import { joinedPose } from './fitting.js';
import LaptopScreen from './LaptopScreen.jsx';
import { createBoxAudio } from './boxAudio.js';
import payoutSound from '../assets/sounds/payout.mp3';
import World from './World.jsx';
import PhotoDialog from './PhotoDialog.jsx';
import Dialogue from './visitors/Dialogue.jsx';
import { buildGoal, makeRequest, requestPage } from './visitors/requests.js';
import { Panel } from '../ui/Panel.jsx';
import { seatedView, taken } from './playerSeats.js';
import { createInput } from './Player.jsx';
import { bottles } from './furniture.js';
import { FINISHES, paintPart } from '../workbench/finishes.js';
import { paintKits } from '../paintKits.js';
import { usePreferences } from './GraphicsSettings.jsx';
import OrderBook from './OrderBook.jsx';
import Intro from './Intro.jsx';
import { agreedPay, buyKit, buyPaint, finishJob, installPiece, jobPay, movePiece, jobs, orderPiece, packPiece, product, publishPhoto,
  readyToDeliver, sell, sellPacked, shopSale, startJob } from '../economy.js';
import { counterStock, deliverySpot, freightKey, jobAction, jobGuide, jobStock, jobVerbs, packageKey, restockItem, stockKey } from './shop/jobs.js';
import { clearPose, fitsDesktop, itemSlots, starterTool, pieceId, positionAt, printSlots, photo, roomObstacles, shelfSwitches, spawn, viewpoints, wakeSpot } from './navigation.js';
import { models } from '../../models/index.js';
import { canDrink, dispense, machineAction, snackKey, stock } from './shop/stock.js';
import { milkshakeMachine, shopName } from './shop/layout.js';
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
    case 'paint': return obj.jar.name + ' paint jar';
    case 'brush': return obj.load ? obj.load.name + ' brush' : 'Clean brush';
    case 'brushes': return 'Brush pot';
    case 'manual': return 'Manual';
    case 'lid': return 'Box lid';
    case 'sprue': return 'Sprue ' + obj.tray.letter + '  ' + obj.tray.name;
    case 'part': return obj.slot.code + '  ' + obj.item.model.parts[obj.slot.id].name;
    case 'box': return obj.open ? 'Box' : caption(obj.item);
    case 'model': return obj.ids.length === obj.item.model.partIds.length ? caption(obj.item)
      : sprues(obj.item.model).codes[obj.ids[0]] + '  ' + obj.ids.length + ' parts';
  }
}

function repack(held, obj) {
  return obj?.open && held.item === obj.item && (held.type === 'manual' || held.type === 'sprue');
}

function atPaintBench(aim) {
  return aim?.kind === 'paintBox' || aim?.kind === 'paint';
}

function prompt(aim, held, other, cups) {
  const obj = aim?.object;
  if (held) {
    if (held.type === 'cutter' && aim?.slot) return 'Drag down to cut ' + aim.slot.code;
    if (held.type === 'cutter' && obj?.type === 'part' && !other) return 'Take ' + obj.slot.code;
    if (held.type === 'brush') {
      if (obj?.type === 'paint') return 'Dip in ' + obj.jar.name;
      if (aim?.kind === 'paintBox') return aim.control.action;
      if (obj?.type === 'model') return held.load ? 'Paint part' : 'Dip in a jar first';
      if (obj?.type === 'brushes') return 'Return brush';
    }
    if (repack(held, obj)) return 'Put back in box';
    if (held.type === 'lid' && obj?.type === 'box' && obj.item === held.item) return 'Close box';
    if (held.type === 'box' && !held.open && aim?.kind === 'shelf') return 'Return box';
    if (held.type === 'model' && displayArea(held.item) === 'display') return 'Place model';
    return 'Place';
  }
  if (obj?.tools?.length) return 'Take brush';
  if (obj) return aim.inside ? 'Take out' : 'Pick up';
  if (aim?.kind === 'machine') return machineAction(aim.control, cups);
  if (aim?.control?.action) return aim.control.action;
  if (aim?.kind === 'switch') return aim.control.label;
  if (aim?.kind === 'photo') return 'Take photo';
  return '';
}

function special(obj, held, reading, canPaintCloseUp) {
  if (!obj) return '';
  if (canDrink(held)) return 'Drink';
  switch (obj.type) {
    case 'brushes': return !held && obj.tools.length ? 'Lift pot' : '';
    case 'model': return canPaintCloseUp ? 'Paint close up' : '';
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
  return matches.length ? 'Fits ' + matches.slice(0, 4).map(id => codes[id]).join(', ') + (matches.length > 4 ? ' …' : '') : '';
}

export default function Workshop({ item, game, commit: saveCareer, initialLayout, onMenu, loading, onReady, building, entryMode, collectionRoute, focusId, route,
  onBuild, onHome, onImport, imported, onAdd, onUpdate, onSaveColor, onOpenPaint, onSaveBuild, onSelect }) {
  const { online, saved } = useOffline();
  const available = entry => online || saved.has(entry.model.geometry);
  const [failed, setFailed] = useState(false);
  const [aim, setAim] = useState(null);
  const [touch, setTouch] = useState(mobileDisplay);
  const [locked, setLocked] = useState(false);
  const { career } = game;
  const placed = career.room;
  const racks = useMemo(() => itemSlots.shelf.filter(key => placed[key]), [placed]);
  const cases = useMemo(() => itemSlots.display.filter(key => placed[key]), [placed]);
  const rackSize = Math.max(1, racks.length) * 8;
  const displaySize = Math.max(1, cases.length) * 6;
  const matHome = positionAt('mat', placed.mat, boxHome);
  const [intro, setIntro] = useState(() => career.intro && !building && !collectionRoute ? 'reading' : null);
  const [moving, setMoving] = useState(null);
  const [selecting, setSelecting] = useState(false);
  const [book, setBook] = useState(null);
  const [layout, setLayout] = useState(() => initialLayout ??
    scatterBoxes(readLayout(item, placed), Math.random, !career.intro && career.owned.length > 2));
  const [standingPose, setStandingPose] = useState(null);
  const [hands, setHands] = useState([null, null]);
  const [cups, setCups] = useState([]);
  const [loads, setLoads] = useState({});
  const paintKit = paintKits.find(k => k.id === game.paints.active);
  const [prefs, setPrefs] = usePreferences();
  const [mode, setMode] = useState('build');
  const [tray, setTray] = useState('A');
  const [rack, setRack] = useState(0);
  const [cabinet, setCabinet] = useState(0);
  const [notice, setNotice] = useState('');
  const [reward, setReward] = useState(null);
  const payout = useRef(null);
  const [stroke, setStroke] = useState(0);
  const [page, setPage] = useState(null);
  const [files, setFiles] = useState(false);
  const [dialogue, setDialogue] = useState(null);
  const [invitation, setInvitation] = useState(null);
  const resumeLook = useRef(false);
  const [admitted, setAdmitted] = useState(false);
  const timer = useRef();
  const input = useRef(null);
  const sound = useRef(null);
  if (!input.current) input.current = createInput(clearPose(intro ? wakeSpot : spawn, roomObstacles(placed)));
  const p = input.current;
  const groups = useMemo(() => shelves(game.collection, game.order), [game.collection, game.order]);
  const boxes = useMemo(() => groups.shelf.slice(rack * rackSize, (rack + 1) * rackSize), [groups, rack, rackSize]);
  const display = useMemo(() => groups.display.slice(cabinet * displaySize, (cabinet + 1) * displaySize), [groups, cabinet, displaySize]);
  const props = useMemo(() => objectsInRoom(game.collection, racks.length ? boxes : [],
    cases.length ? display : [], layout, item, bottles, paintKit, loads, !!cases.length, placed, career.spares)
    .concat(jobStock(stock(models, layout), career, layout), cardboardBoxes(layout)),
    [game.collection, boxes, display, layout, item, paintKit, loads, career, placed, racks, cases]);
  // Keep default positions available to the laptop's recovery controls only.
  const objects = useMemo(() => props.filter(obj => obj.parcel || obj.restock || obj.reserved || layout[obj.key] !== null), [props, layout]);
  const [carried, other] = hands.map(key => objects.find(o => o.key === key));
  const switches = useMemo(() => [
    ...racks.flatMap(key => shelfSwitches('shelf', rack, Math.ceil(groups.shelf.length / rackSize), placed[key], key)),
    ...cases.flatMap(key => shelfSwitches('display', cabinet, Math.ceil(groups.display.length / displaySize), placed[key], key)),
  ], [rack, cabinet, groups, placed, racks, cases, rackSize, displaySize]);
  const seat = !building ? null : mode === 'stickers' ? 'paint' : mode;
  const arranging = !!moving || selecting;
  const furniture = aim?.furniture && product(pieceId(placed[aim.furniture]));
  const focus = arranging ? null : carried || aim?.object;
  const cutting = carried?.type === 'cutter' && aim?.slot;
  const reading = !!page && focus?.key === page.key;
  const pack = focus?.type === 'paintPack' && !focus.restock && !focus.pickup ? focus.kit : null;
  const price = pack && !game.paints.owned.includes(pack.id) ? pack.price : 0;
  const unpack = pack && !price && carried && atPaintBench(aim);
  const client = game.collection.find(e => e.id === career.contract?.id);
  const ready = readyToDeliver(client, career.contract);
  const guide = useMemo(() => {
    if (career.job) return jobGuide(career.job, models, objects, carried, other, cups);
    if (ready) return { client: career.contract.name };
    if (client?.kit.fitted.length || (!client && !career.delivery)) return;
    const box = client ? objects.find(o => o.item === client && o.type === 'box' && !o.open)
      : objects.find(o => o.key === packageKey);
    if (!box) return;
    if (box === carried || box === other) return { held: box, open: true };
    return { object: box, open: !box.rack };
  }, [career, objects, carried, other, cups, ready, client]);
  const goal = guide?.goal;
  const task = jobAction(career.job, carried, aim, p.pose);
  const action = task && carried ? jobVerbs[task] : !carried && aim?.kind === 'laptop' && !p.screen?.hidden
    ? aim.control?.getAttribute('aria-label') || aim.control?.textContent || ''
    : unpack ? 'Open at bench' : prompt(aim, carried, other, cups);
  // Swapping hands can leave a loose part or joined section in the left hand.
  const canPaintCloseUp = !carried && !(touch && other?.ids);
  const extra = task ? (carried ? '' : jobVerbs[task]) : focus?.key === packageKey ? 'Unpack furniture'
    : carried && aim?.kind === 'sit' ? aim.control.action
    : pack ? (price || unpack || (!carried && pack === paintKit) ? '' : 'Open at bench')
    : special(focus, carried, reading, canPaintCloseUp);
  const [photoOpen, setPhotoOpen] = useState(false);
  const paused = loading || intro === 'reading' || failed || files || !!photoOpen || !!book;
  const busy = !!intro || paused || !!dialogue;
  const free = !busy && !building && !arranging && !carried && !other && !reading;
  const selected = carried?.item ?? aim?.object?.item ?? item;
  const sections = selected ? sectionsOf(selected.kit).length : 0;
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
  // Announce only money earned by a successful local action. Reloads, save
  // imports and balance changes from another tab never replay the cue.
  function commit(next) {
    if (!saveCareer(next)) return false;
    const amount = next.cash - career.cash;
    if (amount > 0) {
      setReward(previous => ({ amount, key: (previous?.key ?? 0) + 1 }));
      if (!prefs.muted && payout.current) {
        payout.current.currentTime = 0;
        payout.current.play().catch(() => {});
      }
    }
    return true;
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
      const boxIndex = groups.shelf.indexOf(entry);
      if (boxIndex >= 0) setRack(Math.floor(boxIndex / rackSize));
      if (displayIndex >= 0) setCabinet(Math.floor(displayIndex / displaySize));
      const slot = station === 'bench' ? 'mat' : station === 'display'
        ? cases[Math.floor(displayIndex % displaySize / 6)] ?? 'display'
        : racks[Math.floor(boxIndex % rackSize / 8)] ?? 'shelf';
      p.pose = { ...clearPose(positionAt(slot, placed[slot], viewpoints[station]), roomObstacles(placed)) };
      p.invalidate?.();
      onHome();
    }
    setAdmitted(building && available(item));
    setMode(entryMode ?? 'build');
  }, [route, building, entryMode, collectionRoute, focusId]);
  useEffect(() => {
    if (building && available(item)) setAdmitted(true);
  }, [building, online, saved, item?.model.geometry]);
  useEffect(() => {
    setRack(n => Math.min(n, Math.max(0, Math.ceil(groups.shelf.length / rackSize) - 1)));
    setCabinet(n => Math.min(n, Math.max(0, Math.ceil(groups.display.length / displaySize) - 1)));
  }, [groups, rackSize, displaySize]);
  function open(entry, tool = 'build') {
    if (!available(entry)) return say('Download this kit from the laptop first');
    if (tool !== 'build' && !entry.kit.fitted.length) return say('Fit a part first');
    onBuild(entry, tool);
  }
  function changePaint() {
    const { active, owned } = game.paints;
    if (owned.length < 2) return say('Buy paint sets from the cashier');
    const id = owned[(owned.indexOf(active) + 1) % owned.length];
    onOpenPaint(id);
    if (!building) say(paintKits.find(kit => kit.id === id).name + ' opened at the paint bench');
    play('liftLid');
  }
  function openPaintBox(obj) {
    const { kit, key, home } = obj;
    if (!game.paints.owned.includes(kit.id)) return say('Buy ' + kit.name + ' from the cashier first');
    if (!onOpenPaint(kit.id)) return;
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
      if (obj.type !== 'paintPack' || hands.includes(obj.key) || obj.restock || p.physics.borrowed(obj.key)) continue;
      p.physics.reset(obj.key, obj.home);
      changes[obj.key] = null;
    }
    patch(changes);
    say('Paint boxes returned to the paint aisle');
  }
  function clearBins() {
    const { workshop, store } = p.physics.trashContents();
    const contents = workshop.concat(store).filter(o => !o.parcel && !reserved(o.key));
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
    setCups([]);
    const contents = clearBins();
    const people = [p.pose, ...(p.tour?.residents ?? [])];
    patch(tidyRoom(props.filter(o => !o.parcel && !reserved(o.key)), p.physics, hands, contents, people, !!racks.length));
    setAim(null);
    p.invalidate?.();
  }
  function kitRecovery(entry) {
    const changes = recoverKit(layout, entry, placed);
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
    p.checkout = object => {
      if (!commit(shopSale(career, object.key))) return false;
      patch({ [object.key]: null });
      return true;
    };
    p.tossSnack = (product, pos, velocity) => {
      const key = snackKey(product, layout, true);
      p.physics.launch(key, velocity);
      patch({ [key]: pos });
    };
  }, [layout, p, career, commit]);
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
      const pos = offset(matHome, -0.72 + count % 10 * 0.16, 0.205 + Math.floor(count / 50) * 0.07,
        0.43 - Math.floor(count / 10) % 5 * 0.19);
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
    if (canDrink(obj)) p.reach = 0.74;
  }
  function getBrush(pot) {
    const [key] = pot.tools;
    patch({ [key]: offset(p.physics.pose(pot), 0, 0.31, 0) });
    take(key);
  }
  function restorePaintTools() {
    const changes = {};
    for (const obj of props) {
      if (obj.type === 'brushes' || (obj.type === 'paint' && obj.kitId === paintKit.id)) {
        p.physics.reset(obj.key, obj.home);
        changes[obj.key] = null;
      }
    }
    for (const key of brushKeys) changes[key] = null;
    setHands(previous => previous.map(key => key in changes ? null : key));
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
    patch({ [key]: offset(p.physics.pose(object), slot.x, object.tray.height + 0.007, slot.z) });
    onSaveBuild(entry.id, entry.model, { ...kit, cut: [...(kit.cut ?? []), slot.id] });
    play('snip');
    p.tour?.react('cut', object, p.physics.pose(object));
    say('Cut out ' + slot.code + ' ' + entry.model.parts[slot.id].name);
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
  function mainMenu() {
    if (document.pointerLockElement) document.exitPointerLock();
    const changes = p.physics?.changes() ?? {};
    saveRest(changes, true);
    onMenu({ ...layout, ...changes });
  }

  function reserved(key) {
    return (career.job?.kind === 'restock' && key === restockItem(career.job)) ||
      career.job?.item === key ||
      (career.job?.kind === 'freight' && key === stockKey);
  }

  function resetGoods(keys) {
    const changes = {};
    for (const key of keys) {
      changes[key] = null;
      const obj = props.find(o => o.key === key);
      if (obj?.home) p.physics?.reset(key, obj.home, obj.type === 'mini');
    }
    patch(changes);
    setAim(null);
    setHands(([right, left]) => [right, left].map(k => keys.includes(k) ? null : k));
  }

  function completeTask(hit) {
    const action = jobAction(career.job, carried, hit, p.pose);
    const next = finishJob(career, action, carried?.key);
    if (!commit(next)) return;
    if (action === 'unpack') {
      const pos = p.physics.pose(carried ?? hit.object);
      resetGoods([freightKey, stockKey]);
      patch({ [stockKey]: pos });
      take(stockKey);
      play('liftLid');
    } else {
      if (action === 'coffee') {
        const person = hit.person;
        if (!person.build && !person.snack && !person.parcel && !person.camping && !person.sit && !person.handleAt) {
          person.snack = { product: 1, lift: 0, toss: 0 };
          person.nextBreak = 0;
          person.wait = 0;
          person.path = [];
          person.stop = null;
        }
      }
      resetGoods([carried.key]);
      say(jobs[action].name + ' complete');
    }
  }

  function changeJob(offer) {
    const next = offer ? startJob(career, offer.kind, models, offer) : { ...career, job: null };
    if (!commit(next)) return say('That request is no longer available');
    const job = next.job ?? career.job;
    const keys = job.kind === 'freight' ? [freightKey, stockKey] : job.kind === 'restock'
      ? [restockItem(job), ...counterStock] : [];
    resetGoods(keys);
    setBook(null);
    if (!offer) say('Job cancelled');
    else setNotice('');
  }

  function deliverKit(entry) {
    const box = keyFor(entry, 'box');
    const model = keyFor(entry, 'model');
    const key = entry.kit.fitted.length ? model : box;
    const pos = { ...matHome };
    // Start above the live stack, including kits that haven't settled yet.
    for (const obj of objects) {
      if (obj.key === key || hands.includes(obj.key)) continue;
      const here = p.physics?.pose(obj) ?? obj.pos;
      if (Math.abs(here.x - pos.x) < 0.36 + obj.size[0] / 2 && Math.abs(here.z - pos.z) < 0.33 + obj.size[2] / 2)
        pos.y = Math.max(pos.y, here.y + obj.size[1]);
    }
    pos.y += 0.04;
    const changes = { ...recoverKit(layout, entry, placed), [key]: pos };
    if (key === model && !layout[box] && !racks.length) changes[box] = offset(matHome, -0.55, 0, 0);
    patch(changes);
    p.physics?.reset(key, pos);
    onSelect(entry.id);
    setBook(null);
    setHands(previous => previous.map(k => k === key ? null : k));
    setAim(null);
    play('land');
    say(caption(entry) + ' is on the cutting mat');
  }

  function arrange(slot, install = false) {
    if (standingPose) stand();
    setBook(null);
    setAim(null);
    if (install || !slot) p.mouse.set(0, 0);
    setSelecting(!slot);
    if (slot) {
      const id = install ? career.delivery : pieceId(placed[slot]);
      const local = { x: 0, z: 0, turn: 0 };
      const contents = install ? {} : relocateContents(slot, placed[slot], local, objects, hands, p.physics);
      setMoving({ slot, id, install, turn: placed[slot]?.turn ?? 0, contents });
      play('liftLid');
    }
  }

  function cancelMove() {
    p.pose = { ...clearPose(p.pose, roomObstacles(placed)) };
    setMoving(null);
    setSelecting(false);
    setAim(null);
  }

  function changeRoom(next, slot) {
    if (!commit(next)) return false;
    p.pose = { ...clearPose(standingPose ?? p.pose, roomObstacles(next.room)) };
    setStandingPose(null);
    setAim(null);
    const changes = p.physics?.changes() ?? {};
    if (placed[slot] && next.room[slot]) {
      Object.assign(changes, relocateContents(slot, placed[slot], next.room[slot], objects, hands, p.physics));
    }
    patch(changes);
    setMoving(null);
    setSelecting(false);
    setBook(null);
    play('snap');
    return true;
  }

  function finishBuild(entry, cancel = false) {
    const next = cancel ? { ...career, contract: null, sold: [...career.sold, entry.id] } : sell(career, entry);
    if (!commit(next)) return;
    const belongs = key => key?.startsWith(entry.id + ':');
    setHands(previous => previous.map(key => belongs(key) ? null : key));
    patch(Object.fromEntries(Object.keys(layout).filter(belongs).map(key => [key, null])));
    setAim(null);
    setBook(null);
    say(cancel ? 'Kit returned' : career.contract?.id === entry.id ? career.contract.name + ' paid you' : 'Model sold');
    if (cancel) play('snap');
  }

  const photoEntry = photoOpen && objects.find(o => {
    if (o.type !== 'model' || hands.includes(o.key) || career.photos.includes(o.item.id) ||
        !readProgress(o.item.model, o.item.kit).completed) return false;
    const pos = positionAt(photoOpen, placed[photoOpen], p.physics.pose(o), true);
    return Math.abs(pos.x - photo.x) < 0.53 && Math.abs(pos.z - photo.z) < 0.45 && pos.y > 0.78 && pos.y < 1.12;
  })?.item;
  function publish() {
    const next = publishPhoto(career, photoEntry);
    if (commit(next)) say('Published in Scale Monthly');
  }

  const actions = {
    paint(kit) {
      if (!commit(buyPaint(career, kit.id))) return;
      setBook(null);
      say(kit.name + ' opened at the paint bench');
      play('liftLid');
    },
    buy(model) {
      if (!commit(buyKit(career, model))) return;
      const entry = career.kits.includes(model.slug) ? onAdd(model) : game.archive.find(e => e.id === model.slug);
      deliverKit(entry);
    },
    order(f, buyNew) {
      if (!commit(orderPiece(career, f.id, buyNew))) return;
      resetGoods([packageKey]);
      setBook(null);
      if (career.job) say(f.name + ' delivered by the cutting mat');
      play('land');
    },
    recall() {
      resetGoods([packageKey]);
      p.physics?.reset(packageKey, deliverySpot(placed));
      setBook(null);
    },
    store() {
      if (commit({ ...career, delivery: null })) resetGoods([packageKey]);
    },
    pack(slot) {
      if (changeRoom(packPiece(career, slot), slot)) say('Packed up. Ask the cashier for free redelivery.');
    },
    sellPacked(id) { commit(sellPacked(career, id)); },
    job: changeJob,
    goal,
    collect: deliverKit,
    sell: finishBuild,
    cancel() {
      const entry = game.collection.find(e => e.id === career.contract.id);
      if (entry) finishBuild(entry, true);
    },
  };

  function capturePhoto() {
    const canvas = p.capture('tripod', photoOpen);
    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  }
  function closePhoto() {
    setPhotoOpen(false);
    if (resumeLook.current && !document.pointerLockElement) p.toggleLock();
  }
  function request(person) {
    const offer = makeRequest({ person, career, models, available, goods: objects, borrowed: p.physics.borrowed,
      delivery: ready && person.name === career.contract.name ? client : null });
    return offer && requestPage(person, offer);
  }
  function talk(person, wake = false) {
    if (!p.tour) return say('Hi! Welcome to ' + shopName + '.');
    const chat = p.tour.talk(person, wake);
    if (!chat) return;
    resumeLook.current = !!document.pointerLockElement;
    const who = chat.person;
    if (who.calling || (ready && who.name === career.contract.name)) {
      const page = request(who);
      if (page) return setDialogue(page);
    }
    if (who.clerk) {
      const options = { kits: 'What can I buy?' };
      if (!career.job && !career.contract) options.ask = 'Any work today?';
      chat.pages = Object.keys(options);
      chat.choices = [...Object.values(options), ...chat.choices];
    }
    setDialogue(chat);
  }
  function accept({ offer, person }) {
    if (offer.kind === 'deliver') {
      if (ready && client.id === offer.id) finishBuild(client);
      return;
    }
    if (career.job || career.contract) return say('Finish the current job first');
    if (offer.kind === 'build') {
      const { model, color, pay } = offer;
      if (!available({ model })) return say('This kit is unavailable offline');
      const entry = onAdd(model, copy => commit({ ...career, contract: { id: copy.id, color, pay, name: person.name } }));
      if (entry) deliverKit(entry);
      return;
    }
    if (offer.item && (p.physics.borrowed(offer.item) || !objects.some(o => o.key === offer.item)))
      return say('Another customer took that one');
    changeJob(offer);
  }
  function answer(index) {
    const action = dialogue.pages?.[index];
    if (action === 'kits') {
      p.tour?.endTalk();
      setDialogue(null);
      setBook('kits');
      return;
    }
    if (dialogue.offer && index === 0) accept(dialogue);
    const next = action === 'ask' ? request(dialogue.person)
      : dialogue.offer ? null : dialogue.choose(index - (dialogue.pages?.length ?? 0));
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
      if (pack && !price && atPaintBench(hit)) return openPaintBox(carried);
      if (carried.type === 'brush' && obj?.type === 'paint') {
        const point = new Vector3().copy(offset(p.physics.pose(obj), 0, 0.097, 0));
        p.dab = { key: carried.key, start: performance.now(), point };
        setLoads(previous => ({ ...previous, [carried.key]: obj.jar }));
        play('land');
        return;
      }
      if (carried.type === 'brush' && obj?.type === 'brushes') {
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
        setRack(Math.floor(groups.shelf.indexOf(carried.item) / rackSize));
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
    if (obj?.tools?.length) return getBrush(obj);
    if (obj) return pickup(obj, hit.inside);
    switch (hit?.kind) {
      case 'sit': return sit(hit);
      case 'visitor':
      case 'sleeper':
      case 'clerk': return talk(hit.person, hit.kind === 'sleeper');
      case 'machine': {
        const { prepare, product } = hit.control;
        if (prepare && !cups.includes(product)) {
          setCups([...cups, product]);
          play('land');
          return;
        }
        if (prepare) setCups(cups.filter(id => id !== product));
        const { key, pos } = dispense(hit.control, layout);
        patch({ [key]: pos });
        take(key);
        if (hit.control === milkshakeMachine) {
          p.reach = 0.74;
          play('blend');
        } else play('land');
        return;
      }
      case 'switch': return hit.control.area === 'shelf' ? setRack(hit.control.page) : setCabinet(hit.control.page);
      case 'photo':
        resumeLook.current = !!document.pointerLockElement;
        return setPhotoOpen(hit.station ?? 'photo');
    }
  }
  function act(op, hit) {
    if (op === 'listen') {
      if (free && p.tour?.invitation) talk(p.tour.invitation.person);
      return;
    }
    if (moving) {
      if (op === 'escape' || op === 'arrange') return cancelMove();
      if (op === 'rotate' || op === 'rotateBack' || op === 'special') {
        if (printSlots.includes(moving.slot)) return;
        const step = op === 'rotateBack' ? 1 : 3;
        setMoving(prev => ({ ...prev, turn: (prev.turn + step) % 4 }));
        p.invalidate?.();
      } else if (op === 'both' && !moving.install) actions.pack(moving.slot);
      else if (op === 'use') {
        const goal = hit?.kind === 'placement' ? hit : p.peek();
        if (goal?.kind !== 'placement' || goal.issue) return;
        const { slot, install, id } = moving;
        const next = install ? installPiece(career, slot, goal.position) : movePiece(career, slot, goal.position);
        if (!changeRoom(next, slot)) return;
        if (install) resetGoods([packageKey]);
        say(product(id).name + (install ? ' installed' : ' moved'));
      }
      return;
    }
    if (selecting) {
      if (op === 'escape' || op === 'arrange') cancelMove();
      else if (hit?.furniture && (op === 'use' || op === 'special')) arrange(hit.furniture);
      return;
    }
    if (op === 'arrange' && Object.keys(placed).length) return arrange(hit?.furniture);
    if (hit?.furniture && (op === 'special' || (op === 'use' && hit.kind === 'furniture'))) return arrange(hit.furniture);
    const obj = carried || hit?.object;
    if (/^shop:(clerk:|counter:|reading$)/.test(obj?.key)) input.current.tour?.wakeClerk();
    switch (op) {
      case 'stand': return stand();
      case 'throw': return release(carried, true);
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
        if (carried && jobAction(career.job, carried, hit, p.pose)) return completeTask(hit);
        if (carried?.type === 'cutter' && hit?.slot) return touch ? cut(hit) : say('Hold and drag down over the part');
        return use(hit);
      case 'special':
        if (jobAction(career.job, carried, hit, p.pose)) return completeTask(hit);
        if (obj?.key === packageKey) {
          const { slots } = product(career.delivery);
          const slot = slots.find(key => !placed[key]) ?? slots.find(key => pieceId(placed[key]) !== career.delivery);
          if (slot) return arrange(slot, true);
          return say('Pack a piece to make room');
        }
        if (hit?.kind === 'sit') return sit(hit);
        if (canDrink(carried)) {
          const key = snackKey(carried.product, layout, true);
          patch({ [carried.key]: null, [key]: p.physics.pose(carried) });
          setHands([key, other?.key]);
          play('sip');
          return;
        }
        if (obj?.type === 'model' && canPaintCloseUp) return open(obj.item, 'paint');
        if (!carried && obj?.tools?.length) return pickup(obj);
        if (pack) return openPaintBox(obj);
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
    if (!layout[key]) patch({ [key]: matHome });
    if (carried && carried.key !== key) release(carried);
    take(key, item, other?.key === key ? null : other?.key);
    onHome();
  }

  const missionAction = other && guide?.held === other ? 'swap'
    : task ? (carried ? 'use' : 'special')
    : !carried && guide?.machine && aim?.control === guide.machine ? 'use'
    : guide?.open && focus === (guide.object ?? guide.held) ? 'special'
    : focus && focus === guide?.object ? 'use' : null;
  const control = (op, key, text) => <button type="button" disabled={!!moving && op === 'use' && !!aim?.issue}
    data-mission={op === missionAction || undefined} onClick={() => {
    if (moving) act(op, p.peek?.());
    else if (touch && (op === 'use' || op === 'special')) p.confirmTarget?.(op, aim);
    else act(op, aim);
  }}>
    {key && <kbd>{key}</kbd>}<span>{text}</span></button>;
  const displayed = !carried && focus?.type === 'model' && displayArea(focus.item) === 'display';
  const earnings = reward && <span className="cash-reward" key={reward.key} role="status"
    onAnimationEnd={() => setReward(null)}>+${reward.amount}</span>;
  const title = cutting ? aim.slot.code + '  ' + aim.object.item.model.parts[aim.slot.id].name
    : label(!carried && aim?.inside ? aim.inside : focus);
  return <div className="studio" data-seated={!!seat} data-locked={locked} data-touch={touch}
    onPointerDownCapture={event => {
      setTouch(event.pointerType !== 'mouse' || mobileDisplay());
    }}>
    <audio hidden ref={payout} src={payoutSound} muted={prefs.muted} preload="auto" />
    {!book && earnings}
    {!failed && <World cups={cups} job={career.job} placed={placed} onReady={onReady} {...{ guide, moving, selecting, item, objects, switches, aim, input, carried, other, seat, available, paintKit, touch }}
      requests={{ career, ready, free, onInvite: setInvitation }}
      bins={seat === 'build' ? { trays: sprues(item.model).trays, active: tray } : null} progress={stroke} page={page}
      paused={paused} speaker={dialogue?.person} sensitivity={prefs.sensitivity} graphics={prefs} onAction={act} onTarget={setAim} onLock={setLocked}
      onRest={saveRest} onStroke={setStroke} onStep={() => play('step')} onError={() => setFailed(true)} />}
    {!building && <main className="field-hud" aria-label="Kito workshop">
      <div hidden className="visitor-bubble" role="status" ref={node => { p.bubble = node; }} />
      {!failed && <LaptopScreen onOrders={setBook} {...{ input, touch, prefs, setPrefs, game, onImport, groups, onUpdate, available }}
        onLogout={mainMenu}
        onEmptyTrash={clearBins} onTidy={tidy} kitRecovery={kitRecovery}
        current={item} onReturnPaintBoxes={returnPaintBoxes} onRestorePaint={restorePaintTools} onGather={gather} onRecover={() => {
          const cutter = positionAt('mat', placed.mat, cutterHome);
          p.physics.reset('cutter', cutter);
          patch({ cutter }); say('Cutter returned');
        }} />}
      {!busy && !arranging && guide && <>
        <svg className="mission-frames" aria-hidden="true">
          <path id="mission-corners" ref={node => { p.corners = node; }} />
          <use href="#mission-corners" />
        </svg>
        <div className="mission-arrow" aria-hidden="true" hidden ref={node => { p.arrow = node; }} />
      </>}
      {!busy && <div className="reticle" ref={node => { p.reticle = node; }}
        data-brush={!arranging && carried?.type === 'brush'}
        data-active={moving ? !aim?.issue : !!(aim?.furniture || aim?.object || aim?.control || (!carried && action))} />}
      {!busy && <div className="fit-marker" hidden ref={node => { p.marker = node; }} />}
      {failed && <div className="field-error">The room needs WebGL.
        {item && <> Choose a kit to build with the keyboard.
          <select aria-label="Kit" value={item.id} onChange={e => open(game.collection.find(entry => entry.id === e.target.value))}>
            {game.collection.map(entry => <option key={entry.id} value={entry.id}>{caption(entry)}</option>)}
          </select>
          <button onClick={() => open(item)}>Build {caption(item)}</button>
        </>}
        <button onClick={() => setBook('builds')}>My builds</button>
        <button onClick={() => setFiles(true)}>Saves and downloads</button>
      </div>}
      {files && <Panel title="Save files" close={() => setFiles(false)}><PlayAnywhere game={game} onImport={onImport} /></Panel>}
      {!busy && <>
        {!arranging && <div className="field-status" ref={node => { p.status = node; }}>
          {!locked && <FullscreenButton compact />}
          <div className="field-top">
            {invitation && free ? <button className="mission invitation" onClick={() => act('listen')}>
              {!touch && <kbd>H</kbd>} Talk to {invitation.person.name}
            </button> : (notice || imported) ? <span role="status" className="mission">{imported ? 'Collection imported' : notice}</span>
            : goal ? <button className="mission" onClick={() => setBook('builds')}>
              {goal} <b>+${jobPay(career.job)}</b></button>
            : client ? <button className="mission" onClick={() => setBook('builds')}>
              {career.contract.name} · {ready ? 'Ready for pickup' : buildGoal(client, career.contract)} <b>+${agreedPay(client, career.contract)}</b></button>
            : career.delivery ? <span className="mission">Unpack {product(career.delivery).name} by the cutting mat</span>
            : !career.orders && !career.sold.length && <span className="mission">
              {item ? 'Visitors may ask for help. Shop next door.' : 'Ask the cashier next door for work.'}</span>}
            <button hidden ref={node => { p.zoomLabel = node; }} aria-label="Reset zoom" title="Reset zoom (0)"
              onClick={() => p.resetZoom?.()} />
            {!displayed && selected && (focus?.type === 'sprue' || cutting || focus?.type === 'part' || focus?.type === 'model') &&
              <span>{selected.kit.fitted.length} of {selected.model.partIds.length} fitted{sections > 1 && '  ' + sections + ' sections'}</span>}
          </div>
          <span className="wallet hud-text" aria-label={'Cash $' + career.cash}>${career.cash}</span>
        </div>}
        {arranging ? <div className="room-actions furniture-actions">
          <div className="object-prompt">
            <strong>{moving ? product(moving.id).name : furniture ? furniture.name : 'Aim at furniture to move it'}</strong>
            {moving && aim?.issue && <small role="status">{aim.issue}</small>}
            {moving && !aim?.issue && fitsDesktop(moving.slot) && <small>Aim at a tabletop or the floor</small>}
            {moving && !aim?.issue && printSlots.includes(moving.slot) && <small>Aim at a workshop wall to hang it</small>}
            {moving?.install && placed[moving.slot] &&
              <small>Replaces {product(pieceId(placed[moving.slot])).name} and packs it up</small>}
            <div>
              {moving ? <>
                {control('use', 'E', 'Place')}
                {!printSlots.includes(moving.slot) && control('rotate', 'R', 'Rotate')}
                {!moving.install && !starterTool(moving.slot) && control('both', 'G', 'Pack up')}
              </> : furniture && control('use', 'E', 'Move')}
              {control('escape', 'Esc', 'Cancel')}
            </div>
          </div>
        </div> : <div key={focus?.key ?? 'actions'} className="room-actions" data-focus={!!focus}
          ref={node => { p.prompt = focus ? node : null; }}>
          {focus && <div className="object-prompt" data-reading={reading}>
            {other && <small>Left hand · {label(other)}</small>}
            {reading ? <div>
              {control('prev', 'Z', 'Previous')}{control('next', 'C', 'Next')}
              {control('special', 'X', 'Close')}{control('use', 'E', carried ? 'Place' : 'Pick up')}
            </div> : <>
            {!displayed && <strong>{title}</strong>}
            {focus.pickup && <small>Customer pickup · Take to checkout</small>}
            {pack && <small>{FINISHES[pack.jars[0].finish].label}  {Math.round(pack.jars[0].opacity * 100)}% opacity
              {'  '}{price ? '$' + price + ' at checkout' : pack === paintKit ? 'At bench' : 'Owned'}</small>}
            {carried?.type === 'brush' && !carried.load && aim?.object?.type !== 'paint' && <small>Dip into a jar, then aim at a fitted part</small>}
            {!carried && focus.type === 'paint' && <small>Take a brush from the pot to paint</small>}
            {hint && <small>{hint}</small>}
            {!cutting && focus.type === 'sprue' && !carried && <small>Use the orange cutter to free parts</small>}
            {!cutting && carried?.type === 'cutter' && !aim?.object && <small>Aim at a sprue part</small>}
            <div>{cutting && touch ? control('use', '', 'Cut ' + aim.slot.code)
              : cutting ? <span className="cut-meter" style={{ '--cut': stroke * 100 + '%' }}>{action}</span>
              : connection?.ready ? control('special', 'X or E', 'Fit to ' + sprues(selected.model).codes[connection.site.to])
              : <>{control('use', 'E', action)}{extra && control('special', 'X', extra)}</>}</div>
            </>}
          </div>}
          <div className="field-bottom hud-text">
            {standingPose && control('stand', 'Space', 'Stand up')}
            {carried && <>{control('throw', 'T', 'Throw')}{control('rotate', 'R', 'Turn')}{control('tilt', 'V', 'Tilt')}</>}
            {(carried || other) && control('swap', 'Q', !focus && other ? 'Left hand · ' + label(other) : 'Swap hands')}
            {other && carried && control('both', 'G', 'Drop both')}
            {!focus && action && control('use', 'E', action)}
            {!focus && furniture && control(aim.kind === 'furniture' ? 'use' : 'special',
              aim.kind === 'furniture' ? 'E' : 'X', 'Move ' + furniture.name)}
          </div>
        </div>}
        <Stick input={input} />
        {/* A second finger on Jump while walking doesn't produce a click. */}
        {touch && !standingPose && <button type="button" className="jump hud-text"
          onPointerDown={e => { if (e.button === 0) p.requestJump?.(); }}
          onClick={e => { if (!e.detail) p.requestJump?.(); }}>Jump</button>}
      </>}
    </main>}
    {intro && !loading && <Intro input={input} failed={failed} waking={intro === 'waking'}
      onWake={() => setIntro('waking')} onFinish={() => {
        commit({ ...career, intro: false });
        setIntro(null);
      }} />}
    {!building && book && <OrderBook page={book} setPage={setBook} game={game} actions={actions} available={available}>{earnings}</OrderBook>}
    {!building && photoOpen && <PhotoDialog capture={capturePhoto} publish={photoEntry && publish} filename="Kito-workshop.png" close={closePhoto} />}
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
