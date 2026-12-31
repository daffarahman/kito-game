import { Box3, Color, Vector3 } from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { createServer } from 'vite';
import { loadModel } from './load.mjs';
import { keyAt, writeKit } from './geometry.mjs';

// An assembled, flat-shaded prop for the store. Cluster nearby vertices across
// part boundaries, retaining the individual paint colours at shared edges.
const finishes = {
  'space-shuttle-nasa-transport': '#f9f5e9', 'messerchmit-bf-109': '#827b64',
  'curtiss-p40': '#778455', 'sopwith-camel': '#c78b3f', 'su-27': '#81aec9',
  'grumman-f6f': '#315997', 'nissan-z-proto': '#f9c827', 'nissan-skyline-r34-gtr': '#3268c3',
};
function paintFor(slug, name, part) {
  if (part.defaultColor) return part.defaultColor;
  if (!slug.startsWith('nissan')) {
    if (/window|glass|windscreen|cockpit|canopy-(front|rear)/.test(name)) return '#244259';
    if (/tyre|blade|tailwheel|exhaust|shield|engine|propeller|wire|fan-/.test(name)) return '#302e30';
    if (/strut|rim|hub|leg-|gear|under|nose-ring|carrier-belly|pylon|brace/.test(name)) return '#a3a7ad';
    if (/rudder|spinner|wingtip|carrier-tip|fin-cap/.test(name)) return '#bf3c26';
    if (/aileron|flap|elevator|belly/.test(name)) return '#bbbba7';
  }
  return finishes[slug];
}
const server = await createServer({ server: { middlewareMode: true, watch: null }, optimizeDeps: { noDiscovery: true } });
const { models } = await server.ssrLoadModule('/models/index.js').finally(() => server.close());
const props = new Map(), credits = {};
for (const { slug, parts, credit } of models) {
  const { scene } = await loadModel(slug + '/kit.glb');
  credits[slug] = credit;
  const triangles = [], bounds = new Box3();
  for (const { name, geometry, position } of scene.children) {
    const source = geometry.attributes.position;
    const points = Array.from({ length: source.count }, (_, i) => {
      const p = new Vector3().fromBufferAttribute(source, i).add(position);
      bounds.expandByPoint(p);
      return p;
    });
    const color = new Color(paintFor(slug, name, parts[name]));
    const ids = geometry.index.array;
    for (let i = 0; i < ids.length; i += 3) triangles.push([points[ids[i]], points[ids[i+1]], points[ids[i+2]], color]);
  }
  const dims = bounds.getSize(new Vector3());
  const scale = Math.max(dims.x, dims.y, dims.z);
  const center = bounds.getCenter(new Vector3());
  const vertices = new Map(), faces = new Set(), result = [];
  function cluster(point) {
    const p = point.clone().sub(center).divideScalar(scale);
    const key = keyAt(p, 47);
    if (!vertices.has(key)) vertices.set(key, { p: new Vector3(), count: 0, id: vertices.size });
    const v = vertices.get(key);
    v.count++;
    v.p.add(p);
    return v;
  }
  for (const [a, b, c, color] of triangles) {
    const vs = [cluster(a), cluster(b), cluster(c)];
    if (new Set(vs).size < 3) continue;
    const key = vs.map(v => v.id).sort((x, y) => x - y).join();
    if (faces.has(key)) continue;
    faces.add(key);
    result.push(vs.map(({ p }) => ({ p, color })));
  }
  for (const v of vertices.values()) v.p.divideScalar(v.count);
  props.set(slug, result);
}
await MeshoptSimplifier.ready;
await writeKit({ output: new URL('../../models/showcase.glb', import.meta.url), generator: 'Kito display miniatures',
  extras: credits, parts: props, origin: new Vector3(), scale: 1, vertexColors: true,
  simplify(indices, positions) {
    return MeshoptSimplifier.simplify(indices, positions, 3, 450 * 3, 0.035, ['Permissive', 'Prune'])[0];
  },
});
