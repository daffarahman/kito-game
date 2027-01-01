import { ExtrudeGeometry, Shape } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Thin, tabular numerals drawn on a 60 × 100 grid. Each outline is a
// sequence of straight endpoints or quadratic control and end points.
function outline(start, ...segments) {
  const path = new Shape().moveTo(...start);
  for (const s of segments) {
    if (s.length === 2) path.lineTo(...s);
    else path.quadraticCurveTo(...s);
  }
  path.closePath();
  return path;
}

function oval(bottom, top, inset) {
  const mid = (bottom + top) / 2, right = 60 - inset;
  return outline([30, bottom], [inset, bottom, inset, mid], [inset, top, 30, top],
    [right, top, right, mid], [right, bottom, 30, bottom]);
}

function numeralShapes() {
  const zero = outline([30, 0], [1, 0, 1, 32], [1, 68], [1, 100, 30, 100],
    [59, 100, 59, 68], [59, 32], [59, 0, 30, 0]);
  zero.holes.push(outline([30, 9], [10, 9, 10, 32], [10, 68], [10, 91, 30, 91],
    [50, 91, 50, 68], [50, 32], [50, 9, 30, 9]));
  const one = outline([9, 75], [5, 83], [32, 100], [39, 100], [39, 9], [57, 9], [57, 0],
    [9, 0], [9, 9], [30, 9], [30, 88]);
  const two = outline([2, 72], [3, 100, 31, 100], [58, 100, 58, 74], [58, 61, 44, 44],
    [14, 9], [59, 9], [59, 0], [1, 0], [1, 8], [37, 50], [49, 64, 49, 74],
    [49, 91, 31, 91], [12, 91, 11, 72]);
  const three = outline([2, 75], [4, 100, 30, 100], [57, 100, 57, 74], [57, 59, 43, 52],
    [59, 46, 59, 28], [59, 0, 30, 0], [3, 0, 1, 26], [10, 26], [12, 9, 30, 9],
    [50, 9, 50, 28], [50, 47, 29, 47], [21, 47], [21, 56], [29, 56], [48, 56, 48, 74],
    [48, 91, 30, 91], [13, 91, 11, 75]);
  const four = outline([0, 26], [0, 35], [37, 100], [47, 100], [47, 35], [60, 35],
    [60, 26], [47, 26], [47, 0], [38, 0], [38, 26]);
  four.holes.push(outline([10, 35], [38, 84], [38, 35]));
  const five = outline([4, 46], [7, 100], [55, 100], [55, 91], [15, 91], [13, 58],
    [20, 64, 32, 64], [59, 64, 59, 32], [59, 0, 30, 0], [4, 0, 1, 26], [10, 26],
    [12, 9, 30, 9], [50, 9, 50, 32], [50, 55, 31, 55], [18, 55, 12, 45]);
  const six = outline([39, 100], [49, 100], [22, 61], [27, 63, 32, 63], [59, 63, 59, 32],
    [59, 0, 30, 0], [1, 0, 1, 32], [1, 46, 12, 61]);
  six.holes.push(oval(9, 54, 10));
  const seven = outline([0, 100], [59, 100], [59, 92], [23, 0], [13, 0], [49, 91], [0, 91]);
  const eight = outline([30, 0], [0, 0, 0, 28], [0, 46, 16, 53], [4, 59, 4, 75],
    [4, 100, 30, 100], [56, 100, 56, 75], [56, 59, 44, 53], [60, 46, 60, 28], [60, 0, 30, 0]);
  eight.holes.push(oval(9, 48, 9), oval(57, 91, 13));
  return [zero, one, two, three, four, five, six, seven, eight];
}

// Extrude each outline once. The shoulder catches light from the desk
// lamp, and its lower bevel sinks into the face of the plastic tab.
let digits;
export function sprueDigit(digit) {
  if (!digits) {
    digits = numeralShapes().map(shape => {
      const glyph = new ExtrudeGeometry(shape, {
        depth: 4.5, curveSegments: 4, bevelSegments: 1, bevelSize: 1.4, bevelThickness: 1.5,
      }).translate(-30, -50, 0);
      glyph.deleteAttribute('uv');
      return mergeVertices(glyph).scale(0.0001, 0.0001, 0.0001);
    });
    digits.push(digits[6].clone().rotateZ(Math.PI));
  }
  return digits[digit].clone();
}
