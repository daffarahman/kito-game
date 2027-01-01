import shuttleTransport from './space-shuttle-nasa-transport/index.js';
import bf109 from './messerchmit-bf-109/index.js';
import curtissP40 from './curtiss-p40/index.js';
import sopwithCamel from './sopwith-camel/index.js';
import su27 from './su-27/index.js';
import grummanF6f from './grumman-f6f/index.js';
import nissanZProto from './nissan-z-proto/index.js';
import nissanSkylineR34 from './nissan-skyline-r34-gtr/index.js';

const dimensions = import.meta.glob('./*/kit.glb', { query: '?dimensions', import: 'default', eager: true });
const features = import.meta.glob('./*/feature.webp', { import: 'default', eager: true });

export const models = [
  shuttleTransport, bf109, curtissP40, sopwithCamel, su27, grummanF6f,
  nissanZProto, nissanSkylineR34,
].map(model => {
  const sizes = dimensions['./' + model.slug + '/kit.glb'];
  return { ...model, feature: features['./' + model.slug + '/feature.webp'],
    dimensions: Object.fromEntries(model.partIds.toSorted().map((id, i) => [id, sizes[i]])) };
});

export function findModel(slug) {
  return models.find((model) => model.slug === slug);
}
