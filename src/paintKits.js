import { coating } from './workbench/finishes.js';

export const paintKey = 'kito:paint-kits-v1';
const allowance = 300;

function kit(id, name, use, finish, names, colors, opacity = 1) {
  const labels = names.split('|');
  return {
    id, name, use, price: id === 'basic' ? 0 : 25,
    jars: colors.split(' ').map((hex, index) => ({
      name: labels[index], color: '#' + hex, opacity, ...coating(finish),
    })),
  };
}

// The first set retains the eight original jars, including their layout keys.
export const paintKits = [
  kit('basic', 'Basic colors', 'All models', 'plastic',
    'Vermilion|Golden yellow|Sea green|Ocean blue|Midnight|Ivory|Charcoal|Burnt orange',
    'd54a31 ffb332 74ab95 367997 263951 ede8d6 343030 ba5724'),
  kit('pastel', 'Soft pastels', 'Custom liveries', 'matte',
    'Peach|Butter|Mint|Pool|Periwinkle|Lilac|Petal|Chalk',
    'ffa78b ffe495 b6e4bf 8cdedc a0bbee c4a1df f299b7 fff4e1'),
  kit('wash', 'Watercolors', 'Translucent washes', 'satin',
    'Carmine|Gamboge|Sap green|Viridian|Cerulean|Ultramarine|Violet|Sepia',
    'b12749 f5a534 88a344 168f78 229aca 3449bb 865199 643b2f', 0.62),
  kit('metal', 'Bare metal', 'Engines, rims and trim', 'metallic',
    'Steel|Aluminum|Titanium|Gunmetal|Copper|Brass|Bronze|Nickel',
    '919da1 d5dada 68697c 3a424d b16b46 dcb263 886239 b0aa9b'),
  kit('orbit', 'Orbital flight', 'Shuttle & NASA Transport', 'satin',
    'Ceramic|Tile black|Ice|NASA blue|Rescue red|Foam|Heat shield|Vapor',
    'f6f6f1 171c21 c4d4e3 1549a2 e0302a c97845 424649 9baeb4'),
  kit('alpine', 'Alpine camouflage', 'Messerschmitt Bf 109', 'matte',
    'Schwarzgrün|Pine|Light blue|Zinc|Signal yellow|Grey violet|Chalk grey|Maroon',
    '313931 536348 a3c4cf 888b7a f6c227 605f69 d3d0be 8a3530'),
  kit('tiger', 'Flying tigers', 'Curtiss P40B', 'matte',
    'Olive drab|Khaki|Sand|Field brown|Duck egg|Shark red|Bone|Carbon',
    '545737 95875b d2ae76 704d39 b2d3c7 c72925 f4e7ce 292a28'),
  kit('linen', 'Canvas & timber', 'Sopwith Camel', 'satin',
    'Linen|Oak|Mahogany|Sage|Khaki green|Roundel blue|Brick|Leather',
    'ead5a6 b67938 713c28 888d69 494826 22376d a93126 4e3228'),
  kit('arctic', 'Arctic skies', 'Sukhoi Su-27', 'matte',
    'Frost|Sky|Blue grey|Slate|Storm|Radome|Crimson|Azure',
    'def1f2 98cee7 80a7bf 4d6b86 364250 d2dada c02f43 4996cb'),
  kit('pacific', 'Pacific fleet', 'Grumman F6F-5', 'satin',
    'Sea blue|Navy|Intermediate blue|Sea mist|Insignia|Deck|Prop yellow|Coral',
    '214766 142639 62829a b7c6cb f3f3df 52535b ffd637 e86b46'),
  kit('tokyo', 'Tokyo street', 'Nissan Z Proto', 'gloss',
    'Ikazuchi|Obsidian|Pearl|Scarlet|Electric blue|Lime|Plum|Ember',
    'fbd51b 141519 f8f6ed dc172b 1854ea 97d02c 672653 f77218'),
  kit('bayside', 'Bayside racing', 'Skyline R34 GT-R', 'metallic',
    'Bayside blue|Midnight purple|Silica|Jade|Spark silver|Graphite|Wine|Champion gold',
    '164bbc 462961 ecf1f4 278378 c2cad4 444957 922138 e4b449'),
];

export function paintInventory(owned, active) {
  const kits = paintKits.filter(k => !k.price || (Array.isArray(owned) && owned.includes(k.id)));
  return {
    owned: kits.map(k => k.id),
    active: kits.find(k => k.id === active)?.id ?? kits[0].id,
    credits: allowance - kits.reduce((total, k) => total + k.price, 0),
  };
}

export function readPaintInventory() {
  try {
    const saved = JSON.parse(localStorage.getItem(paintKey));
    return paintInventory(saved?.owned, saved?.active);
  } catch { return paintInventory(); }
}

export function openPaintKit(inventory, id) {
  const kit = paintKits.find(k => k.id === id);
  if (!kit || (!inventory.owned.includes(id) && inventory.credits < kit.price)) return inventory;
  return paintInventory([...inventory.owned, id], id);
}
