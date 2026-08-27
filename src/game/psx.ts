import * as THREE from "three";

/**
 * Shared vertex-snap uniform. Updated on resize to match the internal
 * (480p-class) render resolution — gives every vertex that PS2/PSX jitter.
 */
export const snapUniform: { value: THREE.Vector2 } = {
  value: new THREE.Vector2(200, 115),
};

const SNAP_CHUNK = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
gl_Position.xy = (floor((gl_Position.xy / gl_Position.w) * uSnap + 0.5) / uSnap) * gl_Position.w;
`;

function injectSnap(mat: THREE.Material): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSnap = snapUniform;
    shader.vertexShader =
      "uniform vec2 uSnap;\n" +
      shader.vertexShader.replace("#include <project_vertex>", SNAP_CHUNK);
  };
  mat.customProgramCacheKey = () => "psx-snap-v1";
}

export function makeMat(
  color: number,
  opts: Partial<THREE.MeshLambertMaterialParameters> = {}
): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({
    color,
    flatShading: true,
    ...opts,
  });
  injectSnap(m);
  return m;
}

export function makeBasic(
  color: number,
  opts: Partial<THREE.MeshBasicMaterialParameters> = {}
): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color, ...opts });
  injectSnap(m);
  return m;
}
