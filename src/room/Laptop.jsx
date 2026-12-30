import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Matrix4 } from 'three';
import { ArrowUpRight, Check, Expand, Minus, Plus, Sparkles, Volume2, VolumeX, Wifi, WifiOff, X } from 'lucide-react';
import KitDetail, { Panel } from './Library.jsx';
import PlayAnywhere from '../offline/PlayAnywhere.jsx';
import { useOffline } from '../offline/OfflineProvider.jsx';
import logo from '../assets/brand/kito.svg';
import { MacBookWallpaper } from './MacBook.jsx';
import { screen } from './navigation.js';
import GraphicsSettings from './GraphicsSettings.jsx';
import { paintKits } from '../paintKits.js';
import './laptop.css';

// Match the CSS pixel grid to the actual tilted display in the player's camera.
// This also keeps native file pickers, form focus, scrolling and touch working.
const frame = new Matrix4().makeRotationX(screen.tilt)
  .setPosition(screen.x, screen.y, screen.z)
  .multiply(new Matrix4().makeScale(screen.w / 800, -screen.h / 480, 1))
  .multiply(new Matrix4().makeTranslation(-400, -240, 0));
const projection = new Matrix4();

export function projectLaptop(el, camera, { width, height }, hidden) {
  if (!el) return;
  const p = camera.position;
  const visible = !hidden && p.z - screen.z > 0.15 && Math.abs(p.x - screen.x) < 2.4 && p.z < 3.2;
  if (visible) {
    projection.set(width / 2, 0, 0, width / 2, 0, -height / 2, 0, height / 2,
      0, 0, 0, 0, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(frame);
    // Keep a non-singular Z basis for CSS hit testing on this flat surface.
    projection.elements[10] = 1;
  }
  const show = visible && projection.elements[15] > 0.35;
  el.hidden = !show;
  if (show) el.style.transform = 'matrix3d(' + projection.elements.join(',') + ')';
}

const pages = [
  ['files', 'Save files'], ['kit', 'My kit'], ['paints', 'Paint kits'],
  ['help', 'Controls'], ['settings', 'Settings'], ['kits', 'Downloads'],
  ['trash', 'Trash'],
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
  return <button className="tidy" title="Empty both bins, clear loose refreshments, restock the store and stack boxes"
    onClick={() => { onTidy(); setDone(true); }}>
    <span className="tidy-icon" aria-hidden="true">{done ? <Check /> : <Sparkles />}</span>
    <span role="status">{done ? 'All tidy!' : 'Tidy up'}</span>
  </button>;
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), 60000 - Date.now() % 60000);
    return () => clearTimeout(timer);
  }, [now]);
  return <time dateTime={now.toISOString()}>
    <span>{now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
    {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
  </time>;
}

function MenuBar({ title, open, expanded, onExpand, muted, toggleSound, touch }) {
  const { online } = useOffline();
  const [menu, setMenu] = useState(false);
  const apps = useRef(null);
  useEffect(() => {
    if (!menu) return;
    function dismiss(e) {
      if (!apps.current.contains(e.target)) setMenu(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [menu]);
  return <div className="laptop-bar">
    <img src={logo} alt="Kito" />
    <strong>{title || 'Finder'}</strong>
    <div className="app-menu" ref={apps} onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false);
    }} onKeyDown={e => {
      if (e.key === 'Escape' && menu) { e.preventDefault(); setMenu(false); }
    }}>
      <button aria-expanded={menu} onClick={() => setMenu(!menu)}>Apps</button>
      {menu && <div className="app-list">{pages.map(([id, name]) =>
        <button key={id} onClick={() => { open(id); setMenu(false); }}>
          <span className="app-icon" data-app={id} />{name}
        </button>
      )}</div>}
    </div>
    <button className="laptop-help" onClick={() => open('help')}>Help</button>
    <div className="laptop-status">
      <button aria-label={muted ? 'Unmute sound' : 'Mute sound'} onClick={toggleSound}>
        {muted ? <VolumeX /> : <Volume2 />}
      </button>
      {online ? <Wifi aria-label="Online" /> : <WifiOff aria-label="Offline" />}
      <Clock />
      {!expanded && <button aria-label="Expand laptop" title="Expand laptop" onClick={() => onExpand(true)}>
        {touch ? 'Tap to open' : <Expand />}
      </button>}
    </div>
  </div>;
}

export default function Laptop({ input, prefs, setPrefs, game, onImport, current, groups, onAdd,
  onUpdate, hold, available, onRecover, onGather, onReturnPaintBoxes, onRestorePaint, kitRecovery, onEmptyTrash, onTidy, expanded, onExpand }) {
  const [page, setPage] = useState(null);
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const title = pages.find(([id]) => id === page)?.[1];
  const touch = window.matchMedia('(pointer: coarse)').matches;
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
  const restoreKit = page === 'kit' && kitRecovery(selected);
  function step(by) {
    const n = game.collection.length;
    setIndex(game.collection[(game.collection.indexOf(selected) + n + by) % n].id);
  }
  function sensitivity(by) {
    setPrefs({ ...prefs, sensitivity: Math.min(2.5, Math.max(0.35, prefs.sensitivity + by)) });
  }

  const app = <div className="laptop-app" inert={touch && !expanded}>
    <Suspense fallback={null}><MacBookWallpaper /></Suspense>
    <MenuBar title={!minimized && title} muted={prefs.muted} {...{ open, expanded, onExpand, toggleSound, touch }} />
    <div className="laptop-desktop">
      <div className="desktop-files">
        <button onClick={() => open('kit')} title={selected.name || selected.model.name}>
          <span className="desktop-cover"><img src={selected.model.cover} alt="" /></span>My kit
        </button>
        <button onClick={() => open('files')}><span className="app-icon" data-app="files" />Save files</button>
        <TidyButton onTidy={onTidy} />
      </div>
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
          {!touch && 'pointerLockElement' in document && <button className="room-button" onClick={() => {
            if (expanded) onExpand(false);
            input.current.toggleLock?.();
          }}>Mouse look <span>F</span></button>}
          <button className="room-button" onClick={onRecover}>Return cutter to mat <ArrowUpRight /></button>
          <button className="room-button" onClick={onRestorePaint}>Return brushes and jars <ArrowUpRight /></button>
        </>}
        {page === 'help' && <div className="instructions">
          <span>Walk</span><b>{touch ? 'Left stick' : 'WASD'}</b>
          <span>Look</span><b>Drag empty space</b>
          <span>Sit / Stand up</span><b>{touch ? 'Tap a seat / Stand up' : 'E / Space'}</b>
          <span>Sit while carrying</span><b>{touch ? 'Tap the Sit action' : 'X'}</b>
          <span>Pick or place</span><b>{touch ? 'Tap or drag' : 'Click / E'}</b>
          <span>Kito Digital Model Store</span><b>Right of the mat</b>
          <span>Talk or use machine</span><b>{touch ? 'Tap' : 'Click / E'}</b>
          <span>Choose a reply</span><b>{touch ? 'Tap a reply' : 'Click or 1–3'}</b>
          <span>Use item or fit at joint</span><b>{touch ? 'Tap the action' : 'X'}</b>
          {touch ? <>
            <span>Carry, turn or throw</span><b>Buttons on the right</b>
            <span>Zoom view</span><b>Pinch</b>
            <span>Reset zoom</span><b>Tap the zoom level</b>
            <span>Manual pages</span><b>Previous / Next</b>
          </> : <>
            <span>Swap hands</span><b>Q</b>
            <span>Drop both</span><b>G</b>
            <span>Throw</span><b>Right click / T</b>
            <span>Zoom view</span><b>+ / − or pinch · 0 resets</b>
            <span>Zoom while holding</span><b>Shift + scroll</b>
            <span>Pull closer</span><b>Scroll up</b>
            <span>Turn / tilt</span><b>R / V · Shift reverses</b>
            <span>Manual pages</span><b>Z / C</b>
          </>}
          <span>Cut part</span><b>Drag down with cutter</b>
          <span>Paint</span><b>Take brush, dip, tap part</b>
          <span>Place model</span><b>{touch ? 'Tap a surface' : 'Aim at a surface, E'}</b>
        </div>}
        {page === 'paints' && <>
          <div className="book-row">Aisle 06 <span>{game.paints.credits} credits</span></div>
          <p>Turn left inside the store. {touch ? 'Tap a paint box, then tap Open.' : 'Pick up a paint box with E and open it with X.'} New sets cost 25 credits each.</p>
          <p>Select the paint box lid on the bench to switch between sets you own.</p>
          <div className="book-row">At the bench <span>{paintKits.find(k => k.id === game.paints.active).name}</span></div>
          <button className="room-button" onClick={onReturnPaintBoxes}>Return boxes to aisle 06 <ArrowUpRight /></button>
        </>}
        {page === 'kit' && <>
          <div className="book-row choose-kit"><button onClick={() => step(-1)} aria-label="Previous kit">‹</button>
            <span>{selected.name || selected.model.name}</span>
            <button onClick={() => step(1)} aria-label="Next kit">›</button></div>
          <button className="room-button" onClick={() => onGather(selected)}>Gather loose parts <ArrowUpRight /></button>
          {restoreKit && <button className="room-button" onClick={restoreKit}>Recover discarded kit items <ArrowUpRight /></button>}
          <KitDetail key={selected.id} item={selected} embedded {...{ groups, onAdd, hold, available, onUpdate }} />
        </>}
        {(page === 'files' || page === 'kits') && <PlayAnywhere game={game} page={page} onImport={onImport} />}
        </div>
      </section>}
    </div>
    <nav className="laptop-dock" aria-label="Dock">{pages.map(([id, name]) =>
      <button key={id} data-app={id} aria-label={name} data-running={page === id}
        aria-pressed={page === id && !minimized} onClick={() => open(id)}>
        <span className="app-icon" />
        <span className="dock-label">{name}</span>
      </button>)}
    </nav>
  </div>;

  // A perspective projection can shrink a whole menu row to a few pixels.
  // Give touch players one large target and open the same controls at 1:1.
  if (expanded) return <Panel title="Workshop laptop" className="laptop-panel" close={() => onExpand(false)}>
    {app}
  </Panel>;
  return <section className="laptop-ui kit-dialog" aria-label="Workshop laptop" hidden
    ref={el => { input.current.screen = el; }}>
    {app}
    {touch && <button className="laptop-open" aria-label="Open workshop laptop" onClick={() => onExpand(true)} />}
  </section>;
}
