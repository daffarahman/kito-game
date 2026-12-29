import cover from './cover.webp';
import trays from './trays.webp';
import geometry from './kit.glb?url';
import { parts } from './parts.js';

export default {
  slug: 'messerchmit-bf-109',
  name: 'Messerschmitt Bf 109',
  description: 'Assemble the Bf 109 from the cockpit out, with a three-blade propeller and separate flaps, ailerons, and landing gear.',
  cover,
  trays,
  coverAspect: 8 / 5,
  geometry,
  parts,
  partIds: Object.keys(parts),
  storageKey: 'model-kit:messerchmit-bf-109:v2',
  previousStorageKey: 'model-kit:messerchmit-bf-109:v1',
  credit: {
    url: 'https://sketchfab.com/3d-models/messershmit-bf-109-5ce084da6b1f4ebbbf4a26416ccffd3c',
    author: 'adamero33susuwu33',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
