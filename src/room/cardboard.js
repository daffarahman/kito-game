import { at } from './sandbox.js';

// Small patches of open floor away from the seats, photo booth and delivery
// path. Randomize the stacks once, then save each box like any other prop.
const workshop = [
  [-3.2, -7.36], [-7.18, -4.06], [3.25, 5.61], [3.22, 7.35],
  [7.16, -5.72], [-4.6, 2.27], [-3.19, -3.46], [4.55, -3.27],
];
const store = [
  [8.61, 0.03], [8.61, 4.74], [11.54, 7.41],
  [8.65, -4.75], [16.06, -3.36], [19.39, 1.43], [15.81, 0.72],
];
const sizes = [0.53, 0.46, 0.42];
const keyFor = (pile, level) => 'cardboard:' + pile + ':' + level;

export function scatterBoxes(saved, random = Math.random, includeWorkshop = true) {
  if (Object.keys(saved).some(key => key.startsWith('cardboard:'))) return saved;
  const layout = { ...saved };
  for (const [room, spots] of [workshop, store].entries()) {
    if (room === 0 && !includeWorkshop) continue;
    const clear = spots.filter(([x, z]) => !Object.values(saved).some(p =>
      p && p.y < 1.2 && Math.hypot(p.x - x, p.z - z) < 0.86));
    for (let i = 0; i < 5 && clear.length; i++) {
      const [[cx, cz]] = clear.splice(Math.floor(random() * clear.length), 1);
      const x = cx + (random() - 0.5) * 0.12, z = cz + (random() - 0.5) * 0.12;
      const yaw = Math.floor(random() * 4) * Math.PI / 2;
      const count = i === 0 ? 3 : i === 1 ? 2 : 1;
      let y = 0;
      for (let j = 0; j < count; j++) {
        layout[keyFor(room * 5 + i, j)] = at(x, y, z, yaw + (random() - 0.5) * 0.44);
        y += sizes[j] * 0.79;
      }
    }
  }
  return layout;
}

export function cardboardBoxes(layout) {
  const items = [];
  for (let i = 0; i < 10; i++) sizes.forEach((w, j) => {
    const key = keyFor(i, j), pos = layout[key];
    if (pos) items.push({ key, pos, room: Math.floor(i / 5), type: 'cardboard', name: 'Cardboard box', shop: true,
      size: [w, w * 0.79, w * 1.155] });
  });
  return items;
}

// Reserve the wall spots first. Pack from the widest box up, with no gaps
// when a player has taken a box away or thrown one in a bin.
export function stackBoxes(boxes, occupied) {
  const changes = {};
  for (const [room, spots] of [workshop, store].entries()) {
    const cartons = boxes.filter(o => o.room === room).sort((a, b) => b.size[0] - a.size[0]);
    const stacks = spots.filter(([x, z]) => !occupied.some(p => Math.hypot(p.x - x, p.z - z) < 0.9))
      .slice(0, Math.ceil(cartons.length / 3)).map(([x, z]) => ({ x, y: 0, z }));
    if (!stacks.length) continue;
    cartons.slice(0, stacks.length * 3).forEach(({ key, size }, i) => {
      const pile = stacks[i % stacks.length];
      changes[key] = at(pile.x, pile.y, pile.z);
      pile.y += size[1];
    });
  }
  return changes;
}
