// Two copies of each style can be placed independently. The wide tops fit
// the cutting mat, and the narrowest stand fits a lamp or a small pot.
function item(id, name, cost, detail, mesh, size) {
  return { id, name, cost, detail, mesh, size, slots: [id + '1', id + '2'] };
}

function table(id, name, cost, detail, number, w, d = w) {
  return item(id, name, cost, detail, 'Table_' + number, { w, d, table: true });
}

function plant(id, name, cost, mesh, w, h, pot) {
  return item(id, name, cost, h > 1 ? 'Tall floor plant' : 'For a tabletop or the floor',
    mesh, { w, d: w, h, pot });
}

export const decor = [
  table('oak', 'Oak table', 55, 'Wide top for a cutting mat', 36, 2.04, 1.14),
  table('oakSide', 'Oak side table', 30, 'Square top for a laptop', 37, 1.08),
  table('cherry', 'Cherry table', 65, 'Wide worktop with a lower shelf', 38, 2.04, 1.14),
  table('cherrySide', 'Cherry side table', 40, 'Square top with a lower shelf', 39, 1.08),
  table('round', 'Round table', 35, 'A pedestal for a lamp or plant', 40, 1.04),
  table('iron', 'Iron end table', 25, 'Dark wood on a slim metal frame', 41, 0.66),
  table('drawer', 'Bedside table', 35, 'Wooden nightstand with a drawer', 42, 0.72),
  plant('rubber', 'Rubber plant', 30, 'Plants', 0.7, 1.51, 0.66),
  plant('ivy', 'Climbing ivy', 30, 'Plants_01', 0.7, 1.51, 0.66),
  plant('pothos', 'Potted pothos', 15, 'Plants_02', 0.48, 0.55, 0.29),
  plant('fern', 'Potted fern', 15, 'Plants_03', 0.58, 0.52, 0.28),
  plant('spider', 'Spider plant', 20, 'Plants_04', 0.52, 0.67, 0.31),
  plant('aloe', 'Potted aloe', 10, 'Plants_05', 0.53, 0.37, 0.26),
];
