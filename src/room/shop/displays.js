import { books, featureRack, gallery, gear, miniRack, paintRack, pegCount, pegX, rack, specialtyRacks, tent } from './layout.js';
import { department } from './prints.js';

const left = [0, -Math.PI / 2, 0];
export const rackGrey = '#a4a7a9';

// All racks share a grey centre divider and open ends. On display racks
// the divider ends at the top deck so the full-size models can span it.
export function openRacks({ box, trim, contact }, enamel) {
  function stand({ x, z, w, d, levels }, height, shelves = levels, thickness = 0.082) {
    const alongZ = d > w;
    const span = Math.max(w, d), depth = Math.min(w, d);
    function part(draw, u, y, v, length, h, width) {
      if (alongZ) draw(x + v, y, z + u, width, h, length, rackGrey, enamel);
      else draw(x + u, y, z + v, length, h, width, rackGrey, enamel);
    }
    contact(x, 0, z, w + 0.92, d + 0.92);
    part(box, 0, height / 2, 0, span - 0.004, height, 0.078);
    for (const side of [-1, 1]) {
      const end = side * (span / 2 - 0.056);
      part(box, end, 0.035, 0, 0.106, 0.07, depth - 0.025);
    }
    for (const top of shelves) {
      const y = top - thickness / 2;
      part(box, 0, y, 0, span, thickness, depth);
      for (const side of [-1, 1]) {
        part(trim, 0, y, side * depth / 2, span, thickness * 0.47, 0.012);
      }
    }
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
  const { x, z, w } = miniRack;
  // Peg hooks project from both faces of the divider.
  for (let row = 0; row < 3; row++) {
    const y = 0.868 + row * 0.56;
    trim(x, y, z, w, 0.06, 0.094, rackGrey, enamel);
    for (const side of [-1, 1]) for (let col = 0; col < pegCount(side); col++) {
      trim(pegX(side, col), y, z + side * 0.166, 0.016, 0.015, 0.26, rackGrey, enamel);
    }
  }
  trim(x, 2.07, z, w, 0.054, 0.08, rackGrey, enamel);
  panel(department('Kito Camp'), 19.97, 2.37, tent.z, 2.93, 0.52, left, false);
  panel(department('Packs / Bags / Lanterns'), 19.962, 2.68, gear.z, 2.72, 0.38, left, false);
}
