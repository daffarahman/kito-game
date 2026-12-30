import React, { memo, Suspense, use, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { Object3D, TextureLoader } from 'three';
import { RenderBoundary, useKitParts } from '../workbench/KitParts.jsx';
import { fitSites } from './fitting.js';
import { disposeRoom, furnish } from './furniture.js';
import { Bins, Plaque } from './KitObjects.jsx';
import { LooseObject, Footprint } from './LooseObjects.jsx';
import { collection, cuttingMat, island, photo, register, sofa, targets, workshopCamp } from './navigation.js';
import { modelLoader } from '../render/modelLoader.js';
import tables from '../../models/room/tables.glb?url';
import machines from '../../models/room/vending.glb?url';
import shelter from '../../models/room/tent.glb?url';
import chair from '../../models/room/seating.glb?url';
import supplies from '../../models/room/camping.glb?url';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import MacBook from './MacBook.jsx';
import StoreCamera from './StoreCamera.jsx';
import Player from './Player.jsx';
import Visitors from './visitors/Visitors.jsx';
import { ShopAssets, useShop } from './shop/Merchandise.jsx';
import Storefront from './shop/Storefront.jsx';
import StockBatches from './shop/StockBatches.jsx';
import workshop from '../assets/textures/workshop.webp';
import brick from '../assets/textures/red-brick.webp';
import stone from '../assets/textures/black-stone.webp';
import boards from '../assets/textures/chalkboards.webp';
import { profileName, renderDpr } from '../render/quality.js';
import { paintSleeve } from './paintArt.js';

const signFont = document.fonts.load('700 32px "Barlow Semi Condensed"').catch(() => []);
const surfaces = [workshop, brick, stone, boards];
useLoader.preload(TextureLoader, surfaces);
const fixtures = [tables, machines, supplies, shelter, chair];
useLoader.preload(modelLoader, fixtures);

const Room = memo(function Room({ room, shadowSize }) {
  const { gl, invalidate } = useThree();
  const center = useMemo(() => new Object3D(), []);
  const mat = useMemo(() => new Object3D(), []);
  useEffect(() => () => disposeRoom(room), [room]);
  useLayoutEffect(() => {
    // Player refreshes the map when bodies move or the scene changes.
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, room, invalidate, shadowSize]);
  return <>
    <primitive object={room} />
    <MacBook />
    <MacBook placement={register} />
    {/* Shared shadow volume across the workbench, doorway and shop. */}
    <hemisphereLight color="#abbac5" groundColor="#86797b" intensity={0.34} />
    <primitive object={center} position={[6, 2.8, 0]} />
    <directionalLight key={shadowSize} target={center} color="#ffe7cc" intensity={0.31} position={[-2, 16.8, 10]} castShadow={!!shadowSize}
      shadow-mapSize={[shadowSize, shadowSize]} shadow-camera-left={-16} shadow-camera-right={16}
      shadow-camera-top={13} shadow-camera-bottom={-13} shadow-camera-near={0.1}
      shadow-camera-far={32} shadow-normalBias={0.003} shadow-bias={-0.00006} />
    <directionalLight color="#aacde3" position={[3, 4, -4]} intensity={0.17} />
    <spotLight position={[0, 2.948, 0]} color="#f6e5ce" intensity={9.5} distance={4.4}
      angle={1.06} penumbra={0.65} />
    <primitive object={mat} position={[island.bench, cuttingMat.top, cuttingMat.position[2]]} />
    <spotLight target={mat} position={[island.bench - 0.46, 1.41, -0.54]} color="#ffd797"
      intensity={4.4} distance={1.95} angle={0.82} penumbra={0.82} />
    <pointLight position={[island.paint, 1.98, -0.04]} color="#fff4e0" intensity={2.45} distance={2.55} />
    <pointLight position={[photo.x, 2.21, photo.z + 0.56]} color="#f2f6ff" intensity={5} distance={4.6} />
    <pointLight position={[collection.display - 0.48, 1.93, collection.z + 1.12]} color="#ffe5c1" intensity={5} distance={3.6} />
    <pointLight position={[workshopCamp.lantern.x, 0.32, workshopCamp.lantern.z]} color="#ffbd68" intensity={1.85} distance={2.95} />
    <pointLight position={[workshopCamp.tent.x, 2.74, workshopCamp.tent.z - 1.82]} color="#ffe7cd" intensity={7.8} distance={7} />
    {/* Warm light in front of the seats keeps faces visible below the pendants. */}
    <pointLight position={[0, 2.6, -5.92]} color="#ffe1b7" intensity={8.2} distance={5.1} />
    <pointLight position={[5.74, 2.52, -2.98]} color="#ffdfb8" intensity={7.8} distance={5} />
    <pointLight position={[-5.64, 2.71, 0]} color="#ffe3bf" intensity={10.8} distance={5.86} />
    <pointLight position={[sofa.x + 0.65, 2.64, sofa.z - 0.72]} color="#ffe2bd" intensity={8.2} distance={5.6} />
    {/* Pockets of cool fluorescent light between the amber wall pendants. */}
    <pointLight position={[11.8, 2.98, 2.18]} color="#d5f6e8" intensity={12} distance={6.9} />
    <pointLight position={[13.8, 3.1, -2.27]} color="#d6edf4" intensity={9} distance={6} />
    <pointLight position={[17.25, 2.56, -2.05]} color="#ffdfb9" intensity={7} distance={5} />
    <pointLight position={[18.26, 1.75, 0.94]} color="#ffe5be" intensity={3.2} distance={4.2} />
    <pointLight position={[16.91, 2.89, 3.7]} color="#ffe4b3" intensity={8} distance={5.6} />
    <pointLight position={[11.4, 2.92, 6.23]} color="#c2e7e5" intensity={5} distance={4.8} />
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
  use(signFont);
  const textures = useLoader(TextureLoader, surfaces);
  const art = useShop();
  const furniture = useLoader(modelLoader, fixtures);
  const room = useMemo(() => furnish(textures, art, furniture), [textures, art, furniture]);
  return <><Room room={room} shadowSize={props.graphics.shadows} /><PaintLid kit={props.paintKit} mark={art.mark} />
    {props.opening ? <StoreCamera graphics={props.graphics} setDpr={props.setDpr} />
      : <Player {...props} solids={room.userData.solids} />}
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
    <Canvas className="habitat" frameloop="demand" shadows={controls.graphics.shadows ? 'soft' : false} dpr={dpr}
      camera={{ near: 0.04, far: 34, fov: 56 }} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}>
      <color attach="background" args={['#0c1518']} />
      <fogExp2 attach="fog" args={['#0c1518', 0.087]} />
      <ShopAssets>
        <Habitat {...controls} paused={controls.paused || !!controls.speaker}
          {...{ zones, seat, preview, holder, carried, other, objects, setDpr }} />
        {!controls.opening && !seat && <RenderBoundary onError={error => console.warn('Visitors unavailable', error)}>
          <Suspense fallback={null}><Visitors input={controls.input} paused={controls.paused}
            idleFps={profileName(controls.graphics) === 'Eco' ? 15 : 30} {...{ item, objects, carried, other }} /></Suspense>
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
          <Footprint size={controls.input.current.shapes.get(carried.key)?.size ?? carried.size} />
        </group>}
        {bins && <Suspense fallback={null}><Bins model={item.model} {...bins} holder={holder} /></Suspense>}
      </ShopAssets>
    </Canvas>
  </RenderBoundary>;
}
