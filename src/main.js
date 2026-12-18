import * as THREE from 'three';
import './styles.css';
import { createStudioScene } from './three/studioScene.js';
import { createMugBase } from './three/mugBase.js';
import { DESIGN_REGISTRY } from './designs/index.js';

const MUG_SWATCHES = [
  { id: 'ivory', name: 'Porcelana Marfil', hex: '#EFE9DF' },
  { id: 'onyx', name: 'Gres Negro', hex: '#22242B' },
  { id: 'sand', name: 'Crema Arena', hex: '#D8C7AE' },
  { id: 'cobalt', name: 'Azul Cobalto', hex: '#243C5A' },
  { id: 'terracotta', name: 'Terracota', hex: '#A8523B' },
];

const CAMERA_PRESETS = {
  full: { theta: 58, y: 3.8, dist: 22.6, targetY: -0.15 },
  hands: { theta: 39, y: 1.4, dist: 15.8, targetY: 0.22 },
  guitar: { theta: 152, y: 1.6, dist: 18.8, targetY: 0.25 },
  card: { theta: 256, y: 0.9, dist: 16.4, targetY: -0.15 },
};

const state = {
  designId: 'choso',
  mugColor: MUG_SWATCHES[0].hex,
  finish: 'glossy',
  reliefScale: 1.0,
  backdrop: 'dark',
  customTexture: null,
};

const shellEl = document.querySelector('.studio-shell');
const canvasEl = document.getElementById('studio-canvas');
const activeCaptionEl = document.getElementById('active-design-caption');
const panelToggleBtn = document.getElementById('panel-toggle');
const workbenchEl = document.getElementById('workbench');
const designListEl = document.getElementById('design-list');
const uploadBoxEl = document.getElementById('upload-box');
const uploadLabelEl = document.getElementById('upload-label');
const fileInputEl = document.getElementById('design-file-input');
const presetGroupEl = document.getElementById('camera-presets');
const turntableToggleEl = document.getElementById('turntable-toggle');
const swatchRowEl = document.getElementById('swatch-row');
const reliefSliderEl = document.getElementById('relief-slider');
const reliefValueEl = document.getElementById('relief-value');
const finishGroupEl = document.getElementById('finish-group');
const backdropGroupEl = document.getElementById('backdrop-group');
const layersSectionEl = document.getElementById('layers-section');
const layersListEl = document.getElementById('layers-list');
const captureBtnEl = document.getElementById('capture-btn');
const captureStatusEl = document.getElementById('capture-status');

const studio = createStudioScene(canvasEl);
const mug = createMugBase({ color: state.mugColor, finish: state.finish });
studio.turntable.add(mug.group);

let activeDesign = null;

function mountDesign(designId) {
  const entry = DESIGN_REGISTRY.find((d) => d.id === designId) || DESIGN_REGISTRY[0];
  state.designId = entry.id;

  if (activeDesign) {
    studio.turntable.remove(activeDesign.group);
    activeDesign.dispose();
    activeDesign = null;
  }

  activeDesign = entry.create({
    finish: state.finish,
    reliefScale: state.reliefScale,
    customTexture: state.customTexture,
  });
  studio.turntable.add(activeDesign.group);

  activeCaptionEl.textContent = entry.name;
  uploadBoxEl.hidden = !entry.supportsUpload;
  reliefSliderEl.disabled = !entry.supportsRelief;

  for (const btn of designListEl.querySelectorAll('.design-btn')) {
    btn.classList.toggle('is-active', btn.dataset.designId === entry.id);
  }

  renderLayersPanel(activeDesign.layers);
}

function renderLayersPanel(layers) {
  layersListEl.innerHTML = '';
  if (!layers) {
    layersSectionEl.hidden = true;
    return;
  }
  layersSectionEl.hidden = false;

  for (const [key, info] of Object.entries(layers)) {
    const row = document.createElement('label');
    row.className = 'toggle-row';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = true;
    cb.addEventListener('change', () => {
      activeDesign?.setLayerVisible?.(key, cb.checked);
    });
    const span = document.createElement('span');
    span.textContent = info.label;
    row.append(cb, span);
    layersListEl.appendChild(row);
  }
}

