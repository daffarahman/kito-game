import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Quaternion, Shape, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sprueDigit } from './sprueDigits.js';
import { depth, span, tabWidth } from './sprueLayout.js';
import { pieceFrame } from './fitting.js';

const quarter = Math.PI / 2;
const up = new Vector3(0, 1, 0);
const radius = 0.0037, bend = 0.02;

function rod(a, b, base, tip = base) {
  const axis = b.clone().sub(a);
  const mid = a.clone().lerp(b, 0.5);
  return new CylinderGeometry(tip, base, axis.length(), 12)
    .applyQuaternion(new Quaternion().setFromUnitVectors(up, axis.normalize()))
    .translate(mid.x, mid.y, mid.z);
}

export function sprueGeometry({ bars, height }) {
  const x = span / 2, z = depth / 2, y = height / 2;
  const pieces = [];
  function rail(x1, z1, x2, z2, r) {
    pieces.push(rod(new Vector3(x1, y, z1), new Vector3(x2, y, z2), r));
  }
  for (const s of [-1, 1]) {
    rail(bend - x, s * z, x - bend, s * z, radius);
    rail(s * x, bend - z, s * x, z - bend, radius);
  }
  for (let i = 0; i < 4; i++) {
    pieces.push(new TorusGeometry(bend, radius, 12, 10, quarter)
      .rotateZ(i * quarter).rotateX(quarter)
      .translate((i === 1 || i === 2 ? -1 : 1) * (x - bend), y, (i < 2 ? 1 : -1) * (z - bend)));
  }
  for (const [x1, z1, x2, z2] of bars) rail(x1, z1, x2, z2, 0.003);
  return mergeGeometries(pieces);
}

// Slice the mesh at each gate, taking the first edge facing its runner.
// Interpolating between vertices keeps the gate straight on long facets.
function contacts(mesh, slot, stems, tips) {
  const { rotation, center, scale } = pieceFrame(mesh, slot);
  const { attributes: { position }, index } = mesh.geometry;
  const q = new Quaternion().setFromEuler(rotation);
  const origin = new Vector3(slot.x, slot.gate.y, slot.z);
  const points = [];
  for (let i = 0; i < position.count; i++) {
    points.push(new Vector3().fromBufferAttribute(position, i).add(center).applyQuaternion(q).multiplyScalar(scale).add(origin));
  }
  const vertex = i => points[index ? index.getX(i) : i];
  const count = index?.count ?? position.count;
  // Rigging can be thinner than a pixel. Reinforce each long wire once
  // in the mould, keeping the original fine gauge for the assembled kit.
  if (/\b(aerial|wires|cables|brace)\b/.test(slot.id)) {
    const wires = [];
    for (let i = 0; i < count; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = vertex(i + j), b = vertex(i + (j + 1) % 3);
        if (a.distanceTo(b) < 0.06 * slot.size[0]) continue;
        if (wires.some(([u, v]) => Math.min(u.distanceTo(a) + v.distanceTo(b),
          u.distanceTo(b) + v.distanceTo(a)) < 0.04 * slot.size[0])) continue;
        wires.push([a, b]);
        tips.push(rod(a, b, 0.0012));
      }
    }
  }
  const p = new Vector3();
  for (const { start, end } of stems) {
    let best = Infinity;
    function consider(v) {
      const score = Math.abs(v.z - start.z) + 1.8 * Math.abs(v.x - start.x) + 0.2 * Math.abs(v.y - start.y);
      if (score < best) {
        end.copy(v);
        best = score;
      }
    }
    // Sparse parts can have an opening at the intended gate.
    for (const v of points) consider(v);
    for (let i = 0; i < count; i += 3) {
      let a = vertex(i + 2);
      for (let j = i; j < i + 3; j++) {
        const b = vertex(j);
        if ((a.x < start.x) !== (b.x < start.x)) {
          consider(p.lerpVectors(a, b, (start.x - a.x) / (b.x - a.x)));
        }
        a = b;
      }
    }
  }
}

// Keep the short, flared stubs after cutting. Cache the two shapes so
// cutting one piece never rescans the triangles of its neighbours.
export function sprueGates(tray, parts) {
  return tray.slots.map(slot => {
    const { x, top, d, size, gate } = slot;
    const stems = [];
    function stem(u, side) {
      const start = new Vector3(u, gate.y, side < 0 ? top : top + d);
      const end = new Vector3(u, gate.y, slot.z);
      stems.push({ start, end });
    }
    stem(gate.x, -1);
    if (size[0] > 0.115) {
      stem(x - size[0] * 0.29, 1);
      stem(x + size[0] * 0.29, 1);
    } else stem(x, 1);
    const stubs = [], tips = [];
    if (parts) contacts(parts[slot.id], slot, stems, tips);
    // A single selectable part can contain a whole circle of separate
    // fasteners. A fine breakaway hoop holds those pieces in register.
    if (slot.id === 'engine-fittings' || slot.id.startsWith('nuts-')) {
      const r = size[0] * (slot.id === 'engine-fittings' ? 0.47 : 0.406);
      tips.push(new TorusGeometry(r, 0.0011, 8, 48).rotateX(quarter).translate(x, gate.y, slot.z));
    }
    for (const { start, end } of stems) {
      const len = start.distanceTo(end);
      const neck = start.clone().lerp(end, 1 - Math.min(0.45, 0.012 / len));
      stubs.push(rod(start, neck, 0.00245, 0.00185));
      tips.push(rod(neck, end, 0.00185, 0.00095));
    }
    return { slot, stubs, tips };
  });
}

export function gateGeometry(gates, active) {
  return mergeGeometries(gates.flatMap(({ slot, stubs, tips }) =>
    active.includes(slot) ? stubs.concat(tips) : stubs));
}

// Batch both faces into one mesh of raised numerals. Turning the sprue
// over reverses the reading direction as well as the face normal.
export function numberFlags(tray) {
  const tabs = [], numbers = [];
  const y = tray.height / 2;
  const halfHeight = 0.0008;
  for (const { label: x, top, code } of tray.slots) {
    // Only the back edge meets the round runner. Leave the plate square.
    const z = top + 0.0095;
    tabs.push(new BoxGeometry(tabWidth(code), halfHeight * 2, 0.014).translate(x, y, z));
    const width = code.length === 3 ? 0.86 : 1;
    for (let i = 0; i < code.length; i++) {
      const offset = (i - (code.length - 1) / 2) * 0.0082 * width;
      const glyph = sprueDigit(code[i]).scale(width, 1, 1).rotateX(-quarter)
        .translate(offset, halfHeight, 0);
      numbers.push(glyph.clone().rotateZ(Math.PI).translate(x, y, z), glyph.translate(x, y, z));
    }
  }
  return { tabs: mergeGeometries(tabs), numbers: mergeGeometries(numbers) };
}

// One continuous quarter bend with rounded ends. Rotate the same mark
// into each corner without mirroring the instance or reversing its faces.
export function cornerGeometry(placement) {
  const half = placement ? 0.042 : 0.082;
  const radius = 0.48;
  const path = new Shape();
  path.absarc(radius, radius, radius + half, Math.PI, 3 * quarter);
  path.absarc(1 - half, 0, half, -quarter, quarter);
  path.absarc(radius, radius, radius - half, 3 * quarter, Math.PI, true);
  path.absarc(0, 1 - half, half, 0, Math.PI);
  path.closePath();
  return new ExtrudeGeometry(path, { depth: 1, curveSegments: 3, bevelEnabled: false })
    .rotateX(-quarter).translate(0, -0.5, 0);
}
