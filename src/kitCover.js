// The kit artwork occupies the bottom four fifths of each atlas. Print the
// same live header on the workshop box, manual, store stock and poster art.
export const kitBlue = '#103677';
export const kitYellow = '#ffda35';
export const kitWhite = '#ffffff';

const series = {
  'space-shuttle-nasa-transport': ['01', 'NASA 747 SHUTTLE CARRIER', 'SPACE SHUTTLE'],
  'messerchmit-bf-109': ['02', 'SINGLE-SEAT FIGHTER', 'MESSERSCHMITT Bf 109'],
  'curtiss-p40': ['03', 'TOMAHAWK', 'CURTISS P-40B'],
  'sopwith-camel': ['04', 'F.1  /  BRITISH BIPLANE', 'SOPWITH CAMEL'],
  'su-27': ['05', 'SUKHOI', 'Su-27SM FLANKER'],
  'grumman-f6f': ['06', 'GRUMMAN', 'F6F-5 HELLCAT'],
  'nissan-z-proto': ['07', 'SPORTS CAR SERIES', 'NISSAN Z PROTO'],
  'nissan-skyline-r34-gtr': ['08', 'NISSAN  /  SPORTS CAR SERIES', 'SKYLINE R34 GT-R'],
};

// Start on a transparent canvas so the alpha of the Kito mark stencils
// blue ink into the yellow block, regardless of the source SVG fill.
export function kitMark(c, mark, width, height, subtitle = false) {
  c.save();
  const w = width * 0.82;
  const h = w * 366 / 1012;
  c.drawImage(mark, (width - w) / 2, (height - h) / 2 - (subtitle ? 10 : 0), w, h);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = kitBlue;
  c.fillRect(0, 0, width, height);
  c.globalCompositeOperation = 'destination-over';
  c.fillStyle = kitYellow;
  c.fillRect(0, 0, width, height);
  c.restore();
  if (subtitle) {
    c.save();
    c.textAlign = 'center';
    c.fillStyle = kitBlue;
    c.font = '900 14px Arial, sans-serif';
    c.letterSpacing = '2px';
    c.fillText('MODEL KITS', width / 2, 82, width - 22);
    c.restore();
  }
}

function heading(c, text, x, y, width, height) {
  c.save();
  c.font = '64px Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif';
  const m = c.measureText(text);
  const rise = m.actualBoundingBoxAscent;
  c.translate(x, y);
  c.transform(width / m.width, 0, -0.17 * height / rise, height / rise, 0, 0);
  c.fillText(text, 0, 0);
  c.restore();
}

export function drawKitCover(canvas, model, art, mark) {
  const c = canvas.getContext('2d');
  const [number, family, title] = series[model.slug] ?? ['', 'KITO', model.name.toUpperCase()];
  c.clearRect(0, 0, 800, 500);
  c.save();
  kitMark(c, mark, 156, 100, true);
  c.fillStyle = kitBlue;
  c.fillRect(156, 0, 644, 100);
  c.fillStyle = kitYellow;
  c.font = 'italic 900 15px Arial, sans-serif';
  c.letterSpacing = '1.6px';
  c.fillText(family, 184, 27, 462);
  c.letterSpacing = '0px';
  c.fillStyle = kitWhite;
  heading(c, title, 174, 85, 479, 50);
  c.fillStyle = kitYellow;
  c.font = 'italic bold 17px Arial, sans-serif';
  c.fillText('No.', 694, 56);
  heading(c, number, 726, 56, 48, 40);
  c.fillStyle = kitWhite;
  c.font = 'bold 14px Arial, sans-serif';
  c.textAlign = 'center';
  c.fillText(model.partIds.length + ' PARTS', 737, 81, 98);
  c.drawImage(art, 0, 100, 800, 400, 0, 100, 800, 400);
  c.restore();
  return canvas;
}
