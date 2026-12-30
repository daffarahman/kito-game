import { kitMark, kitBlue, kitWhite } from '../kitCover.js';
import { print } from './surfaces.js';

// The real box and its open lid use the same Kito print, with a window over the jars.
export function paintSleeve(kit, mark, lid = false) {
  return print(768, lid ? 256 : 360, (c, w, h) => {
    kitMark(c, mark, 226, 108);
    c.globalCompositeOperation = 'destination-over';
    c.fillStyle = kitWhite;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = kitBlue;
    c.font = '900 51px Arial';
    c.fillText(kit.name.toUpperCase(), 246, 65, 500);
    c.font = 'bold 23px monospace';
    c.fillText('08 JARS  /  ' + kit.use.toUpperCase(), 247, 96, 496);
    c.fillRect(10, 118, w - 20, h - 128);
    kit.jars.forEach((jar, i) => {
      const x = 23 + i * 92;
      c.fillStyle = jar.color;
      if (lid) c.fillRect(x, 130, 78, 102);
      else {
        c.fillRect(x + 3, 172, 72, 151);
        c.fillStyle = '#ffffff55';
        c.fillRect(x + 8, 177, 9, 141);
        c.fillStyle = '#f4efda';
        c.fillRect(x + 2, 214, 74, 60);
        c.drawImage(mark, x + 9, 233, 60, 22);
        c.fillStyle = '#717679';
        c.fillRect(x, 145, 78, 32);
        c.fillStyle = '#aaaeb1';
        for (let j = 0; j < 9; j++) c.fillRect(x + 4 + j * 8, 147, 4, 27);
      }
    });
  });
}
