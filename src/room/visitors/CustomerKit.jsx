import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, MathUtils, Quaternion, Vector3 } from 'three';
import { RenderBoundary, useKitParts } from '../../workbench/KitParts.jsx';
import { partPaint } from '../../workbench/finishes.js';
import { Block, Carton } from '../KitObjects.jsx';
import { Sprue } from '../LooseObjects.jsx';
import { modelFrame, pieceFrame } from '../fitting.js';
import { sprues } from '../sandbox.js';
import { returns } from '../shop/layout.js';
import { Miniature } from '../shop/Merchandise.jsx';
import { print } from '../surfaces.js';
import { buildPose, progress } from './buildPose.js';

const top = returns.top + 0.009;
const smooth = MathUtils.smoothstep;

function Mat() {
  const grid = useMemo(() => print(700, 380, (c, w, h) => {
    c.fillStyle = '#196761';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i <= w; i += 10) {
      c.fillStyle = i % 50 ? '#33857a' : '#82bda7';
      c.fillRect(i, 0, 1, h);
      c.fillRect(0, i, w, 1);
    }
    c.strokeStyle = '#d8e6ba';
    c.strokeRect(10, 10, w - 20, h - 20);
  }), []);
  useEffect(() => () => grid.dispose(), [grid]);
  return <Block size={[1.4, 0.008, 0.76]} position={[0, top - 0.004, 0.91]} map={grid} />;
}

function Tools({ person, job }) {
  const tool = useRef(), mat = useRef(), box = useRef(), tray = useRef();
  useFrame(() => {
    if (job?.stage !== 'work') return;
    const t = job.elapsed;
    const open = smooth(t, 0, 0.82);
    const lid = smooth(t, 0.82, 1.45);
    mat.current.scale.z = Math.max(0.001, smooth(t, 0, 0.72));
    mat.current.position.z = 0.53 * (1 - mat.current.scale.z);
    tray.current.visible = t >= 0.82;
    box.current.position.set(-0.39 * open + 0.47 * lid, top + 0.05 + 0.13 * Math.sin(open * Math.PI)
      + 0.18 * Math.sin(lid * Math.PI) - 0.03 * lid, 0.61 + 0.47 * open + 0.10 * lid);
    box.current.scale.z = 1 - 0.68 * lid;
    box.current.rotation.x = -open * Math.PI / 2;
    const [x, y, z] = buildPose(person).right;
    tool.current.visible = t > 1.4 && progress(job) < job.count;
    tool.current.position.set(x, y - 0.037, z + 0.055);
    tool.current.rotation.x = 0.55 + 0.34 * Math.cos(progress(job) * 2 * Math.PI);
  });
  return <>
    <group ref={mat}><Mat /></group>
    <group ref={tray} position={[-0.39, top, 1.08]}>
      <Block size={[0.44, 0.008, 0.216]} color="#d6c6aa" />
      {[-1, 1].map(side => <group key={side}>
        <Block size={[0.44, 0.07, 0.006]} color="#ece5d4" position={[0, 0.035, side * 0.108]} />
        <Block size={[0.006, 0.07, 0.216]} color="#ece5d4" position={[side * 0.22, 0.035, 0]} />
      </group>)}
    </group>
    <group ref={box}><Carton model={job.object.kit} width={0.45} /></group>
    <group ref={tool}>
      {[-1, 1].map(side => <group key={side} rotation-y={side * 0.25}>
        <Block size={[0.018, 0.018, 0.095]} color="#fa7226" position={[0, 0, -0.035]} />
        <Block size={[0.011, 0.014, 0.046]} color="#505865" position={[0, 0, 0.025]} />
      </group>)}
    </group>
  </>;
}

