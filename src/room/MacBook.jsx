import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useLoader } from '@react-three/fiber';
import { modelLoader } from '../render/modelLoader.js';
import { notebook, screen } from './navigation.js';
import macbook from '../../models/room/laptop.glb?url';

useLoader.preload(modelLoader, macbook);

// Reuse the LCD image already loaded for the 3D model. The emissive atlas
// stores it upside down, with a printed menu bar and dock outside this crop.
export function MacBookWallpaper() {
  const { materials } = useLoader(modelLoader, macbook);
  const image = Object.values(materials).find(m => m.emissiveMap)?.emissiveMap.image;
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (!image) return;
    const ctx = ref.current.getContext('2d');
    ctx.setTransform(1, 0, 0, -1, 0, 446);
    ctx.drawImage(image, 29, 518, 796, 446, 0, 0, 796, 446);
  }, [image]);
  return <canvas ref={ref} className="laptop-wallpaper" width={796} height={446} aria-hidden="true" />;
}

export default function MacBook({ placement = notebook }) {
  const { scene } = useLoader(modelLoader, macbook);
  const computer = useMemo(() => {
    // The model is exported upright. Tilt both the lid and its decal about
    // the hinge. The cached GLTF and keyboard stay in their original pose.
    const copy = scene.clone();
    copy.traverse(node => {
      if (node.name.includes('_display') && !node.isMesh) {
        const { hingeY: y, hingeZ: z } = notebook;
        const c = Math.cos(screen.tilt), s = Math.sin(screen.tilt);
        node.rotation.x = screen.tilt;
        node.position.set(0, y - c * y + s * z, z - s * y - c * z);
      }
      if (node.isMesh) {
        node.castShadow = !node.material.transparent;
        node.receiveShadow = true;
      }
    });
    return copy;
  }, [scene]);
  const { x, y, z, scale, yaw } = placement;
  return <primitive object={computer} scale={scale} rotation-y={yaw} position={[x, y, z]} />;
}
