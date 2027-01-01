import { BoxGeometry, BufferGeometry, PlaneGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { boxType, kitInfo, kitMark, kitWhite, printText } from '../../kitCover.js';
import { print } from '../surfaces.js';
import { miniSize } from './layout.js';

// Heights in card pixels. The aircraft need more room under the photo
// because the toy is shown from above, with both wings visible.
const cardHeight = 368, header = 42, windowBottom = 312;
const windowTop = car => car ? 190 : 146;

export function miniCard(kit, image, mark) {
  const { title } = kitInfo(kit);
  return print(256, cardHeight, (c, w) => {
    const car = kit.category === 'car';
    kitMark(c, mark, 96, header);
    c.fillStyle = '#071834';
    c.fillRect(99, 16, 58, 10);
    c.fillRect(119, 13, 18, 6);
    c.fillStyle = kitWhite;
    printText(c, 'Minis', 171, 30, w - 181, 28);

    c.fillRect(0, header, w, 316 - header);
    const height = Math.min(w / 2, windowTop(car) - header);
    c.drawImage(image, w / 2 - height, (header + windowTop(car) - height) / 2, height * 2, height);
    printText(c, title, 12, 340, w - 24, 22);
    printText(c, car ? 'Street series' : 'Flight series', 12, 359, w - 24, 15, boxType, 400);
  });
}

// The real showcase meshes sit inside a separate faceted plastic moulding.
// World units are baked into each part so all instances share one transform.
export function blisterParts(kit, source, farIndex) {
  const car = kit.category === 'car';
  const [w, h, d] = miniSize;
  const windowHeight = (windowBottom - windowTop(car)) * h / cardHeight;
  const y = h * (1 - windowBottom / cardHeight) + windowHeight / 2;
  const card = new BoxGeometry(w, h, 0.009).translate(0, h / 2, -d / 2 + 0.005);
  const toy = source.clone();
  if (car) toy.rotateY(Math.PI / 2);
  else toy.rotateX(Math.PI / 2).rotateZ(-0.57);
  toy.computeBoundingBox();
  const { min, max } = toy.boundingBox;
  const scale = Math.min(0.262 / (max.x - min.x), (windowHeight - 0.035) / (max.y - min.y), 0.129 / (max.z - min.z));
  toy.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2);
  toy.scale(scale, scale, scale).translate(0, y, -0.002);
  // Both levels use the same transformed vertices. Own the small index
  // buffer so disposing the packaging leaves the shelf display intact.
  const far = new BufferGeometry().setIndex(farIndex.clone());
  far.setAttribute('position', toy.attributes.position);
  far.setAttribute('color', toy.attributes.color);
  const cover = new RoundedBoxGeometry(0.321, windowHeight, 0.156, 1, 0.024).translate(0, y, 0);
  const gloss = new PlaneGeometry(0.25, 0.008).translate(0, y + windowHeight / 2 - 0.01, 0.076);
  return { card, toy, far, cover, gloss };
}
