import { BoxGeometry, PlaneGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { texture } from './prints.js';
import { miniSize } from './layout.js';

// Shared ink artwork, drawn directly at the print resolution. The long
// pennant has a forked tail, a chequered nose and two separate speed lines.
export function minisMark(c, x, y, width) {
  c.save();
  c.translate(x, y);
  c.scale(width / 400, width / 400);
  c.transform(1, -0.047, -0.19, 1, 9, 19);
  c.fillStyle = '#09244c';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(2, 16); c.lineTo(161, 16); c.lineTo(183, 5); c.lineTo(391, 5);
  c.lineTo(374, 76); c.lineTo(156, 76); c.lineTo(69, 88);
  c.lineTo(91, 66); c.lineTo(21, 58); c.lineTo(73, 44); c.closePath();
  c.lineWidth = 15; c.strokeStyle = '#071831'; c.stroke();
  c.lineWidth = 7; c.strokeStyle = '#fff4c9'; c.stroke();
  c.fillStyle = '#e32a18'; c.fill();
  for (let i = 0; i < 3; i++) {
    c.fillStyle = i === 1 ? '#fff' : '#ffcc1d';
    c.fillRect(11 + 17 * i, 26 + 11 * i, 62 - 11 * i, 5);
  }
  c.font = 'italic 60px Impact, Arial Black, sans-serif';
  c.lineWidth = 5;
  c.strokeStyle = '#821419';
  c.strokeText('Kito Minis', 69, 65, 262);
  c.fillStyle = '#ffef47';
  c.fillText('Kito Minis', 69, 62, 262);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
    c.fillStyle = (i+j)%2 ? '#111e31' : '#fffbdd';
    c.fillRect(341 + i * 11 - j * 2, 19 + j * 11, 11.5, 11.5);
  }
  c.restore();
}

export function miniCard(kit, image, i) {
  return texture(256, 368, (c, w, h) => {
    const car = kit.category === 'car';
    const band = car ? '#126ccb' : i % 2 ? '#09858c' : '#db431b';
    c.fillStyle = '#072f7a'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#0b74d8'; c.fillRect(0, 23, w, 67);
    c.fillStyle = '#f3eee4'; c.fillRect(0, car ? 158 : 88, w, h);
    c.fillStyle = '#071834'; c.fillRect(99, 6, 58, 10); c.fillRect(119, 3, 18, 6);
    if (car) c.drawImage(image, 0, 110, 800, 370, 0, 68, 256, 118);
    else c.drawImage(image, 0, 100, 800, 400, 0, 69, 256, 128);
    c.fillStyle = '#fff9e4'; c.font = '900 13px Arial';
    c.fillText('3+', 8, 16); c.fillText('0' + (i + 1) + '/08', 209, 16);
    minisMark(c, 7, 18, 243);
    c.fillStyle = band; c.fillRect(0, 323, w, 45);
    c.fillStyle = '#ffda25'; c.fillRect(0, 318, w, 5);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'italic 900 20px Arial';
    c.fillText(kit.name.toUpperCase(), 128, 345, 235);
    c.font = 'bold 12px monospace'; c.fillText(car ? 'STREET SERIES' : 'FLIGHT SERIES', 128, 361);
    c.lineWidth = 4; c.strokeStyle = '#3449697f';
    c.beginPath(); c.roundRect(8, car ? 191 : 98, 240, car ? 120 : 213, 14); c.stroke();
  });
}

// The real showcase meshes sit inside a separate faceted plastic moulding.
// World units are baked into each part so all instances share one transform.
export function blisterParts(kit, source) {
  const car = kit.category === 'car';
  const [w, h, d] = miniSize;
  const y = car ? 0.155 : 0.217;
  const card = new BoxGeometry(w, h, 0.009).translate(0, h / 2, -d / 2 + 0.005);
  const toy = source.clone();
  if (car) toy.rotateY(Math.PI / 2);
  else toy.rotateX(Math.PI / 2).rotateZ(-0.57);
  toy.computeBoundingBox();
  const { min, max } = toy.boundingBox;
  const scale = Math.min(0.262 / (max.x - min.x), (car ? 0.119 : 0.218) / (max.y - min.y), 0.129 / (max.z - min.z));
  toy.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2);
  toy.scale(scale, scale, scale).translate(0, y, -0.002);
  const cover = new RoundedBoxGeometry(0.321, car ? 0.163 : 0.283, 0.156, 1, 0.024).translate(0, y, 0);
  const gloss = new PlaneGeometry(0.25, 0.008).translate(0, y + (car ? 0.072 : 0.131), 0.076);
  return { card, toy, cover, gloss };
}
