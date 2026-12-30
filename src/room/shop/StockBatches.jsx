import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, Matrix4, Quaternion, Vector3 } from 'three';
import { models } from '../../../models/index.js';
import { blisterParts, miniCard } from './minis.js';
import { useShop } from './Merchandise.jsx';

// Keep each item's physics node, grip and selection outline independent, but
// draw all the boxes or magazines with the same artwork in one call.
function Batch({ items, input }) {
  const meshes = useRef([]);
  const art = useShop();
  const { type, kit } = items[0];
  const mini = useMemo(() => {
    if (type !== 'mini') return null;
    const index = models.indexOf(kit);
    return { ...blisterParts(kit, art.nodes[kit.slug].geometry), map: miniCard(kit, art.images[index], index) };
  }, [kit, type, art]);
  useEffect(() => () => {
    if (mini) Object.values(mini).forEach(asset => asset.dispose());
  }, [mini]);
  const geometry = type === 'cardboard' ? art.shipping : type === 'stock' ? art.carton : art.book;
  const instances = useMemo(() => items.map(({ key, size }) => ({
    key, index: -1, scale: mini ? new Vector3(1, 1, 1) : new Vector3(...size), position: new Vector3(), rotation: new Quaternion(),
  })), [items, mini]);
  const matrix = useMemo(() => new Matrix4(), []);

  // After the physics step (0), before the workshop render pass (1).
  useFrame(({ camera }) => {
    const batches = meshes.current;
    let dirty = false, count = 0;
    for (let i = 0; i < instances.length; i++) {
      const item = instances[i];
      const node = input.current.nodes.get(item.key);
      if (!node) continue;
      // A card still hanging on the far face is behind the central divider.
      if (mini && (node.position.distanceToSquared(camera.position) > 15 ** 2 ||
          (items[i].hanging && Math.abs(node.position.z - items[i].pos.z) < 0.001 &&
            Math.cos(items[i].pos.yaw) * (camera.position.z - node.position.z) < -0.28))) {
        item.index = -1;
        continue;
      }
      const index = count++;
      if (item.index === index && item.position.equals(node.position) && item.rotation.equals(node.quaternion)) continue;
      item.index = index;
      item.position.copy(node.position);
      item.rotation.copy(node.quaternion);
      matrix.compose(item.position, item.rotation, item.scale);
      for (const batch of batches) batch.setMatrixAt(index, matrix);
      dirty = true;
    }
    if (dirty || count !== batches[0].count) for (const batch of batches) {
      batch.count = count;
      batch.visible = count > 0;
      batch.instanceMatrix.needsUpdate = true;
      batch.computeBoundingSphere();
    }
  }, 0.5);
  const ref = i => node => { meshes.current[i] = node; };
  if (mini) return <>
    <instancedMesh ref={ref(0)} args={[mini.card, undefined, items.length]}>
      <meshLambertMaterial map={mini.map} emissiveMap={mini.map} emissive="#515450" />
    </instancedMesh>
    <instancedMesh ref={ref(1)} args={[mini.toy, undefined, items.length]}>
      <meshLambertMaterial flatShading vertexColors side={DoubleSide} color={[1.75, 1.75, 1.75]} />
    </instancedMesh>
    <instancedMesh ref={ref(2)} args={[mini.cover, undefined, items.length]}>
      <meshPhongMaterial color="#c8efff" specular="#ffffff" shininess={54} transparent opacity={0.18} depthWrite={false} />
    </instancedMesh>
    <instancedMesh ref={ref(3)} args={[mini.gloss, undefined, items.length]}>
      <meshBasicMaterial transparent map={art.wear} opacity={0.25} depthWrite={false} />
    </instancedMesh>
  </>;
  const map = type === 'cardboard' ? art.cardboardMap : art[type][models.indexOf(kit)];
  return <instancedMesh ref={ref(0)} args={[geometry, undefined, items.length]} castShadow receiveShadow>
    <meshLambertMaterial map={map} emissiveMap={map} emissive="#3d403c" />
  </instancedMesh>;
}

export default function StockBatches({ objects, input }) {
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
}
