import React, { createContext, use, useContext, useEffect, useMemo, useRef } from 'react';
import { useLoader } from '@react-three/fiber';
import { BoxGeometry, DoubleSide, Sphere, TextureLoader, Vector3 } from 'three';
import '../../print.css';
import { bookType, boxType } from '../../kitCover.js';
import { bookMesh, bookPrint, cartonMesh, cartonPrint, lidMesh } from './packaging.js';
import { modelLoader } from '../../render/modelLoader.js';
import { models } from '../../../models/index.js';
import shippingBox from '../../../models/room/carton.glb?url';
import showcase from '../../../models/showcase.glb?url';
import logo from '../../assets/brand/kito.svg';
import wordmarkUrl from '../../assets/brand/kito-wordmark.svg';
import refreshments from '../../assets/textures/refreshments.webp';
import { paintLabel, print, speckle, wornPaint } from '../surfaces.js';
import { paintSleeve } from '../paintArt.js';
import { distant } from '../visibility.js';
import { useRoomView } from '../RoomView.jsx';
import { roomLighting } from '../lighting.js';
import { materialProps } from '../../workbench/partMaterial.js';
import { milkshakeMachine, machines } from './layout.js';
import { milkshakeArt } from './milkshake.js';
import { mug } from './stock.js';
import { drinkLogo } from './prints.js';

// Textures are printed once. Wait for both local typefaces before rasterizing.
const printFonts = Promise.allSettled([boxType, bookType].map(type => document.fonts.load('600 32px ' + type)));
const urls = [refreshments, logo, wordmarkUrl, ...models.flatMap(m => [m.cover, m.feature])];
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

function paintCarton() {
  const shape = new BoxGeometry().translate(0, 0.5, 0);
  const { uv, normal } = shape.attributes;
  // Wrap the printed header over both long edges and its logo around the ends.
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    if (normal.getY(i)) uv.setY(i, 1 - (1 - v) * 108 / 360);
    if (normal.getX(i)) uv.setXY(i, v * 226 / 750, 1 - u * 108 / 360);
  }
  return shape;
}

function drinks(image) {
  return colors.map((color, i) => pixel(256, 128, c => {
    c.fillStyle = color;
    c.fillRect(0, 0, 256, 128);
    drinkLogo(c, image, i, 73, 0, 110, 128, 1);
    drinkLogo(c, image, i, 0, 0, 53, 66);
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
  const { nodes, scenes } = useLoader(modelLoader, showcase);
  const { scene: cardboard } = useLoader(modelLoader, shippingBox);
  use(printFonts);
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
    const images = new Map(urls.map((url, i) => [url, art[i].image]));
    const mark = images.get(logo);
    const products = images.get(refreshments);
    const stock = models.map(model => cartonPrint(model, images.get(model.cover), mark));
    return {
      nodes, distantModels: Object.fromEntries(scenes[1].children.map(m => [m.name, m.geometry])),
      images, mark, wordmark: images.get(wordmarkUrl), shipping, cardboardMap: mesh.material.map, wear: wornPaint(),
      jarLabel: paintLabel(), labels: drinks(products), milkshake: milkshakeArt(), products, stock,
      covers: new Map(models.map((model, i) => [model.cover, stock[i]])),
      catalog: models.map(model => bookPrint(model, images.get(model.feature))),
      carton: cartonMesh(), lid: lidMesh(), book: bookMesh(), paintBox: paintCarton(),
    };
  }, [art, nodes, scenes, cardboard]);
  useEffect(() => () => {
    resources.wear.dispose();
    resources.book.dispose();
    resources.shipping.dispose();
    resources.carton.dispose();
    resources.lid.dispose();
    resources.paintBox.dispose();
    resources.jarLabel.dispose();
    for (const asset of Object.values(resources.milkshake)) asset.dispose();
    for (const map of [...resources.stock, ...resources.catalog, ...resources.labels]) map.dispose();
  }, [resources]);
  return <display.Provider value={resources}>{children}</display.Provider>;
}

function Milkshake({ art, empty }) {
  return <group>
    <mesh geometry={art.glass}>
      <meshPhysicalMaterial {...materialProps({ color: '#c5e1e6', finish: 'glass', gloss: 88, opacity: 0.24 })} />
    </mesh>
    <mesh geometry={art.badge} position-y={0.177}>
      <meshLambertMaterial map={art.logo} alphaTest={0.45} emissiveMap={art.logo} emissive="#808080" />
    </mesh>
    {!empty && <>
      <mesh position-y={0.146} castShadow>
        <cylinderGeometry args={[mug.radius - 0.005, mug.radius - 0.005, 0.258, 32]} />
        <meshLambertMaterial map={art.shake} emissiveMap={art.shake} emissive="#8b8080" />
      </mesh>
      <mesh position-y={0.275} scale={[1, 0.12, 1]}>
        <sphereGeometry args={[mug.radius - 0.005, 24, 8]} />
        <meshLambertMaterial color="#fff3df" emissive="#6d6154" />
      </mesh>
      <mesh position={[0.018, 0.305, -0.002]} rotation-z={-0.27}>
        <cylinderGeometry args={[0.0047, 0.0047, 0.083, 10]} />
        <meshLambertMaterial color="#151619" />
      </mesh>
    </>}
  </group>;
}

export function Product({ object }) {
  const { labels, wear, milkshake } = useShop();
  const { size: [w, h], product } = object;
  if (product === milkshakeMachine.product) return <Milkshake art={milkshake} empty={object.empty} />;
  const can = machines[product].can;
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
  const { nodes, distantModels } = useShop();
  const geometry = nodes[kit.slug].geometry;
  const far = distantModels[kit.slug + '-far'];
  const mesh = useRef();
  const bounds = useMemo(() => new Sphere(), []);
  useRoomView((view, camera, shadow) => {
    const node = mesh.current;
    bounds.copy(geometry.boundingSphere).applyMatrix4(node.matrixWorld);
    node.visible = shadow || view.intersectsSphere(bounds);
    if (node.visible) node.geometry = distant(camera, bounds.center, width, node.geometry === far) ? far : geometry;
  });
  return <mesh ref={mesh} geometry={geometry} scale={width} position-y={-geometry.boundingBox.min.y * width}
    rotation-y={kit.category === 'car' ? Math.PI / 2 : 0} castShadow receiveShadow {...props}>
    <meshPhongMaterial onBeforeCompile={roomLighting} flatShading vertexColors side={DoubleSide} specular="#a27c4a" shininess={36} />
  </mesh>;
}

function PaintPack({ kit, size }) {
  const { mark, paintBox } = useShop();
  const sleeve = useMemo(() => paintSleeve(kit, mark), [kit, mark]);
  useEffect(() => () => sleeve.dispose(), [sleeve]);
  return <mesh geometry={paintBox} scale={size} castShadow receiveShadow>
    <meshLambertMaterial map={sleeve} emissiveMap={sleeve} emissive="#aaaaaa" />
  </mesh>;
}

export function Merchandise({ object }) {
  const { size, type, kit } = object;
  if (type === 'paintPack') return <PaintPack kit={kit} size={size} />;
  if (type === 'snack') return <Product object={object} />;
  return <Miniature kit={kit} width={size[0]} />;
}
