import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { models } from '../../../models/index.js';
import { useShop } from './Merchandise.jsx';

// Keep each item's physics node, grip and selection outline independent, but
// draw all the boxes or magazines with the same artwork in one call.
function Batch({ items, input }) {
  const mesh = useRef();
  const art = useShop();
  const { type, kit } = items[0];
  const geometry = type === 'stock' ? art.carton : art.book;
  const instances = useMemo(() => items.map(({ key, size }) => ({
    key, scale: new Vector3(...size), position: new Vector3(), rotation: new Quaternion(), ready: false,
  })), [items]);
  const matrix = useMemo(() => new Matrix4(), []);

  // After the physics step (0), before the workshop render pass (1).
  useFrame(() => {
    const batch = mesh.current;
    let dirty = false;
    for (let i = 0; i < instances.length; i++) {
      const item = instances[i];
      const node = input.current.nodes.get(item.key);
      if (!node || (item.ready && item.position.equals(node.position) && item.rotation.equals(node.quaternion))) continue;
      item.position.copy(node.position);
      item.rotation.copy(node.quaternion);
      item.ready = true;
      batch.setMatrixAt(i, matrix.compose(item.position, item.rotation, item.scale));
      dirty = true;
    }
    if (dirty) {
      batch.instanceMatrix.needsUpdate = true;
      batch.computeBoundingSphere();
    }
  }, 0.5);
  return <instancedMesh ref={mesh} args={[geometry, undefined, items.length]} castShadow receiveShadow>
    <meshLambertMaterial map={art[type][models.indexOf(kit)]} />
  </instancedMesh>;
}

export default function StockBatches({ objects, input }) {
  const groups = useMemo(() => {
    const result = new Map();
    for (const obj of objects) {
      if (obj.type !== 'stock' && obj.type !== 'catalog') continue;
      const key = obj.type + '-' + obj.kit.slug;
      if (!result.has(key)) result.set(key, []);
      result.get(key).push(obj);
    }
    return [...result];
  }, [objects]);
  return groups.map(([key, items]) => <Batch key={key} items={items} input={input} />);
}
