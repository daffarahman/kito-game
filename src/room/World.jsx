import React, { memo, Suspense, use, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Object3D, TextureLoader } from 'three';
import { RenderBoundary, useKitParts } from '../workbench/KitParts.jsx';
import { fullRoom } from '../economy.js';
import { fitSites } from './fitting.js';
import { disposeRoom, furnish, islandLampHeight } from './furniture.js';
import { Bins, Plaque } from './KitObjects.jsx';
import { LooseObject, Footprint } from './LooseObjects.jsx';
import { arrayAt, itemSlots, pieceId, positionAt, rearranged, yawAt, collection, cuttingMat, island, notebook, photo, register, sofa, targets, workshopCamp } from './navigation.js';
import { modelLoader } from '../render/modelLoader.js';
import tables from '../../models/room/tables.glb?url';
import machines from '../../models/room/vending.glb?url';
import shelter from '../../models/room/tent.glb?url';
import chair from '../../models/room/seating.glb?url';
import decor from '../../models/room/decor.glb?url';
import supplies from '../../models/room/camping.glb?url';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import LaptopModel from './LaptopModel.jsx';
import StoreCamera from './StoreCamera.jsx';
import Player from './Player.jsx';
import Visitors from './visitors/Visitors.jsx';
import { ShopAssets, useShop } from './shop/Merchandise.jsx';
import RoomView, { useRoomView } from './RoomView.jsx';
import Storefront from './shop/Storefront.jsx';
import { packageKey } from './shop/jobs.js';
import { kitchen, streetDoor } from './shop/layout.js';
import StockBatches from './shop/StockBatches.jsx';
import workshop from '../assets/textures/workshop.webp';
import brick from '../assets/textures/red-brick.webp';
import stone from '../assets/textures/black-stone.webp';
import posters from '../assets/textures/posters.webp';
import { profileName, renderDpr } from '../render/quality.js';
import { paintSleeve } from './paintArt.js';

const signFont = document.fonts.load('700 32px "Barlow Semi Condensed"').catch(() => []);
const surfaces = [workshop, brick, stone, posters];
useLoader.preload(TextureLoader, surfaces);
const fixtures = [tables, machines, supplies, shelter, chair, decor];
useLoader.preload(modelLoader, fixtures);

const Room = memo(function Room({ room, shadowSize, placed = fullRoom }) {
  const { gl, invalidate } = useThree();
  const center = useMemo(() => new Object3D(), []);
  useRoomView((view, camera, shadow) => {
    // An offscreen caster can still throw a shadow onto a visible surface.
    for (const mesh of room.children) {
      mesh.visible = (shadow && mesh.castShadow) || view.intersectsBox(mesh.geometry.boundingBox);
    }
  });
  useLayoutEffect(() => {
    // Player refreshes the map when bodies move or the scene changes.
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, room, invalidate, shadowSize]);
  return <>
    <primitive object={room} />
    <LaptopModel placement={register} />
    {/* Shared shadow volume across the workbench, doorway and shop. */}
    <hemisphereLight color="#abbac5" groundColor="#86797b" intensity={0.34} />
    <primitive object={center} position={[6, 2.8, 0]} />
    <directionalLight key={shadowSize} target={center} color="#ffe7cc" intensity={0.31} position={[-2, 16.8, 10]} castShadow={!!shadowSize}
      shadow-mapSize={[shadowSize, shadowSize]} shadow-camera-left={-16} shadow-camera-right={16}
      shadow-camera-top={13} shadow-camera-bottom={-13} shadow-camera-near={0.1}
      shadow-camera-far={32} shadow-normalBias={0.003} shadow-bias={-0.00006} />
    <directionalLight color="#aacde3" position={[3, 4, -4]} intensity={0.17} />
    <spotLight position={[0, islandLampHeight, 0]} color="#ffe0b6" intensity={8.4} distance={4.4}
      angle={1.12} penumbra={0.65} />
    {itemSlots.photo.map(key => placed[key] && <pointLight key={key} position={arrayAt(key, placed[key], [photo.x, 2.21, photo.z + 0.56])} color="#f2f6ff" intensity={5} distance={4.6} />)}
    {itemSlots.display.map(key => pieceId(placed[key]) === 'glass' && <pointLight key={key} position={arrayAt(key, placed[key], [collection.display - 0.48, 1.93, collection.z + 1.12])} color="#ffe5c1" intensity={5} distance={3.6} />)}
    {placed.tent && <pointLight position={arrayAt('tent', placed.tent, [workshopCamp.lantern.x, 0.32, workshopCamp.lantern.z])} color="#ffbd68" intensity={1.85} distance={2.95} />}
    <pointLight position={[workshopCamp.tent.x, 2.74, workshopCamp.tent.z - 1.82]} color="#ffe7cd" intensity={7.8} distance={7} />
    {/* Warm light in front of the seats keeps faces visible below the pendants. */}
    <pointLight position={[0, 2.6, -5.92]} color="#ffe1b7" intensity={8.2} distance={5.1} />
    <pointLight position={[5.74, 2.52, -2.98]} color="#ffdfb8" intensity={7.8} distance={5} />
    <pointLight position={[-5.64, 2.71, 0]} color="#ffe3bf" intensity={10.8} distance={5.86} />
    <pointLight position={[sofa.x + 0.65, 2.64, sofa.z - 0.72]} color="#ffe2bd" intensity={8.2} distance={5.6} />
    {/* Warm pools under the shop pendants. */}
    <pointLight position={[11.8, 2.8, 1.8]} color="#ffe8c9" intensity={12} distance={6.9} />
    <pointLight position={[13.8, 2.8, -2.27]} color="#ffebd0" intensity={9} distance={6} />
    <pointLight position={[17.25, 2.56, -2.05]} color="#ffdfb9" intensity={7} distance={5} />
    <pointLight position={[18.26, 1.75, 0.94]} color="#ffe5be" intensity={3.2} distance={4.2} />
    <pointLight position={[16.91, 2.89, 3.7]} color="#ffe4b3" intensity={8} distance={5.6} />
    <pointLight position={[streetDoor.x, 2.87, streetDoor.z - 1.62]} color="#ffe5bc" intensity={5.8} distance={4.5} />
    <pointLight position={[kitchen.x, 2.92, 6.23]} color="#c2e7e5" intensity={5} distance={4.8} />
  </>;
});

