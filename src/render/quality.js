// Stay sharp on high-density screens without allocating a supersampled 4K
// buffer. Only reduce the 3D buffer when consecutive active frames are slow.
const scales = [1, 0.84, 0.7, 0.58];
export const resolutions = [240, 360, 480, 720, 0];
export function renderDpr(width, height, pixelRatio, level = 0, resolution = 0) {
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
