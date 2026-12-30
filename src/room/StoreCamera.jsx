import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { frameBudget, profileName, renderDpr } from '../render/quality.js';
import { useWorkshopRenderer } from '../render/useWorkshopRenderer.js';

// A slow tracking shot down each aisle, with a cut between locations.
// Each pair of endpoints contains the camera position and its look target.
const shots = [
  [[9.08, 1.60, 3.76, 13.5, 1.44, 1.25], [10.55, 1.44, 3.33, 14.6, 1.34, 1.16]],
  [[14.82, 1.83, 2.70, 13.92, 1.43, 4.91], [12.18, 1.72, 2.79, 12.46, 1.40, 4.89]],
  [[15.94, 1.48, -4.53, 12.95, 1.22, -3.46], [13.34, 1.34, -4.75, 11.85, 1.12, -3.31]],
  [[9.23, 1.42, -0.29, 13.20, 1.29, -1.12], [10.50, 1.56, -0.20, 14.22, 1.45, -1.24]],
];
const duration = 8;

export default function StoreCamera({ graphics, setDpr }) {
  useWorkshopRenderer(graphics, setDpr);
  const elapsed = useRef(0);
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)'));
  const budget = useMemo(() => frameBudget(), [graphics]);
  useFrame(({ camera, invalidate, size }, dt) => {
    const position = elapsed.current / duration;
    const [from, to] = shots[Math.floor(position) % shots.length];
    const t = position % 1;
    const at = i => from[i] + (to[i] - from[i]) * t;
    camera.position.set(at(0), at(1), at(2));
    camera.lookAt(at(3), at(4), at(5));
    camera.fov = size.width < size.height ? 74 : 54;
    camera.updateProjectionMatrix();
    if (!reduced.current.matches && profileName(graphics) !== 'Eco') {
      const level = graphics.resolution ? undefined : budget(dt, true);
      if (level !== undefined) setDpr(renderDpr(size.width, size.height, window.devicePixelRatio, level));
      elapsed.current += Math.min(dt, 0.1);
      invalidate();
    }
  });
  return null;
}
