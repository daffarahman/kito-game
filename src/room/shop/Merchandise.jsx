import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, DoubleSide, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import { drawKitCover, kitBlue, kitYellow, kitWhite } from '../../kitCover.js';
import { modelLoader } from '../../render/modelLoader.js';
import { models } from '../../../models/index.js';
import shippingBox from '../../../models/room/carton.glb?url';
import showcase from '../../../models/showcase.glb?url';
import logo from '../../assets/brand/kito.svg';
import wordmarkUrl from '../../assets/brand/kito-wordmark.svg';
import refreshments from '../../assets/textures/refreshments.webp';
import { boxLabel, paintLabel, print, speckle, wornPaint } from '../surfaces.js';
import { paintSleeve } from '../paintArt.js';

const urls = [refreshments, logo, wordmarkUrl, ...models.map(m => m.cover)];
// Start independent downloads together, before the first suspense boundary.
useLoader.preload(TextureLoader, urls);
useLoader.preload(modelLoader, showcase);
useLoader.preload(modelLoader, shippingBox);
const colors = ['#c52811', '#44261b', '#113381', '#edb514'];
const display = createContext(null);
export const useShop = () => useContext(display);

function pixel(width, height, draw) {
  const map = print(width, height, (c, w, h) => {
    draw(c, w, h);
    speckle(c, w, h, 19);
  });
  return map;
}

function packaging(model, image, label, book) {
  const resolution = book ? 256 : 512;
  const map = pixel(resolution, resolution, c => {
    c.scale(resolution / 256, resolution / 256);
    c.imageSmoothingQuality = 'high';
    c.fillStyle = book ? '#e3d6ad' : kitWhite;
    c.fillRect(0, 0, 256, 256);
    if (!book) c.drawImage(image, 0, 0, 256, 164);
    else {
      c.fillStyle = kitBlue;
      c.fillRect(0, 0, 256, 164);
      c.fillStyle = kitYellow;
      c.fillRect(0, 0, 256, 34);
      c.fillStyle = kitBlue;
      c.font = 'italic 900 34px sans-serif';
      c.fillText('SCALE', 9, 29);
      c.font = 'bold 16px sans-serif';
      c.fillText('MONTHLY', 137, 26);
      // The 161-row face spans a 0.32 × 0.419 m magazine in the shop.
      const height = 161 * (0.32 / 0.419) / model.coverAspect;
      c.drawImage(image, 0, 79 - height / 2, 256, height);
      c.font = 'bold 17px sans-serif';
      c.fillStyle = kitYellow;
      c.fillText(model.name.toUpperCase(), 7, 142, 240);
      c.fillStyle = kitWhite;
      c.font = 'bold 10px monospace';
      c.fillText('BUILD GUIDE   /   PAINT & DETAIL', 7, 157);
    }
    c.drawImage(label.image, 0, 166, 256, 46);
    c.fillStyle = book ? '#cbb995' : kitWhite;
    c.fillRect(0, 214, 256, 42);
    if (!book) return;
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? '#e6dabe' : '#fbf0d5';
      c.fillRect(0, 214 + i * 4, 256, 3);
    }
  });
  return map;
}

function packageMesh(book) {
  const shape = new BoxGeometry();
  const uv = shape.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4);
    const u = uv.getX(i), v = uv.getY(i);
    if (face >= 4) uv.setXY(i, u, (94 + v * 161) / 256);
    else if (book) uv.setXY(i, u, (2 + v * 37) / 256);
    else uv.setXY(i, face < 2 ? v : u, (45 + (face < 2 ? 1 - u : v) * 43) / 256);
  }
  shape.translate(0, 0.5, 0);
  return shape;
}

function paintCarton() {
  const shape = new BoxGeometry().translate(0, 0.5, 0);
  const { uv, normal } = shape.attributes;
  // Wrap the printed header over both long edges and its logo around the ends.
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    if (normal.getY(i)) uv.setY(i, 1 - (1 - v) * 118 / 360);
    if (normal.getX(i)) uv.setXY(i, v * 226 / 768, 1 - u * 108 / 360);
  }
  return shape;
}

function drinks(image) {
  return colors.map((color, i) => pixel(256, 128, c => {
    c.fillStyle = color;
    c.fillRect(0, 0, 256, 128);
    const size = image.width / 2;
    const sx = (i % 2) * size, sy = Math.floor(i / 2) * size;
    c.drawImage(image, sx + 1, sy + 1, size - 2, size - 2, 73, 0, 110, 128);
    c.drawImage(image, sx, sy, size, size, 0, 0, 53, 66);
    c.fillStyle = '#fff2ce';
    c.fillRect(202, 11, 45, 86);
    c.fillRect(6, 78, 44, 35);
    c.fillStyle = '#2d2222';
    for (let k = 0; k < 13; k++) c.fillRect(205, 17 + k * 6, 38 - k % 4 * 3, k ? 2 : 4);
    for (let k = 0; k < 16; k++) c.fillRect(9 + k * 2.4, 82, k % 3 ? 1 : 2, 25);
    c.fillStyle = '#fff2ce';
    c.font = 'bold 10px monospace';
    c.fillText(i === 0 ? 'NET 86g' : '355 mL', 204, 114);
  }));
}