function LampLight({ entry, shadowSize }) {
  const target = useMemo(() => new Object3D(), []);
  return <>
    <primitive object={target} position={arrayAt('lamp', entry, [island.bench, cuttingMat.top, cuttingMat.position[2]])} />
    {/* The room-wide map is too coarse to resolve the sprue runners. */}
    <spotLight key={shadowSize} target={target} position={arrayAt('lamp', entry, [island.bench - 0.46, 1.41, -0.54])} color="#ffd797"
      castShadow={!!shadowSize} shadow-mapSize={[shadowSize, shadowSize]} shadow-intensity={0.7}
      shadow-camera-near={0.15} shadow-normalBias={0.0025} shadow-bias={-0.0006}
      intensity={4.4} distance={1.95} angle={0.82} penumbra={0.82} />
  </>;
}

function PaintLid({ kit, mark, entry }) {
  const label = useMemo(() => paintSleeve(kit, mark, true), [kit, mark]);
  useEffect(() => () => label.dispose(), [label]);
  return <mesh position={arrayAt('paint', entry, [island.paint, 1.032, -0.529])} rotation-y={yawAt(entry)}>
    <planeGeometry args={[1.054, 0.352]} />
    <meshLambertMaterial map={label} emissiveMap={label} emissive="#aaaaaa" />
  </mesh>;
}

