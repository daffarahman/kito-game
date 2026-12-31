import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Path, Shape } from 'three';

const quarter = Math.PI / 2;
export const railWidth = 0.018;
export const railTop = 0.025;

function roundedRect(path, x, y, halfDepth, radius) {
  const right = x - radius, top = y + halfDepth - radius, bottom = y - halfDepth + radius;
  path.absarc(right, top, radius, 0, quarter);
  path.absarc(-right, top, radius, quarter, Math.PI);
  path.absarc(-right, bottom, radius, Math.PI, 3 * quarter);
  path.absarc(right, bottom, radius, 3 * quarter, 2 * Math.PI);
  path.closePath();
  return path;
}

// Cut one opening per row out of a single moulding. The runners stay
// centred on the existing part grid, including on partially empty sprues.
export function sprueGeometry(rows) {
  const step = 0.32 / rows;
  const half = railWidth / 2;
  const bevel = 0.001;
  const shape = roundedRect(new Shape(), 0.331 - bevel, 0, 0.16 + half - bevel, 0.029);
  for (let row = 0; row < rows; row++) {
    const y = 0.16 - (row + 0.5) * step;
    shape.holes.push(roundedRect(new Path(), 0.331 - railWidth + bevel, y,
      step / 2 - half + bevel, 0.013));
  }
  const depth = 0.014 - 2 * bevel;
  return new ExtrudeGeometry(shape, {
    depth, curveSegments: 5, bevelSegments: 1, bevelSize: bevel, bevelThickness: bevel,
  }).rotateX(-quarter).translate(0, railTop - depth - bevel, 0);
}

// Pack just the printable faces into a small texture. The transparent
// gaps between rows need neither pixels nor a draw call per label.
export function railPrintGeometry(rows) {
  const vertices = [], uv = [], indices = [];
  const half = railWidth / 2 - 0.001;
  for (let row = 0; row <= rows; row++) {
    const z = (row / rows - 0.5) * 0.32;
    const i = row * 4;
    for (const side of [0, 1]) {
      const v = 1 - (row + side) / (rows + 1);
      const edge = z + (side ? half : -half);
      vertices.push(-0.332, railTop, edge, 0.332, railTop, edge);
      uv.push(0, v, 1, v);
    }
    indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return geometry;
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
