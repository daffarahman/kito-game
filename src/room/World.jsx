import React, { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { Object3D, TextureLoader } from 'three';
import { RenderBoundary, useKitParts } from '../workbench/KitParts.jsx';
import { fitSites } from './fitting.js';
import { disposeRoom, furnish } from './furniture.js';
import { Bins, Plaque } from './KitObjects.jsx';
import { LooseObject, Footprint } from './LooseObjects.jsx';
import { collection, cuttingMat, island, photo, targets } from './navigation.js';
import Player from './Player.jsx';
import Visitors from './visitors/Visitors.jsx';
import { ShopAssets, useShop } from './shop/Merchandise.jsx';
import Storefront from './shop/Storefront.jsx';
import StockBatches from './shop/StockBatches.jsx';
import workshop from '../assets/textures/workshop.webp';
import brick from '../assets/textures/red-brick.webp';
import stone from '../assets/textures/black-stone.webp';
import boards from '../assets/textures/chalkboards.webp';
import { renderDpr } from '../render/quality.js';
import { paintSleeve } from './paintArt.js';

const surfaces = [workshop, brick, stone, boards];
useLoader.preload(TextureLoader, surfaces);

const Room = memo(function Room({ room }) {
  const { gl, invalidate } = useThree();
  const shadowSize = window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
  const center = useMemo(() => new Object3D(), []);
  const mat = useMemo(() => new Object3D(), []);
  useEffect(() => {
    // Player refreshes the map when bodies move or the scene changes.
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
    return () => disposeRoom(room);
  }, [gl, room, invalidate]);
  return <>
    <primitive object={room} />
    {/* One fixed light rig and shadow volume span both rooms and the doorway. */}
    <hemisphereLight color="#b6c6e4" groundColor="#d6ddec" intensity={0.67} />
    <primitive object={center} position={[6, 2.8, 0]} />
    <directionalLight target={center} color="#fff6ea" intensity={0.74} position={[-2, 16.8, 10]} castShadow
      shadow-mapSize={[shadowSize, shadowSize]} shadow-camera-left={-16} shadow-camera-right={16}
      shadow-camera-top={13} shadow-camera-bottom={-13} shadow-camera-near={0.1}
      shadow-camera-far={32} shadow-normalBias={0.003} shadow-bias={-0.00006} />
    <directionalLight color="#d9e6ff" position={[3, 4, -4]} intensity={0.36} />
    <spotLight position={[0, 2.948, 0]} color="#fff9ed" intensity={6.2} distance={4.4}
      angle={1.06} penumbra={0.65} />
    <primitive object={mat} position={[island.bench, cuttingMat.top, cuttingMat.position[2]]} />
    <spotLight target={mat} position={[island.bench - 0.46, 1.41, -0.54]} color="#ffd797"
      intensity={4.4} distance={1.95} angle={0.82} penumbra={0.82} />
    <pointLight position={[island.paint, 1.98, -0.04]} color="#fff4e0" intensity={2.45} distance={2.55} />
    <pointLight position={[photo.x, 2.21, photo.z + 0.56]} color="#f2f6ff" intensity={5} distance={4.6} />
    <pointLight position={[collection.display - 0.48, 1.93, collection.z + 1.12]} color="#ffe5c1" intensity={5} distance={3.6} />
    <pointLight position={[0, 3.6, -5.9]} color="#ffe7cd" intensity={5} distance={7} />
    <pointLight position={[13, 3.12, 1.1]} color="#ffffff" intensity={9} distance={8} />
    <pointLight position={[17, 2.9, 3]} color="#ffffff" intensity={5} distance={5} />
  </>;
});

function PaintLid({ kit, mark }) {
  const label = useMemo(() => paintSleeve(kit, mark, true), [kit, mark]);
  useEffect(() => () => label.dispose(), [label]);
  return <mesh position={[island.paint, 1.032, -0.529]}>
    <planeGeometry args={[1.054, 0.352]} /><meshLambertMaterial map={label} />
  </mesh>;
}

function Habitat(props) {
  const textures = useLoader(TextureLoader, surfaces);
  const art = useShop();
  const room = useMemo(() => furnish(textures, art), [textures, art]);
  return <><Room room={room} /><PaintLid kit={props.paintKit} mark={art.mark} />
    <Player {...props} solids={room.userData.solids} />
    <Storefront input={props.input} /></>;
}

function FitGuide({ input, carried, other, objects }) {
  const parts = useKitParts(carried.item.model);
  useLayoutEffect(() => {
    const player = input.current;
    player.sites = fitSites(carried, other, objects, parts);
    player.invalidate?.();
    return () => { player.sites = []; };
  }, [input, carried, other, objects, parts]);
  return null;
}

export default function World({ objects, switches, item, seat, bins, aim, carried, other, available, onError, progress, page, ...controls }) {
  const preview = useRef();
  const holder = useRef();
  const [dpr, setDpr] = useState(() => renderDpr(innerWidth, innerHeight, devicePixelRatio, 0, controls.graphics.resolution));
  const zones = useMemo(() => targets([], [], switches), [switches]);
  // Loose kits left on the mat can obscure the active model in close-up.
  // Keep their physics poses intact for when the player stands up.
  const visible = useMemo(() => !seat ? objects : objects.filter(object =>
    object !== carried && object !== other && (object.rack || object.shelf || !object.item)
  ), [objects, seat, carried, other]);
  return <RenderBoundary onError={onError}>
    <Canvas className="habitat" frameloop="demand" shadows="soft" dpr={dpr}
      camera={{ near: 0.04, far: 34, fov: 56 }} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}>
      <color attach="background" args={['#ebebea']} />
      <ShopAssets>
        <Habitat {...controls} {...{ zones, seat, preview, holder, carried, other, objects, setDpr }} />
        {!seat && <RenderBoundary onError={error => console.warn('Visitors unavailable', error)}>
          <Suspense fallback={null}><Visitors input={controls.input} paused={controls.paused} {...{ item, objects, carried, other }} /></Suspense>
        </RenderBoundary>}
        {carried?.ids && !seat && available(carried.item) &&
          <RenderBoundary key={carried.key} onError={() => {}}>
            <Suspense fallback={null}><FitGuide input={controls.input} {...{ carried, other, objects }} /></Suspense>
          </RenderBoundary>}
        {switches.map(control =>
          <Plaque key={control.area + control.step} name={control.label} position={control.position}
            active={control === aim?.control} width={0.74} />)}
        <StockBatches objects={visible} input={controls.input} />
        {visible.map(object => {
          const held = object === carried || object === other;
          return <LooseObject key={object.key} object={object} page={object.key === page?.key ? page.index : null}
            held={held} active={aim?.object === object ? aim : null}
            input={controls.input} available={!object.item || available(object.item)}
            cutting={carried?.type === 'cutter'} progress={object.type === 'cutter' ? progress : 0} />;
        })}
        {carried && carried.type !== 'brush' && <group ref={preview} visible={false}>
          <Footprint size={controls.input.current.shapes.get(carried.key)?.size ?? carried.size} color="#ffffff" />
        </group>}
        {bins && <Suspense fallback={null}><Bins model={item.model} {...bins} holder={holder} /></Suspense>}
      </ShopAssets>
    </Canvas>
  </RenderBoundary>;
}
