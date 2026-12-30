import React, { memo, Suspense, useEffect, useMemo, useLayoutEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { Color, DoubleSide, Matrix4 } from 'three';
import { createManualDiagrams } from '../workbench/manualDiagrams.js';
import { sprues } from './sandbox.js';
import { pieceFrame } from './fitting.js';
import { RenderBoundary, useKitParts } from '../workbench/KitParts.jsx';
import { partPaint } from '../workbench/finishes.js';
import { Block, Carton, ModelObject, Print, useObjectShape } from './KitObjects.jsx';
import { print, sign } from './surfaces.js';
import { Merchandise, useShop } from './shop/Merchandise.jsx';

const flat = [-Math.PI / 2, 0, 0];
const rail = '#9cafbb';

function Label({ text, position, width, height, color, ink }) {
  const map = useMemo(() => sign(text, color, ink), [text, color, ink]);
  useEffect(() => () => map.dispose(), [map]);
  return <mesh position={position} rotation={flat}>
    <planeGeometry args={[width, height]} /><meshBasicMaterial map={map} />
  </mesh>;
}

function Pages({ model, page }) {
  const renderer = useThree(s => s.gl);
  const meshes = useKitParts(model);
  const diagrams = useMemo(() => createManualDiagrams(model, { meshes, renderer }), [model, meshes, renderer]);
  const map = useMemo(() => print(1080, 684, (c, w, h) => {
    c.fillStyle = '#efe9d5';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#847660';
    c.fillRect(538, 0, 4, h);
    const { codes } = sprues(model);
    for (let i = 0; i < 2; i++) {
      const step = page + i;
      const id = model.partIds[step];
      const x = 14 + i * 540;
      c.drawImage(diagrams.page(step), x, 9);
      c.fillStyle = '#15282b';
      c.font = 'bold 31px sans-serif';
      c.fillText(id ? codes[id] + '   ' + model.parts[id].name : 'COMPLETE', x + 3, 660, 500);
    }
  }), [diagrams, model, page]);
  useEffect(() => () => map.dispose(), [map]);
  useEffect(() => () => diagrams.dispose(), [diagrams]);
  return <group>
    <Block size={[0.47, 0.014, 0.303]} position-y={0.007} color="#ede4ce" />
    <mesh rotation={flat} position-y={0.015}>
      <planeGeometry args={[0.47, 0.303]} /><meshBasicMaterial map={map} />
    </mesh>
  </group>;
}

function Manual({ model }) {
  const width = 0.231 * model.coverAspect;
  return <>
    <Block size={[0.47, 0.014, 0.303]} position={[0, 0.007, 0]} color="#f0ead8" />
    <Print url={model.cover} rotation={flat} position={[0, 0.015, -0.023]} w={width} h={0.231} />
    <Label text="ASSEMBLY MANUAL" position={[0, 0.015, 0.12]} width={width} height={0.041} />
  </>;
}

const Piece = memo(function Piece({ mesh, item, slot, hot, attached, held, input, physicsKey }) {
  const frame = useMemo(() => pieceFrame(mesh, slot), [mesh, slot]);
  useObjectShape(input, physicsKey, attached ? null : frame);
  const { scale, rotation, center, lift } = frame;
  const paint = partPaint(slot.id, item.model.parts[slot.id], item.kit);
  return <>
    <group position-y={attached ? 0 : lift} scale={scale} rotation={rotation}>
      <mesh geometry={mesh.geometry} position={center} castShadow receiveShadow>
        <meshLambertMaterial color={hot ? '#ffffff' : attached ? '#b1c9cb' : paint.color}
          emissive={hot ? '#555555' : '#000000'} side={DoubleSide} flatShading />
      </mesh>
    </group>
    {!attached && !held && <LooseFrame size={frame.size} hot={hot} />}
  </>;
});

function RailNumbers({ tray }) {
  const map = useMemo(() => print(1536, 800, (c, w, h) => {
    c.textAlign = 'center';
    c.font = 'bold 28px monospace';
    for (const slot of tray.slots) {
      const x = (slot.x - slot.w * 0.29) / 0.664 * w + w / 2;
      const z = (slot.z - slot.d / 2) / 0.356 * h + h / 2;
      c.fillStyle = '#374951';
      c.fillRect(x - 24, z - 18, 48, 36);
      c.fillStyle = '#fff6df';
      c.fillText(slot.code.slice(1), x, z + 10);
    }
  }), [tray]);
  useEffect(() => () => map.dispose(), [map]);
  return <mesh position-y={0.027} rotation={flat}>
    <planeGeometry args={[0.664, 0.356]} /><meshBasicMaterial map={map} transparent depthWrite={false} />
  </mesh>;
}

function Sprue({ item, tray, parts, hot, cutting }) {
  const { kit } = item;
  const active = useMemo(() => tray.slots.filter(({ id }) => !kit.cut?.includes(id) && !kit.fitted.includes(id)),
    [tray, kit.cut, kit.fitted]);
  const frames = useMemo(() => active.map(slot => ({
    x: slot.x, y: 0.02, z: slot.z, w: slot.w * 0.88, d: slot.d * 0.8, hot: hot === slot,
  })), [active, hot]);
  return <>
    {[-1, 1].map(s => <Block key={s} position={[s * 0.324, 0.018, 0]} size={[0.013, 0.014, 0.345]} color={rail} />)}
    {Array.from({ length: tray.rows + 1 }, (_, i) =>
      <Block key={i} position={[0, 0.018, (i / tray.rows - 0.5) * 0.32]} size={[0.65, 0.012, 0.01]} color={rail} />)}
    <RailNumbers tray={tray} />
    {!!frames.length && <PartFrames frames={frames} />}
    {active.map(slot => <group key={slot.id} position={[slot.x, 0.018, slot.z]}>
      <Block position={[0, 0, -slot.d * 0.27]} size={[0.006, 0.006, slot.d * 0.54]}
        color={hot === slot ? '#111111' : rail} />
      {parts && <Piece mesh={parts[slot.id]} item={item} slot={slot} hot={hot === slot} attached />}
      {hot === slot && <Block position={[0, 0.019, -slot.d * 0.37]}
        size={[0.02, 0.004, 0.009]} color="#ffffff" />}
    </group>)}
    <Label text={tray.letter + '     ' + active.length + '/' + tray.ids.length} position={[-0.227, 0.028, 0.16]}
      width={0.171} height={0.033} color={cutting ? '#ffffff' : '#111111'} ink={cutting ? '#000000' : '#ffffff'} />
  </>;
}

function Parts({ item, tray, slot, hot, held, cutting, input, physicsKey }) {
  const parts = useKitParts(item.model);
  return slot ? <Piece mesh={parts[slot.id]} item={item} slot={slot} hot={!!hot} held={held} input={input} physicsKey={physicsKey} />
    : <Sprue {...{ item, tray, parts, hot, cutting }} />;
}

function Contents({ available, ...props }) {
  const fallback = props.tray ? <Sprue {...props} /> :
    <>
      <Block size={[0.064, 0.02, 0.04]} color="#bccbcf" position={[0, 0.01, 0]} />
      {!props.held && <LooseFrame size={[0.064, 0.02, 0.04]} hot={props.hot} />}
    </>;
  return available ? <RenderBoundary fallback={fallback} onError={() => {}}>
    <Suspense fallback={fallback}><Parts {...props} /></Suspense>
  </RenderBoundary> : fallback;
}

function OpenBox({ object, available }) {
  const { item, size: [w, , d], inside } = object;
  return <>
    <Block position={[0, 0.004, 0]} size={[w, 0.008, d]} color="#ae916c" />
    {[-1, 1].map(s => <group key={s}>
      <Block position={[s * w / 2, 0.061, 0]} size={[0.008, 0.122, d]} color="#edd6b1" />
      <Block position={[0, 0.061, s * d / 2]} size={[w, 0.122, 0.008]} color="#e0bd96" />
    </group>)}
    {inside && <group position-y={0.106}>
      <Block size={[0.665, 0.087, 0.357]} color="#9cabb3" position={[0, -0.053, 0]} />
      {inside.tray ? <Contents item={item} tray={inside.tray} available={available} /> : <Manual model={item.model} />}
    </group>}
  </>;
}

function Brush({ color }) {
  return <group position-y={0.016} rotation-x={Math.PI / 2}>
    <mesh position-y={0.047} castShadow>
      <cylinderGeometry args={[0.008, 0.013, 0.246, 8]} /><meshLambertMaterial color="#ed9a32" />
    </mesh>
    <mesh position-y={-0.065} castShadow>
      <cylinderGeometry args={[0.014, 0.015, 0.012, 8]} /><meshLambertMaterial color="#24262a" />
    </mesh>
    <mesh position-y={-0.095} castShadow>
      <cylinderGeometry args={[0.014, 0.017, 0.048, 8]} /><meshLambertMaterial color="#c7d2d7" />
    </mesh>
    <mesh position-y={-0.145} castShadow>
      <cylinderGeometry args={[0.017, 0.008, 0.052, 8]} /><meshLambertMaterial color={color ?? '#804325'} />
    </mesh>
  </group>;
}

function Brushes({ tool }) {
  return <>
    <mesh position-y={0.093} castShadow receiveShadow><cylinderGeometry args={[0.085, 0.085, 0.186, 10]} /><meshLambertMaterial color="#24262a" /></mesh>
    {tool && <group position={[0.016, 0.24, 0.03]} rotation-x={Math.PI / 2}><Brush /></group>}
    {['#d54a31', '#ffb332', '#74ab95', '#367997', '#263951'].map((color, i) =>
      <Block key={color} size={[0.017, 0.23 + ((i - 2) % 2) * 0.04, 0.017]}
        position={[(i - 2) * 0.032, 0.241, 0]} rotation-z={-(i - 2) * 0.15} color={color} />)}
  </>;
}

function PaintJar({ color }) {
  const { jarLabel: label } = useShop();
  return <group position-y={0.057}>
    <mesh castShadow receiveShadow><cylinderGeometry args={[0.046, 0.046, 0.114, 10]} /><meshLambertMaterial color={color} /></mesh>
    <mesh rotation-y={Math.PI} receiveShadow><cylinderGeometry args={[0.047, 0.047, 0.072, 10, 1, true]} />
      <meshLambertMaterial map={label} /></mesh>
    <mesh position-y={0.053} rotation-x={Math.PI / 2}>
      <torusGeometry args={[0.043, 0.0055, 4, 12]} /><meshLambertMaterial color="#bdc4c5" />
    </mesh>
    <mesh position-y={0.0575} rotation={flat}>
      <circleGeometry args={[0.039, 12]} /><meshBasicMaterial color={color} />
    </mesh>
  </group>;
}

function Cutter({ jaws }) {
  return <group position-y={0.018}>
    {[-1, 1].map(s => <group key={s} position-z={-0.043} rotation-y={s * jaws}>
      <Block position={[s * 0.029, 0, 0.088]} rotation-y={s * 0.33} size={[0.018, 0.016, 0.191]} color="#384553" />
      <Block position={[s * 0.044, 0, 0.131]} rotation-y={s * 0.29} size={[0.032, 0.029, 0.14]} color="#ff6221" />
      <Block position={[s * 0.059, 0, 0.185]} rotation-y={s * 0.29} size={[0.034, 0.031, 0.009]} color="#392e31" />
      <Block position={[-s * 0.014, 0, -0.045]} rotation-y={-s * 0.14} size={[0.02, 0.024, 0.102]} color="#58616b" />
      <Block position={[-s * 0.01, 0, -0.088]} rotation-y={s * 0.47} size={[0.011, 0.026, 0.033]} color="#ced8df" />
    </group>)}
    <mesh position-y={0.003} castShadow receiveShadow><cylinderGeometry args={[0.032, 0.032, 0.031, 10]} /><meshLambertMaterial color="#222934" /></mesh>
    <mesh position-y={0.02} castShadow receiveShadow><cylinderGeometry args={[0.013, 0.013, 0.005, 6]} /><meshLambertMaterial color="#dde5ec" /></mesh>
  </group>;
}

// Draw the corner marks for a whole sprue in one call. They stay in the
// part's local space and never add colliders or intercept the picking ray.
function PartFrames({ frames }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    const matrix = new Matrix4(), color = new Color();
    let i = 0;
    for (const { x, y, z, w, d, hot, placement } of frames) {
      const length = Math.min(w, d, 0.216) * (placement ? 1 / 3 : hot ? 0.3 : 0.21);
      const line = placement ? 0.006 : hot ? 0.0045 : 0.003;
      color.set(hot || placement ? '#ffffff' : '#000000');
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const u = x + a * w / 2, v = z + b * d / 2;
        mesh.setMatrixAt(i, matrix.makeScale(length, 0.003, line).setPosition(u - a * length / 2, y, v));
        mesh.setColorAt(i++, color);
        mesh.setMatrixAt(i, matrix.makeScale(line, 0.003, length).setPosition(u, y, v - b * length / 2));
        mesh.setColorAt(i++, color);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [frames]);
  return <instancedMesh ref={ref} args={[undefined, undefined, frames.length * 8]}>
    <boxGeometry /><meshBasicMaterial />
  </instancedMesh>;
}

function LooseFrame({ size: [w, h, d], hot }) {
  // Give even a very thin antenna a visible footprint on the mat.
  const frames = useMemo(() => [{ x: 0, y: h / 2, z: 0, hot,
    w: Math.max(w + 0.018, 0.055), d: Math.max(d + 0.018, 0.055) }], [w, h, d, hot]);
  return <PartFrames frames={frames} />;
}

export function Footprint({ size: [w, , d] }) {
  const frames = useMemo(() => [{ x: 0, y: 0.004, z: 0, w: w + 0.024, d: d + 0.024, placement: true }], [w, d]);
  return <PartFrames frames={frames} />;
}

export const LooseObject = memo(function LooseObject({ object, page, active, held, cutting, progress, available, input }) {
  const { item, size, type, tray, slot, key, pos } = object;
  const [w, h, d] = size;
  const footprint = input.current.shapes.get(key)?.size ?? size;
  let body;
  switch (type) {
    case 'cardboard': case 'mini': case 'stock': case 'catalog': body = null; break; // Drawn by StockBatches.
    case 'snack': case 'sample': case 'paintPack': body = <Merchandise object={object} />; break;
    case 'brushes': body = <Brushes tool={object.tool} />; break;
    case 'brush': body = <Brush color={object.load?.color} />; break;
    case 'paint': body = <PaintJar color={object.jar.color} />; break;
    case 'cutter': body = <Cutter jaws={(1 - progress) * 0.069} />; break;
    case 'manual': body = page !== null && available ? <RenderBoundary fallback={<Manual model={item.model} />} onError={() => {}}><Pages model={item.model} page={page} /></RenderBoundary> : <Manual model={item.model} />; break;
    case 'lid': body = <>
      <Block position={[0, h / 2, 0]} size={size} color="#ffffff" />
      <Print url={item.model.cover} rotation={flat} position={[0, h + 0.001, 0]} w={w} h={d} lit />
    </>; break;
    case 'box': body = object.open ? <OpenBox object={object} available={available} />
      : <Carton model={item.model} width={w} rotation={flat}
          position={[0, h / 2, 0]} highlight={!!active && object.rack} />; break;
    case 'model': body = <ModelObject item={item} ids={object.ids} input={input} physicsKey={key} width={w} available={available} />; break;
    default: body = <Contents {...{ item, tray, slot, available, cutting, input, held }} physicsKey={key} hot={slot ? active : active?.slot} />;
  }
  const root = useRef(null);
  useLayoutEffect(() => {
    const node = root.current;
    input.current.nodes.set(key, node);
    if (!held) {
      node.scale.setScalar(1);
      node.position.copy(pos);
      if (pos.q) node.quaternion.fromArray(pos.q);
      else node.rotation.set(0, pos.yaw, 0);
    }
    return () => { input.current.nodes.delete(key); };
  }, [held, key, pos, input]);
  return <group ref={root}
    position={[pos.x, pos.y, pos.z]} rotation={[0, pos.yaw, 0]}>
    <Suspense fallback={null}>{body}</Suspense>
    {active && !held && !object.rack && !object.shelf && type !== 'part' && type !== 'paintPack' &&
      <Footprint size={footprint} />}
  </group>;
});
