import React, { useEffect, useRef, useState } from 'react';
import { Matrix4 } from 'three';
import { ArrowUpRight, Check, LogOut, Minus, Plus, Brush, Volume2, VolumeX, Wifi, WifiOff, X } from 'lucide-react';
import KitDetail from './KitDetail.jsx';
import PlayAnywhere from '../offline/PlayAnywhere.jsx';
import { useOffline } from '../offline/OfflineProvider.jsx';
import { positionAt, screen, yawAt } from './navigation.js';
import GraphicsSettings from './GraphicsSettings.jsx';
import { paintKits } from '../paintKits.js';
import { findModel } from '../../models/index.js';
import './laptopScreen.css';

// Match the CSS pixel grid to the actual tilted display in the player's camera.
// This also keeps native file pickers, form focus, scrolling and touch working.
const frame = new Matrix4().makeRotationX(screen.tilt)
  .setPosition(screen.x, screen.y, screen.z)
  .multiply(new Matrix4().makeScale(screen.w / 800, -screen.h / 480, 1))
  .multiply(new Matrix4().makeTranslation(-400, -240, 0));
const projection = new Matrix4(), transform = new Matrix4();

export function projectLaptop(el, camera, { width, height }, hidden, entry) {
  if (!el) return;
  const p = positionAt('laptop', entry, camera.position, true);
  const visible = !hidden && p.z - screen.z > 0.15 && Math.abs(p.x - screen.x) < 2.4 && p.z < 3.2;
  if (visible) {
    const origin = positionAt('laptop', entry, { x: 0, y: 0, z: 0 });
    transform.makeRotationY(yawAt(entry)).setPosition(origin.x, origin.y, origin.z);
    projection.set(width / 2, 0, 0, width / 2, 0, -height / 2, 0, height / 2,
      0, 0, 0, 0, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(transform).multiply(frame);
    // Keep a non-singular Z basis for CSS hit testing on this flat surface.
    projection.elements[10] = 1;
  }
  const show = visible && projection.elements[15] > 0.35;
  el.hidden = !show;
  if (show) el.style.transform = 'matrix3d(' + projection.elements.join(',') + ')';
}

const pages = [
  ['kit', 'My kit'], ['paints', 'Paint kits'], ['files', 'Save files'], ['kits', 'Downloads'],
  ['help', 'Controls'], ['settings', 'Settings'], ['trash', 'Trash'],
];

const itemCount = n => n + (n === 1 ? ' item' : ' items');

function Trash({ input, onEmptyTrash }) {
  const [counts, setCounts] = useState({ workshop: 0, store: 0 });
  useEffect(() => {
    // Visitors can still throw things in while the laptop is on the desk.
    function refresh() {
      if (!input.current.physics) return;
      const contents = input.current.physics.trashContents();
      const workshop = contents.workshop.length, store = contents.store.length;
      setCounts(prev => prev.workshop === workshop && prev.store === store ? prev : { workshop, store });
    }
    refresh();
    const timer = setInterval(refresh, 400);
    return () => clearInterval(timer);
  }, [input]);
  const total = counts.workshop + counts.store;
  return <div className="trash">
    <div className="trash-summary">
      <span className="app-icon" data-app="trash" />
      <div><strong role="status">{total ? itemCount(total) + ' in Trash' : 'Trash is empty'}</strong>
        <small>Your saved builds stay in My kit.</small></div>
    </div>
    <div className="instructions">
      <span>Workshop</span><b>{itemCount(counts.workshop)}</b>
      <span>Model store</span><b>{itemCount(counts.store)}</b>
    </div>
    <button disabled={!total} onClick={() => {
      onEmptyTrash();
      setCounts({ workshop: 0, store: 0 });
    }}>Empty Trash</button>
  </div>;
}

function TidyButton({ onTidy }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 2600);
    return () => clearTimeout(timer);
  }, [done]);
  return <button className="tidy" title="Empty all bins, clear loose refreshments, return loose stock and stack boxes"
    onClick={() => { onTidy(); setDone(true); }}>
    <span className="tidy-icon" aria-hidden="true">{done ? <Check /> : <Brush />}</span>
    <span role="status">{done ? 'All tidy!' : 'Tidy up'}</span>
  </button>;
}

