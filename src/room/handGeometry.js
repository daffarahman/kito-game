import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

// Cross sections run from the forearm to the fingertips, in centimetres.
// Both poses use the same rings so the fingers can close around a prop.
function hand(grip) {
  const positions = [], colors = [], indices = [];
  const skin = new Color('#dc936d'), blush = new Color('#cf7b5f'), nail = new Color('#edb398');
  const sides = 10;
  function loft(rings, yaw = 0, roll = 0) {
    const first = positions.length / 3;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [x, y, z, w, h, tint = skin, bend = 0] of rings) {
      const start = positions.length / 3;
      for (let i = 0; i < sides; i++) {
        const a = (i + 0.5) * Math.PI * 2 / sides;
        const u = Math.cos(a) * w, v = Math.sin(a) * h;
        const dx = u * Math.cos(roll) - v * Math.sin(roll);
        const dy = v * Math.cos(roll) + u * Math.sin(roll);
        const dz = -dy * Math.sin(bend);
        positions.push(x + dx * c + dz * s, y + dy * Math.cos(bend), z + dz * c - dx * s);
        const shade = 0.87 + 0.13 * Math.sin(a);
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
        if (start === first) continue;
        const j = start + i, k = start + (i + 1) % sides;
        indices.push(j - sides, j, k - sides, j, k, k - sides);
      }
    }
    const last = positions.length / 3 - sides;
    for (let i = 1; i < sides - 1; i++) {
      indices.push(first, first + i, first + i + 1, last, last + i + 1, last + i);
    }
  }

  loft([
    [0, 0, 4, 3.3, 2.6, blush], [0, 0, 0, 3.05, 2.25], [0, 0, -2.5, 3.55, 2.25],
    [-0.2, -0.12, -5, 4.35, 2.15], [0, 0, -7.8, 4.56, 1.83],
    [-0.45, 0.1, -9, 3.94, 1.56], [-1, 0, -9.9, 2.45, 1.1, blush],
  ]);

  // Offset knuckles and progressively curl the shorter fingers.
  function finger(x, y, z, length, radius, curl) {
    const rings = [[x, y, z + 1.3, radius, radius], [x, y, z, radius, radius, blush]];
    function joint(fraction, angle, width, tint) {
      x += x * fraction * (0.16 - grip * 0.17);
      y -= Math.sin(angle) * fraction * length;
      z -= Math.cos(angle) * fraction * length;
      rings.push([x, y, z, radius * width, radius * width, tint, angle]);
    }
    joint(0.43, curl + grip * 0.27, 0.94, skin);
    joint(0.32, curl * 2 + 0.24 + grip * 0.95, 0.82, skin);
    const tip = curl * 2.5 + 0.42 + grip * 1.35;
    joint(0.18, tip, 0.74, blush);
    joint(0.07, tip, 0.48, blush);
    loft(rings);
    const cy = Math.cos(tip), sy = Math.sin(tip);
    loft([1.65, 1.38, 0.58, 0.42].map((d, i) => [
      x, y + sy * d + cy * radius * 0.71, z + cy * d - sy * radius * 0.71,
      (i === 0 || i === 3 ? 0.38 : 0.59) * radius, 0.12, nail, tip,
    ]));
  }
  finger(-2.97, 0.12, -9, 7.8, 1.1, 0.09);
  finger(-0.88, 0.28, -9.45, 8.45, 1.12, 0.2);
  finger(1.22, 0.06, -9, 7.83, 1.05, 0.31);
  finger(3.08, -0.34, -8.2, 6.4, 0.94, 0.44);

  const reach = grip * 2;
  loft([
    [-1.95, -0.44, -2.1, 1.5, 1.25], [-2.77, -0.86, -4, 2.2, 1.9],
    [-4.25, -1.16 - grip * 0.54, -5.9 + grip * 0.61, 1.85, 1.53],
    [-5.55 + grip * 0.5, -1.65 - grip * 1.37, -7.32 + grip * 0.98, 1.44, 1.32, blush],
    [-6.65 + grip, -2.46 - reach, -9.52 + reach, 1.28, 1.21],
    [-7.1 + grip, -2.84 - reach, -11.52 + reach, 1.16, 1.14],
    [-7.1 + grip, -2.91 - reach, -12.2 + reach, 0.79, 0.83, blush],
    [-7 + grip, -2.94 - reach, -12.45 + reach, 0.48, 0.5, blush],
  ], 0.42, 1.04);
  loft([
    [-7.68 + grip, -2.09 - reach, -9.98 + reach, 0.45, 0.08, nail],
    [-7.81 + grip, -2.14 - reach, -10.29 + reach, 0.76, 0.16, nail],
    [-8.04 + grip, -2.29 - reach, -11.39 + reach, 0.72, 0.15, nail],
    [-8.04 + grip, -2.33 - reach, -11.6 + reach, 0.49, 0.08, nail],
  ], 0.2, 1.04);

  const cuff = new Color('#202932'), stripe = new Color('#efa33e'), fabric = new Color('#345468');
  loft([
    // Extend past the frustum even when the player pushes a prop far away.
    [0, 0, 320, 5.2, 5, fabric], [0, 0, 16, 5.45, 5.2, fabric],
    [0, 0, 10, 5.1, 4.9, fabric], [0, 0, 7.8, 5.5, 5.2, fabric],
    [0, 0, 6.1, 4.8, 4.6, fabric], [0, 0, 6, 4.23, 4, cuff],
    [0, 0, 4.4, 4.05, 3.88, cuff], [0, 0, 4.38, 4.05, 3.88, stripe],
    [0, 0, 3.62, 4, 3.83, stripe], [0, 0, 3.6, 4, 3.83, cuff],
    [0, 0, 1.5, 3.93, 3.73, cuff], [0, 0, 1.1, 3.53, 3.37, cuff],
  ]);
  return { positions, colors, indices };
}

export function handGeometry() {
  const { positions, colors, indices } = hand(0);
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.morphAttributes.position = [new Float32BufferAttribute(hand(1).positions, 3)];
  geometry.computeVertexNormals();
  return geometry;
}
