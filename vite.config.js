import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import wasm from 'vite-plugin-wasm';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  // Browser test profiles contain locked files on Windows.
  server: { watch: { ignored: ['**/.taste-skill/**', '**/media/**'] } },
  build: {
    rollupOptions: {
      output: {
        assetFileNames({ originalFileNames }) {
          const kit = originalFileNames[0]?.match(/^models\/([^/]+)\/(?:kit\.glb|cover\.webp|feature\.webp|trays\.webp)$/);
          return kit ? 'assets/kits/' + kit[1] + '/[name]-[hash][extname]' : 'assets/[name]-[hash][extname]';
        },
        // Retain the large engines in the browser cache across game updates.
        manualChunks(id) {
          if (id.endsWith('.css')) return;
          if (id.includes('/node_modules/@dimforge/')) return 'physics';
          if (id.endsWith('/three/build/three.core.js')) return 'three-core';
          if (id.includes('/node_modules/three/build/')) return 'three-renderer';
          // Let workbench-only add-ons stay in the lazy workbench bundle.
          if (id.includes('/node_modules/three/examples/')) return;
          if (id.includes('/node_modules/')) return 'vendor';
        },
      },
    },
  },
  plugins: [wasm(), {
    // The room needs the layout for picking and saved loose pieces before
    // the optional kit download. Only read the GLB's JSON chunk at build time.
    name: 'kito-part-dimensions',
    load(id) {
      if (!id.endsWith('/kit.glb?dimensions')) return;
      const file = id.split('?')[0];
      this.addWatchFile(file);
      const bytes = readFileSync(file);
      const { nodes, meshes, accessors } = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      // Alphabetical order avoids repeating every part ID in the offline
      // bundle. Node order in the GLB can differ from assembly order.
      const sizes = nodes.sort((a, b) => a.name < b.name ? -1 : 1).map(({ mesh }) => {
        const { min, max } = accessors[meshes[mesh].primitives[0].attributes.POSITION];
        const sides = max.map((v, i) => Math.round((v - min[i]) * 1000)).sort((a, b) => b - a);
        return sides;
      });
      return 'export default ' + JSON.stringify(sizes);
    },
  }, {
    name: 'kito-preload',
    apply: 'build',
    transformIndexHtml(_, { bundle }) {
      // Rollup may emit assets in a different order. Keep identical builds
      // from generating spurious service worker updates.
      return Object.keys(bundle).filter(name => /\.(wasm|woff2)$/.test(name)).sort().map(name => ({
        tag: 'link', attrs: { rel: 'preload', href: '/' + name, crossorigin: '',
          as: name.endsWith('.wasm') ? 'fetch' : 'font' },
      }));
    },
  }, {
    name: 'kito-offline',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      // Include lazy chunks and public assets with stable URLs.
      const shell = {};
      const kits = {};
      const icons = readdirSync('public/icons').filter(file => file.endsWith('.png')).map(file => 'icons/' + file);
      const files = [...Object.keys(bundle), 'manifest.webmanifest', ...icons].sort();
      for (const file of files) {
        if (file.endsWith('.map')) continue;
        const data = readFileSync(join(dir, file));
        const integrity = 'sha256-' + createHash('sha256').update(data).digest('base64');
        // Characters are shared room assets. Only the large model kits are opt-in.
        if (/(^|\/)kit-[^/]+\.glb$/.test(file)) kits['/' + file] = { bytes: data.length, integrity };
        else shell['/' + file] = integrity;
      }
      const worker = readFileSync('src/offline/worker.js', 'utf8');
      const version = createHash('sha256').update(worker).update(JSON.stringify({ shell, kits })).digest('hex').slice(0, 16);
      writeFileSync(join(dir, 'sw.js'),
        'const { version, shell, kits } = ' + JSON.stringify({ version, shell, kits }) + ';\n' + worker);
    },
  }],
});
