import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide } from 'three';
import { models } from '../../../models/index.js';
import { Block } from '../KitObjects.jsx';
import { sign } from '../surfaces.js';
import { door, leafZ } from './layout.js';
import { chalk, charcoal, ink, graphite } from './prints.js';
import { Miniature } from './Merchandise.jsx';

const halfTurn = Math.PI / 2;

export default function Storefront({ input }) {
  const leaves = useRef([]);
  const open = useMemo(() => sign('OPEN', graphite, chalk), []);
  useEffect(() => () => open.dispose(), [open]);
  useFrame(() => {
    for (const s of [-1, 1]) leaves.current[s].position.z = leafZ(s, input.current.physics?.opening ?? 0);
  });
  const { x, height, half } = door;
  return <>
    {[-1, 1].map(s => <group key={s} ref={el => { leaves.current[s] = el; }} position={[x, 0, leafZ(s, 0)]}>
      <mesh rotation-y={halfTurn} position-y={height / 2}>
        <planeGeometry args={[half, height]} />
        <meshBasicMaterial color="#b8b8b8" opacity={0.21} transparent depthWrite={false} side={DoubleSide} />
      </mesh>
      <Block castShadow={false} color={charcoal} size={[0.075, 0.14, half]} position-y={height - 0.07} />
      {[0.83, 0.92].map(y => <Block key={y} castShadow={false} color={chalk} size={[0.032, 0.04, half]} position-y={y} />)}
      {[-1, 1].map(dir => <group key={dir}>
        <Block castShadow={false} color={ink} size={[0.074, height, 0.057]} position={[0, height / 2, dir * (half / 2 - 0.029)]} />
        <Block castShadow={false} color="#dddddd" size={[0.04, 0.58, 0.06]} position={[dir * 0.045, 1.13, -s * 0.62]} />
      </group>)}
      {s === -1 && <mesh rotation-y={-halfTurn} position={[-0.028, 1.7, 0]}>
        <planeGeometry args={[0.79, 0.22]} /><meshBasicMaterial map={open} />
      </mesh>}
    </group>)}
    {[[10.2, -2.5, 2], [16.87, -2.16, 4]].map(([x, z, m]) => <group key={x} position={[x, 2.57, z]}>
      <Block color={ink} size={[0.012, 1.03, 0.012]} position-y={0.67} />
      <group rotation={[0.1, m * 1.1, 0.32]}><Miniature kit={models[m]} width={1.52} /></group>
    </group>)}
  </>;
}
