import { at } from '../sandbox.js';
import { paintKits } from '../../paintKits.js';
import { counter, food, machines, milkshakeMachine, miniSize, paintBoxSize } from './layout.js';
import { displays } from './aisles.js';

export const mug = { radius: 0.064, height: 0.3, straw: 0.045 };
export const canDrink = obj => obj?.type === 'snack' && obj.product === milkshakeMachine.product && !obj.empty;
export function snackSize(product, empty = false) {
  if (product === milkshakeMachine.product) return [2 * mug.radius, mug.height + (empty ? 0 : mug.straw), 2 * mug.radius];
  if (product === 0) return [0.19, 0.2, 0.19];
  return product === 1 ? [0.136, 0.19, 0.136] : [0.112, 0.18, 0.112];
}

export function snackKey(product, layout, empty = false) {
  let i = 1;
  const prefix = (empty ? 'shop:empty:' : 'shop:snack:') + product + ':';
  while (layout[prefix + i]) i++;
  return prefix + i;
}

export function cupTray(machine) {
  const front = machine.z - machine.d / 2;
  return machine === milkshakeMachine ? [machine.x, 1.017, front + 0.093] : [machine.x, 0.995, front - 0.115];
}

export function machineAction(machine, cups) {
  return machine.prepare && !cups.includes(machine.product) ? machine.prepare : machine.action;
}

export function dispense(machine, layout) {
  return { key: snackKey(machine.product, layout), pos: at(machine.x, machine.can ? 0.62 : 1.03, 6.69, Math.PI) };
}

// Props have their own keys and never create or select a workshop build.
export function stock(models, layout) {
  const items = [];
  function put(id, type, index, size, home, extra) {
    const key = 'shop:' + id;
    const kit = models[index];
    const name = type === 'catalog' ? 'Scale Monthly  ' + kit.name : type === 'sample' ? kit.name + '  Built' : kit.name;
    items.push({ key, type, name, shop: true, kit, size, home, pos: layout[key] ?? home, ...extra });
  }
  function snack(id, product, home, empty = false) {
    const key = 'shop:' + id;
    const size = snackSize(product, empty);
    const container = machines[product].can ? 'Empty can' : product === milkshakeMachine.product ? 'Empty milkshake mug' : 'Empty cup';
    items.push({ key, type: 'snack', shop: true, product, empty, home,
      name: empty ? container : food[product], size, pos: layout[key] ?? home });
  }
  function carton(id, index, pos, carry) {
    put(id, 'stock', index, [0.62, 0.62 / models[index].coverAspect, 0.16], pos, { carry });
  }
  function sample(id, index, x, y, z, angle, scale = 1) {
    const car = models[index].category === 'car';
    const size = car ? [0.74, 0.23, 0.34] : [0.72, 0.218, 0.69];
    put(id, 'sample', index, size.map(n => n * scale), at(x, y, z, angle));
  }
  for (const { key, type, index, home, scale, carry } of displays.values()) {
    const id = key.slice(5);
    if (type === 'stock') carton(id, index, home, carry);
    else if (type === 'sample') sample(id, index, home.x, home.y, home.z, home.yaw, scale);
    else if (type === 'catalog') put(id, type, index, [0.32, 0.419, 0.072], home);
    else if (type === 'mini') put(id, type, index, miniSize, home, {
      name: 'Kito Minis  ' + models[index].name, hanging: !layout[key],
    });
    else {
      const kit = paintKits[index];
      items.push({ key, type, name: kit.name, shop: true, kit, home, size: paintBoxSize, pos: layout[key] ?? home });
    }
  }
  sample('clerk:car', 6, counter.x, counter.top, 2.18, 1.16);
  sample('clerk:plane', 3, counter.x, counter.top, 4.58, -1.2);
  for (let i = 0; i < 3; i++) {
    carton('counter:' + i, i + 5, at(counter.x - 0.24 + i * 0.22, counter.top, 1.45, -Math.PI / 2));
  }
  put('reading', 'catalog', 6, [0.32, 0.419, 0.072], at(counter.x, counter.top, 3.17, -1.57));
  snack('clerk:coffee', 1, at(counter.x - 0.06, counter.top, 2.78, -1.57));
  for (const [key, pos] of Object.entries(layout)) {
    const match = /^shop:(snack|empty):(\d+):\d+$/.exec(key);
    if (match && pos && machines[match[2]]) snack(key.slice(5), Number(match[2]), null, match[1] === 'empty');
  }
  return items;
}
