import {
  Box3, Color, DirectionalLight, HemisphereLight, Mesh, MeshPhysicalMaterial,
  OrthographicCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderTarget,
} from 'three';
import { materialProps } from './partMaterial.js';
import { partPaint } from './finishes.js';

const width = 192, height = 144;

function framePart(camera, geometry, eye) {
  camera.position.fromArray(eye ?? [6, 5.3, 6.5]);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const projected = new Box3();
  const point = new Vector3();
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    projected.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(camera.matrixWorldInverse));
  }
  const center = projected.getCenter(new Vector3());
  const size = projected.getSize(new Vector3());
  const halfWidth = Math.max(size.x, size.y * width / height) * 0.54;
  const halfHeight = halfWidth * height / width;
  camera.left = center.x - halfWidth;
  camera.right = center.x + halfWidth;
  camera.bottom = center.y - halfHeight;
  camera.top = center.y + halfHeight;
  camera.updateProjectionMatrix();
}

// Read up to 16 tiles at once. A readback per part stalls the GPU dozens
// of times on long trays, especially on mobile tile-based renderers.
export function renderThumbnails(renderer, parts, definitions, kit) {
  const ids = Object.keys(parts);
  if (!ids.length) return {};
  const columns = Math.min(ids.length, 4);
  const rows = Math.min(Math.ceil(ids.length / columns), 4);
  const capacity = columns * rows;
  const target = new WebGLRenderTarget(width * columns, height * rows);
  target.texture.colorSpace = SRGBColorSpace;
  target.scissorTest = true;
  const pixels = new Uint8Array(target.width * target.height * 4);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tile = ctx.createImageData(width, height);
  const scene = new Scene();
  const material = new MeshPhysicalMaterial();
  const mesh = new Mesh(parts[ids[0]].geometry, material);
  const sky = new HemisphereLight('#f1f3e6', '#6d7975', 1.12);
  const lamp = new DirectionalLight('#fff4df', 2.25);
  lamp.position.set(3, 8, 6);
  const bounce = new DirectionalLight('#d9e7ee', 1.28);
  bounce.position.set(-6, 2, -4);
  scene.add(mesh, sky, lamp, bounce);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40);
  const previousTarget = renderer.getRenderTarget();
  const previousColor = renderer.getClearColor(new Color());
  const previousAlpha = renderer.getClearAlpha();
  const thumbnails = {};
  try {
    renderer.setClearColor(0, 0);
    for (let start = 0; start < ids.length; start += capacity) {
      const batch = ids.slice(start, start + capacity);
      batch.forEach((id, i) => {
        mesh.geometry = parts[id].geometry;
        framePart(camera, mesh.geometry, definitions[id].thumbnailEye);
        const paint = partPaint(id, definitions[id], kit);
        const props = materialProps({ ...paint, opacity: Math.max(0.48, paint.opacity) });
        if (material.transparent !== props.transparent || material.onBeforeCompile !== props.onBeforeCompile) {
          material.needsUpdate = true;
        }
        material.setValues(props);
        target.viewport.set(i % columns * width, Math.floor(i / columns) * height, width, height);
        target.scissor.copy(target.viewport);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      });
      renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);
      batch.forEach((id, i) => {
        const x = i % columns * width;
        const y = Math.floor(i / columns) * height;
        for (let row = 0; row < height; row++) {
          const offset = ((y + row) * target.width + x) * 4;
          tile.data.set(pixels.subarray(offset, offset + width * 4), (height - row - 1) * width * 4);
        }
        ctx.putImageData(tile, 0, 0);
        thumbnails[id] = canvas.toDataURL('image/png');
      });
    }
  } finally {
    renderer.setRenderTarget(previousTarget);
    renderer.setClearColor(previousColor, previousAlpha);
    target.dispose();
    material.dispose();
  }
  return thumbnails;
}
