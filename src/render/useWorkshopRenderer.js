import { useCallback, useLayoutEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { HalfFloatType, NearestFilter, ShaderMaterial, UnsignedByteType, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { renderDpr } from './quality.js';

// Apply the PSX's signed 4x4 dither before reducing each display channel to
// five bits. Work in screen pixels so the pattern stays still as the camera turns.
function createFilter(gl) {
  const target = new WebGLRenderTarget(1, 1, {
    type: gl.extensions.has('EXT_color_buffer_float') ? HalfFloatType : UnsignedByteType,
    minFilter: NearestFilter, magFilter: NearestFilter,
  });
  const pass = new FullScreenQuad(new ShaderMaterial({
    uniforms: { frame: { value: target.texture } },
    depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 coords;
      void main() {
        coords = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      uniform sampler2D frame;
      varying vec2 coords;
      const float dither[16] = float[16](
         0., -1.,  1., -2.,  -4.,  3., -3.,  2.,
         1., -2.,  0., -1.,  -3.,  2., -4.,  3.
      );
      void main() {
        gl_FragColor = texture2D(frame, coords);
        float a = gl_FragColor.a;
        gl_FragColor.rgb /= max(a, 0.001);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ivec2 p = ivec2(gl_FragCoord.xy) % 4;
        float noise = dither[p.x + 4 * p.y] / 8.0;
        gl_FragColor.rgb = clamp(floor(gl_FragColor.rgb * 31.0 + 0.5625 + noise) / 31.0, 0., 1.) * a;
      }`,
  }));
  return {
    draw(scene, camera) {
      target.setSize(gl.domElement.width, gl.domElement.height);
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      pass.render(gl);
    },
    dispose() { target.dispose(); pass.material.dispose(); pass.dispose(); },
  };
}

// Both the live canvas and the photo shutter use exactly the same pass.
export function useWorkshopRenderer({ psx, resolution }, setDpr) {
  const { gl, camera, scene, size, invalidate } = useThree();
  const filter = useMemo(() => psx ? createFilter(gl) : null, [gl, psx]);
  useLayoutEffect(() => {
    setDpr(renderDpr(size.width, size.height, devicePixelRatio, 0, resolution));
    gl.domElement.style.imageRendering = resolution ? 'pixelated' : 'auto';
    invalidate();
  }, [gl, size.width, size.height, setDpr, resolution, invalidate]);
  useLayoutEffect(() => {
    invalidate();
    return () => filter?.dispose();
  }, [filter, invalidate]);
  const draw = useCallback(() => {
    if (filter) filter.draw(scene, camera);
    else gl.render(scene, camera);
    return gl.domElement;
  }, [filter, gl, scene, camera]);
  useFrame(draw, 1);
  return draw;
}
