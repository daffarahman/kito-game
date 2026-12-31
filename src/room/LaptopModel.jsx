import React, { useLayoutEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { Box3, FrontSide } from 'three';
import { modelLoader } from '../render/modelLoader.js';
import { notebook, screen } from './navigation.js';
import { useRoomView } from './RoomView.jsx';
import { roomLighting } from './lighting.js';
import laptopUrl from '../../models/room/laptop.glb?url';

useLoader.preload(modelLoader, laptopUrl);

export default function LaptopModel({ placement = notebook, preview = false }) {
  const { scene } = useLoader(modelLoader, laptopUrl);
  const { computer, materials } = useMemo(() => {
    // The model is exported upright. Tilt both the lid and its decal about
    // the hinge. The cached GLTF and keyboard stay in their original pose.
    const copy = scene.clone();
    const materials = new Map();
    copy.traverse(node => {
      if (node.name.includes('_display') && !node.isMesh) {
        const { hingeY: y, hingeZ: z } = notebook;
        const c = Math.cos(screen.tilt), s = Math.sin(screen.tilt);
        node.rotation.x = screen.tilt;
        node.position.set(0, y - c * y + s * z, z - s * y - c * z);
      }
      if (node.isMesh) {
        if (!materials.has(node.material)) {
          const material = node.material.clone();
          // Keycaps and decals face outwards. Avoid Three's second pass
          // over the backs of the transparent printing.
          if (material.transparent) material.side = FrontSide;
          if (preview) {
            material.transparent = true;
            material.opacity *= 0.68;
          }
          material.onBeforeCompile = roomLighting;
          materials.set(node.material, material);
        }
        node.material = materials.get(node.material);
        node.castShadow = !node.material.transparent;
        node.receiveShadow = true;
      }
    });
    return { computer: copy, materials };
  }, [scene, preview]);
  useLayoutEffect(() => () => materials.forEach(m => m.dispose()), [materials]);
  const bounds = useMemo(() => new Box3(), [computer, placement]);
  useRoomView((view, camera, shadow) => {
    if (preview) return;
    if (bounds.isEmpty()) bounds.setFromObject(computer);
    computer.visible = shadow || view.intersectsBox(bounds);
  });
  const { x, y, z, scale, yaw } = placement;
  return <primitive object={computer} scale={scale} rotation-y={yaw} position={[x, y, z]} />;
}
