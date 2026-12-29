# Kito

Kito is a first-person model workshop built with React, Three.js and React Three Fiber. Choose one of eight kits, unpack the box, fit the parts, paint the model and put it on display.

## Workshop controls

The game starts at the large cutting mat. A prompt follows the object you point at. Walk up to the laptop to change settings, check the controls, manage copies, or transfer saves. On a touchscreen, tap the laptop screen to expand its controls. Tap **Close** to return to the room.

| Action | Desktop | Touch |
| --- | --- | --- |
| Walk | WASD | Left stick |
| Look around | Drag empty space, arrow keys or F for mouse look | Swipe empty space |
| Zoom view | + / −, or scroll with empty hands, brush or cutter. Shift + scroll while holding an item | Pinch over the object |
| Reset view | 0 | Tap the zoom level in the room, or Tools → Reset view at the bench |
| Lift, carry, place | Click or E, or drag and release | Tap or drag |
| Pull in or push out | Mouse wheel | Walk or look toward the target |
| Open box, read manual, fit part | X or the action beside the item | Tap the action |
| Previous or next manual page | Z or C | Tap the page control |
| Change hands | Q | Swap hands |
| Turn horizontally / tilt vertically | R / V (hold Shift to reverse) | Turn / Tilt |
| Throw | Right click or T | Throw |
| Put down both items | G or Escape | Drop both |

Tap **Open box** or press **X**. Place the lid, take out the manual, then lift out a lettered sprue. You can put a manual or sprue back by aiming at its open box. A thrown open box spills the remaining contents.

Pick up the orange cutter and aim at a part on a loose sprue. Hold the primary button or touch the part and slide down to snip. Select a loose part to move it, or press **Q** to keep the cutter in the other hand.

Start with any two matching parts from the same kit. Put one down and carry the other toward it. The part codes match the diagrams in the manual. Aim at the white square marking the nearest compatible joint. When the square fills, press **X** or **E**, or tap **Fit**. You can build separate sections in any order and join them the same way. All sections must be connected before the model can go on display.

You can carry and throw partial or finished builds. Point at a clear surface, use **R** to turn the model or **V** to tilt it, then click or press **E** to set it down. Finished models keep their position, including where you put them along a shelf. Use the photo station to save a picture from your current view. The open bin in the far corner holds whatever you toss in. You can reach in and take things back.

## Painting

Zoom up to **8×** in the room or **16×** in the close-up view. Scroll over the spot you want to paint or pinch around it. In close-up, drag with the right mouse button or slide two fingers to pan across the model.

Take a brush from either pot, click a jar to dip the bristles, then click a fitted part to paint it. Tap or press **E** for the same actions. Dip again to change paint. Point at the pot to return your brush. To work up close, aim at a model with a free hand and press **X**. You can rotate the model, adjust the finish and undo strokes there.

Basic colors are included. Turn left inside the store for **aisle 06, Paint Kits**. Pick up a box with **E** or a tap. Press **X** or tap **Open** to send its eight jars to the paint bench. You can also carry it back and use it on the bench. Picking up a box is free. Each extra set costs 25 of your 300 credits the first time you open it.

Click the paint box lid at the bench or the set name in the close-up view to cycle through sets you own. All 12 sets work with every model. Watercolors apply a translucent finish. **Laptop → Paint kits** returns loose paint boxes to the store. **My kit** gathers loose parts, and **Settings** returns the cutter, brushes and active jars.

Six visitors explore the two rooms, inspect kits and models, and comment on your progress. Try opening a box, joining parts, painting, or putting a finished build on display. A thrown object can bounce off a visitor, and a close pass can make them flinch.

## Kito Digital Model Store

From the starting mat, walk right through the automatic glass doors. Click or press **E** to pick up boxed kits, finished models and magazines, greet the clerk, or get coffee, noodles and canned drinks from the machines. Use **T** to throw what you're holding. You can carry everything back to the workshop. Shop boxes stay sealed, and moving shop stock doesn't change your build collection or cost anything.

Shoppers carry boxes between the front rack and the exchange table in the workshop. They sometimes toss a box on the way back. Visitors also collect noodles, coffee and soft drinks from the machines, carry them while walking, eat or drink, and toss their empty containers into the bin by the vending machine. They leave your own builds alone.

