import { Box3, Euler, MathUtils, MeshLambertMaterial, NearestFilter, Quaternion, Vector3 } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { snackPose } from './snacks.js';

// The four GLBs have different bone axes and numeric suffixes. Record each
// joint's rest frame so all rotations below are in the same (+Z forward) space.
function joint(bone) {
  const parent = bone.parent.getWorldQuaternion(new Quaternion());
  const inverse = parent.clone().invert();
  const rest = parent.multiply(bone.quaternion);
  const euler = new Euler();
  return (x, y = 0, z = 0) => {
    bone.quaternion.setFromEuler(euler.set(x, y, z)).premultiply(inverse).multiply(rest);
  };
}

const angle = (a, b) => Math.atan2(b.z - a.z, a.y - b.y);
const acos = n => Math.acos(MathUtils.clamp(n, -1, 1));

// Solve from shoulder to wrist in visitor space, with the elbow below and outside.
// Rotate from the rest pose so the different rigs keep their own forearm twist.
function reachFor(bones, side, height, person, scene) {
  const arm = bones[side + 'Arm'], elbow = bones[side + 'ForeArm'], hand = bones[side + 'Hand'];
  const origin = new Vector3(), target = new Vector3(), axis = new Vector3(), pole = new Vector3();
  const upper = arm.getWorldPosition(origin).distanceTo(elbow.getWorldPosition(target)) * person.height / height;
  const lower = elbow.getWorldPosition(origin).distanceTo(hand.getWorldPosition(target)) * person.height / height;
  const from = new Vector3(), to = new Vector3(), rotation = new Quaternion();
  const left = side === 'Left';
  const [palm, knuckle, finger] = [1, 2, 3].map(i => bones[side + 'HandIndex' + i]);
  const rest = [hand, palm, knuckle].map(bone => bone.quaternion.clone());
  function aim(bone, child, goal) {
    from.copy(child.position).normalize().applyQuaternion(bone.quaternion);
    bone.parent.worldToLocal(scene.parent.localToWorld(to.copy(goal))).sub(bone.position).normalize();
    bone.quaternion.premultiply(rotation.setFromUnitVectors(from, to));
  }
  return pose => {
    hand.quaternion.copy(rest[0]);
    palm.quaternion.copy(rest[1]);
    knuckle.quaternion.copy(rest[2]);
    if (!pose) return;
    const { x, y, z, noodles, lift } = pose;
    if (left && !noodles) return;
    if (noodles && !left && person.snack.finished) return;
    if (noodles && !left) target.set(-0.182, y + 0.084 + lift * 0.11, z - 0.047);
    else target.set(x + (left ? 0.105 : -0.078), y - 0.043 - (noodles ? 0 : 0.052 * lift), z - 0.045 + 0.047 * lift);
    scene.parent.worldToLocal(arm.getWorldPosition(origin));
    axis.subVectors(target, origin);
    const d = MathUtils.clamp(axis.length(), 0.05, upper + lower - 0.001);
    axis.normalize();
    const along = (upper * upper - lower * lower + d * d) / (2 * d);
    pole.set(left ? 0.51 : -0.51, -1, -0.24);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize().multiplyScalar(Math.sqrt(Math.max(0, upper * upper - along * along)));
    pole.add(origin).addScaledVector(axis, along);
    aim(arm, elbow, pole);
    aim(elbow, hand, target);
    if (noodles && !left) {
      aim(hand, palm, target.set(-0.112, y + 0.144 + lift * 0.112, z + 0.02 - lift * 0.058));
      aim(palm, knuckle, target.set(-0.092, y + 0.131 + lift * 0.134, z - lift * 0.065));
      aim(knuckle, finger, target.set(-0.113, y + 0.092 + lift * 0.134, z - lift * 0.07));
    }
  };
}

