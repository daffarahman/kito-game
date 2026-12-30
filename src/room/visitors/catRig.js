import { Box3, MathUtils, MeshPhongMaterial, Vector3 } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { joint } from './rig.js';

// This GLB has a full skeleton but no clips. Work in the same +Z-forward
// rest frame as the visitors, centered between the four paws.
export function createCatRig(source, cat) {
  const scene = clone(source);
  // Cancel the FBX root reflection before measuring the joint axes.
  scene.scale.x *= -1;
  scene.rotation.y = Math.PI;
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(scene, true);
  const scale = cat.height / (bounds.max.y - bounds.min.y);
  const bones = {};
  let mesh;
  scene.traverse(n => {
    if (n.isBone) bones[n.name.replace(/_\d+$/, '')] = n;
    if (n.isSkinnedMesh) mesh = n;
  });
  const { map, side } = mesh.material;
  mesh.material = new MeshPhongMaterial({ map, side, flatShading: true,
    emissive: 0x101015, shininess: 8, specular: 0x33302d });
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const hip = bones.spine;
  const origin = hip.position.clone();
  const inverse = hip.parent.matrixWorld.clone().invert();
  const up = new Vector3(0, 1, 0).applyMatrix4(inverse).sub(new Vector3().applyMatrix4(inverse));
  const back = joint(bones.spine001), neck = joint(bones.spine004), head = joint(bones.face);
  const tail = [bones.tail001, bones.tail002, bones.tail003].map(joint);
  const legs = ['L', 'R'].flatMap((side, i) => [true, false].map(front => {
    const [upper, lower, paw] = (front ? ['upper_arm', 'forearm', 'hand'] : ['thigh', 'shin', 'foot'])
      .map(name => joint(bones[name + side]));
    const shoulder = front && joint(bones['shoulder' + side]);
    // Each hind paw steps into the print of the forepaw on its side.
    const phase = i * Math.PI + (front ? 0 : Math.PI * 0.82);
    return (walk, sit, tuck) => {
      const cycle = ((cat.phase + phase) / (Math.PI * 2)) % 1;
      const swing = Math.max(0, (cycle - 0.56) / 0.44);
      const lift = Math.sin(swing * Math.PI) * walk;
      const stride = (swing ? -Math.cos(swing * Math.PI) : 1 - 2 * cycle / 0.56) * walk;
      const flex = (front ? -1 : 1) * (0.7 * lift + 0.84 * tuck);
      const a = -0.57 * stride - 0.28 * flex;
      if (front) shoulder(0.50 * sit);
      upper(a - (front ? 0 : 1.97 * sit));
      lower(flex + (front ? 0 : 2.97 * sit));
      paw(-a - flex * 0.58 + (front ? 0.44 : -1) * sit);
    };
  }));
  scene.scale.multiplyScalar(scale);
  scene.position.set(-hip.getWorldPosition(new Vector3()).x, -bounds.min.y * scale + 0.002, 0);

  function animate(time) {
    const sit = MathUtils.smoothstep(cat.sit, 0, 1);
    const jump = cat.jump ? Math.sin(cat.jump.t * Math.PI) : 0;
    const walk = Math.min(1, cat.speed / 0.61) * (1 - jump);
    const stretch = cat.arch;
    const chirp = Math.sin(cat.reply * 2 * Math.PI) * cat.reply;
    const breath = Math.sin(time * 2.86);
    const sway = Math.sin(time * 2.42 + Math.sin(time * 0.69));
    hip.position.copy(origin).addScaledVector(up, -0.19 * sit ** 2 + 0.001 * stretch +
      0.003 * breath + walk * (0.006 * Math.cos(cat.phase * 2) - 0.007));
    back(-0.94 * sit - 0.035 * stretch, 0.052 * walk * Math.sin(cat.phase));
    const tilt = cat.tilt - 0.13 * chirp;
    neck(0.67 * sit + 0.54 * tilt, cat.glance * 0.38);
    head(0.27 * sit + 0.46 * tilt, cat.glance * 0.62, 0.22 * stretch * sway + chirp * 0.11);
    tail[0](1.71 + walk * 0.68 + 0.52 * stretch - 0.83 * sit + 0.08 * sway,
      0.36 * sway + 0.84 * sit);
    tail[1](0.14 * Math.sin(time * 2.42 - 0.7), 0.65 * sit, 0.22 * sway);
    tail[2](0.46 + 0.19 * Math.sin(time * 3.26), 0.29 * sit, 0.42 * Math.sin(time * 2.42 - 1.36));
    for (const pose of legs) pose(walk, sit, jump);
  }
  return { scene, animate, dispose() { mesh.material.dispose(); mesh.skeleton.dispose(); } };
}
