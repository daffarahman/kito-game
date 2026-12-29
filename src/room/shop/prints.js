import { NearestFilter, RepeatWrapping } from 'three';
import { print } from '../surfaces.js';
import { shopName } from './layout.js';

export const chalk = '#f7f7f7', graphite = '#515151', charcoal = '#212121', ink = '#121212';
const fill = (c, color, ...rect) => { c.fillStyle = color; c.fillRect(...rect); };
function text(c, color, font, title, x, y, width) {
  c.fillStyle = color;
  c.font = font;
  c.textAlign = 'center';
  c.fillText(title, x, y, width);
}

export function texture(width, height, draw, u = 1, v = 1) {
  const map = print(width, height, draw);
  map.magFilter = NearestFilter;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(u, v);
  return map;
}

export function finishes() {
  let seed = 13;
  const noise = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296;
  const grain = (c, w, h, streak) => {
    for (let i = 0; i < 2100; i++) {
      fill(c, i % 2 ? '#12121219' : '#ffffff1b', noise() * w, noise() * h, 1 + noise() * streak, 1);
    }
  };
  const laminate = texture(128, 32, (c, w, h) => {
    fill(c, '#b1b1b1', 0, 0, w, h);
    grain(c, w, h, 24);
    for (let i = 0; i < 4; i++) fill(c, '#30303033', 0, i * 8, 128, 1);
  });
  const ceiling = texture(64, 64, (c, w, h) => {
    fill(c, '#dbdbdb', 0, 0, w, h);
    fill(c, '#969696', 0, 0, 64, 1);
    fill(c, '#969696', 0, 0, 1, 64);
    grain(c, w, h, 1);
  }, 10, 12);
  return { laminate, ceiling };
}

export function marquee(mark) {
  return texture(1024, 152, (c, w, h) => {
    fill(c, charcoal, 0, 0, w, h);
    fill(c, '#d43421', 0, 0, 320, h);
    c.globalCompositeOperation = 'destination-out';
    c.drawImage(mark, 20, 23, 280, 102);
    c.globalCompositeOperation = 'destination-over';
    fill(c, chalk, 0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    text(c, chalk, '900 70px Arial', shopName.replace(/^Kito /, '').toUpperCase(), 672, 101, 637);
  });
}

export function department(number, name, bg = charcoal) {
  return texture(384, 64, (c, w, h) => {
    fill(c, bg, 0, 0, w, h);
    fill(c, chalk, 0, 0, 74, h);
    text(c, bg, '900 40px Arial', number, 37, 46, 65);
    text(c, chalk, '900 35px Arial', name, 229, 45, 280);
  });
}

export function bookPoster(image, model, bg) {
  return texture(192, 244, (c, w, h) => {
    fill(c, chalk, 0, 0, w, h);
    fill(c, bg, 5, 5, 182, 234);
    text(c, chalk, 'italic 900 30px Arial', 'MODEL CLUB', 96, 36, 174);
    c.drawImage(image, 5, 46, 182, 123);
    text(c, chalk, '900 20px Arial', model, 96, 194, 172);
    text(c, chalk, 'bold 12px monospace', 'BROOKLYN  /  N.Y.', 96, 224, 165);
  });
}
