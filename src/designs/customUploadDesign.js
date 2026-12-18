import * as THREE from 'three';
import {
  MUG_R_OUT,
  createCeramicMaterial,
  applyFinishToMaterial,
  disposeObjectTree,
} from '../three/cylindricalWrap.js';

function createDefaultGraphicTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#EFE9DF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Clean atelier ceramic band preview before user picks their own PNG/JPG
  ctx.fillStyle = '#1E2430';
  ctx.fillRect(80, 95, canvas.width - 160, canvas.height - 190);

  ctx.strokeStyle = '#C99B5E';
  ctx.lineWidth = 8;
  ctx.strokeRect(102, 117, canvas.width - 204, canvas.height - 234);

  ctx.fillStyle = '#F4EFE6';
  ctx.font = '600 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TU DISEÑO AQUÍ', canvas.width / 2, 290);

  ctx.fillStyle = '#C99B5E';
  ctx.font = '400 32px sans-serif';
  ctx.fillText('Subí una imagen PNG o JPG para envolver la taza en 3D', canvas.width / 2, 362);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Wraps a custom uploaded PNG/JPG artwork smoothly around the outer ceramic mug wall.
 */
export function createCustomUploadDesign({ finish = 'glossy', customTexture = null } = {}) {
  const group = new THREE.Group();
  group.name = 'design-custom-upload';

  const ownedDefaultTex = customTexture ? null : createDefaultGraphicTexture();
  const activeTex = customTexture || ownedDefaultTex;

  const sleeveMat = createCeramicMaterial({
    color: '#FFFFFF',
    map: activeTex,
    finish,
  });

  // Open cylinder sleeve covering ~310 degrees leaving room around the handle at +X
  const thetaSpan = THREE.MathUtils.degToRad(312);
  const thetaStart = THREE.MathUtils.degToRad(24);
  const sleeveGeo = new THREE.CylinderGeometry(
    MUG_R_OUT + 0.018,
    MUG_R_OUT + 0.018,
    7.8,
    96,
    1,
    true,
    thetaStart,
    thetaSpan
  );
  // Orient CylinderGeometry seam (+Z = 0) so gap aligns cleanly with handle (+X)
  sleeveGeo.rotateY(Math.PI / 2);

  const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
  sleeveMesh.receiveShadow = true;
  group.add(sleeveMesh);

  return {
    group,
    layers: null,
    setTexture(newTexture) {
      if (ownedDefaultTex && sleeveMat.map === ownedDefaultTex) {
        ownedDefaultTex.dispose();
      }
      sleeveMat.map = newTexture;
      sleeveMat.needsUpdate = true;
    },
    setReliefScale() {},
    setFinish(nextFinish) {
      applyFinishToMaterial(sleeveMat, nextFinish);
    },
    dispose() {
      disposeObjectTree(group);
    },
  };
}
