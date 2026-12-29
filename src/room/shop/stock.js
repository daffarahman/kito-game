import { at } from '../sandbox.js';
import { paintKits } from '../../paintKits.js';
import { books, counter, featureRack, food, gallery, kitchen, paintBoxPosition, paintBoxSize, rack, specialtyRacks, wallRack } from './layout.js';

export const snackSize = product => product === 0 ? [0.19, 0.2, 0.19]
  : product === 1 ? [0.136, 0.19, 0.136] : [0.112, 0.18, 0.112];

export function snackKey(product, layout, empty = false) {
  let i = 1;
  const prefix = (empty ? 'shop:empty:' : 'shop:snack:') + product + ':';
  while (layout[prefix + i]) i++;
  return prefix + i;
}

export function dispense(machine, layout) {
  return { key: snackKey(machine.product, layout), pos: at(machine.x, machine.product < 2 ? 1.03 : 0.62, 6.69, Math.PI) };
}

// Props have their own keys and never create or select a workshop build.
export function stock(models, layout) {
  const items = [];
  function put(id, type, index, size, home, extra) {
    const key = 'shop:' + id;
    const kit = models[index];
    const name = type === 'catalog' ? 'Scale Monthly · ' + kit.name : type === 'sample' ? kit.name + ' · Built' : kit.name;
    items.push({ key, type, name, shop: true, kit, size, pos: layout[key] ?? home, ...extra });
  }
  function snack(id, product, home, empty = false) {
    const key = 'shop:' + id;
    const size = snackSize(product);
    items.push({ key, type: 'snack', shop: true, product, empty,
      name: empty ? (product < 2 ? 'Empty cup' : 'Empty can') : food[product], size, pos: layout[key] ?? home });
  }
  function carton(id, index, pos, carry) {
    put(id, 'stock', index, [0.62, 0.62 / models[index].coverAspect, 0.16], pos, { carry, home: pos });
  }
  function sample(id, index, x, y, z, angle) {
    const car = models[index].category === 'car';
    put(id, 'sample', index, car ? [0.74, 0.23, 0.34] : [0.72, 0.218, 0.69], at(x, y, z, angle));
  }
  paintKits.forEach((kit, i) => {
    const key = 'shop:paint:' + kit.id;
    const [x, y, z] = paintBoxPosition(i);
    const home = at(x, y - paintBoxSize[1] / 2, z, Math.PI / 2);
    items.push({ key, type: 'paintPack', name: kit.name, shop: true, kit, home,
      size: paintBoxSize, pos: layout[key] ?? home });
  });
  for (const side of [-1, 1]) rack.levels.forEach((level, row) => {
    for (let i = 0; i < 6; i++) {
      const x = rack.x + (i - 2.5) * 0.711;
      const home = at(x, level, rack.z + side * 0.33, side > 0 ? 0 : Math.PI);
      carton(['rack', side, row, i].join(':'), (i + row * 3 + (side > 0 ? 4 : 1)) % 8, home,
        row === 2 && side > 0 ? { ...home, z: home.z + 0.81 } : null);
    }
  });
  wallRack.levels.forEach((level, row) => {
    for (let i = 0; i < 7; i++) {
      carton('wall:' + row + ':' + i, (i * 3 + row) % 8,
        at(wallRack.x - 0.16, level, wallRack.z + (i - 3) * 0.73, -Math.PI / 2));
    }
  });
  for (const { id, x, z, side, levels, kits } of specialtyRacks) {
    levels.forEach((level, row) => {
      kits.forEach((_, i) => {
        const index = kits[(i + row) % kits.length];
        carton(id + ':' + row + ':' + i, index,
          at(x + (i - 1.5) * 0.73, level, z + side * 0.18, side > 0 ? 0 : Math.PI));
      });
    });
  }
  for (const side of [-1, 1]) featureRack.levels.forEach((level, row) => {
    for (let i = 0; i < 5; i++) {
      const x = featureRack.x + (i - 2) * 0.71;
      carton(['picks', side, row, i].join(':'), (i * 3 + row + (side > 0 ? 0 : 6)) % models.length,
        at(x, level, featureRack.z + side * 0.31, side > 0 ? 0 : Math.PI));
    }
  });
  [7, 4, 6, 2].forEach((index, i) => {
    sample('picks:built:' + i, index, featureRack.x + (i - 1.5) * 0.91,
      featureRack.top + 0.046, featureRack.z, Math.PI + (i % 2 ? 0.18 : -0.24));
  });
  books.levels.forEach((level, row) => {
    for (let i = 0; i < 8; i++) {
      put('book:' + row + ':' + i, 'catalog', (i + row * 3) % 8, [0.32, 0.419, 0.072],
        at(books.x + (i - 3.5) * 0.44, level, books.z + 0.11));
    }
  });
  gallery.levels.forEach((level, row) => {
    for (let i = 0; i < 5; i++) {
      sample('built:' + row + ':' + i, [5, 6, 0, 3, 7, 7, 2, 4, 6, 1][5 * row + i],
        gallery.x + (i - 2) * 1.04, level, gallery.z, i % 2 ? -0.3 : 0.27);
    }
  });
  sample('clerk:car', 6, counter.x, counter.top, 2.18, 1.16);
  sample('clerk:plane', 3, counter.x, counter.top, 4.5, -1.2);
  for (let i = 0; i < 3; i++) {
    carton('counter:' + i, i + 5, at(counter.x - 0.24 + i * 0.22, counter.top, 1.45, -Math.PI / 2));
  }
  put('reading', 'catalog', 6, [0.32, 0.419, 0.072], at(counter.x, counter.top, 3.36, -1.57));
  snack('clerk:coffee', 1, at(counter.x - 0.06, counter.top, 2.78, -1.57));
  for (let i = 0; i < 6; i++) snack('bar:' + i, i < 3 ? 1 : 0, at(kitchen.x + (i - 2.5) * 0.24, kitchen.top, 7.17, Math.PI));
  for (const [key, pos] of Object.entries(layout)) {
    const product = /^shop:(snack|empty):([0-3]):\d+$/.exec(key);
    if (product) snack(key.slice(5), Number(product[2]), pos, product[1] === 'empty');
  }
  return items;
}
