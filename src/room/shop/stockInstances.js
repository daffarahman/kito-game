import { Matrix4, Quaternion, Sphere, Vector3 } from 'three';
import { distant } from '../visibility.js';

function finish(batch, count, dirty) {
  batch.visible = count > 0;
  batch.count = count;
  // Removing trailing instances leaves a conservative bounding sphere.
  if (dirty) {
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingSphere();
  }
}

export function createStockInstances(items) {
  const mini = items[0].type === 'mini';
  const createCache = () => items.map(({ key, size, hanging, pos }) => ({
    key, index: -1, levelIndex: -1, far: false, radius: Math.hypot(...size) / 2, height: size[1],
    facing: hanging ? Math.cos(pos.yaw) : 0,
    scale: mini ? new Vector3(1, 1, 1) : new Vector3(...size), position: new Vector3(), rotation: new Quaternion(),
  }));
  const matrix = new Matrix4(), bounds = new Sphere();
  // Three can reuse a shadow caster's uploaded matrices on the next frame.
  // Keep the full set of casters separate from the compacted camera list,
  // with independent slot and pose caches. Minis never cast shadows.
  const visible = createCache(), casters = mini ? null : createCache();
  return (batches, nodes, view, camera, shadow) => {
    const includeOffscreen = shadow && !mini;
    const active = includeOffscreen ? casters : visible;
    const batch = includeOffscreen ? batches.casters : batches.main;
    if (includeOffscreen) batches.main.visible = false;
    else if (!mini) batches.casters.visible = false;
    let dirty = false, nearDirty = false, farDirty = false;
    let count = 0, fullCount = 0, farCount = 0;
    for (let i = 0; i < active.length; i++) {
      const item = active[i];
      const node = nodes.get(item.key);
      if (!node) { item.index = -1; continue; }
      // A batch can extend across both rooms. Cull individual items using
      // their live poses, including a package tilted or carried off its peg.
      if (!includeOffscreen) {
        bounds.center.set(0, item.height / 2, 0).applyQuaternion(node.quaternion).add(node.position);
        bounds.radius = item.radius;
        if (!view.intersectsSphere(bounds) || (item.facing * (camera.position.z - node.position.z) < -0.28 &&
            node.position.distanceToSquared(items[i].pos) < 0.000001)) {
          item.index = -1;
          continue;
        }
      }
      const index = count++;
      const far = mini && distant(camera, bounds.center, 0.26, item.far);
      const levelIndex = far ? farCount++ : fullCount++;
      // Zoom can change the toy's level without moving its card or cover.
      const moved = item.index < 0 || !item.position.equals(node.position) || !item.rotation.equals(node.quaternion);
      const updateCard = moved || item.index !== index;
      const updateToy = mini && (moved || item.far !== far || item.levelIndex !== levelIndex);
      if (!updateCard && !updateToy) continue;
      item.index = index;
      item.levelIndex = levelIndex;
      item.far = far;
      item.position.copy(node.position);
      item.rotation.copy(node.quaternion);
      matrix.compose(item.position, item.rotation, item.scale);
      if (updateCard) {
        batch.setMatrixAt(index, matrix);
        if (mini) {
          batches.cover.setMatrixAt(index, matrix);
          batches.gloss.setMatrixAt(index, matrix);
        }
        dirty = true;
      }
      if (updateToy) {
        if (far) farDirty = true;
        else nearDirty = true;
        (far ? batches.far : batches.near).setMatrixAt(levelIndex, matrix);
      }
    }
    finish(batch, count, dirty);
    if (mini) {
      finish(batches.cover, count, dirty);
      finish(batches.gloss, count, dirty);
      finish(batches.near, fullCount, nearDirty);
      finish(batches.far, farCount, farDirty);
    }
  };
}
