import { stackBoxes } from './cardboard.js';

// A missing layout key returns an item to its default shelf, or removes it
// altogether for one-off orders. Keep the live physics bodies in sync too.
export function tidyRoom(props, physics, hands, contents, people, hasShelf = true) {
  const changes = {};
  const binned = new Set(contents.map(o => o.key));
  const boxes = [];
  const occupied = [...people];
  for (const obj of props) {
    const { key, type, home } = obj;
    if (hands.includes(key) || physics.borrowed(key)) continue;
    if (type === 'cardboard') {
      if (!binned.has(key)) boxes.push(obj);
    } else if (obj.shop) {
      // Counter refreshments have a home. Vended drinks and discarded
      // cups only exist in the layout, so clearing their keys recycles them.
      if (home) physics.reset(key, home, type === 'mini');
      changes[key] = null;
    } else if (type === 'box' && !obj.open && hasShelf) {
      // A loose kit changes size when it goes back on its shelf. Physics
      // sync will rebuild it at the correct size on the visible shelf page.
      if (obj.rack) physics.reset(key, obj.pos);
      changes[key] = null;
    } else if (!binned.has(key)) {
      const pos = physics.pose(obj);
      if (pos.y < 1.3) occupied.push(pos);
    }
  }
  for (const [key, pos] of Object.entries(stackBoxes(boxes, occupied))) {
    physics.reset(key, pos);
    changes[key] = pos;
  }
  return changes;
}
