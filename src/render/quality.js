// Only Auto adapts to sustained slow frames. Native always uses the display pixel ratio.
const scales = [1, 0.84, 0.7, 0.58];
export const resolutions = ['native', 240, 360, 480, 720, 0];
export const shadowSizes = [0, 1024, 2048];
export const profiles = {
  Eco: { resolution: 480, shadows: 0 },
  Balanced: { resolution: 0, shadows: 1024 },
  High: { resolution: 'native', shadows: 2048 },
};

export function profileName({ resolution, shadows }) {
  return Object.keys(profiles).find(name =>
    profiles[name].resolution === resolution && profiles[name].shadows === shadows) ?? 'Custom';
}

export function preferences(saved, touch = false) {
  // v3 introduced explicit resolution choices. Preserve those on upgrade.
  const current = saved?.graphicsVersion === 3 && resolutions.includes(saved.resolution);
  return {
    muted: saved?.muted === true,
    sensitivity: Number.isFinite(saved?.sensitivity) ? Math.min(2.5, Math.max(0.35, saved.sensitivity)) : 1,
    graphicsVersion: 3,
    resolution: current ? saved.resolution : profiles.Balanced.resolution,
    shadows: current && shadowSizes.includes(saved.shadows) ? saved.shadows : current && !touch ? 2048 : 1024,
  };
}

export function renderDpr(width, height, pixelRatio, level = 0, resolution = 0) {
  if (resolution === 'native') return pixelRatio;
  if (resolution && resolutions.includes(resolution)) return Math.min(resolution / height, 2, Math.sqrt(2304000 / (width * height)));
  const native = Math.min(pixelRatio, 2, Math.sqrt(2304000 / (width * height)));
  const floor = Math.min(native, Math.sqrt(700000 / (width * height)));
  return Math.max(floor, native * scales[level]);
}

export function frameBudget() {
  let level = 0, frames = 0, seconds = 0;
  return (delta, active) => {
    // A pause between pointer events in a still room isn't a dropped frame.
    if (!active || delta > 0.5 || delta <= 0) {
      frames = seconds = 0;
      return;
    }
    frames++;
    seconds += delta;
    if (frames < 8 || seconds < 0.7) return;
    const fps = frames / seconds;
    if (fps > 56 && level > 0 && seconds < 5) return;
    frames = seconds = 0;
    if (fps < 40 && level < scales.length - 1) level = Math.min(scales.length - 1, level + (fps < 23 ? 2 : 1));
    else if (fps > 56 && level > 0) level--;
    else return;
    return level;
  };
}
