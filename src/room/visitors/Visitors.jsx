import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { MathUtils, Ray, Sphere, Vector3 } from 'three';
import { modelLoader } from '../../render/modelLoader.js';
import { boxType } from '../../kitCover.js';
import female from '../../../models/characters/female.glb?url';
import male from '../../../models/characters/male.glb?url';
import femaleAlt from '../../../models/characters/female-alt.glb?url';
import maleAlt from '../../../models/characters/male-alt.glb?url';
import { print, shade } from '../surfaces.js';
import { boxHome } from '../sandbox.js';
import { positionAt } from '../navigation.js';
import { createRoomView } from '../visibility.js';
import { seatsFor, tentRise, visitorHeight } from './seating.js';
import catFile from '../../../models/characters/cat.glb?url';
import { visitorWalls } from './routes.js';
import { createCat } from './cat.js';
import { createCatRig } from './catRig.js';
import { createRig } from './rig.js';
import CustomerKit from './CustomerKit.jsx';
import { createTour, interests } from './tour.js';
import { Product } from '../shop/Merchandise.jsx';
import { snackSize } from '../shop/stock.js';
import { snackPose } from './snacks.js';
import './visitors.css';

const characters = [female, male, femaleAlt, maleAlt];
useLoader.preload(modelLoader, characters);
const point = new Vector3(), ray = new Ray();
const view = createRoomView(), bounds = new Sphere();

function showBubble(el, speech, camera, size, physics) {
  if (!el) return;
  const person = speech?.person;
  if (!person?.visible) { el.hidden = true; return; }
  point.set(person.x, visitorHeight(person) - 0.12, person.z);
  ray.origin.copy(camera.position);
  ray.direction.subVectors(point, camera.position).normalize();
  if (physics.cast(ray, point.distanceTo(camera.position) - 0.12)) { el.hidden = true; return; }
  point.y = visitorHeight(person) + 0.06;
  point.project(camera);
  if (el.textContent !== speech.text) {
    el.textContent = speech.text;
    el.hidden = true;
  }
  el.hidden = false;
  const x = size.width * (1 + point.x) / 2;
  const w = el.offsetWidth;
  const left = MathUtils.clamp(x - w / 2, 8, size.width - w - 8);
  const top = Math.max(8, size.height * (1 - point.y) / 2 - el.offsetHeight - 12);
  el.style.setProperty('--tip', MathUtils.clamp(x - left, 14, w - 14) + 'px');
  el.style.transform = 'translate3d(' + Math.round(left) + 'px,' + Math.round(top) + 'px,0)';
}

function Refreshment({ person }) {
  const [order, setOrder] = useState(null);
  const group = useRef(), sticks = useRef(), noodles = useRef();
  useFrame(() => {
    const meal = person.snack;
    if (meal?.product !== order?.product || meal?.finished !== order?.finished) {
      if (!meal && group.current) group.current.visible = false;
      return setOrder(meal ? { product: meal.product, finished: meal.finished } : null);
    }
    if (!meal || !group.current) return;
    const pose = snackPose(person);
    group.current.visible = true;
    group.current.position.set(pose.x, pose.y, pose.z);
    group.current.rotation.x = pose.tilt;
    if (!sticks.current) return;
    sticks.current.visible = !meal.finished;
    sticks.current.position.set(-pose.x + 0.025, 0.108 + meal.lift * 0.134, -meal.lift * 0.068);
    noodles.current.scale.y = Math.max(0.01, meal.lift * (1 - MathUtils.smoothstep(meal.lift, 0.87, 1)));
  });
  if (!order) return null;
  const { product, finished } = order;
  const size = snackSize(product, finished);
  return <group ref={group} visible={false}>
    <group position-y={-size[1] / 2}><Product object={{ size, product, open: true, empty: finished }} /></group>
    {product === 0 && <group ref={sticks}>
      {[-1, 1].map(side => <mesh key={side} rotation={[0, side * 0.065, -0.24]} position={[-0.098, 0.026, side * 0.009]}>
        <boxGeometry args={[0.25, 0.007, 0.007]} /><meshLambertMaterial color="#eec58c" />
      </mesh>)}
      <group ref={noodles}>
        {[-1, 0, 1].map(i => <mesh key={i} position={[i * 0.009, -0.07, 0]}>
          <cylinderGeometry args={[0.0035, 0.0035, 0.14, 5]} /><meshLambertMaterial color="#ffdc81" />
        </mesh>)}
      </group>
    </group>}
  </group>;
}

function Dozing({ person, tour }) {
  const sprite = useRef();
  const letters = useMemo(() => print(64, 64, c => {
    c.lineJoin = 'round';
    c.lineWidth = 4;
    c.strokeStyle = '#132835';
    c.fillStyle = '#fff4cd';
    for (const [x, y, size] of [[6, 59, 16], [19, 45, 22], [36, 27, 29]]) {
      c.font = '600 ' + size + 'px ' + boxType;
      c.strokeText('Z', x, y);
      c.fillText('Z', x, y);
    }
  }), []);
  useLayoutEffect(() => () => letters.dispose(), [letters]);
  useFrame(() => {
    sprite.current.visible = person.sleep > 0.9;
    sprite.current.position.set(0, (person.clerk ? 1.4 : 0.59) + Math.sin(tour.time * 2.5) * 0.041, -0.74);
  });
  return <sprite ref={sprite} scale={0.32} visible={false}>
    <spriteMaterial map={letters} depthWrite={false} />
  </sprite>;
}

