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
  function wall(yaw, left, right, lamps, prints, entrance = false, bay = null) {
    const half = bay ? bay.width / 2 : halfRoom;
    const top = bay?.height ?? height;
    const rotation = [0, yaw, 0];
    const s = Math.sin(yaw), c = Math.cos(yaw);
    function place(geometry, u, y, inset, color, map, lit = true, solid = false) {
      const r = (entrance ? door.x - 0.07 : halfRoom) - inset;
      const pos = bay ? [bay.x + c*u + s*inset, bay.y + y, bay.z - s*u + c*inset] :
        [c * u - s * r, y, -s * u - c * r];
      put(geometry, pos, rotation, color, map, lit, false, solid && !bay);
    }
    function section(a, b, map, bottom = 0) {
      if (b <= a) return;
      const w = b - a, h = top - bottom;
      const face = new PlaneGeometry(w, h, Math.ceil(w * 4), Math.ceil(h * 4));
      place(face, (a + b) / 2, bottom + h / 2, 0, '#ffffff', map);
      const { uv, color } = face.attributes;
      const tile = map === brick ? 1.86 : 5.6;
      // Bake the falloff from the pendants into the wall vertices. No extra
      // real-time lights, and each wall has its own pool of warm light.
      for (let i = 0; i < uv.count; i++) {
        const u = a + uv.getX(i) * w, y = bottom + uv.getY(i) * h;
        uv.setXY(i, (u + halfRoom) / tile, y / tile);
        const edge = Math.min(1, y, top - y, half - Math.abs(u));
        const base = (0.35 + 0.65 * edge) * (map === brick ? 1.6 : 2.25);
        let glow = 0;
        for (const [x, level] of lamps) {
          const d2 = (u - x) ** 2 + (y - level) ** 2;
          glow += (map === brick ? 5.6 : 10.8) / (0.24 + d2 * (1 + d2));
        }
        color.setXYZ(i, base + glow, base * 0.94 + glow * 0.42, base * 0.87 + glow * 0.145);
      }
      if (!bottom) place(new BoxGeometry(w, 0.094, 0.04), (a + b) / 2, 0.047, 0, iron, null, true, true);
    }
    section(-half, left, brick);
    const centerMap = bay ? brick : stone;
    if (entrance) {
      const center = bay ? bay.z - door.z : door.z;
      const a = center - door.half, b = center + door.half;
      section(left, a, centerMap);
      section(a, b, centerMap, door.height);
      section(b, right, centerMap);
    } else section(left, right, centerMap);
    section(right, half, brick);
    if (!bay) for (const u of [left, right]) place(new BoxGeometry(0.08, top, 0.05), u, top / 2, 0, iron);
    for (const [u, y, index] of prints) {
      // Each third of the sheet is a 2:3 chalk print on a narrow oak backing.
      place(new BoxGeometry(1.34, 1.98, 0.04), u, y, 0.02, '#ac7541', null, true, true);
      const poster = new PlaneGeometry(1.28, 1.92);
      const { uv } = poster.attributes;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (index + uv.getX(i)) / 3);
      place(poster, u, y, 0.041, '#ffedd3', chalk, false);
    }
    for (const [u, y] of lamps) {
      const drop = top - y;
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

  // Reuse the workshop's masonry, scale, edge falloff, prints and lamp
  // fittings for the store. Each bay is placed by its floor midpoint.
  return (x, y, z, yaw, width, height, { lamps = [], prints = [], entrance = false } = {}) =>
    wall(yaw, -width / 2, width / 2, lamps, prints, entrance, { x, y, z, width, height });
}
