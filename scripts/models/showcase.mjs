import { Box3, Color, Vector3 } from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { createServer } from 'vite';
import { kitGold } from '../../src/kitCover.js';
import { loadModel } from './load.mjs';
import { keyAt, writeKit } from './geometry.mjs';

// All store samples and blister packs have the same finish as the photographs.
const color = new Color(kitGold);
const server = await createServer({ server: { middlewareMode: true, watch: null }, optimizeDeps: { noDiscovery: true } });
const { models } = await server.ssrLoadModule('/models/index.js').finally(() => server.close());
const props = new Map(), credits = {};
await MeshoptSimplifier.ready;
for (const { slug, credit, category } of models) {
  const { scene } = await loadModel(slug + '/kit.glb');
  credits[slug] = credit;
  const bounds = new Box3().setFromObject(scene, true);
  const scale = Math.max(...bounds.getSize(new Vector3()).toArray());
  const center = bounds.getCenter(new Vector3());

  // Weld normal seams before simplification. Keep the original surface
  // positions so the gold highlights follow wings, propellers and body panels.
  const vertices = new Map(), points = [], indices = [];
  for (const { geometry, position } of scene.children) {
    const source = geometry.attributes.position;
    const local = Array.from({ length: source.count }, (_, i) => {
      const p = new Vector3().fromBufferAttribute(source, i).add(position).sub(center).divideScalar(scale);
      const key = keyAt(p, 1e5);
      if (!vertices.has(key)) vertices.set(key, points.push(p) - 1);
      return vertices.get(key);
    });
    for (const i of geometry.index.array) indices.push(local[i]);
  }
  const target = category === 'car' ? 6000 : 3200;
  const [near] = MeshoptSimplifier.simplify(Uint32Array.from(indices), Float32Array.from(points.flatMap(p => p.toArray())),
    3, target * 3, 0.015, ['Permissive', 'Prune']);
  const triangles = [];
  for (let i = 0; i < near.length; i += 3) {
    triangles.push([near[i], near[i+1], near[i+2]].map(index => ({ p: points[index], color })));
  }
  props.set(slug, triangles);
}
await writeKit({ output: new URL('../../models/showcase.glb', import.meta.url), generator: 'Kito display miniatures',
  extras: credits, parts: props, origin: new Vector3(), scale: 1, vertexColors: true,
  simplify(indices, positions) {
    return MeshoptSimplifier.simplify(indices, positions, 3, 450 * 3, 0.035, ['Permissive', 'Prune'])[0];
  },
});
