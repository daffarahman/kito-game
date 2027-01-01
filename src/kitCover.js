// Shared by the full-size kit photos and the lightweight shop miniatures.
export const kitGold = '#ad7330';
export const kitBlue = '#103677';
export const kitYellow = '#ffda35';
export const kitWhite = '#ffffff';
export const boxType = '"Fredoka", sans-serif';
export const bookType = '"Newsreader", Georgia, serif';

const series = {
  'space-shuttle-nasa-transport': ['Space Shuttle', 'orbit'],
  'messerchmit-bf-109': ['Messerschmitt Bf 109', 'alpine'],
  'curtiss-p40': ['Curtiss P-40B', 'tiger'],
  'sopwith-camel': ['Sopwith Camel', 'linen'],
  'su-27': ['Su-27SM Flanker', 'arctic'],
  'grumman-f6f': ['F6F-5 Hellcat', 'pacific'],
  'nissan-z-proto': ['Nissan Z Proto', 'tokyo'],
  'nissan-skyline-r34-gtr': ['Skyline R34 GT-R', 'bayside'],
};

export function kitInfo(model) {
  const [title, paint] = series[model.slug] ?? [model.name, null];
  return { title, paint, parts: model.partIds.length + ' parts' };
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

export function drawManualCover(c, model, art) {
  const { width, height } = c.canvas;
  c.fillStyle = kitWhite;
  c.fillRect(0, 0, width, height);
  c.fillStyle = kitBlue;
  printText(c, kitInfo(model).title, 16, 40, width - 32, 36, bookType);
  printText(c, 'Assembly manual', 16, 66, width - 32, 22, bookType);
  c.drawImage(art, 0, 80, width, height - 80);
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
  c.drawImage(art, 0, 100, 800, 400);
  c.restore();
  return canvas;
}
