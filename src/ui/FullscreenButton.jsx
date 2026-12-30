import React, { useEffect, useState } from 'react';
import { Maximize, Minimize } from 'lucide-react';
import { enterFullscreen, exitFullscreen, fullscreenElement, fullscreenLaunch } from './fullscreen.js';

export function FullscreenButton({ compact, onToggle }) {
  const [active, setActive] = useState(() => !!fullscreenElement());
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const changed = () => setActive(!!fullscreenElement());
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('webkitfullscreenchange', changed);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      document.removeEventListener('webkitfullscreenchange', changed);
    };
  }, []);
  useEffect(() => {
    if (!help) return;
    const timeout = setTimeout(() => setHelp(false), 5500);
    return () => clearTimeout(timeout);
  }, [help]);

  // An installed app can already fill the display without a fullscreen element.
  if (fullscreenLaunch()) return null;
  const label = active ? 'Exit fullscreen' : 'Fullscreen';
  const Icon = active ? Minimize : Maximize;
  async function toggle() {
    onToggle?.();
    const ok = await (active ? exitFullscreen() : enterFullscreen());
    setHelp(!ok);
  }
  return <>
    <button type="button" className="fullscreen-button" aria-label={label} title={label} onClick={toggle}>
      <Icon size={20} aria-hidden="true" />{!compact && label}
    </button>
    {help && <p className="fullscreen-help" role="status">This browser can’t switch fullscreen here. Try opening Kito from your Home Screen.</p>}
  </>;
}
