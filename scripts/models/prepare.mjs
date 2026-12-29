import { readdir } from 'node:fs/promises';

// Each kit owns its conversion rules. Generate the shop only after all kits
// have been written, since its miniatures use their assembled geometry.
const root = new URL('../../models/', import.meta.url);
for (const folder of await readdir(root, { withFileTypes: true })) {
  if (!folder.isDirectory()) continue;
  const dir = new URL(folder.name + '/', root);
  if ((await readdir(dir)).includes('prepare.mjs')) await import(new URL('prepare.mjs', dir));
}
await import('./showcase.mjs');
