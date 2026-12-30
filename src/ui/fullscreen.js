export const mobileDisplay = () => window.matchMedia('(pointer: coarse)').matches;
export const fullscreenElement = () => document.fullscreenElement ?? document.webkitFullscreenElement;
export const fullscreenLaunch = () => window.matchMedia('(display-mode: fullscreen)').matches && !fullscreenElement();

// Call synchronously from the play or fullscreen button. Browsers can
// require a user gesture for fullscreen and fullscreen for orientation lock.
export async function enterFullscreen() {
  const root = document.documentElement;
  try {
    if (!fullscreenElement() && !fullscreenLaunch()) {
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
      else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
      else return false;
    }
  } catch { return false; }
  if (mobileDisplay()) {
    try { await screen.orientation?.lock?.('landscape'); } catch { /* Rotation stays manual. */ }
  }
  return true;
}

export async function exitFullscreen() {
  try {
    if (document.exitFullscreen) await document.exitFullscreen();
    else await document.webkitExitFullscreen();
  } catch { return false; }
  if (mobileDisplay()) {
    try { screen.orientation?.unlock?.(); } catch { /* Already unlocked. */ }
  }
  return true;
}
