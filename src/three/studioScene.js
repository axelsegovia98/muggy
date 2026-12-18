import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const BACKDROP_THEMES = {
  dark: {
    bg: '#181B22',
    fog: '#181B22',
    pedestal: '#232731',
    pedestalEdge: '#2E3442',
    floor: '#14171D',
    hemiSky: '#F4F6FA',
    hemiGround: '#242730',
    hemiIntensity: 0.62,
    keyIntensity: 2.35,
    rimIntensity: 1.25,
    exposure: 1.1,
  },
  light: {
    bg: '#DCE0E6',
    fog: '#DCE0E6',
    pedestal: '#C6CCD5',
    pedestalEdge: '#B4BBC6',
    floor: '#D5DAE1',
    hemiSky: '#FFFFFF',
    hemiGround: '#8D95A2',
    hemiIntensity: 0.9,
    keyIntensity: 2.05,
    rimIntensity: 0.85,
    exposure: 1.0,
  },
};

/**
 * Sets up the Three.js studio viewport, three-point lighting, turntable pedestal,
 * OrbitControls, smooth camera transitions, and PNG snapshot export.
 */
export function createStudioScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = BACKDROP_THEMES.dark.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKDROP_THEMES.dark.bg);
  scene.fog = new THREE.Fog(BACKDROP_THEMES.dark.fog, 28, 56);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(36, 1, 0.2, 100);
  const startTheta = THREE.MathUtils.degToRad(58);
  camera.position.set(27.0 * Math.cos(startTheta), 3.4, -27.0 * Math.sin(startTheta));

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 9.0;
  controls.maxDistance = 36.0;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.minPolarAngle = 0.14;
  controls.target.set(0.0, -2.15, 0);
  controls.update();

  // Studio three-point lighting rig
  const hemiLight = new THREE.HemisphereLight(
    BACKDROP_THEMES.dark.hemiSky,
    BACKDROP_THEMES.dark.hemiGround,
    BACKDROP_THEMES.dark.hemiIntensity
  );
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#FFF5E8', BACKDROP_THEMES.dark.keyIntensity);
  keyLight.position.set(11, 15, 14);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 42;
  const shadowSpan = 10.5;
  keyLight.shadow.camera.left = -shadowSpan;
  keyLight.shadow.camera.right = shadowSpan;
  keyLight.shadow.camera.top = shadowSpan;
  keyLight.shadow.camera.bottom = -shadowSpan;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.03;
  scene.add(keyLight);

  // Fill soft light on opposite front side so the card and guitar stay rich on every orbit
  const fillLight = new THREE.DirectionalLight('#E6ECFF', 0.88);
  fillLight.position.set(-14, 8, -10);
  scene.add(fillLight);

  // Cool rim light silhouettes protruding ceramic reliefs crisply
  const rimLight = new THREE.DirectionalLight('#CFE0FF', BACKDROP_THEMES.dark.rimIntensity);
  rimLight.position.set(-8, 12, 16);
  scene.add(rimLight);

  // Turntable group holds mug and active design
  const turntable = new THREE.Group();
  turntable.name = 'turntable';
  scene.add(turntable);

  // Studio stone pedestal directly beneath mug foot ring (y = -4.8)
  const pedestalGeo = new THREE.CylinderGeometry(6.2, 6.45, 0.42, 72);
  const pedestalMat = new THREE.MeshStandardMaterial({
    color: BACKDROP_THEMES.dark.pedestal,
    roughness: 0.78,
    metalness: 0.04,
  });
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.position.y = -5.01;
  pedestal.receiveShadow = true;
  pedestal.castShadow = true;
  turntable.add(pedestal);

  const rimGeo = new THREE.TorusGeometry(6.22, 0.035, 12, 96);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: BACKDROP_THEMES.dark.pedestalEdge,
    roughness: 0.45,
    metalness: 0.25,
  });
  const pedestalRim = new THREE.Mesh(rimGeo, rimMat);
  pedestalRim.position.y = -4.81;
  turntable.add(pedestalRim);

  // Seamless studio floor catching soft shadow beneath pedestal
  const floorGeo = new THREE.CircleGeometry(36, 64);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: BACKDROP_THEMES.dark.floor,
    roughness: 0.94,
    metalness: 0.0,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -5.23;
  floor.receiveShadow = true;
  scene.add(floor);

  let autoRotate = false;
  let cameraAnim = null;
  let rafId = 0;
  let lastTime = performance.now();

  controls.addEventListener('start', () => {
    cameraAnim = null;
  });

  function resize() {
    const parent = canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    if (width <= 0 || height <= 0) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  window.addEventListener('resize', resize);
  resize();

  /**
   * Smoothly animates camera around the mug to a polar theta angle (deg, 0 = handle at +X).
   */
  function animateCameraTo(thetaDeg, elevationY = 2.6, distance = 16.5, targetY = 0.0, duration = 680) {
    // Cancel turntable offset so preset theta always aligns with the mug features
    const rad = THREE.MathUtils.degToRad(thetaDeg) + turntable.rotation.y;
    const toPos = new THREE.Vector3(
      distance * Math.cos(rad),
      elevationY,
      -distance * Math.sin(rad)
    );
    const toTarget = new THREE.Vector3(0, targetY, 0);
    cameraAnim = {
      startTime: performance.now(),
      duration,
      fromPos: camera.position.clone(),
      toPos,
      fromTarget: controls.target.clone(),
      toTarget,
    };
  }

  function setBackdrop(mode = 'dark') {
    const theme = BACKDROP_THEMES[mode] || BACKDROP_THEMES.dark;
    scene.background.set(theme.bg);
    scene.fog.color.set(theme.fog);
    pedestalMat.color.set(theme.pedestal);
    rimMat.color.set(theme.pedestalEdge);
    floorMat.color.set(theme.floor);
    hemiLight.color.set(theme.hemiSky);
    hemiLight.groundColor.set(theme.hemiGround);
    hemiLight.intensity = theme.hemiIntensity;
    keyLight.intensity = theme.keyIntensity;
    rimLight.intensity = theme.rimIntensity;
    renderer.toneMappingExposure = theme.exposure;
  }

  function setAutoRotate(enabled) {
    autoRotate = Boolean(enabled);
  }

  function capturePNG() {
    renderer.render(scene, camera);
    return canvas.toDataURL('image/png');
  }

  function renderFrame(now) {
    rafId = requestAnimationFrame(renderFrame);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (autoRotate && !cameraAnim) {
      turntable.rotation.y += dt * 0.42;
    }

    if (cameraAnim) {
      const t = Math.min((now - cameraAnim.startTime) / cameraAnim.duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(cameraAnim.fromPos, cameraAnim.toPos, ease);
      controls.target.lerpVectors(cameraAnim.fromTarget, cameraAnim.toTarget, ease);
      if (t >= 1) cameraAnim = null;
    }

    controls.update();
    renderer.render(scene, camera);
  }

  rafId = requestAnimationFrame(renderFrame);

  return {
    scene,
    camera,
    controls,
    turntable,
    animateCameraTo,
    setBackdrop,
    setAutoRotate,
    capturePNG,
    resize,
    dispose() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
