import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { Frustum, MathUtils, Matrix4, Ray, Sphere, Vector3 } from 'three';
import { modelLoader } from '../../render/modelLoader.js';
import female from '../../../models/characters/female.glb?url';
import male from '../../../models/characters/male.glb?url';
import femaleAlt from '../../../models/characters/female-alt.glb?url';
import maleAlt from '../../../models/characters/male-alt.glb?url';
import { shade } from '../surfaces.js';
import { boxHome } from '../sandbox.js';
import { createRig } from './rig.js';
import { createTour, interests } from './tour.js';
import { Product } from '../shop/Merchandise.jsx';
import { snackSize } from '../shop/stock.js';
import { snackPose } from './snacks.js';
import './visitors.css';

const characters = [female, male, femaleAlt, maleAlt];
useLoader.preload(modelLoader, characters);
const point = new Vector3(), ray = new Ray();
const view = new Frustum(), projection = new Matrix4(), bounds = new Sphere();

function showBubble(el, speech, camera, size, physics) {
  if (!el) return;
  const person = speech?.person;
  if (!person?.visible) { el.hidden = true; return; }
  point.set(person.x, person.height - 0.12, person.z);
  ray.origin.copy(camera.position);
  ray.direction.subVectors(point, camera.position).normalize();
  if (physics.cast(ray, point.distanceTo(camera.position) - 0.12)) { el.hidden = true; return; }
  point.y = person.height + 0.06;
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
  const size = snackSize(product);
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

export default function Visitors({ input, item, objects, carried, other, paused }) {
  const player = input.current;
  const invalidate = useThree(s => s.invalidate);
  const models = useLoader(modelLoader, characters);
  const tour = useMemo(() => createTour(Math.random, {
    lift: object => player.physics.lift(object),
    release: (...args) => player.physics?.release(...args),
    tossSnack: (...args) => player.tossSnack(...args),
  }), [player]);
  const rigs = useMemo(() => tour.people.map((p, i) =>
    createRig(models[p.clerk ? 3 : i % models.length].scene, p)), [tour, models]);
  const room = useMemo(() => interests(objects, carried, other), [objects, carried, other]);
  const shadow = useMemo(shade, []);
  const nodes = useRef([]);
  useLayoutEffect(() => {
    const previous = player.seatedKit;
    player.seatedKit = null;
    if (previous?.id !== item.id) return;
    const more = item.kit.fitted.length > previous.kit.fitted.length;
    const painted = JSON.stringify(item.kit.paint) !== JSON.stringify(previous.kit.paint);
    if (more || painted) {
      const complete = item.kit.fitted.length === item.model.partIds.length;
      tour.react(more ? (complete ? 'complete' : 'fit') : 'painted', { item }, boxHome);
    }
  }, [tour, player, item]);
  useLayoutEffect(() => {
    player.tour = tour;
    player.physics.visitors(tour.people, (person, kind, object, thrower) =>
      tour.react(kind, object, thrower ?? player.pose, person));
    return () => {
      tour.dropParcels();
      player.physics?.visitors([]);
      player.tour = null;
      if (player.bubble) player.bubble.hidden = true;
      for (const rig of rigs) rig.dispose();
      shadow.dispose();
    };
  }, [player, tour, rigs, shadow]);
  useLayoutEffect(() => {
    if (paused) return;
    const timer = setInterval(() => { if (!document.hidden) invalidate(); }, 1000 / 30);
    return () => clearInterval(timer);
  }, [invalidate, paused]);
  useFrame(({ camera, size }, delta) => {
    if (paused) return;
    tour.step(Math.min(delta, 0.12), player.pose, room);
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    tour.people.forEach((p, i) => {
      const node = nodes.current[i];
      // Keep navigation and collisions active, but skip offscreen bone work.
      bounds.center.set(p.x, p.height / 2, p.z);
      bounds.radius = p.height / 2 + 0.35;
      node.visible = view.intersectsSphere(bounds);
      if (!node.visible) { p.visible = false; return; }
      node.position.set(p.x, 0, p.z);
      node.rotation.y = p.yaw;
      point.set(p.x, p.height - 0.12, p.z);
      node.visible = point.distanceTo(camera.position) > 0.48;
      point.project(camera);
      p.visible = node.visible && Math.abs(point.x) < 0.98 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1;
      if (node.visible) rigs[i].animate(tour.time, tour.speech?.person === p);
    });
    showBubble(player.bubble, tour.speech, camera, size, player.physics);
  });
  return rigs.map(({ scene }, i) => <group key={scene.uuid} ref={el => { nodes.current[i] = el; }}>
    <primitive object={scene} />
    {!tour.people[i].clerk && <Refreshment person={tour.people[i]} />}
    <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
      <planeGeometry args={[0.95, 1.13]} />
      <meshBasicMaterial map={shadow} transparent depthWrite={false} opacity={0.79} />
    </mesh>
  </group>);
}
