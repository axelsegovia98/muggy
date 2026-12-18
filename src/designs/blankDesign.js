import * as THREE from 'three';

/**
 * Clean unornamented ceramic mug view to inspect base silhouette, handle, and glazes.
 */
export function createBlankDesign() {
  const group = new THREE.Group();
  group.name = 'design-blank';
  return {
    group,
    layers: null,
    setReliefScale() {},
    setFinish() {},
    dispose() {},
  };
}
