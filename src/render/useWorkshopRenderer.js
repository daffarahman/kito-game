import { useCallback, useLayoutEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { HalfFloatType, UnsignedByteType, WebGLRenderTarget } from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { renderDpr, resolutions } from './quality.js';

// The tripod has a fixed sensor, independent of the player's viewport. Render
// offscreen so taking a photo never replaces or resizes the live canvas.
export function renderPhoto(gl, scene, lens, { resolution }) {
  const height = typeof resolution === 'number' && resolution && resolutions.includes(resolution) ? resolution : 1080;
  const width = Math.round(height * lens.aspect);
  const previous = gl.getRenderTarget();
  const frame = new WebGLRenderTarget(width, height, {
    type: gl.extensions.has('EXT_color_buffer_float') ? HalfFloatType : UnsignedByteType,
  });
  const image = new WebGLRenderTarget(width, height, { depthBuffer: false });
  const output = new OutputPass();
  const pixels = new Uint8Array(width * height * 4);
  try {
    gl.setRenderTarget(frame);
    gl.render(scene, lens);
    // Three normally applies tone mapping and sRGB conversion only when
    // drawing to the screen. Apply the same conversion to the saved photo.
    output.render(gl, image, frame);
    gl.readRenderTargetPixels(image, 0, 0, width, height, pixels);
  } finally {
    gl.setRenderTarget(previous);
    frame.dispose();
    image.dispose();
    output.dispose();
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const photo = ctx.createImageData(width, height);
  const stride = width * 4;
  // WebGL reads rows from the bottom, ImageData starts at the top.
  for (let y = 0; y < height; y++) {
    photo.data.set(pixels.subarray(y * stride, (y + 1) * stride), (height - 1 - y) * stride);
  }
  ctx.putImageData(photo, 0, 0);
  return canvas;
}

export function useWorkshopRenderer({ resolution }, setDpr) {
  const { gl, camera, scene, size, invalidate } = useThree();
  useLayoutEffect(() => {
    function resize() {
      setDpr(renderDpr(size.width, size.height, window.devicePixelRatio, 0, resolution));
      invalidate();
    }
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [size.width, size.height, setDpr, resolution, invalidate]);
  const draw = useCallback(() => {
    gl.render(scene, camera);
    return gl.domElement;
  }, [gl, scene, camera]);
  useFrame(draw, 1);
  return draw;
}
