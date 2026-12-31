// Only the lower 400 rows of the 800 × 500 sheets are artwork. The original
// lettering above it never goes to print, even on the smaller book covers.
export const kitBlue = '#103677';
export const kitYellow = '#ffda35';
export const kitWhite = '#ffffff';
export const boxType = '"Fredoka", sans-serif';
export const bookType = '"Newsreader", Georgia, serif';

// The series number goes on the assembly manual. Focus sets the horizontal
// crop for magazine covers.
const series = {
  'space-shuttle-nasa-transport': ['01', 'Space Shuttle', 'orbit', 0],
  'messerchmit-bf-109': ['02', 'Messerschmitt Bf 109', 'alpine', 8],
  'curtiss-p40': ['03', 'Curtiss P-40B', 'tiger', 0],
  'sopwith-camel': ['04', 'Sopwith Camel', 'linen', 64],
  'su-27': ['05', 'Su-27SM Flanker', 'arctic', 92],
  'grumman-f6f': ['06', 'F6F-5 Hellcat', 'pacific', 84],
  'nissan-z-proto': ['07', 'Nissan Z Proto', 'tokyo', 100],
  'nissan-skyline-r34-gtr': ['08', 'Skyline R34 GT-R', 'bayside', 0],
};

export function kitInfo(model) {
  const [number, title, paint, focus] = series[model.slug] ?? ['', model.name, null, 50];
  return { number, title, paint, focus, parts: model.partIds.length + ' parts' };
}

// Reduce the whole type size for long names, preserving the letter shapes.
export function printText(c, text, x, y, width, size, family = boxType, weight = 600) {
  c.font = weight + ' ' + size + 'px ' + family;
  const measured = c.measureText(text).width;
  if (measured > width) c.font = weight + ' ' + Math.floor(size * width / measured) + 'px ' + family;
  c.fillText(text, x, y);
}

// Stencil the SVG on a blank canvas, then fill the sheet behind it.
export function kitMark(c, mark, width, height, ink = kitYellow, paper = kitBlue) {
  c.save();
  const w = width * 0.76;
  const h = w * 366 / 1012;
  c.drawImage(mark, (width - w) / 2, (height - h) / 2, w, h);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = ink;
  c.fillRect(0, 0, width, height);
  c.globalCompositeOperation = 'destination-over';
  c.fillStyle = paper;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.restore();
}

export function printNumber(c, number, x, y, size) {
  if (!number) return;
  c.save();
  c.fillStyle = kitYellow;
  c.fillRect(x, y, size, size);
  c.textAlign = 'center';
  c.fillStyle = kitBlue;
  printText(c, number, x + size / 2, y + size * 0.7, size * 0.8, size * 0.6);
  c.restore();
}

export function drawKitCover(canvas, model, art, mark) {
  const c = canvas.getContext('2d');
  const { title, parts } = kitInfo(model);
  c.clearRect(0, 0, 800, 500);
  c.save();
  kitMark(c, mark, 168, 100, kitBlue, kitWhite);
  c.fillStyle = kitBlue;
  printText(c, title, 176, 50, 604, 48);
  printText(c, parts, 176, 84, 604, 26, boxType, 400);
  c.drawImage(art, 0, 100, 800, 400, 0, 100, 800, 400);
  c.restore();
  return canvas;
}
