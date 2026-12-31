import { ShaderChunk } from 'three';

// All room point lights have finite range, inverse-square falloff and no
// shadow maps. Work in squared distances and skip lamps outside their range.
// Keep Three's BRDF for the plastic and the diffuse finishes alike.
const localLights = ShaderChunk.lights_fragment_begin.replace(
  /pointLight = pointLights\[ i \];[\s\S]*?(RE_Direct\([^;]+;)/,
  `{
    pointLight = pointLights[ i ];
    vec3 offset = pointLight.position - geometryPosition;
    float d2 = dot(offset, offset);
    float radius2 = pow2(pointLight.distance);
    if (d2 < radius2 && dot(offset, geometryNormal) > 0.0) {
      directLight.direction = offset * inversesqrt(max(d2, 1e-8));
      directLight.color = pointLight.color * (pow2(1.0 - pow2(d2 / radius2)) / max(d2, 0.01));
      directLight.visible = true;
      $1
    }
  }`,
);

export function roomLighting(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', localLights);
}
