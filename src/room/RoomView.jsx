import React, { createContext, useContext, useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { createRoomView } from './visibility.js';

const callbacks = createContext(null);

export function useRoomView(prepare) {
  const passes = useContext(callbacks);
  useLayoutEffect(() => {
    passes.add(prepare);
    return () => passes.delete(prepare);
  }, [passes, prepare]);
}

export default function RoomView({ children }) {
  const scene = useThree(state => state.scene);
  const passes = useMemo(() => new Set(), []);
  useLayoutEffect(() => {
    // Three has updated all world matrices here. Run for each lens, including
    // the tripod, before Three builds either the shadow or colour draw list.
    const view = createRoomView();
    const previous = scene.onBeforeRender;
    scene.onBeforeRender = (renderer, scene, camera, target) => {
      previous.call(scene, renderer, scene, camera, target);
      view.update(camera);
      const shadow = renderer.shadowMap.enabled && (renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate);
      for (const prepare of passes) prepare(view, camera, shadow);
    };
    return () => { scene.onBeforeRender = previous; };
  }, [scene, passes]);
  return <callbacks.Provider value={passes}>{children}</callbacks.Provider>;
}
