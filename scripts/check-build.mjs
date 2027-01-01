import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { validateBytes } from 'gltf-validator';
import sharp from 'sharp';

// Validate source geometry as well as shipped assets. The loader tests also
// decode Meshopt streams, which the structural validator cannot inspect.
const models = globSync('models/**/*.glb');
for (const file of models) {
  const { issues } = await validateBytes(readFileSync(file), { maxIssues: 0 });
  const problems = issues.messages.filter(issue => issue.severity <= 1);
  assert.deepEqual(problems, [], file);
}

const [header] = readFileSync('dist/sw.js', 'utf8').split('\n');
const { shell, kits } = JSON.parse(header.slice(header.indexOf(' = ') + 3, -1));
const catalog = globSync('models/*/kit.glb');
assert.equal(Object.keys(kits).length, catalog.length);
for (const file of catalog) {
  const slug = file.split(/[\\/]/)[1];
  assert.ok(Object.keys(kits).some(path => path.startsWith('/assets/kits/' + slug + '/kit-')), slug);
  // The printed layouts use the whole photo. Both angles must work before
  // the player downloads a kit, with white space around the model.
  for (const [name, aspect] of [['cover', 2], ['feature', 4 / 3]]) {
    const path = Object.keys(shell).find(url => url.startsWith('/assets/kits/' + slug + '/' + name + '-'));
    assert.ok(path, 'Missing offline photo ' + slug + '/' + name);
    const { data, info: { width, height } } = await sharp('dist' + path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(width / height, aspect, path);
    const white = i => data[3*i] >= 240 && data[3*i + 1] >= 240 && data[3*i + 2] >= 240;
    for (let x = 0; x < width; x++) assert.ok(white(x) && white(width * (height - 1) + x), path);
    for (let y = 0; y < height; y++) assert.ok(white(y * width) && white((y + 1) * width - 1), path);
  }
}
let shared = 0, geometry = 0, downloads = 0;
for (const path of [...Object.keys(shell), ...Object.keys(kits)]) {
  const data = readFileSync('dist' + path);
  const hash = 'sha256-' + createHash('sha256').update(data).digest('base64');
  if (kits[path]) {
    assert.ok(!shell[path], 'Kit must stay opt-in ' + path);
    assert.deepEqual(kits[path], { bytes: data.length, integrity: hash });
    downloads += data.length;
  } else {
    assert.equal(shell[path], hash, path);
    shared += data.length;
    if (path.endsWith('.glb')) geometry += data.length;
  }
}
assert.ok(shell['/index.html'] && shell['/manifest.webmanifest']);
const { icons } = JSON.parse(readFileSync('dist/manifest.webmanifest'));
const html = readFileSync('dist/index.html', 'utf8');
for (const [, sizes, src] of html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*sizes="([^"]+)"[^>]*href="([^"]+)"/g)) {
  icons.push({ sizes, src });
}
for (const { src, sizes } of icons) {
  assert.ok(shell[src], 'Missing offline icon ' + src);
  const { width, height } = await sharp('dist' + src).metadata();
  assert.equal(sizes, width + 'x' + height, src);
}
assert.equal(globSync('dist/**/*.glb').length, models.filter(f => !f.endsWith('source.glb')).length);
console.log(`${models.length} GLBs validated. Offline install ${shared} bytes including ${geometry} bytes of GLBs. Optional kits ${downloads} bytes.`);
assert.ok(shared <= 7_500_000, 'Offline install exceeds 7.5 MB');
assert.ok(geometry <= 2_000_000, 'Shared GLBs exceed 2 MB');