function limb(bones, side, height, person) {
  const sign = side === 'Left' ? 1 : -1;
  const hip = bones[side + 'UpLeg'], knee = bones[side + 'Leg'], ankle = bones[side + 'Foot'];
  const upper = joint(hip), lower = joint(knee), foot = joint(ankle);
  const arm = joint(bones[side + 'Arm']), elbow = joint(bones[side + 'ForeArm']);
  const [a, b, c] = [hip, knee, ankle].map(bone => bone.getWorldPosition(new Vector3()).divideScalar(height));
  const thigh = a.distanceTo(b), shin = b.distanceTo(c);
  const rest = angle(a, b), bend = rest - angle(b, c);
  return (phase, walk, drop, flinch, examine) => {
    // Advance the foot backwards at ground speed during stance. On the
    // return stroke, lift the toe and solve the knee from the ankle target.
    const cycle = (phase / (2 * Math.PI) + (sign < 0 ? 0.5 : 0)) % 1;
    const swing = Math.max(0, cycle * 2 - 1);
    const reach = swing ? -Math.cos(swing * Math.PI) : 1 - 4 * cycle;
    const lift = Math.sin(swing * Math.PI) * walk;
    const z = MathUtils.lerp(c.z - a.z, 0.1675 * reach, walk);
    const down = a.y - c.y - drop - 0.066 * lift;
    const d = Math.hypot(z, down);
    const raise = Math.atan2(z, down) + acos((thigh * thigh + d * d - shin * shin) / (2 * thigh * d)) - rest;
    const flex = Math.PI - acos((thigh * thigh + shin * shin - d * d) / (2 * thigh * shin)) - bend;
    upper(-raise);
    lower(flex);
    foot(raise - flex + lift * (0.46 - swing * 0.7));
    const sway = Math.cos(phase) * walk * sign;
    if (person.parcel) {
      arm(-0.52 - person.parcel.raise * 1.1, 0, sign * (person.height > 1.8 ? 0 : 0.06));
      elbow(-0.85, -sign * 0.13);
    } else {
      arm(0.33 * sway - flinch * 0.72, 0, sign * (-0.12 + flinch * 0.52));
      elbow(-0.14 - 0.1 * walk + sway * 0.08 - flinch * 0.87 - (sign > 0 ? 0.24 * examine : 0));
    }
  };
}

export function createRig(source, person) {
  const scene = clone(source);
  const bones = {};
  let mesh;
  scene.traverse(node => {
    if (node.isBone) bones[node.name.replace(/^mixamorig|_\d+$/g, '')] = node;
    if (node.isSkinnedMesh) mesh = node;
  });
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(scene, true);
  const height = bounds.max.y - bounds.min.y;
  const scale = person.height / height;
  const map = mesh.material.map;
  map.magFilter = NearestFilter;
  mesh.material = new MeshLambertMaterial({ map, flatShading: true, side: mesh.material.side });
  mesh.receiveShadow = true;
  const left = limb(bones, 'Left', height, person), right = limb(bones, 'Right', height, person);
  const holdLeft = reachFor(bones, 'Left', height, person, scene);
  const holdRight = reachFor(bones, 'Right', height, person, scene);
  const spine = joint(bones.Spine), torso = joint(bones.Spine2), head = joint(bones.Head);
  const origin = bones.Hips.position.clone();
  const inverse = bones.Hips.parent.matrixWorld.clone().invert();
  const up = new Vector3(0, height, 0).applyMatrix4(inverse).sub(new Vector3().applyMatrix4(inverse));
  scene.scale.multiplyScalar(scale);
  scene.position.y -= bounds.min.y * scale;
  let lastFrame = -1;
  function animate(time, talking) {
    // Quantise the pose only. Navigation, camera and thrown props stay smooth.
    const frame = Math.floor(time * 15);
    if (frame === lastFrame) return;
    lastFrame = frame;
    const { phase, pace, speed, lean, flinch, tilt, glance } = person;
    const walk = Math.min(1, speed / pace);
    const bounce = Math.cos(phase) ** 2;
    const breath = Math.sin(time * 2.4 + phase);
    const drop = (0.008 + 0.031 * bounce) * walk + 0.047 * flinch + 0.003 * lean;
    bones.Hips.position.copy(origin).addScaledVector(up, -drop);
    left(phase, walk, drop, flinch, lean);
    right(phase, walk, drop, flinch, lean);
    const twist = Math.cos(phase) * walk * (person.parcel ? 0.2 : 1);
    spine(0.07 * walk + tilt * 0.32 - 0.24 * flinch, twist * 0.08, walk * 0.034 * Math.sin(phase));
    torso(0.016 * breath, twist * 0.06 + glance * 0.24, -flinch * 0.19);
    head(tilt * 0.68 + (talking ? 0.064 * Math.sin(time * 9) : 0.022 * breath) + 0.36 * flinch,
      glance * 0.76 - twist * 0.12 + lean * breath * 0.08, 0.084 * lean * breath);
    const pose = person.snack && snackPose(person);
    holdLeft(pose);
    holdRight(pose);
  }
  return { scene, animate, dispose() { mesh.material.dispose(); mesh.skeleton.dispose(); } };
}
