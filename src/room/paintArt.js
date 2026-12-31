import { kitMark, kitWhite, printText } from '../kitCover.js';
import { print } from './surfaces.js';

// Match each face's aspect ratio. On the open lid each color sits above its jar.
export function paintSleeve(kit, mark, lid = false) {
  return print(lid ? 768 : 750, lid ? 256 : 360, (c, w) => {
    kitMark(c, mark, 226, 108);
    c.fillStyle = kitWhite;
    printText(c, kit.name, 226, 72, w - 250, 56);
    c.fillStyle = '#fff1cf';
    c.beginPath();
    c.roundRect(20, 112, w - 40, lid ? 112 : 224, 24);
    c.fill();
    c.strokeStyle = '#000';
    c.lineWidth = 5;
    const columns = lid ? kit.jars.length : 4;
    const spacing = lid ? 90 : 172;
    kit.jars.forEach(({ color }, i) => {
      const x = w / 2 + (i % columns - (columns - 1) / 2) * spacing;
      const y = lid ? 168 : 172 + Math.floor(i / columns) * 104;
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, lid ? 36 : 44, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    });
  });
}
