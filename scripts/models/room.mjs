import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, reorder, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import sharp from 'sharp';

// Import the original downloads once. Never re-encode the shipped WebPs.
const input = process.argv[2];
assert(input, 'Usage: pnpm prepare-room <directory of original GLBs>');
const output = fileURLToPath(new URL('../../models/', import.meta.url));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await MeshoptEncoder.ready;
await mkdir(join(output, 'room'), { recursive: true });

const gear = new Set(['Backpack_Backpack_0', 'Backpack.001_Backpack_0', 'Water_Water_0',
  'sleeping_bag_sleeping_bag_0', 'sleeping_bag_01_sleeping_bag_01_0', 'Farol_farol_0', 'Handle_farol_0']);

async function prepare(source, target, count, select = () => true) {
  const doc = await io.read(join(input, source + '.glb'));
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
  await doc.transform(prune({ keepSolidTextures: true }), weld(), reorder({ encoder: MeshoptEncoder, target: 'size' }));
  assert.equal(root.listMeshes().length, count, source);
  // Compress without quantizing transforms, UVs or skinned positions.
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  for (const texture of root.listTextures()) {
    const image = texture.getImage();
    const dataMap = root.listMaterials().some(m => m.getMetallicRoughnessTexture() === texture);
    // The laptop wallpaper is cropped in exact atlas pixels by MacBook.jsx.
    const limit = dataMap ? 512 : laptop || target === 'room/tables' ? 1024 : 512;
    const webp = await sharp(image).resize(limit, limit, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: laptop ? 92 : 88, alphaQuality: 100, effort: 6, lossless: dataMap }).toBuffer();
    if (webp.length >= image.length) continue;
    texture.setImage(webp).setMimeType('image/webp');
    doc.createExtension(EXTTextureWebP).setRequired(true);
  }
  await io.write(join(output, target + '.glb'), doc);
}

await prepare('mesas', 'room/tables', 3);
await prepare('armchair', 'room/seating', 10, name => /^Armchair_(01|02|07|08|17)_/.test(name));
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
