import { readFile } from 'node:fs/promises';
import { modelLoader } from '../../src/render/modelLoader.js';

// Run generated assets through the game's decoder in both tests and tooling.
export async function loadModel(path) {
  const data = await readFile(new URL('../../models/' + path, import.meta.url));
  return modelLoader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');
}
