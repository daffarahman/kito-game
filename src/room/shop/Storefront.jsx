import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, DoubleSide } from 'three';
import { models } from '../../../models/index.js';
import { Block } from '../KitObjects.jsx';
import { door, leafZ, machines, streetDoor, streetLeafX } from './layout.js';
import { charcoal, department, ink } from './prints.js';
import { cupTray, snackSize } from './stock.js';
import { Miniature, Product, useShop } from './Merchandise.jsx';

const halfTurn = Math.PI / 2;

function StreetEntrance({ input }) {
  const { x, z, height, half } = streetDoor;
  const leaves = useRef([]);
  const { wear } = useShop();
  useFrame(() => {
    const opening = input.current.tour?.streetOpening ?? 0;
    for (const side of [-1, 1]) leaves.current[side].position.x = streetLeafX(side, opening);
  });
  return <>
    {/* A black recess hides the customers' turnaround beyond the threshold. */}
    <mesh position={[x, height / 2, z + 0.74]}>
      <boxGeometry args={[2 * half + 0.1, height, 1.52]} />
      <meshBasicMaterial color="black" side={BackSide} fog={false} />
    </mesh>
    <Block castShadow={false} color="#242424" size={[half * 2, 0.012, 1.18]} position={[x, 0.006, z - 0.73]} />
    {[-1, 1].map(side => <group key={side} ref={el => { leaves.current[side] = el; }}
      position={[streetLeafX(side, 0), 0, z + 0.065]}>
      <mesh position-y={height / 2}>
        <planeGeometry args={[half, height]} />
        <meshBasicMaterial map={wear} color="#9ca9ab" opacity={0.22} transparent depthWrite={false} side={DoubleSide} />
      </mesh>
      {[-1, 1].map(edge => <Block key={edge} castShadow={false} color={charcoal}
        size={[0.055, height, 0.06]} position={[edge * (half - 0.055) / 2, height / 2, 0]} />)}
      <Block castShadow={false} color={charcoal} size={[half, 0.14, 0.06]} position-y={0.07} />
      <Block castShadow={false} color="#bbbbbb" size={[half - 0.11, 0.042, 0.035]} position-y={1.43} />
      <Block castShadow={false} color="#dddddd" size={[0.046, 0.57, 0.042]} position={[-side * (half / 2 - 0.105), 1.1, -0.037]} />
    </group>)}
  </>;
}

export default function Storefront({ input, cups = [] }) {
  const { wear } = useShop();
  const leaves = useRef([]);
  const open = useMemo(() => department('OPEN'), []);
  useEffect(() => () => open.dispose(), [open]);
  useFrame(() => {
    for (const s of [-1, 1]) leaves.current[s].position.z = leafZ(s, input.current.physics?.opening ?? 0);
  });
  const { x, height, half } = door;
  return <>
    <StreetEntrance input={input} />
    {cups.map(product => <group key={product} position={cupTray(machines[product])} rotation-y={Math.PI}>
      <Product object={{ product, empty: true, size: snackSize(product, true) }} />
    </group>)}
    {[-1, 1].map(s => <group key={s} ref={el => { leaves.current[s] = el; }} position={[x, 0, leafZ(s, 0)]}>
      <mesh rotation-y={halfTurn} position-y={height / 2}>
        <planeGeometry args={[half, height]} />
        <meshBasicMaterial map={wear} color="#879792" opacity={0.15} transparent depthWrite={false} side={DoubleSide} />
      </mesh>
      <Block castShadow={false} color={charcoal} size={[0.075, 0.14, half]} position-y={height - 0.07} />
      {[-1, 1].map(dir => <group key={dir}>
        <Block castShadow={false} color={ink} size={[0.074, height, 0.057]} position={[0, height / 2, dir * (half / 2 - 0.029)]} />
        <Block castShadow={false} color="#dddddd" size={[0.04, 0.58, 0.06]} position={[dir * 0.045, 1.13, -s * 0.62]} />
      </group>)}
      {s === -1 && <mesh rotation-y={-halfTurn} position={[-0.028, 1.7, 0]}>
        <planeGeometry args={[0.79, 0.22]} /><meshBasicMaterial map={open} alphaTest={0.32} toneMapped={false} />
      </mesh>}
    </group>)}
    {[[10.2, -2.5, 2], [16.87, -2.16, 4]].map(([x, z, m]) => <group key={x} position={[x, 2.57, z]}>
      <Block color={ink} size={[0.012, 1.03, 0.012]} position-y={0.67} />
      <group rotation={[0.1, m * 1.1, 0.32]}><Miniature kit={models[m]} width={1.52} /></group>
    </group>)}
  </>;
}