export function ShopAssets({ children }) {
  const art = useLoader(TextureLoader, urls);
  const { nodes } = useLoader(modelLoader, showcase);
  const { scene: cardboard } = useLoader(modelLoader, shippingBox);
  const resources = useMemo(() => {
    // Bake the GLB axes and scale once. Each instance uses its physics dimensions.
    cardboard.updateMatrixWorld(true);
    const mesh = cardboard.getObjectByProperty('isMesh', true);
    const shipping = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    shipping.computeBoundingBox();
    const center = shipping.boundingBox.getCenter(new Vector3());
    const size = shipping.boundingBox.getSize(new Vector3());
    shipping.translate(-center.x, -shipping.boundingBox.min.y, -center.z);
    shipping.scale(1 / size.x, 1 / size.y, 1 / size.z);
    const [products, mark, wordmark, ...sheets] = art.map(t => t.image);
    const images = models.map((m, i) => {
      const cover = document.createElement('canvas');
      cover.width = 800;
      cover.height = 500;
      return drawKitCover(cover, m, sheets[i], mark);
    });
    // useLoader caches an array of URLs as a unit. A second lookup by a
    // single URL would load each cover again for the workshop boxes.
    const covers = new Map(models.map((model, i) => {
      const texture = new CanvasTexture(images[i]);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      return [model.cover, texture];
    }));
    const boxLabels = new Map(models.map(m => [m.cover, boxLabel(m, mark)]));
    const packages = book => models.map((m, i) => packaging(m, images[i], boxLabels.get(m.cover), book));
    return {
      nodes, images, mark, wordmark, shipping, cardboardMap: mesh.material.map, wear: wornPaint(), covers, boxLabels, jarLabel: paintLabel(), labels: drinks(products), products,
      stock: packages(false), catalog: packages(true),
      carton: packageMesh(false), book: packageMesh(true), paintBox: paintCarton(),
    };
  }, [art, nodes, cardboard]);
  useEffect(() => () => {
    resources.wear.dispose();
    resources.book.dispose();
    resources.shipping.dispose();
    resources.carton.dispose();
    resources.paintBox.dispose();
    resources.jarLabel.dispose();
    for (const map of [...resources.covers.values(), ...resources.stock, ...resources.catalog, ...resources.labels, ...resources.boxLabels.values()]) map.dispose();
  }, [resources]);
  return <display.Provider value={resources}>{children}</display.Provider>;
}

export function Product({ object }) {
  const { labels, wear } = useShop();
  const { size: [w, h], product } = object;
  const can = product > 1;
  const r = w / 2, base = can ? r : r * 0.75;
  const rim = can ? '#bec3c0' : product === 1 ? '#302624' : '#fdf1cd';
  return <group>
    <mesh rotation-y={Math.PI} position-y={h / 2} castShadow>
      <cylinderGeometry args={[r, base, h - 0.012, 12, 1, true]} />
      <meshLambertMaterial flatShading map={labels[product]} />
    </mesh>
    <mesh position-y={0.005}>
      <cylinderGeometry args={[base, base * 0.96, 0.01, 12]} />
      <meshLambertMaterial color={rim} map={wear} />
    </mesh>
    <mesh position-y={h - 0.007}>
      <cylinderGeometry args={[r * (can ? 0.92 : 1.02), r * 1.04, 0.014, 12]} />
      <meshLambertMaterial color={rim} map={wear} />
    </mesh>
    {can && <mesh position={[0, h, 0.008]}>
      <boxGeometry args={[0.022, 0.004, 0.046]} /><meshLambertMaterial color="#666b68" map={wear} />
    </mesh>}
    {object.empty || object.open ? <mesh rotation-x={-Math.PI / 2} position-y={h + 0.001}>
      <circleGeometry args={[r * (can ? 0.43 : 0.88), 10]} />
      <meshLambertMaterial map={wear} color={object.empty ? '#403936' : product === 0 ? '#e9bc63' : '#532c17'} />
    </mesh> : product === 0 && <mesh rotation-x={-Math.PI / 2} position-y={h + 0.001}>
      <circleGeometry args={[r * 0.94, 12]} />
      <meshLambertMaterial map={labels[0]} />
    </mesh>}
  </group>;
}

export function Miniature({ kit, width, ...props }) {
  const { nodes } = useShop();
  const geometry = nodes[kit.slug].geometry;
  return <mesh geometry={geometry} scale={width} position-y={-geometry.boundingBox.min.y * width}
    rotation-y={kit.category === 'car' ? Math.PI / 2 : 0} castShadow receiveShadow {...props}>
    <meshLambertMaterial flatShading vertexColors side={DoubleSide} />
  </mesh>;
}

function PaintPack({ kit, size }) {
  const { mark, paintBox } = useShop();
  const sleeve = useMemo(() => paintSleeve(kit, mark), [kit, mark]);
  useEffect(() => () => sleeve.dispose(), [sleeve]);
  return <mesh geometry={paintBox} scale={size} castShadow receiveShadow>
    <meshLambertMaterial map={sleeve} emissiveMap={sleeve} emissive="#383933" />
  </mesh>;
}

export function Merchandise({ object }) {
  const { size, type, kit } = object;
  if (type === 'paintPack') return <PaintPack kit={kit} size={size} />;
  if (type === 'snack') return <Product object={object} />;
  return <Miniature kit={kit} width={size[0]} />;
}
