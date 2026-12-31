import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { getBounds, joinPrimitives, prune, reorder, transformPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import sharp from 'sharp';
import { decor } from '../../src/room/decor.js';

// Import the original downloads once. Never re-encode the shipped WebPs.
const input = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const decorOnly = process.argv.includes('--decor-only');
assert(input || decorOnly, 'Usage: pnpm prepare-room <directory of original GLBs> or pnpm prepare-room --decor-only');
const output = fileURLToPath(new URL('../../models/', import.meta.url));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await MeshoptEncoder.ready;
await mkdir(join(output, 'room'), { recursive: true });

const gear = new Set(['Backpack_Backpack_0', 'Backpack.001_Backpack_0', 'Water_Water_0',
  'sleeping_bag_sleeping_bag_0', 'sleeping_bag_01_sleeping_bag_01_0', 'Farol_farol_0', 'Handle_farol_0']);

// Each table and plant gets one named mesh with a floor-level pivot. Share
// one opaque atlas for all the wood, metal and pots, keeping leaf alpha separate.
async function packDecor(doc) {
  const root = doc.getRoot(), scene = root.listScenes()[0];
  const names = new Set(decor.map(item => item.mesh));
  const items = root.listNodes().filter(n => names.has(n.getName()));
  const atlas = doc.createTexture('Finishes').setMimeType('image/webp');
  const finish = doc.createMaterial('Finishes').setBaseColorTexture(atlas).setMetallicFactor(0);
  const tiles = new Map(), size = 128, pad = 12, stride = size + 2*pad;
  for (const item of items) {
    const { min, max } = getBounds(item);
    const pivot = [(min[0]+max[0])/2, min[1], (min[2]+max[2])/2];
    const opaque = [], mesh = doc.createMesh(item.getName());
    // Include the side table's nested drawer, excluding standalone chests.
    item.traverse(node => {
      for (const part of node.getMesh()?.listPrimitives() ?? []) {
        const matrix = node.getWorldMatrix();
        for (let axis = 0; axis < 3; axis++) matrix[12+axis] -= pivot[axis];
        transformPrimitive(part, matrix);
        const material = part.getMaterial();
        // Remove sub-millimetre transform noise before Meshopt encoding.
        for (const attr of part.listAttributes()) {
          const values = attr.getArray();
          for (let i = 0; i < values.length; i++) values[i] = Math.round(values[i]*4096)/4096;
        }
        if (material.getAlphaMode() === 'MASK') {
          mesh.addPrimitive(part);
          continue;
        }
        const texture = material.getBaseColorTexture();
        if (!tiles.has(texture)) tiles.set(texture, { left: tiles.size%4*stride, top: Math.floor(tiles.size/4)*stride });
        const { left, top } = tiles.get(texture), uv = part.getAttribute('TEXCOORD_0');
        for (let i = 0; i < uv.getCount(); i++) {
          const [u, v] = uv.getElement(i, []);
          uv.setElement(i, [(left+pad+u*size)/(4*stride), (top+pad+v*size)/(3*stride)]);
        }
        opaque.push(part.setMaterial(finish));
      }
    });
    mesh.addPrimitive(opaque.length === 1 ? opaque[0] : joinPrimitives(opaque));
    scene.addChild(doc.createNode(item.getName()).setMesh(mesh).setTranslation(pivot));
  }
  for (const node of scene.listChildren()) if (!node.getMesh()) scene.removeChild(node);
  // Some wood UVs run 7% beyond the tile. Extend the grain into the gutter.
  const layers = await Promise.all([...tiles].map(async ([texture, offset]) => ({
    ...offset, input: await sharp(texture.getImage()).resize(size, size).extend({
      top: pad, bottom: pad, left: pad, right: pad, extendWith: 'mirror',
    }).png().toBuffer(),
  })));
  atlas.setImage(await sharp({ create: { width: 4*stride, height: 3*stride, channels: 3, background: '#80664b' } })
    .composite(layers).webp({ quality: 78, effort: 6 }).toBuffer());
  doc.createExtension(EXTTextureWebP).setRequired(true);
}

async function prepare(source, target, count, select = () => true) {
  const isDecor = target === 'room/decor';
  const doc = await io.read(join(isDecor ? output : input, source + '.glb'));
  const root = doc.getRoot();
  // Poses are driven in code. Keep the full skeleton and bind matrices.
  for (const clip of root.listAnimations()) {
    for (const channel of clip.listChannels()) channel.dispose();
    for (const sampler of clip.listSamplers()) sampler.dispose();
    clip.dispose();
  }
  for (const node of root.listNodes()) {
    if (node.getMesh() && !select(node.getName())) node.dispose();
    // Skin transforms come from the joints, independently of mesh parents.
    else if (node.getSkin()) root.listScenes()[0].addChild(node);
  }
  const laptop = target === 'room/laptop';
  for (const material of root.listMaterials()) {
    // The laptop's two normal maps are flat. Other props only use base color.
    material.setNormalTexture(null).setOcclusionTexture(null);
    if (!laptop) material.setMetallicRoughnessTexture(null);
  }
  for (const extension of root.listExtensionsUsed()) {
    if (['KHR_materials_specular', 'KHR_materials_unlit'].includes(extension.extensionName)) extension.dispose();
  }
  for (const mesh of root.listMeshes()) {
    for (const primitive of mesh.listPrimitives()) primitive.setAttribute('TANGENT', null);
  }
  if (isDecor) await packDecor(doc);
  await doc.transform(prune({ keepSolidTextures: true }), weld(), reorder({ encoder: MeshoptEncoder, target: 'size' }));
  assert.equal(root.listMeshes().length, count, source);
  // Compress without quantizing transforms, UVs or skinned positions.
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  for (const texture of root.listTextures()) {
    if (texture.getMimeType() === 'image/webp') continue;
    const image = texture.getImage();
    const dataMap = root.listMaterials().some(m => m.getMetallicRoughnessTexture() === texture);
    // Preserve the details on the laptop's built-in display.
    const seating = target === 'room/seating';
    const limit = isDecor ? 320 : seating ? 144 : dataMap ? 512 : laptop || target === 'room/tables' ? 1024 : 512;
    const webp = await sharp(image).resize(limit, limit, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: seating || isDecor ? 78 : laptop ? 92 : 88, alphaQuality: isDecor ? 30 : 100, effort: 6, lossless: dataMap }).toBuffer();
    if (webp.length >= image.length) continue;
    texture.setImage(webp).setMimeType('image/webp');
    doc.createExtension(EXTTextureWebP).setRequired(true);
  }
  await io.write(join(output, target + '.glb'), doc);
}

if (!process.argv.includes('--seating-only')) {
  await prepare('room/decor.source', 'room/decor', decor.length);
  if (decorOnly) process.exit(0);
}
await prepare('armchair', 'room/seating', 16, name => /^Armchair_(0[12346789]|17)_/.test(name));
if (process.argv.includes('--seating-only')) process.exit(0);
await prepare('mesas', 'room/tables', 3);
// The sheet has two nodes with this name. Three uses the first for the store.
const vending = new Set(['Material_001-material']);
await prepare('maquinas_expendedoras', 'room/vending', 1,
  name => vending.delete(name));
await prepare('survival_psx', 'room/camping', gear.size, name => gear.has(name));
await prepare('shelter-tent', 'room/tent', 1);
await prepare('cardboard_box__psx_style', 'room/carton', 1);
await prepare('apple-macbook-pro-a1708tm', 'room/laptop', 5);
await prepare('psx-styled_cat', 'characters/cat', 1);
for (const name of ['female', 'female-alt', 'male', 'male-alt']) {
  await prepare('models/characters/' + name, 'characters/' + name, 1);
}
