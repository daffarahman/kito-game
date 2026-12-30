import { RepeatWrapping } from 'three';
import { print, speckle } from '../surfaces.js';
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
  const map = print(width, height, (c, w, h) => {
    draw(c, w, h);
    speckle(c, w, h, 24);
  });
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
    fill(c, '#535e5a', 0, 0, w, h);
    fill(c, '#24282a', 0, 0, 64, 1);
    fill(c, '#24282a', 0, 0, 1, 64);
    grain(c, w, h, 1);
  }, 10, 12);
  const enamel = print(128, 128, (c, w, h) => {
    fill(c, '#fafafa', 0, 0, w, h);
    speckle(c, w, h, 5);
  });
  return { laminate, ceiling, enamel };
}

const type = '"Barlow Semi Condensed", sans-serif';

// Print on clear canvases. Only the letters should cover the wall or aisle.
function lettering(w, h, draw) {
  const map = print(w, h, draw);
  map.userData.lettering = true;
  return map;
}

export function marquee(wordmark) {
  return lettering(2048, 304, c => {
    c.drawImage(wordmark, 45, 58, 525, 175);
    c.letterSpacing = '6px';
    text(c, '#ffffff', '700 175px ' + type, shopName.replace(/^Kito /, '').toUpperCase(), 1326, 211, 1360);
  });
}

export function checkoutLogo(wordmark) {
  return lettering(1920, 640, (c, w, h) => c.drawImage(wordmark, 0, 0, w, h));
}

export function department(name) {
  return lettering(1024, 176, (c, w) => {
    c.letterSpacing = '3px';
    text(c, '#ffffff', '700 124px ' + type, name, w / 2, 131, w - 72);
  });
}
