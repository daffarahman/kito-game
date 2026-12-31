import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { models } from '../../models/index.js';
import { paintKits } from '../paintKits.js';
import { clearGame } from '../saves.js';
import logo from '../assets/brand/kito.svg';
import { stock } from './shop/stock.js';
import World from './World.jsx';
import GraphicsSettings, { usePreferences } from './GraphicsSettings.jsx';
import { Panel } from '../ui/Panel.jsx';
import { Install } from '../offline/PlayAnywhere.jsx';
import { FullscreenButton } from '../ui/FullscreenButton.jsx';
import { enterFullscreen, mobileDisplay } from '../ui/fullscreen.js';
import './startMenu.css';

// Render the stocked store without mounting the player's autosaves, hands,
// physics or errands. Waiting at the title leaves the saved room untouched.
function StorePreview({ graphics, onReady }) {
  const objects = useMemo(() => stock(models, {}), []);
  const input = useRef({ nodes: new Map(), shapes: new Map() });
  const [failed, setFailed] = useState(false);
  return !failed && <World opening input={input} graphics={graphics} onReady={onReady}
    objects={objects} switches={[]} paintKit={paintKits[0]} onError={() => setFailed(true)} />;
}

function ConfirmNewGame({ cancel, enter }) {
  const dialog = useRef(null);
  const [error, setError] = useState(false);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  function reset() {
    try { clearGame(models); }
    catch { setError(true); return; }
    enter();
  }
  return <dialog ref={dialog} className="start-dialog new-game" aria-labelledby="new-game-title"
    aria-describedby="new-game-warning" onCancel={cancel}>
    <h2 id="new-game-title">Start a new game?</h2>
    <p id="new-game-warning">This will permanently delete all Kito progress, builds, room layouts and settings on this device.</p>
    {error && <p role="alert">Couldn’t clear the save. Check browser storage permissions and try again.</p>}
    <div>
      <button onClick={cancel}>Cancel</button>
      <button onClick={reset}>Delete and start</button>
    </div>
  </dialog>;
}

export default function StartMenu({ enter, onReady }) {
  const [prefs, setPrefs] = usePreferences();
  const [settings, setSettings] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const manualDisplay = useRef(false);
  function play(reset = false) {
    if (mobileDisplay() && !manualDisplay.current) enterFullscreen();
    enter(reset);
  }
  function select(e) {
    if (e.pointerType === 'mouse' && e.target.matches('button') && document.activeElement !== e.target)
      e.target.focus({ preventScroll: true });
  }
  function navigate(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const buttons = e.currentTarget.querySelectorAll('button');
    const step = e.key === 'ArrowDown' ? 1 : -1;
    buttons[([...buttons].indexOf(e.target) + step + buttons.length) % buttons.length].focus();
  }
  return <main className="studio start-menu">
    <StorePreview graphics={prefs} onReady={onReady} />
    <div className="start-content">
      <h1><img src={logo} alt="Kito" />Cozy Digital Model Kit Simulator</h1>
      <nav aria-label="Start menu" onKeyDown={navigate} onPointerMove={select}>
        <button onClick={() => setConfirm(true)}>New Game</button>
        <button autoFocus onClick={() => play()}>Continue</button>
        <button onClick={() => setSettings(true)}>Settings</button>
      </nav>
    </div>
    <div className="launch-controls">
      <Install menu />
      <FullscreenButton onToggle={() => { manualDisplay.current = true; }} />
    </div>
    <div className="rotate-hint">Rotate your device for landscape play</div>
    {settings && <Panel className="performance-panel" title="Settings" close={() => setSettings(false)}>
      <GraphicsSettings {...{ prefs, setPrefs }} />
    </Panel>}
    {confirm && <ConfirmNewGame cancel={() => setConfirm(false)} enter={() => play(true)} />}
  </main>;
}
