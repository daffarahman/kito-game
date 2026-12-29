import cover from './cover.webp';
import trays from './trays.webp';
import geometry from './kit.glb?url';
import { parts } from './parts.js';

export default {
  slug: 'nissan-z-proto',
  category: 'car',
  name: 'Nissan Z Proto',
  description: 'Fit the two seats, black roof and silver roof rails. Build the rectangular grille and twin exhausts, then finish the hatch with the Fairlady Z script.',
  cover,
  trays,
  coverAspect: 8 / 5,
  geometry,
  parts,
  partIds: Object.keys(parts),
  credit: {
    url: 'https://sketchfab.com/3d-models/nissan-z-proto-db9a5f7ae9d84a0fb01cac96afe3e69c',
    author: 'Lexyc16',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
