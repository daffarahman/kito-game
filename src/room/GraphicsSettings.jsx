import React, { useState } from 'react';
import { preferences, profileName, profiles, resolutions, shadowSizes } from '../render/quality.js';

export function usePreferences() {
  const [prefs, set] = useState(() => {
    let saved;
    try { saved = JSON.parse(localStorage.getItem('kito:workshop')); } catch { /* Session only. */ }
    return preferences(saved, window.matchMedia('(pointer: coarse)').matches);
  });
  function setPrefs(next) {
    set(next);
    try { localStorage.setItem('kito:workshop', JSON.stringify(next)); } catch { /* Session only. */ }
  }
  return [prefs, setPrefs];
}

function Choice({ label, value, options, format = String, change }) {
  function step(by) {
    const current = options.indexOf(value);
    const index = current < 0 ? (by > 0 ? 0 : options.length - 1) : (current + by + options.length) % options.length;
    change(options[index]);
  }
  return <div className="book-row">{label}<div className="speed">
    <button aria-label={'Previous ' + label.toLowerCase()} onClick={() => step(-1)}>‹</button>
    <span aria-live="polite">{format(value)}</span>
    <button aria-label={'Next ' + label.toLowerCase()} onClick={() => step(1)}>›</button>
  </div></div>;
}

export default function GraphicsSettings({ prefs, setPrefs }) {
  const profile = profileName(prefs);
  return <>
    <Choice label="Performance" options={Object.keys(profiles)} value={profile}
      change={name => setPrefs({ ...prefs, ...profiles[name] })} />
    <Choice label="Resolution" options={resolutions} value={prefs.resolution}
      format={v => v === 'native' ? 'Native' : v ? v + 'p' : 'Auto'}
      change={resolution => setPrefs({ ...prefs, resolution })} />
    <Choice label="Shadows" options={shadowSizes} value={prefs.shadows}
      format={v => v === 2048 ? 'High' : v ? 'Low' : 'Off'}
      change={shadows => setPrefs({ ...prefs, shadows })} />
    <p>{profile === 'Eco' ? 'Eco pauses the title camera and draws fewer frames when you stand still.'
      : prefs.resolution === 0 ? 'Auto adjusts the resolution as you move to keep the game smooth.'
      : 'Choose Eco to save battery or Balanced for automatic resolution.'}</p>
  </>;
}
