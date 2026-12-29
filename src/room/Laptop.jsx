import React, { useEffect, useRef, useState } from 'react';
import { Matrix4 } from 'three';
import { Download, Gamepad2, Settings2, Box, HardDrive, Paintbrush } from 'lucide-react';
import KitDetail, { Panel } from './Library.jsx';
import PlayAnywhere from '../offline/PlayAnywhere.jsx';
import { screen } from './navigation.js';
import { resolutions } from '../render/quality.js';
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
  ['settings', Settings2, 'Settings'], ['help', Gamepad2, 'Controls'],
  ['kit', Box, 'My kit'], ['files', HardDrive, 'Save files'], ['kits', Download, 'Downloads'],
  ['paints', Paintbrush, 'Paint kits'],
];

export default function Laptop({ input, prefs, setPrefs, game, onImport, current, groups, onAdd,
  onUpdate, hold, available, onRecover, onGather, onReturnPaintBoxes, onRestorePaint, expanded, onExpand }) {
  const [page, setPage] = useState('settings');
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const body = useRef(null);
  const [index, setIndex] = useState(null);
  useEffect(() => { body.current.scrollTop = 0; }, [page, index]);
  const selected = game.collection.find(entry => entry.id === index) ?? current;
  function step(by) {
    const n = game.collection.length;
    setIndex(game.collection[(game.collection.indexOf(selected) + n + by) % n].id);
  }
  function sensitivity(by) {
    setPrefs({ ...prefs, sensitivity: Math.min(2.5, Math.max(0.35, prefs.sensitivity + by)) });
  }
  function changeResolution(by) {
    const index = (resolutions.indexOf(prefs.resolution) + by + resolutions.length) % resolutions.length;
    setPrefs({ ...prefs, resolution: resolutions[index] });
  }

  const app = <div className="laptop-app" inert={touch && !expanded}>
      <nav aria-label="Laptop menu">{pages.map(([id, Icon, title]) =>
        <button key={id} aria-pressed={page === id} onClick={() => setPage(id)}><Icon size={29} />{title}</button>)}
      </nav>
      <section className="laptop-body" ref={body}>
        {page === 'settings' && <>
          <div className="book-row">Resolution <div className="speed">
            <button aria-label="Previous resolution" onClick={() => changeResolution(-1)}>‹</button>
            <span>{prefs.resolution ? prefs.resolution + 'p' : 'Auto'}</span>
            <button aria-label="Next resolution" onClick={() => changeResolution(1)}>›</button>
          </div></div>
          <button className="room-button" aria-pressed={prefs.psx} onClick={() => setPrefs({ ...prefs, psx: !prefs.psx })}>
            PSX filter <span>{prefs.psx ? 'On' : 'Off'}</span>
          </button>
          <button className="room-button" onClick={() => setPrefs({ ...prefs, muted: !prefs.muted })}>
            Sound <span>{prefs.muted ? 'Off' : 'On'}</span>
          </button>
          <div className="book-row">Look speed <div className="speed">
            <button aria-label="Decrease look sensitivity" onClick={() => sensitivity(-0.1)}>−</button>
            <span>{Math.round(prefs.sensitivity * 100)}%</span>
            <button aria-label="Increase look sensitivity" onClick={() => sensitivity(0.1)}>+</button>
          </div></div>
          {!touch && 'pointerLockElement' in document && <button className="room-button" onClick={() => {
            input.current.toggleLock?.();
          }}>Mouse look <span>F</span></button>}
          <button className="room-button" onClick={onRecover}>Return cutter to mat <span>↵</span></button>
          <button className="room-button" onClick={onRestorePaint}>Return brushes and jars <span>↵</span></button>
        </>}
        {page === 'help' && <div className="instructions">
          <span>Walk</span><b>{touch ? 'Left stick' : 'WASD'}</b>
          <span>Look</span><b>Drag empty space</b>
          <span>Pick or place</span><b>{touch ? 'Tap or drag' : 'Click / E'}</b>
          <span>Kito Digital Model Store</span><b>Right of the mat</b>
          <span>Greet clerk or use machine</span><b>{touch ? 'Tap' : 'Click / E'}</b>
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
          <button className="room-button" onClick={onReturnPaintBoxes}>Return boxes to aisle 06 <span>↵</span></button>
        </>}
        {page === 'kit' && <>
          <div className="book-row choose-kit"><button onClick={() => step(-1)} aria-label="Previous kit">‹</button>
            <span>{selected.name || selected.model.name}</span>
            <button onClick={() => step(1)} aria-label="Next kit">›</button></div>
          <button className="room-button" onClick={() => onGather(selected)}>Gather loose parts <span>↵</span></button>
          <KitDetail key={selected.id} item={selected} embedded {...{ groups, onAdd, hold, available, onUpdate }} />
        </>}
        {(page === 'files' || page === 'kits') && <PlayAnywhere game={game} page={page} onImport={onImport} />}
      </section>
    </div>;

  // A perspective projection can shrink a whole menu row to a few pixels.
  // Give touch players one large target and open the same controls at 1:1.
  if (expanded) return <Panel title="Workshop laptop" className="laptop-panel" close={() => onExpand(false)}>
    {app}
  </Panel>;
  return <section className="laptop-ui kit-dialog" aria-label="Workshop laptop" hidden
    ref={el => { input.current.screen = el; }}>
    <header><strong>kito</strong><span>{touch ? 'Tap to open' : 'Workshop'}</span><span>{game.collection.length} kits</span></header>
    {app}
    {touch && <button className="laptop-open" aria-label="Open workshop laptop" onClick={() => onExpand(true)} />}
  </section>;
}