## Graphics and saves

In **Laptop → Settings**, use the arrows beside **Resolution** to choose 240p, 360p, 480p, 720p or Auto. Auto adapts to the device and frame rate. **PSX filter** toggles ordered dithering and 15-bit color. The default is 480p with the filter on. Both settings apply to the room, workbench and photos, and are remembered on this device.

Rapier simulates the workshop at a fixed 120 Hz. Room positions and rotations save locally. Save files transfer cut and fitted parts, paint and build data. Each device keeps its own furniture layout and object positions.

## Run locally

Use `pnpm install` and `pnpm dev` for development. Run `pnpm test` for the test suite.

To test installation and offline play, run `pnpm build` and then `pnpm preview`. Open the preview address in a regular browser window. Only production builds register the service worker. The development and preview ports have separate saves, so transfer a save file if you want to continue an existing build.

## Play anywhere

- Open **Laptop → Downloads**. Choose **Install Kito** for the browser prompt or installation instructions.
- While connected, tap a kit to download it. Wait for **Saved offline** before disconnecting. All copies of that kit share one download. You can also manage the download in the kit details. Removing a download leaves your builds intact.
- To move progress, open **Laptop → Save files → Export save**. Transfer the JSON file to the next device. Choose **Import save**, review the changes and confirm. Each transfer is a snapshot. Export again after building on the other device.
- The file includes kit copies, fitted parts, paint, stickers, owned paint kits, display settings, the selected build, manual spread, tray and 3D view. Download the 3D models separately on each device. Live camera access and undo history stay in the current session.
- Import adds missing builds and combines owned paint kits. If the same build differs, Kito keeps both versions by default. Choose **Replace** only if you want the file's version to overwrite the matching local builds. Export a backup before clearing site data or changing browsers.

## Hosting

Serve the contents of `dist/` at the root of an [HTTPS origin or a local loopback address](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable). Route direct visits to `/build`, `/my-collections`, `/my-collections/:id` and `/hobby-room` to `index.html`. Serve `sw.js` as JavaScript with revalidation enabled. Keep the built files byte-for-byte intact because offline caching checks their hashes.

Serve `.wasm` as `application/wasm` for streaming compilation. Enable Brotli or gzip for JavaScript, CSS, SVG and WebAssembly. Files under `/assets/` have content hashes and can be cached as immutable. Revalidate `index.html`, `sw.js` and the manifest.

The worker caches the app, physics engine, visitors, shared artwork and lazy workbench code on first load. Full kit models are opt-in. [Worker updates](https://web.dev/articles/service-worker-lifecycle) take effect after the previous tabs and app windows close. Unchanged models stay downloaded across updates. A revised model needs a new download.

## Preparing assets

Each kit in `models/<slug>/` has a `source.glb`, a kit-specific `prepare.mjs`, the generated `kit.glb`, a `cover.webp`, a `trays.webp` sheet and its part definitions in `parts.js`. Keep the slug and mesh names stable. Existing saves and download URLs use them.

Run `pnpm prepare-kit` after changing geometry. It regenerates all eight kits and the shop miniatures in `models/showcase.glb`. For one kit, run its `prepare.mjs` with Node and then `node scripts/models/showcase.mjs`. Commit the generated GLBs with the source change. Meshopt compresses the geometry while retaining full-precision positions and individual part pivots. The browser and tests share the decoder in `src/render/modelLoader.js`.

Use an 800 × 500 WebP for each cover. Tray sheets are 304 pixels wide with a 57-pixel row for each tray in manual order. The build groups these files by kit in `dist/assets/kits/`. Only the playable kit GLBs need a separate offline download.

## Project layout

- `models/` holds the eight kits, the shop miniatures and [character assets and credits](models/characters/README.md).
- `scripts/models/` contains the shared geometry tools and preparation scripts.
- `src/assets/` holds the Kito mark in `brand/`, audio in `sounds/` and [room textures and credits](src/assets/textures/README.md) in `textures/`.
- `src/room/` contains the first-person workshop, physics and interactions. Visitor movement, poses and dialogue live in `src/room/visitors/`.
- `src/render/` contains shared resolution controls and the PSX shader.
- `src/workbench/` contains the seated build, paint and photo tools.
- `src/offline/` contains install, download, cache and transfer controls.
