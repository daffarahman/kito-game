import { MathUtils, Vector3 } from 'three';
import { offset } from './sandbox.js';

// Project all eight corners. A tipped object can extend far above its centre.
export function screenBounds(camera, size, pos, [width, height, depth]) {
  const point = new Vector3();
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const x of [-width / 2, width / 2]) {
    for (const y of [0, height]) {
      for (const z of [-depth / 2, depth / 2]) {
        point.copy(offset(pos, x, y, z)).project(camera);
        const px = (1 + point.x) * size.width / 2, py = (1 - point.y) * size.height / 2;
        left = Math.min(left, px);
        right = Math.max(right, px);
        top = Math.min(top, py);
        bottom = Math.max(bottom, py);
      }
    }
  }
  return { left, top, right, bottom };
}

export function dockPrompt(bounds, size, w, h, gap, preferBelow = false) {
  const clamp = (n, max) => MathUtils.clamp(n, 8, Math.max(8, max - 8));
  const x = (bounds.left + bounds.right) / 2;
  const y = (bounds.top + bounds.bottom) / 2;
  const left = clamp(x - w / 2, size.width - w);
  const below = bounds.bottom + gap + h + 8 <= size.height;
  if ((!preferBelow || !below) && bounds.top >= h + gap + 8) return { left, top: clamp(bounds.top - h - gap, size.height - h), side: 'above' };
  if (below) return { left, top: clamp(bounds.bottom + gap, size.height - h), side: 'below' };
  const top = clamp(y - h / 2, size.height - h);
  if (bounds.left >= w + gap + 8) return { left: bounds.left - gap - w, top, side: 'left' };
  if (bounds.right + gap + w + 8 <= size.width) return { left: bounds.right + gap, top, side: 'right' };
  return { left, top: y > size.height / 2 ? 8 : size.height - h - 8, side: 'edge' };
}

export function placePrompt(el, size, camera, pos, dimensions, slot, preferBelow, bubble) {
  const bounds = slot
    ? screenBounds(camera, size, offset(pos, slot.x, 0.03, slot.z), [slot.w, 0.018, slot.d])
    : screenBounds(camera, size, pos, dimensions);
  const reading = el.dataset.reading === 'true';
  const width = el.offsetWidth;
  const height = el.offsetHeight, gap = reading ? 12 : 25;
  let dock = dockPrompt(bounds, size, width, height, gap, preferBelow);
  if (bubble && !bubble.hidden && dock.side === 'above') {
    const rect = bubble.getBoundingClientRect();
    if (dock.left < rect.right && dock.left + width > rect.left && dock.top < rect.bottom + 12 && dock.top + height > rect.top)
      dock = dockPrompt(bounds, size, width, height, gap, true);
  }
  const { left, top, side } = dock;
  el.style.transform = 'translate3d(' + Math.round(left) + 'px,' + Math.round(top) + 'px,0)';
  el.style.setProperty('--pin', MathUtils.clamp((bounds.left + bounds.right) / 2 - left, 18, width - 18) + 'px');
  el.dataset.side = side;
}