function DesktopClock({ muted, toggleSound, downloads }) {
  const { online } = useOffline();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), 60000 - Date.now() % 60000);
    return () => clearTimeout(timer);
  }, [now]);
  const connection = online ? 'Online' : 'Offline';
  return <div className="desktop-clock">
    <time dateTime={now.toISOString()}>
      <span>{now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
      {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
    </time>
    <button aria-label={connection + ', open downloads'} title={connection + ' · Downloads'} onClick={downloads}>
      {online ? <Wifi /> : <WifiOff />}
    </button>
    <button aria-label={muted ? 'Unmute sound' : 'Mute sound'} onClick={toggleSound}>
      {muted ? <VolumeX /> : <Volume2 />}
    </button>
  </div>;
}

export default function LaptopScreen({ input, touch, prefs, setPrefs, game, onImport, current, groups, onOrders,
  onUpdate, available, onRecover, onGather, onReturnPaintBoxes, onRestorePaint, kitRecovery, onEmptyTrash, onTidy, onLogout }) {
  const [page, setPage] = useState(null);
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const title = pages.find(([id]) => id === page)?.[1];
  const body = useRef(null);
  const [index, setIndex] = useState(null);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [page, index]);
  function open(id) {
    setPage(id);
    setMinimized(false);
    if (page !== id) setMaximized(false);
    input.current.invalidate?.();
  }
  function toggleSound() {
    setPrefs({ ...prefs, muted: !prefs.muted });
  }
  const selected = game.collection.find(entry => entry.id === index) ?? current;
  const restoreKit = page === 'kit' && selected && kitRecovery(selected);
  function step(by) {
    const n = game.collection.length;
    setIndex(game.collection[(game.collection.indexOf(selected) + n + by) % n].id);
  }
  function sensitivity(by) {
    setPrefs({ ...prefs, sensitivity: Math.min(2.5, Math.max(0.35, prefs.sensitivity + by)) });
  }

  // The laptop model supplies the entire screen background.
  return <section className="laptop-ui laptop-app kit-dialog" aria-label="Workshop laptop" hidden
    ref={el => { input.current.screen = el; }}>
    <div className="laptop-desktop">
      {(!page || minimized) && <DesktopClock muted={prefs.muted} toggleSound={toggleSound} downloads={() => open('kits')} />}
      <nav className="desktop-files" aria-label="Desktop" inert={maximized && !minimized && !!page}>
        <button onClick={() => onOrders('builds')}>
          <img className="desktop-cover builds-stack" src={findModel('su-27').feature} alt="" /><span>My builds</span>
        </button>
        {pages.map(([id, name]) =>
          <button key={id} data-app={id} title={id === 'kit' && selected ? selected.name || selected.model.name : undefined}
            data-running={page === id} aria-pressed={page === id && !minimized} onClick={() => open(id)}>
            {id === 'kit'
              ? <img className="desktop-cover" src={(selected?.model ?? findModel('sopwith-camel')).feature} alt="" />
              : <span className="app-icon" />}
            <span>{name}</span>
          </button>)}
        <TidyButton onTidy={onTidy} />
        <button onClick={onLogout} title="Return to the main menu">
          <span className="logout-icon" aria-hidden="true"><LogOut /></span>
          <span>Log out</span>
        </button>
      </nav>
      {page && <section className="laptop-window" aria-label={title} hidden={minimized} data-maximized={maximized}>
        <div className="window-bar">
          <div className="window-buttons">
            <button aria-label="Close window" onClick={() => open(null)}><X /></button>
            <button aria-label="Minimize window" onClick={() => setMinimized(true)}><Minus /></button>
            <button aria-label={maximized ? 'Restore window' : 'Maximize window'}
              onClick={() => setMaximized(!maximized)}><Plus /></button>
          </div>
          <h2>{title}</h2>
        </div>
        <div className="laptop-body" ref={body} tabIndex={0}>
        {page === 'trash' && !minimized && <Trash {...{ input, onEmptyTrash }} />}
        {page === 'settings' && <>
          <GraphicsSettings {...{ prefs, setPrefs }} />
          <button className="room-button" role="checkbox" aria-checked={!prefs.muted} onClick={toggleSound}>
            <span className="aqua-check"><Check /></span>Sound
          </button>
          <div className="book-row">Look speed <div className="speed">
            <button aria-label="Decrease look sensitivity" onClick={() => sensitivity(-0.1)}>−</button>
            <span>{Math.round(prefs.sensitivity * 100)}%</span>
            <button aria-label="Increase look sensitivity" onClick={() => sensitivity(0.1)}>+</button>
          </div></div>
          {!touch && 'pointerLockElement' in document && <button className="room-button" onClick={() =>
            input.current.toggleLock?.()}>Mouse look <span>F</span></button>}
          <button className="room-button" onClick={onRecover}>Return cutter to mat <ArrowUpRight /></button>
          <button className="room-button" onClick={onRestorePaint}>Return brushes and jars <ArrowUpRight /></button>
        </>}
        {page === 'help' && <div className="instructions">
          <span>Walk and push loose items</span><b>{touch ? 'Left stick' : 'WASD'}</b>
          <span>Jump</span><b>{touch ? 'Tap Jump' : 'Space'}</b>
          <span>Look</span><b>{touch ? 'Swipe to aim' : 'Drag empty space'}</b>
          <span>Sit or stand up</span><b>{touch ? 'Tap Sit or Stand up' : 'E to sit, Space to stand'}</b>
          <span>Sit while carrying</span><b>{touch ? 'Tap the Sit action' : 'X'}</b>
          <span>Pick or place</span><b>{touch ? 'Aim, then tap Pick up or Place' : 'Click or E'}</b>
          <span>Kito Digital Model Store</span><b>Through the glass doors</b>
          <span>Buy kits, paint or furniture</span><b>Talk to the cashier</b>
          <span>Move furniture or tools</span><b>{touch ? 'Aim, then tap Move' : 'Aim and press M'}</b>
          <span>Pack up furniture</span><b>{touch ? 'Move, then Pack up' : 'M, then G'}</b>
          <span>Hear a visitor’s request</span><b>{touch ? 'Tap their name' : 'H or talk to them'}</b>
          <span>Check a job or sell a model</span><b>My builds</b>
          <span>Talk or use machine</span><b>{touch ? 'Aim and tap the action' : 'Click or E'}</b>
          <span>Choose a reply</span><b>{touch ? 'Tap a reply' : 'Click or 1–5'}</b>
          <span>Use item or fit at joint</span><b>{touch ? 'Tap the action' : 'X'}</b>
          {touch ? <>
            <span>Carry, turn or throw</span><b>Buttons on the right</b>
            <span>Zoom view</span><b>Pinch</b>
            <span>Reset zoom</span><b>Tap the zoom level</b>
            <span>Manual pages</span><b>Previous or Next</b>
          </> : <>
            <span>Swap hands</span><b>Q</b>
            <span>Drop both</span><b>G</b>
            <span>Throw</span><b>Right click or T</b>
            <span>Zoom view</span><b>+, − or pinch, 0 resets</b>
            <span>Zoom while holding</span><b>Shift + scroll</b>
            <span>Pull closer</span><b>Scroll up</b>
            <span>Turn or tilt</span><b>R or V, Shift reverses</b>
            <span>Manual pages</span><b>Z back, C forward</b>
          </>}
          <span>Cut part</span><b>{touch ? 'Aim the cutter and tap Cut' : 'Drag down with cutter'}</b>
          <span>Paint</span><b>{touch ? 'Dip a brush, aim and tap Paint part' : 'Take brush, dip, click part'}</b>
          <span>Place model</span><b>{touch ? 'Aim at a surface and tap Place' : 'Aim at a surface, E'}</b>
        </div>}
        {page === 'paints' && <>
          <div className="book-row">Paint aisle <span>${game.career.cash}</span></div>
          <p>Buy paint sets at checkout for $25 each. You can also open boxes you own in the paint aisle.</p>
          <p>Select the paint box lid on the bench to switch between sets you own.</p>
          <div className="book-row">At the bench <span>{paintKits.find(k => k.id === game.paints.active).name}</span></div>
          <button className="room-button" onClick={onReturnPaintBoxes}>Return boxes to the paint aisle <ArrowUpRight /></button>
        </>}
        {page === 'kit' && !game.collection.length && <p>Buy a kit at checkout or build one for a visitor.</p>}
        {page === 'kit' && !!game.collection.length && <>
          <div className="book-row choose-kit"><button onClick={() => step(-1)} aria-label="Previous kit">‹</button>
            <span>{selected.name || selected.model.name}</span>
            <button onClick={() => step(1)} aria-label="Next kit">›</button></div>
          <button className="room-button" onClick={() => onGather(selected)}>Gather loose parts <ArrowUpRight /></button>
          {restoreKit && <button className="room-button" onClick={restoreKit}>Recover discarded kit items <ArrowUpRight /></button>}
          <KitDetail key={selected.id} item={selected} {...{ groups, onOrders, available, onUpdate }} />
        </>}
        {(page === 'files' || page === 'kits') && <PlayAnywhere game={game} page={page} onImport={onImport} />}
        </div>
      </section>}
    </div>
  </section>;
}