// Keep the complete kit's pivot fixed. Each mesh travels from its runner to
// its authored position, so early pieces stay put as the model fills out.
function Assembly({ job, step }) {
  const model = job.object.kit;
  const parts = useKitParts(model);
  const frame = useMemo(() => modelFrame(parts, model.partIds, { model }, 0.5), [model, parts]);
  const item = useMemo(() => ({ model, kit: { fitted: model.partIds.slice(0, step + 1) } }), [model, step]);
  const current = model.partIds[step];
  const tray = sprues(model).trays.find(t => t.ids.includes(current));
  const moving = useRef(), runner = useRef();
  const motion = useMemo(() => {
    if (!tray) return;
    const slot = tray.slots.find(s => s.id === current);
    const mesh = parts[current];
    const piece = pieceFrame(mesh, slot);
    const start = new Vector3(slot.x * 0.86, tray.height * 0.43, slot.z * 0.86)
      .addScaledVector(piece.center.clone().applyEuler(piece.rotation), piece.scale * 0.86);
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), frame.yaw);
    const end = mesh.position.clone().add(frame.offset).multiplyScalar(frame.scale).applyQuaternion(turn);
    return { start, end, turn, from: new Quaternion().setFromEuler(piece.rotation), scale: piece.scale * 0.86 };
  }, [tray, current, parts, frame]);
  useFrame(() => {
    if (!motion || !moving.current) return;
    const n = progress(job) - step;
    const t = smooth(n, 0.18, 0.9);
    const unpack = smooth(job.elapsed, 1.35, 2);
    const rail = runner.current;
    rail.visible = moving.current.visible = job.elapsed > 1.35;
    rail.scale.setScalar(0.58 + 0.28 * unpack);
    rail.position.set(-0.39 + 0.09 * unpack, top + 0.11 * (1 - unpack) + 0.14 * Math.sin(unpack * Math.PI), 1.08 - 0.36 * unpack);
    const node = moving.current;
    node.position.copy(motion.start).multiplyScalar(rail.scale.x / 0.86).add(rail.position).multiplyScalar(1 - t).addScaledVector(motion.end, t);
    node.position.x += 0.29 * t;
    node.position.y += top * t + 0.22 * Math.sin(t * Math.PI);
    node.position.z += 0.83 * t;
    node.quaternion.slerpQuaternions(motion.from, motion.turn, t);
    node.scale.setScalar(MathUtils.lerp(motion.scale * rail.scale.x / 0.86, frame.scale, t));
  });
  return <>
    {tray && <group ref={runner} scale={0.86}><Sprue item={item} tray={tray} parts={parts} /></group>}
    {current && <mesh ref={moving} geometry={parts[current].geometry} castShadow>
      <meshLambertMaterial color={partPaint(current, model.parts[current]).color} side={DoubleSide} />
    </mesh>}
    <group position={[0.29, top, 0.83]} rotation-y={frame.yaw} scale={frame.scale}>
      <group position={frame.offset}>
        {model.partIds.slice(0, step).map(id => <mesh key={id} geometry={parts[id].geometry} position={parts[id].position} castShadow>
          <meshLambertMaterial color={partPaint(id, model.parts[id]).color} side={DoubleSide} />
        </mesh>)}
      </group>
    </group>
  </>;
}

function CarryHome({ person, job }) {
  const box = useRef();
  useFrame(() => {
    if (job.stage === 'leave' || !person.stop?.look) {
      box.current.visible = job.stage === 'bin';
      return;
    }
    const bin = person.stop.look;
    const t = job.stage === 'toss' ? MathUtils.clamp((job.elapsed - 0.22) / 0.76, 0, 1) : 0;
    const d = Math.hypot(bin.x - person.x, bin.z - person.z);
    box.current.visible = t < 1;
    box.current.position.set(-0.24 * (1 - t), MathUtils.lerp(person.height * 0.54, bin.y - 0.18, t)
      + 0.62 * Math.sin(Math.PI * t), MathUtils.lerp(0.43, d, t));
    box.current.rotation.x = Math.PI * (t - 0.5);
  });
  return <>
    <group ref={box} position={[-0.24, person.height * 0.54, 0.43]}><Carton model={job.object.kit} width={0.39} /></group>
    <group position={[0.23, person.height * 0.54, 0.42]}><Miniature kit={job.object.kit} width={0.46} /></group>
  </>;
}

// Visual props only. They never enter the player's physics or pickup lists.
export default function CustomerKit({ person }) {
  const [view, setView] = useState(null);
  useFrame(() => {
    const job = person.build;
    if (!job && !view) return;
    const step = job && Math.floor(progress(job));
    if (view?.job !== job || view?.stage !== job?.stage || view?.step !== step) {
      setView(job ? { job, step, stage: job.stage } : null);
    }
  });
  if (!view || view.job !== person.build) return null;
  const { job, step, stage } = view;
  if (stage !== 'work') return <CarryHome person={person} job={job} />;
  const fallback = <group position={[0.23, top, 0.83]}><Miniature kit={job.object.kit} width={0.5} /></group>;
  return <>
    <Tools person={person} job={job} />
    <RenderBoundary fallback={fallback} onError={error => console.warn('Kit parts unavailable', error)}>
      <Suspense fallback={null}><Assembly job={job} step={step} /></Suspense>
    </RenderBoundary>
  </>;
}
