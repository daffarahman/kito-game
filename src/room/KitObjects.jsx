import React, { Suspense, useEffect, useLayoutEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { TextureLoader } from 'three';
import { modelFrame, modelShape } from './fitting.js';
import { FittedParts, RenderBoundary, useKitParts } from '../workbench/KitParts.jsx';
import { restoreDecals } from '../workbench/restoreDecals.js';
import { arrayAt, island, yawAt } from './navigation.js';
import { useShop } from './shop/Merchandise.jsx';
import { print, sign } from './surfaces.js';

export function LidPrint({ url, position, rotation, w, h }) {
  const { covers, lid } = useShop();
  const map = covers.get(url);
  return <mesh geometry={lid} position={position} rotation={rotation} scale={[w, h, 1]} receiveShadow>
    <meshLambertMaterial map={map} emissive="#777777" emissiveMap={map} />
  </mesh>;
}

export function Block({ size, color, map, position, ...props }) {
  const { wear } = useShop();
  return <mesh position={position} castShadow receiveShadow {...props}>
    <boxGeometry args={size} />
    <meshLambertMaterial color={color} map={map || wear} />
  </mesh>;
}

export function Carton({ model, width = 0.68, highlight, ...props }) {
  const h = width / model.coverAspect;
  const { covers, carton } = useShop();
  const map = covers.get(model.cover);
  return <group {...props}>
    <Block size={[width * 0.994, h * 0.993, width * 0.217]} color="#ffffff" />
    <mesh geometry={carton} scale={[width, h, width * 0.18]} position={[0, -h / 2, width * 0.028]} castShadow receiveShadow>
      <meshLambertMaterial map={map} emissive="#777777" emissiveMap={map} />
    </mesh>
    {highlight && <mesh position={[0, 0, -0.001]}>
      <boxGeometry args={[width + 0.02, h + 0.02, width * 0.218]} />
      <meshBasicMaterial color="#ffffff" />
    </mesh>}
  </group>;
}

export function useObjectShape(input, physicsKey, shape) {
  useLayoutEffect(() => {
    if (input && shape) {
      input.current.shapes.set(physicsKey, shape);
      input.current.physics?.shape(physicsKey, shape);
      input.current.invalidate?.();
      return () => { input.current.shapes.delete(physicsKey); };
    }
  }, [input, shape, physicsKey]);
}

function ScaleModel({ item, ids, width, centered, input, physicsKey }) {
  const { model } = item;
  const parts = useKitParts(model);
  const kit = useMemo(() => ({ ...restoreDecals(item.kit, model.parts, parts, model.previousPivots), fitted: ids }),
    [item.kit, model, parts, ids]);
  const decals = useMemo(() => kit.decals.filter(({ partId }) => kit.fitted.includes(partId)), [kit]);
  const frame = useMemo(() => modelFrame(parts, ids, item, width, centered), [item, ids, parts, width, centered]);
  const shape = useMemo(() => modelShape(parts, ids, frame), [parts, ids, frame]);
  useObjectShape(input, physicsKey, shape);
  const { scale, offset, yaw } = frame;
  return <group scale={scale} rotation-y={yaw}>
    <group position={offset}>
      <FittedParts model={model} kit={kit} parts={parts} decals={decals} exhibit />
    </group>
  </group>;
}

export function ModelObject({ item, ids, width, centered = false, available, input, physicsKey, ...props }) {
  const fallback = <Carton model={item.model} width={width * 0.76} position={[0, centered ? 0 : width * 0.22, 0]} />;
  return <group {...props}>
    {available && item.kit.fitted.length
      ? <RenderBoundary key={item.id} onError={() => {}} fallback={fallback}>
        <Suspense fallback={fallback}><ScaleModel {...{ item, ids, width, centered, input, physicsKey }} /></Suspense>
      </RenderBoundary>
      : fallback}
  </group>;
}

const up = [-Math.PI / 2, 0, 0];

function Bin({ model, tray, index, count, selected }) {
  const sheet = useLoader(TextureLoader, model.trays);
  const map = useMemo(() => print(256, 190, (c, w, h) => {
    c.fillStyle = '#d9d6c5';
    c.fillRect(0, 0, w, h);
    const row = sheet.image.height / count;
    c.drawImage(sheet.image, 0, row * index, sheet.image.width, row, 6, 9, w - 12, 102);
    c.fillStyle = selected ? '#ecb653' : '#254039';
    c.fillRect(0, 107, w, 85);
    c.font = 'bold 64px monospace';
    c.fillStyle = selected ? '#20261e' : '#fff7dc';
    c.textAlign = 'center';
    c.fillText(tray.letter, w / 2, 173);
  }), [sheet, index, count, selected, tray]);
  useEffect(() => () => map.dispose(), [map]);
  return <group position={[(index - (count - 1) / 2) * 0.14, selected ? 0.016 : 0, 0]}>
    <Block position={[0, 0.02, 0]} size={[0.137, 0.058, 0.124]} color={selected ? '#d79a3b' : '#4d534d'} />
    <mesh name="tray" userData={{ tray: tray.letter }} position={[0, 0.05, 0]} rotation={up}>
      <planeGeometry args={[0.131, 0.115]} />
      <meshBasicMaterial map={map} />
    </mesh>
  </group>;
}

export function Bins({ model, trays, active, holder, mat }) {
  return <group ref={holder} position={arrayAt('mat', mat, [island.bench, 0.876, -0.394])} rotation={[0.47, yawAt(mat), 0, 'YXZ']}>
    <Block position={[0, -0.022, 0]} size={[trays.length * 0.14 + 0.019, 0.032, 0.141]} color="#212429" />
    {trays.map((tray, index) => <Bin key={tray.letter} {...{ model, index, tray, count: trays.length }}
      selected={active === tray.letter} />)}
  </group>;
}

export function Plaque({ name, position, yaw = 0, width = 0.498, active = false }) {
  const map = useMemo(() => active ? sign(name, '#fff', '#000') : sign(name, '#000', '#fff'), [name, active]);
  useEffect(() => () => map.dispose(), [map]);
  return <mesh position={position} rotation-y={yaw}>
    <planeGeometry args={[width, width * 0.135]} />
    <meshBasicMaterial map={map} />
  </mesh>;
}