export default function Visitors({ input, item, objects, carried, other, paused, idleFps, placed, requests }) {
  const player = input.current;
  const invalidate = useThree(s => s.invalidate);
  const models = useLoader(modelLoader, characters);
  const catSource = useLoader(modelLoader, catFile);
  const tour = useMemo(() => createTour(Math.random, {
    lift: (object, purchase) => player.physics.lift(object, purchase),
    reset: (...args) => player.physics?.reset(...args),
    borrowed: key => player.physics.borrowed(key),
    checkout: object => player.checkout(object),
    returnStock: object => {
      player.physics?.release(object.key);
      player.physics?.reset(object.key, object.home, object.type === 'mini');
    },
    release: (...args) => player.physics?.release(...args),
    tossSnack: (...args) => player.tossSnack(...args),
  }, createCat(Math.random, seatsFor(placed), visitorWalls(placed)), placed), [player, placed]);
  const catRig = useMemo(() => createCatRig(catSource.scene, tour.cat), [catSource, tour]);
  const catNode = useRef(), catShadow = useRef();
  const rigs = useMemo(() => tour.people.map((p, i) =>
    createRig(models[p.clerk ? 3 : i % models.length].scene, p)), [tour, models]);
  const room = useMemo(() => interests(objects, carried, other, placed), [objects, carried, other, placed]);
  const shadow = useMemo(shade, []);
  const nodes = useRef([]);
  useLayoutEffect(() => {
    const previous = player.seatedKit;
    player.seatedKit = null;
    if (!item || previous?.id !== item.id) return;
    const more = item.kit.fitted.length > previous.kit.fitted.length;
    const painted = JSON.stringify(item.kit.paint) !== JSON.stringify(previous.kit.paint);
    if (more || painted) {
      const complete = item.kit.fitted.length === item.model.partIds.length;
      tour.react(more ? (complete ? 'complete' : 'fit') : 'painted', { item }, positionAt('mat', placed.mat, boxHome));
    }
  }, [tour, player, item]);
  useLayoutEffect(() => {
    tour.resumeBuilds(player.customerBuilds);
    player.tour = tour;
    player.physics.visitors(tour.people, (person, kind, object, thrower) =>
      tour.react(kind, object, thrower ?? player.pose, person));
    return () => {
      player.buildPreview = null;
      player.customerBuilds = tour.saveBuilds();
      tour.dropParcels();
      player.physics?.visitors([]);
      player.tour = null;
      if (tour.invitation) requests.onInvite(null);
      if (player.bubble) player.bubble.hidden = true;
      for (const rig of rigs) rig.dispose();
      catRig.dispose();
      shadow.dispose();
    };
  }, [player, tour, rigs, catRig, shadow]);
  useLayoutEffect(() => {
    if (paused) return;
    const timer = setInterval(() => { if (!document.hidden) invalidate(); }, 1000 / idleFps);
    return () => clearInterval(timer);
  }, [invalidate, paused, idleFps]);
  useFrame(({ camera, size }, delta) => {
    if (paused) return;
    tour.step(Math.min(delta, 0.1), player.pose, room, requests);
    view.update(camera);
    tour.people.forEach((p, i) => {
      const node = nodes.current[i];
      // Keep navigation and collisions active, but skip offscreen bone work.
      const job = p.build;
      const pose = job?.stage === 'work' ? player.buildPreview?.get(p) ?? p : p;
      bounds.center.set(pose.x, p.height / 2, pose.z);
      bounds.radius = job ? 2 : p.height / 2 + 0.35;
      node.visible = !p.outside && view.intersectsSphere(bounds);
      if (!node.visible) { p.visible = false; return; }
      node.position.set(pose.x, 0.035 * (p.rest || 0) + tentRise(p), pose.z);
      node.rotation.y = pose.yaw;
      if (p.camping || p.clerk) node.getObjectByName('contact').scale.y = 1 + 1.26 * p.sleep;
      point.set(p.x, visitorHeight(p) - 0.12, p.z);
      node.visible = !!job || point.distanceTo(camera.position) > 0.48;
      point.project(camera);
      p.visible = node.visible && Math.abs(point.x) < 0.98 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1;
      const speaking = tour.speaker === p;
      if (node.visible) rigs[i].animate(tour.time, tour.speech?.person === p || (speaking && !p.sleep), speaking);
    });
    const { cat } = tour;
    bounds.center.set(cat.x, cat.y + 0.32, cat.z);
    bounds.radius = 0.9;
    catNode.current.visible = view.intersectsSphere(bounds);
    cat.visible = false;
    if (catNode.current.visible) {
      catNode.current.position.set(cat.x, cat.y, cat.z);
      catNode.current.rotation.y = cat.yaw;
      catShadow.current.visible = !cat.jump;
      point.copy(bounds.center).project(camera);
      cat.visible = Math.abs(point.x) < 0.98 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1;
      catRig.animate(tour.time);
    }
    showBubble(player.bubble, tour.speech, camera, size, player.physics);
  });
  return <>
    <group ref={catNode}>
      <primitive object={catRig.scene} />
      <mesh ref={catShadow} rotation-x={-Math.PI / 2} position-y={0.01}>
        <planeGeometry args={[0.46, 0.81]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} opacity={0.84} />
      </mesh>
    </group>
    {rigs.map(({ scene }, i) => <group key={scene.uuid} ref={el => { nodes.current[i] = el; }}>
      <primitive object={scene} />
      {(i === 4 || i === 5) && <CustomerKit person={tour.people[i]} />}
      {!tour.people[i].clerk && <Refreshment person={tour.people[i]} />}
      {(tour.people[i].camping || tour.people[i].clerk) && <Dozing person={tour.people[i]} tour={tour} />}
      <mesh name="contact" rotation-x={-Math.PI / 2} position-y={0.008}>
        <planeGeometry args={[0.95, 1.13]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} opacity={0.79} />
      </mesh>
    </group>)}
  </>;
}
