import React, { useEffect, useMemo, useRef } from 'react';
import { DoubleSide } from 'three';
import { models } from '../../../models/index.js';
import { createStockInstances } from './stockInstances.js';
import { roomLighting } from '../lighting.js';
import { blisterParts, miniCard } from './minis.js';
import { useRoomView } from '../RoomView.jsx';
import { useShop } from './Merchandise.jsx';

// Keep each item's physics node, grip and selection outline independent, but
// draw all the boxes or magazines with the same artwork in one call.
function Batch({ items, input }) {
  const meshes = useRef({});
  const art = useShop();
  const { type, kit } = items[0];
  const mini = useMemo(() => {
    if (type !== 'mini') return null;
    const parts = blisterParts(kit, art.nodes[kit.slug].geometry, art.distantModels[kit.slug + '-far'].index);
    return { ...parts, map: miniCard(kit, art.images.get(kit.cover), art.mark) };
  }, [kit, type, art]);
  useEffect(() => () => {
    if (mini) Object.values(mini).forEach(asset => asset.dispose());
  }, [mini]);
  const geometry = type === 'cardboard' ? art.shipping : type === 'stock' ? art.carton : art.book;
  const prepare = useMemo(() => createStockInstances(items), [items]);
  useRoomView((view, camera, shadow) => prepare(meshes.current, input.current.nodes, view, camera, shadow));
  const ref = name => node => { meshes.current[name] = node; };
  if (mini) return <>
    <instancedMesh ref={ref('main')} args={[mini.card, undefined, items.length]} renderOrder={-1}>
      <meshLambertMaterial onBeforeCompile={roomLighting} map={mini.map} emissiveMap={mini.map} emissive="#777777" />
    </instancedMesh>
    <instancedMesh ref={ref('cover')} args={[mini.cover, undefined, items.length]}>
      <meshPhongMaterial onBeforeCompile={roomLighting} color="#c8efff" specular="#ffffff" shininess={54} transparent opacity={0.18} depthWrite={false} />
    </instancedMesh>
    <instancedMesh ref={ref('gloss')} args={[mini.gloss, undefined, items.length]}>
      <meshBasicMaterial transparent map={art.wear} opacity={0.25} depthWrite={false} />
    </instancedMesh>
    {[mini.toy, mini.far].map((toy, i) => <instancedMesh key={i} ref={ref(i ? 'far' : 'near')} args={[toy, undefined, items.length]}>
      <meshPhongMaterial onBeforeCompile={roomLighting} flatShading vertexColors side={DoubleSide}
        specular="#a27c4a" shininess={36} color={[1.75, 1.75, 1.75]} />
    </instancedMesh>)}
  </>;
  const map = type === 'cardboard' ? art.cardboardMap : art[type][models.indexOf(kit)];
  const emissive = type === 'cardboard' ? '#3d403c' : type === 'catalog' ? '#999999' : '#777777';
  return ['main', 'casters'].map(name =>
    <instancedMesh key={name} ref={ref(name)} args={[geometry, undefined, items.length]} renderOrder={-1} castShadow={name === 'casters'} receiveShadow>
      <meshLambertMaterial onBeforeCompile={roomLighting} map={map} emissiveMap={map} emissive={emissive} />
    </instancedMesh>);
}

export default React.memo(function StockBatches({ objects, input }) {
  const groups = useMemo(() => {
    const result = new Map();
    for (const obj of objects) {
      if (obj.type !== 'cardboard' && obj.type !== 'stock' && obj.type !== 'catalog' && obj.type !== 'mini') continue;
      const key = obj.type + '-' + (obj.kit?.slug ?? '');
      if (!result.has(key)) result.set(key, []);
      result.get(key).push(obj);
    }
    return [...result];
  }, [objects]);
  return groups.map(([key, items]) => <Batch key={key} items={items} input={input} />);
});
