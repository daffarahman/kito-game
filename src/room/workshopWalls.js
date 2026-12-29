import {
  BoxGeometry, CylinderGeometry, MirroredRepeatWrapping, PlaneGeometry, RepeatWrapping,
  SphereGeometry, SRGBColorSpace,
} from 'three';
import { halfRoom } from './navigation.js';
import { door } from './shop/layout.js';

// The room owns the copies it batches and disposes, not the loader's textures.
function finish(source, wrap) {
  const map = source.clone();
  map.colorSpace = SRGBColorSpace;
  if (wrap) map.wrapS = map.wrapT = wrap;
  map.anisotropy = 4;
  return map;
}

export function workshopWalls(put, height, bricks, basalt, artwork) {
  const brick = finish(bricks, RepeatWrapping);
  const stone = finish(basalt, MirroredRepeatWrapping);
  const chalk = finish(artwork);
  const iron = '#242224';

  // Measure along each wall from its centre, left to right as seen from inside.
  function wall(yaw, left, right, lamps, prints, entrance = false) {
    const rotation = [0, yaw, 0];
    const s = Math.sin(yaw), c = Math.cos(yaw);
    function place(geometry, u, y, inset, color, map, lit = true, solid = false) {
      const r = (entrance ? door.x - 0.07 : halfRoom) - inset;
      put(geometry, [c * u - s * r, y, -s * u - c * r], rotation, color, map, lit, false, solid);
    }
    function section(a, b, map, bottom = 0) {
      const w = b - a, h = height - bottom;
      const face = new PlaneGeometry(w, h, Math.ceil(w * 4), Math.ceil(h * 4));
      place(face, (a + b) / 2, bottom + h / 2, 0, '#ffffff', map);
      const { uv, color } = face.attributes;
      const tile = map === brick ? 1.86 : 5.6;
      // Bake the falloff from the pendants into the wall vertices. No extra
      // real-time lights, and the wash stops at the shop entrance.
      for (let i = 0; i < uv.count; i++) {
        const u = a + uv.getX(i) * w, y = bottom + uv.getY(i) * h;
        uv.setXY(i, (u + halfRoom) / tile, y / tile);
        const edge = Math.min(1, y, height - y, halfRoom - Math.abs(u));
        const base = (0.52 + 0.48 * edge) * (map === brick ? 1.6 : 2.25);
        let glow = 0;
        for (const [x, level] of lamps) {
          const d2 = (u - x) ** 2 + (y - level) ** 2;
          glow += (map === brick ? 1.5 : 3.4) / (0.24 + d2 * (1 + d2));
        }
        color.setXYZ(i, base + glow, base * 0.94 + glow * 0.48, base * 0.87 + glow * 0.17);
      }
      if (!bottom) place(new BoxGeometry(w, 0.094, 0.04), (a + b) / 2, 0.047, 0, iron, null, true, true);
    }
    section(-halfRoom, left, brick);
    if (entrance) {
      const a = door.z - door.half, b = door.z + door.half;
      section(left, a, stone);
      section(a, b, stone, door.height);
      section(b, right, stone);
    } else section(left, right, stone);
    section(right, halfRoom, brick);
    for (const u of [left, right]) place(new BoxGeometry(0.08, height, 0.05), u, height / 2, 0, iron);
    for (const [u, y, index] of prints) {
      // Each third of the sheet is a 2:3 chalk print on a narrow oak backing.
      place(new BoxGeometry(1.34, 1.98, 0.04), u, y, 0.02, '#ac7541', null, true, true);
      const poster = new PlaneGeometry(1.28, 1.92);
      const { uv } = poster.attributes;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (index + uv.getX(i)) / 3);
      place(poster, u, y, 0.041, '#ffedd3', chalk, false);
    }
    for (const [u, y] of lamps) {
      const drop = height - y;
      place(new CylinderGeometry(0.012, 0.012, drop, 6), u, y + drop / 2, 0.46, iron);
      place(new CylinderGeometry(0.05, 0.077, 0.16, 10), u, y + 0.16, 0.46, '#ad7140');
      place(new CylinderGeometry(0.074, 0.084, 0.04, 10), u, y + 0.085, 0.46, iron);
      const bulb = new SphereGeometry(0.105, 12, 8).scale(1, 1.23, 1);
      place(bulb, u, y - 0.025, 0.46, '#fff0ce', null, false);
      const { color, uv } = bulb.attributes;
      for (let i = 0; i < color.count; i++) {
        const amber = Math.abs(uv.getY(i) - 0.4) * 1.55;
        color.setXYZ(i, 1, 1 - amber * 0.7, 0.8 * (1 - amber));
      }
    }
  }

  wall(0, -3.5, 2.55, [[-2.86, 2.95], [0, 3.18], [2.68, 2.95]], [[-1.4, 2.54, 2], [1.4, 2.54, 0]]);
  wall(Math.PI / 2, -4.55, 4.55, [[-3, 2.8], [0, 3.16], [3, 2.8]], []);
  wall(Math.PI, -2.8, 5.15, [[-5.6, 3.04], [-0.52, 2.84], [2.88, 2.84]], [[1.18, 1.98, 1]]);
  wall(-Math.PI / 2, -0.75, 6.05, [[-4.32, 2.94], [0.24, 2.82], [5.06, 2.82]], [], true);
}
