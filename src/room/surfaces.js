import { kitBlue, kitMark, kitWhite } from '../kitCover.js';
import { CanvasTexture, MirroredRepeatWrapping, RepeatWrapping, SRGBColorSpace } from 'three';

function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function print(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // Rasterize once on the CPU, then upload.
  draw(canvas.getContext('2d', { willReadFrequently: true }), width, height);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Keep wear fixed to the material, including in photos and at native resolution.
export function speckle(c, w, h, strength) {
  const rng = randomStream(103 * w + h);
  const image = c.getImageData(0, 0, w, h);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const delta = (rng() + rng() - 1) * strength;
    for (let j = 0; j < 3; j++) data[i + j] += delta;
  }
  c.putImageData(image, 0, 0);
}

// Neutral paint grain for tinted props. The coarser scuffs survive mipmapping.
export function wornPaint() {
  const map = print(128, 128, (c, w, h) => {
    const rng = randomStream(37);
    fill(c, '#e0e0e0', 0, 0, w, h);
    for (let i = 0; i < 380; i++) {
      const size = 2 + rng() * 12;
      fill(c, i % 2 ? '#422f2317' : '#ffffff60', rng() * w, rng() * h, size, size * rng());
    }
    for (let i = 0; i < 450; i++) {
      const x = Math.floor(rng() * w), y = Math.floor(rng() * h);
      fill(c, '#24211f52', x, y, 1 + Math.floor(rng() ** 6 * 10), 1);
      fill(c, '#ffffffad', x, y + 1, 1, 1);
    }
    speckle(c, w, h, 57);
  });
  map.wrapS = map.wrapT = RepeatWrapping;
  return map;
}

function fill(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function border(ctx, color, w, h, inset, line) {
  ctx.lineWidth = line;
  ctx.strokeStyle = color;
  ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
}

export function sign(text, bg = '#191b1d', ink = '#fffdf5') {
  return print(384, 52, (c, w, h) => {
    fill(c, bg, 0, 0, w, h);
    border(c, ink + '80', w, h, 2, 1);
    c.textAlign = 'center';
    c.fillStyle = ink;
    c.font = 'bold 40px monospace';
    const title = text.toUpperCase();
    c.fillText(title.length < 8 ? title.split('').join(' ') : title, w / 2, 40, w - 24);
  });
}

// Extract before mipmapping so the studio finishes cannot bleed into one another.
export function samples(atlas) {
  const side = atlas.width / 2;
  function tile(x, y, detail) {
    return print(256, 256, (c, w, h) => {
      c.drawImage(atlas, x * side + 2, y * side + 2, side - 4, side - 4, 0, 0, w, h);
      detail?.(c, w, h);
    });
  }
  const floor = tile(0, 0, (c, w, h) => {
    border(c, '#34373b86', w, h, 0, 2);
    border(c, '#ffffff45', w, h, 1, 1);
  });
  floor.wrapS = floor.wrapT = MirroredRepeatWrapping;
  const wall = tile(1, 0, (c, w, h) => {
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, '#242b343d');
    shade.addColorStop(0.32, '#26344300');
    shade.addColorStop(0.72, '#26344300');
    shade.addColorStop(1, '#242b344f');
    fill(c, shade, 0, 0, w, h);
  });
  const drawers = tile(0, 1, (c, w) => {
    for (let y = 0; y < 256; y += 64) {
      fill(c, '#101215', 0, y, w, 3);
      fill(c, '#121416', 52, y + 5, 152, 10);
      fill(c, '#868888', 52, y + 5, 152, 2);
    }
  });
  return { floor, wall, drawers, metal: tile(0, 1), laminate: tile(1, 1) };
}

export function mat(laminate) {
  return print(768, 480, (c) => {
    const w = 1536, h = 960;
    c.scale(0.5, 0.5);
    fill(c, '#387568', 0, 0, w, h);
    const rand = randomStream(186);
    for (let i = 0; i < 120; i++) {
      const x = 200 + rand() * 950, y = 100 + rand() * 700;
      c.strokeStyle = i % 3 ? '#07191750' : '#d9f5bc50';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + rand() * 320 - 140, y + rand() * 320 - 140);
      c.stroke();
    }
    for (let i = 0; i < 46; i++) {
      const strong = i % 5 === 0;
      const col = strong ? '#dcf1ca8c' : '#cee4bf47';
      const x = 48 + i * 32;
      if (x < w) fill(c, col, x, 32, strong ? 4 : 2, h - 64);
      if (x < h) fill(c, col, 32, x, w - 64, strong ? 4 : 2);
      c.fillStyle = '#dcf1ca';
      c.font = '16px monospace';
      if (strong) c.fillText(i, x - 7, 24);
    }
    c.strokeStyle = '#d6e8b15c';
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.moveTo(48, h - 48);
      c.lineTo(48 + 800 * Math.cos(i * Math.PI / 12), h - 48 - 800 * Math.sin(i * Math.PI / 12));
      c.stroke();
    }
    border(c, '#d8e6bc', w, h, 30, 2);
    fill(c, '#387568', 1184, 819, 320, 110);
    c.fillStyle = '#daebc4';
    c.font = 'bold 40px monospace';
    c.fillText('KITO   A2', 1228, 880);
    c.font = '16px monospace';
    c.fillText('SELF-HEALING CUTTING MAT', 1228, 908);
    c.globalCompositeOperation = 'multiply';
    c.drawImage(laminate.image, 0, 0, w, h);
  });
}

export function paintLabel() {
  return print(192, 32, (c, w, h) => {
    fill(c, '#eee4c9', 0, 0, w, h);
    fill(c, '#212326', 0, 0, w, 7);
    fill(c, '#a03c2c', 0, h - 5, w, 3);
    c.textAlign = 'center';
    c.font = '900 18px sans-serif';
    c.fillStyle = '#1b302e';
    c.fillText('KITO', 96, 23);
    for (const x of [8, 134]) {
      for (let i = 0; i < 4; i++) fill(c, '#5f574e', x, 7 + i * 5, 46 - (i % 3) * 6, 2);
    }
  });
}

export function boxLabel(model, mark) {
  return print(384, 68, (c, w, h) => {
    kitMark(c, mark, 72, h);
    fill(c, kitWhite, 72, 0, w - 72, h);
    c.fillStyle = kitBlue;
    c.font = 'bold 22px sans-serif';
    c.fillText(model.name.toUpperCase(), 84, 32, 228);
    c.font = 'bold 12px monospace';
    c.fillText('MODEL KIT   /   ' + model.partIds.length + ' PARTS', 85, 51);
    const rand = randomStream(model.partIds.length);
    for (let x = 326; x < 374; x += 2 + Math.floor(rand() * 3)) {
      fill(c, kitBlue, x, 10, 1 + Math.floor(rand() * 2), 36);
    }
  });
}

export function shade() {
  return print(128, 128, (c, w, h) => {
    const shadow = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    shadow.addColorStop(0, '#201410ba');
    shadow.addColorStop(0.6, '#20141066');
    shadow.addColorStop(1, '#20141000');
    fill(c, shadow, 0, 0, w, h);
  });
}
