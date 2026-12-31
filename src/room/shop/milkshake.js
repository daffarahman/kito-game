import { CatmullRomCurve3, CylinderGeometry, LatheGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { print, speckle } from '../surfaces.js';
import { mug } from './stock.js';

// Hand-letter the same round seal for the curved glass and the dispenser.
function seal(c) {
  c.save();
  c.translate(128, 128);
  c.rotate(-0.11);
  c.fillStyle = '#ffa62c';
  c.strokeStyle = '#742415';
  c.beginPath();
  c.arc(0, 0, 119, 0, 2 * Math.PI);
  c.fill();
  c.lineWidth = 8;
  c.beginPath();
  c.arc(0, 0, 103, -1.38, 4.52);
  c.stroke();
  c.lineCap = c.lineJoin = 'round';
  // Nice Milk
  c.translate(2, -9);
  c.stroke(new Path2D('M -80 0 Q -62 15 -48 -55 C -48 -75 -84 -49 -69 -36 M -48 -55 L -29 1 Q -18 -68 1 -57'));
  c.stroke(new Path2D('M -5 -29 Q -22 19 11 -12 M 0 -44 L 1 -46 M 34 -23 C 40 -47 4 -29 11 -4 Q 20 10 43 -13 C 69 -17 66 -40 52 -30 C 34 -19 37 20 76 -12'));
  c.translate(3, 67);
  c.stroke(new Path2D('M -85 1 Q -62 12 -46 -53 L -47 1 L -14 -49 Q -37 25 -7 -5 M -46 -53 C -45 -78 -93 -45 -67 -36'));
  c.stroke(new Path2D('M 1 -27 Q -11 21 19 -11 C 65 -85 23 -67 16 -11 Q 10 14 38 -10 L 48 -53 L 35 3 M 41 -12 Q 72 -51 66 -30 Q 63 -18 43 -12 Q 54 15 72 -11 M 5 -43 L 6 -45'));
  c.lineWidth = 5;
  c.stroke(new Path2D('M -9 -157 Q -24 -180 -6 -171 L 1 -165 Q 12 -188 13 -168 L 10 -158'));
  c.restore();
}

export function milkLogo() {
  return print(256, 256, seal);
}

export function milkshakeArt() {
  const { radius: r, height: h } = mug;
  const wall = new LatheGeometry([[0, 0], [r - 0.004, 0], [r, 0.006], [r, h - 0.004],
    [r - 0.002, h], [r - 0.005, h - 0.002], [r - 0.005, 0.021], [r - 0.009, 0.016], [0, 0.016]]
    .map(([radius, y]) => new Vector2(radius, y)), 32);
  const grip = new CatmullRomCurve3([[-0.06, 0.235], [-0.105, 0.237], [-0.124, 0.221],
    [-0.127, 0.137], [-0.11, 0.084], [-0.061, 0.06]].map(([x, y]) => new Vector3(x, y, 0)));
  const glass = mergeGeometries([wall, new TubeGeometry(grip, 22, 0.009, 10)]);
  const badge = new CylinderGeometry(r + 0.0007, r + 0.0007, 0.123, 22, 1, true, -0.78, 1.9);
  const logo = milkLogo();
  const shake = print(256, 256, (c, w, h) => {
    const milk = c.createLinearGradient(0, 0, 0, h);
    milk.addColorStop(0, '#fff3db');
    milk.addColorStop(0.13, '#f7e3cc');
    milk.addColorStop(0.15, '#e3b8a7');
    milk.addColorStop(1, '#c79791');
    c.fillStyle = milk;
    c.fillRect(0, 0, w, h);
    speckle(c, w, h, 12);
  });
  return { glass, badge, logo, shake };
}