function Habitat(props) {
  use(signFont);
  const textures = useLoader(TextureLoader, surfaces);
  const art = useShop();
  const furniture = useLoader(modelLoader, fixtures);
  const room = useMemo(() => furnish(textures, art, furniture, props.placed), [textures, art, furniture, props.placed]);
  useEffect(() => () => disposeRoom(room), [room]);
  // Isolate the moving piece from the room batches once per pickup. Aiming
  // only changes its group transform. Keep physics intact until confirmation.
  const { slot, id } = props.moving ?? {};
  const layout = useMemo(() => slot ? rearranged(props.placed, slot, { id, x: 0, z: 0, turn: 0 }) : props.placed,
    [props.placed, slot, id]);
  const draft = useMemo(() => slot ? furnish(textures, art, furniture, layout, slot) : null,
    [textures, art, furniture, layout, slot]);
  useEffect(() => () => { if (draft) disposeRoom(draft); }, [draft]);
  const ghost = draft?.userData.preview;
  const follows = key => !!slot && (slot === key || layout[key].surface === slot);
  const computer = <LaptopModel placement={positionAt('laptop', layout.laptop, notebook)} preview={follows('laptop')} />;
  const lid = <PaintLid kit={props.paintKit} mark={art.mark} entry={layout.paint} />;
  const lights = moving => itemSlots.lamp.filter(key => layout[key] && follows(key) === moving)
    .map(key => <LampLight key={key} entry={layout[key]} shadowSize={key === 'lamp' ? props.graphics.shadows / 2 : 0} />);
  return <><Room placed={props.placed} room={draft ?? room} shadowSize={props.graphics.shadows} />
    {!follows('laptop') && computer}
    {!follows('paint') && lid}
    {lights(false)}
    {ghost && <primitive object={ghost}><group>
      {follows('laptop') && computer}
      {follows('paint') && lid}
      {lights(true)}
    </group></primitive>}
    {props.opening ? <StoreCamera graphics={props.graphics} setDpr={props.setDpr} />
      : <Player {...props} ghost={ghost} solids={room.userData.solids} />}
    <Storefront input={props.input} cups={props.cups} /></>;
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

// The room renderer draws at priority 1. Signal after the first draw,
// even when the menu camera only requests a single frame.
function FirstFrame({ onReady }) {
  const drawn = useRef(false);
  useFrame(() => {
    if (drawn.current) return;
    drawn.current = true;
    onReady();
  }, 2);
  return null;
}

export default function World({ objects, switches, item, seat, bins, aim, carried, other, available, onError, onReady, progress, page, ...controls }) {
  const preview = useRef();
  const holder = useRef();
  const [dpr, setDpr] = useState(() => renderDpr(innerWidth, innerHeight, devicePixelRatio, 0, controls.graphics.resolution));
  const placed = controls.placed ?? fullRoom;
  const zones = useMemo(() => targets([], [], switches, placed), [switches, placed]);
  // Loose kits left on the mat can obscure the active model in close-up.
  // Keep their physics poses intact for when the player stands up.
  const moving = controls.moving;
  const visible = useMemo(() => moving ? objects.filter(o =>
    o !== carried && o !== other && !(moving.install && o.key === packageKey) && o.rack !== moving.slot &&
    o.shelf !== moving.slot) : !seat ? objects : objects.filter(object =>
    object !== carried && object !== other && (object.rack || object.shelf || !object.item)
  ), [objects, seat, carried, other, moving]);
  return <RenderBoundary onError={error => { onError(error); onReady?.(); }}>
    <Canvas className="habitat" frameloop="demand" shadows={controls.graphics.shadows ? 'soft' : false} dpr={dpr}
      camera={{ near: 0.04, far: 34, fov: 56 }} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}>
      <color attach="background" args={['#0c1518']} />
      <fogExp2 attach="fog" args={['#0c1518', 0.087]} />
      <RoomView><ShopAssets>
        {onReady && <FirstFrame onReady={onReady} />}
        <Habitat {...controls} placed={placed} paused={controls.paused || !!controls.speaker}
          {...{ zones, seat, preview, holder, carried, other, objects, setDpr }} />
        {!controls.opening && !seat && <RenderBoundary onError={error => console.warn('Visitors unavailable', error)}>
          <Suspense fallback={null}><Visitors key={JSON.stringify(placed)} placed={placed} input={controls.input} paused={controls.paused} requests={controls.requests}
            idleFps={profileName(controls.graphics) === 'Eco' ? 15 : 30} {...{ item, objects, carried, other }} /></Suspense>
        </RenderBoundary>}
        {carried?.ids && !seat && available(carried.item) &&
          <RenderBoundary key={carried.key} onError={() => {}}>
            <Suspense fallback={null}><FitGuide input={controls.input} {...{ carried, other, objects }} /></Suspense>
          </RenderBoundary>}
        {switches.filter(control => control.station !== moving?.slot).map(control =>
          <Plaque key={control.station + control.step} name={control.label} position={control.position} yaw={control.yaw}
            active={control === aim?.control} width={0.74} />)}
        <StockBatches objects={visible} input={controls.input} />
        {visible.map(object => {
          const held = object === carried || object === other;
          return <LooseObject key={object.key} object={object} page={object.key === page?.key ? page.index : null}
            held={held} active={aim?.object === object ? aim : null}
            input={controls.input} available={!object.item || available(object.item)}
            progress={object.type === 'cutter' ? progress : 0} />;
        })}
        {!moving && carried && carried.type !== 'brush' && <group ref={preview} visible={false}>
          <Footprint size={controls.input.current.shapes.get(carried.key)?.size ?? carried.size} />
        </group>}
        {bins && <Suspense fallback={null}><Bins model={item.model} {...bins} holder={holder} mat={placed.mat} /></Suspense>}
      </ShopAssets></RoomView>
    </Canvas>
  </RenderBoundary>;
}