// Build design selector buttons
for (const entry of DESIGN_REGISTRY) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'design-btn';
  btn.dataset.designId = entry.id;

  const title = document.createElement('span');
  title.className = 'design-btn-name';
  title.textContent = entry.name;

  const sub = document.createElement('span');
  sub.className = 'design-btn-sub';
  sub.textContent = entry.subtitle;

  btn.append(title, sub);
  btn.addEventListener('click', () => mountDesign(entry.id));
  designListEl.appendChild(btn);
}

// Build mug color swatches
for (const sw of MUG_SWATCHES) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'swatch-btn';
  btn.style.backgroundColor = sw.hex;
  btn.title = sw.name;
  btn.setAttribute('aria-label', sw.name);
  btn.classList.toggle('is-active', sw.hex === state.mugColor);
  btn.addEventListener('click', () => {
    state.mugColor = sw.hex;
    mug.setColor(sw.hex);
    for (const other of swatchRowEl.querySelectorAll('.swatch-btn')) {
      other.classList.toggle('is-active', other === btn);
    }
  });
  swatchRowEl.appendChild(btn);
}

// Camera preset triggers
presetGroupEl.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-preset]');
  if (!btn) return;
  const preset = CAMERA_PRESETS[btn.dataset.preset];
  if (!preset) return;
  for (const b of presetGroupEl.querySelectorAll('button[data-preset]')) {
    b.classList.toggle('is-active', b === btn);
  }
  studio.animateCameraTo(preset.theta, preset.y, preset.dist, preset.targetY);
});

turntableToggleEl.addEventListener('change', () => {
  studio.setAutoRotate(turntableToggleEl.checked);
});

reliefSliderEl.addEventListener('input', () => {
  const val = parseFloat(reliefSliderEl.value);
  state.reliefScale = val;
  reliefValueEl.textContent = `${val.toFixed(2)}x`;
  activeDesign?.setReliefScale?.(val);
});

finishGroupEl.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-finish]');
  if (!btn) return;
  state.finish = btn.dataset.finish;
  for (const b of finishGroupEl.querySelectorAll('button[data-finish]')) {
    b.classList.toggle('is-active', b === btn);
  }
  mug.setFinish(state.finish);
  activeDesign?.setFinish?.(state.finish);
});

backdropGroupEl.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-backdrop]');
  if (!btn) return;
  state.backdrop = btn.dataset.backdrop;
  shellEl.dataset.backdrop = state.backdrop;
  studio.setBackdrop(state.backdrop);
  for (const b of backdropGroupEl.querySelectorAll('button[data-backdrop]')) {
    b.classList.toggle('is-active', b === btn);
  }
});

fileInputEl.addEventListener('change', () => {
  const file = fileInputEl.files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const loader = new THREE.TextureLoader();
  loader.load(url, (tex) => {
    URL.revokeObjectURL(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    if (state.customTexture) state.customTexture.dispose();
    state.customTexture = tex;
    uploadLabelEl.textContent = `Imagen cargada: ${file.name}`;
    if (state.designId === 'custom') {
      activeDesign?.setTexture?.(tex);
    }
  });
});

panelToggleBtn.addEventListener('click', () => {
  const collapsed = workbenchEl.dataset.collapsed === 'true';
  workbenchEl.dataset.collapsed = collapsed ? 'false' : 'true';
  panelToggleBtn.setAttribute('aria-expanded', collapsed ? 'true' : 'false');
  panelToggleBtn.textContent = collapsed ? 'Ocultar panel' : 'Mostrar panel';
});

captureBtnEl.addEventListener('click', () => {
  const dataUrl = studio.capturePNG();
  const link = document.createElement('a');
  link.download = `muggy-${state.designId}.png`;
  link.href = dataUrl;
  link.click();
  captureStatusEl.textContent = `Captura descargada (${link.download}).`;
});

// Mount hero design on launch
mountDesign('choso');
