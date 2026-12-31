import { BoxGeometry, PlaneGeometry } from 'three';
import { bookType, boxType, drawKitCover, kitBlue, kitInfo, kitWhite, printText } from '../../kitCover.js';
import { paintKits } from '../../paintKits.js';
import { print } from '../surfaces.js';

// One texture per kit for the shelf, the workshop and the lifted lid.
// Side labels have their own proportions and a gutter for mipmapping.
const carton = {
  width: 800, height: 608,
  face: [0, 0, 800, 500], long: [0, 504, 400, 100], end: [404, 504, 250, 100],
};
const book = {
  width: 320, height: 512,
  face: [0, 0, 320, 420], spine: [0, 424, 320, 56], paper: [0, 484, 320, 28],
};

export function cartonPrint(model, art, mark) {
  const { title, parts } = kitInfo(model);
  return print(carton.width, carton.height, c => {
    drawKitCover(c.canvas, model, art, mark);
    c.fillStyle = kitBlue;
    const [x, y, width] = carton.long;
    printText(c, title, x + 16, y + 48, width - 32, 32);
    printText(c, parts, x + 16, y + 76, width - 32, 20, boxType, 400);
    const [endX, endY, endWidth] = carton.end;
    printText(c, title, endX + 12, endY + 46, endWidth - 24, 24);
    printText(c, parts, endX + 12, endY + 70, endWidth - 24, 16, boxType, 400);
  });
}

export function bookPrint(model, art) {
  const { title, paint, focus } = kitInfo(model);
  const set = paintKits.find(kit => kit.id === paint);
  return print(book.width, book.height, (c, w, h) => {
    c.imageSmoothingQuality = 'high';
    c.fillStyle = kitWhite;
    c.fillRect(0, 0, w, h);
    c.fillStyle = kitBlue;
    c.textAlign = 'center';
    printText(c, 'Scale Monthly', w / 2, 47, w - 24, 40, bookType);
    c.textAlign = 'left';

    // Crop the painting around the subject, without the box masthead.
    const crop = 400 * w / 240;
    c.drawImage(art, (800 - crop) * focus / 100, 100, crop, 400, 0, 64, w, 240);
    printText(c, title, 16, 348, 288, 34, bookType);
    printText(c, set ? 'Paint guide · ' + set.name : 'Build and paint guide', 16, 378, 288, 20, bookType);
    if (set) {
      const swatch = w / set.jars.length;
      set.jars.forEach(({ color }, i) => {
        c.fillStyle = color;
        c.fillRect(i * swatch, 396, swatch, 24);
      });
    }

    const [, y, , height] = book.spine;
    c.fillStyle = kitBlue;
    c.fillRect(0, y, w, height);
    c.fillStyle = kitWhite;
    printText(c, title, 12, y + 38, w - 24, 26, bookType);
    c.fillStyle = '#e8e4d9';
    for (let i = book.paper[1]; i < h; i += 4) c.fillRect(0, i, w, 3);
  });
}

// Map faces in print coordinates, turning the text on vertical edges.
function wrap(shape, atlas, side) {
  const { uv, normal } = shape.attributes;
  for (let i = 0; i < uv.count; i++) {
    const nx = normal.getX(i), ny = normal.getY(i);
    const [x, y, w, h] = nx || ny ? side(nx, ny) : atlas.face;
    const u = uv.getX(i), v = uv.getY(i);
    const across = nx ? v : u, down = nx ? u : 1 - v;
    uv.setXY(i, (x + 1 + across * (w - 2)) / atlas.width, 1 - (y + 1 + down * (h - 2)) / atlas.height);
  }
  return shape;
}

export const cartonMesh = () => wrap(new BoxGeometry().translate(0, 0.5, 0), carton, nx => nx ? carton.end : carton.long);
export const lidMesh = () => wrap(new PlaneGeometry(), carton);
export const bookMesh = () => wrap(new BoxGeometry().translate(0, 0.5, 0), book, nx => nx < 0 ? book.spine : book.paper);
