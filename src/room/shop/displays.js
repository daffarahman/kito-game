import { books, featureRack, gallery, gear, miniRack, paintRack, pegCount, pegX, rack, specialtyRacks, tent } from './layout.js';
import { wallBanner } from './prints.js';

const left = [0, -Math.PI / 2, 0];
export const rackGrey = '#a4a7a9';

// All racks share a grey centre divider and open ends. On display racks
// the divider ends at the top deck so the full-size models can span it.
export function openRacks({ box, contact }, enamel) {
  function stand({ x, z, w, d, levels }, height, shelves = levels, thickness = 0.082) {
    const alongZ = d > w;
    const span = Math.max(w, d), depth = Math.min(w, d);
    function part(u, y, length, h, width) {
      if (alongZ) box(x, y, z + u, width, h, length, rackGrey, enamel);
      else box(x + u, y, z, length, h, width, rackGrey, enamel);
    }
    contact(x, 0, z, w + 0.92, d + 0.92);
    part(0, height / 2, span - 0.004, height, 0.078);
    for (const side of [-1, 1]) {
      const end = side * (span / 2 - 0.056);
      part(end, 0.035, 0.106, 0.07, depth - 0.025);
    }
    for (const top of shelves) box(x, top - thickness / 2, z, w, thickness, d, rackGrey, enamel);
  }
  stand(rack, 1.96);
  stand(featureRack, featureRack.top, [...featureRack.levels, featureRack.top + 0.046]);
  for (const section of specialtyRacks) stand(section, 2.03);
  stand(books, 2.08);
  stand(paintRack, 2.08);
  stand(gallery, gallery.levels.at(-1) - 0.04);
  stand(gear, 2.42, [0.215, 0.925, 1.635, 2.345], 0.07);
  stand(miniRack, 2.08, [0.37, 0.93, 1.49], 0.044);
}

export function compactDisplays({ trim, panel }, enamel) {
  // End each peg inside the card backing, flush with the visible face.
  for (let row = 0; row < 3; row++) {
    const y = 0.868 + row * 0.56;
    for (const side of [-1, 1]) for (let col = 0; col < pegCount(side); col++) {
      trim(pegX(side, col), y, miniRack.z + side * 0.108, 0.016, 0.015, 0.144, rackGrey, enamel);
    }
  }
  panel(wallBanner('Kito Camp'), 19.97, 2.37, tent.z, 2.93, 0.52, left, false);
  panel(wallBanner('Packs, Bags & Lanterns'), 19.962, 2.68, gear.z, 2.72, 0.38, left, false);
}
