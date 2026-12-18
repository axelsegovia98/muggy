import * as THREE from 'three';
import './styles.css';
import { createStudioScene } from './three/studioScene.js';
import { createMugBase } from './three/mugBase.js';
import { DESIGN_REGISTRY } from './designs/index.js';
import { getGitReferences } from './designs/references.js';

const MUG_SWATCHES = [
  { id: 'ivory', name: 'Porcelana Marfil', hex: '#EFE9DF' },
  { id: 'onyx', name: 'Gres Negro', hex: '#22242B' },
  { id: 'sand', name: 'Crema Arena', hex: '#D8C7AE' },
  { id: 'cobalt', name: 'Azul Cobalto', hex: '#243C5A' },
  { id: 'terracotta', name: 'Terracota', hex: '#A8523B' },
];

const state = {
  designId: DESIGN_REGISTRY[0].id,
  mugColor: MUG_SWATCHES[0].hex,
  finish: 'glossy',
  reliefScale: 1.0,
  backdrop: 'dark',
  customTexture: null,
  localReferences: new Map(), // designId -> Array<{ id, src, filename, label, source: 'local' }>
  lightboxIndex: -1,
};

const shellEl = document.querySelector('.studio-shell');
const canvasEl = document.getElementById('studio-canvas');
const activeCaptionEl = document.getElementById('active-design-caption');
const mugCarouselEl = document.getElementById('mug-carousel');
const carouselPrevBtn = document.getElementById('carousel-prev');
const carouselNextBtn = document.getElementById('carousel-next');
const designListEl = document.getElementById('design-list');
const panelToggleBtn = document.getElementById('panel-toggle');
const workbenchEl = document.getElementById('workbench');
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

const refDockEl = document.getElementById('references-dock');
const refMugTagEl = document.getElementById('ref-mug-tag');
const refCountEl = document.getElementById('ref-count');
const refFileInputEl = document.getElementById('ref-file-input');
const refToggleBtnEl = document.getElementById('ref-toggle-btn');
const refStripEl = document.getElementById('ref-strip');

const lightboxEl = document.getElementById('ref-lightbox');
const lightboxImgEl = document.getElementById('lightbox-img');
const lightboxLabelEl = document.getElementById('lightbox-label');
const lightboxCounterEl = document.getElementById('lightbox-counter');
const lightboxCloseBtn = document.getElementById('lightbox-close');
const lightboxPrevBtn = document.getElementById('lightbox-prev');
const lightboxNextBtn = document.getElementById('lightbox-next');

const studio = createStudioScene(canvasEl);
const mug = createMugBase({ color: state.mugColor, finish: state.finish });
studio.turntable.add(mug.group);

let activeDesign = null;
let localRefCounter = 0;

function getActiveEntry() {
  return DESIGN_REGISTRY.find((d) => d.id === state.designId) || DESIGN_REGISTRY[0];
}

function getAllReferences(designId) {
  const gitRefs = getGitReferences(designId);
  const localRefs = state.localReferences.get(designId) || [];
  return [...gitRefs, ...localRefs];
}

function formatLabel(filename) {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  return withoutExt.replace(/[-_]+/g, ' ').trim() || filename;
}

function createMugIconSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 28 22');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('class', 'mug-card-icon');
  svg.setAttribute('aria-hidden', 'true');

  const body = document.createElementNS(ns, 'path');
  body.setAttribute('d', 'M4 4h14v11a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V4Z');
  body.setAttribute('stroke', 'currentColor');
  body.setAttribute('stroke-width', '1.8');
  body.setAttribute('stroke-linejoin', 'round');

  const handle = document.createElementNS(ns, 'path');
  handle.setAttribute('d', 'M18 7h2.4a3.1 3.1 0 0 1 0 6.2H18');
  handle.setAttribute('stroke', 'currentColor');
  handle.setAttribute('stroke-width', '1.8');
  handle.setAttribute('stroke-linecap', 'round');

  svg.append(body, handle);
  return svg;
}

function createLockIconSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('class', 'mug-card-lock');
  svg.setAttribute('aria-hidden', 'true');

  const shackle = document.createElementNS(ns, 'path');
  shackle.setAttribute('d', 'M5 7V5a3 3 0 1 1 6 0v2');
  shackle.setAttribute('stroke', 'currentColor');
  shackle.setAttribute('stroke-width', '1.6');
  shackle.setAttribute('stroke-linecap', 'round');

  const body = document.createElementNS(ns, 'rect');
  body.setAttribute('x', '3.5');
  body.setAttribute('y', '7');
  body.setAttribute('width', '9');
  body.setAttribute('height', '6.5');
  body.setAttribute('rx', '1.6');
  body.setAttribute('fill', 'currentColor');

  svg.append(shackle, body);
  return svg;
}

function updateCarouselBadges() {
  for (const card of designListEl.querySelectorAll('.mug-card')) {
    if (card.classList.contains('is-locked')) continue;
    const id = card.dataset.designId;
    const total = getAllReferences(id).length;
    let badge = card.querySelector('.mug-card-badge');
    if (total > 0) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'mug-card-badge';
        card.appendChild(badge);
      }
      badge.textContent = String(total);
      badge.title = `${total} referencia${total === 1 ? '' : 's'}`;
    } else if (badge) {
      badge.remove();
    }
  }
}

function renderCameraPresets(entry) {
  presetGroupEl.innerHTML = '';
  const presets = entry.presets || [];
  presets.forEach((preset, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.preset = preset.id;
    btn.textContent = preset.label;
    if (idx === 0) btn.classList.add('is-active');
    btn.addEventListener('click', () => {
      for (const other of presetGroupEl.querySelectorAll('button[data-preset]')) {
        other.classList.toggle('is-active', other === btn);
      }
      studio.animateCameraTo(preset.theta, preset.y, preset.dist, preset.targetY);
    });
    presetGroupEl.appendChild(btn);
  });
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

function renderReferences() {
  const entry = getActiveEntry();
  const refs = getAllReferences(entry.id);
  refMugTagEl.textContent = `Taza ${entry.name}`;
  refCountEl.textContent = String(refs.length);
  refStripEl.innerHTML = '';

  updateCarouselBadges();

  if (refs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ref-empty';
    empty.innerHTML = `<span>Sin referencias para la taza ${entry.name}. Subí imágenes a <code>references/${entry.id}/</code> en Git o usá <strong>+ Imagen</strong> para previsualizar.</span>`;
    refStripEl.appendChild(empty);
    return;
  }

  refs.forEach((ref, index) => {
    const item = document.createElement('div');
    item.className = 'ref-thumb';
    item.setAttribute('role', 'listitem');

    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'ref-thumb-btn';
    thumbBtn.title = `Ver ${ref.label}`;
    thumbBtn.setAttribute('aria-label', `Ampliar referencia ${ref.label}`);
    thumbBtn.addEventListener('click', () => openLightbox(index));

    const img = document.createElement('img');
    img.src = ref.src;
    img.alt = ref.label;
    img.loading = 'lazy';
    thumbBtn.appendChild(img);

    const label = document.createElement('span');
    label.className = 'ref-thumb-label';
    label.textContent = ref.label;
    label.title = ref.filename;

    item.append(thumbBtn, label);

    if (ref.source === 'local') {
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'ref-thumb-remove';
      removeBtn.textContent = '×';
      removeBtn.title = 'Quitar vista previa local';
      removeBtn.setAttribute('aria-label', `Quitar ${ref.label}`);
      removeBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        removeLocalReference(entry.id, ref.id);
      });
      item.appendChild(removeBtn);
    }

    refStripEl.appendChild(item);
  });
}

function addLocalReferences(fileList) {
  if (!fileList || fileList.length === 0) return;
  const entry = getActiveEntry();
  if (!state.localReferences.has(entry.id)) {
    state.localReferences.set(entry.id, []);
  }
  const list = state.localReferences.get(entry.id);

  for (const file of fileList) {
    if (!file.type.startsWith('image/')) continue;
    localRefCounter += 1;
    list.push({
      id: `local:${localRefCounter}`,
      src: URL.createObjectURL(file),
      filename: file.name,
      label: formatLabel(file.name),
      source: 'local',
    });
  }

  // Expand dock if it was collapsed so the user sees the newly added previews
  if (refDockEl.dataset.collapsed === 'true') {
    setReferencesCollapsed(false);
  }
  renderReferences();
}

function removeLocalReference(designId, refId) {
  const list = state.localReferences.get(designId);
  if (!list) return;
  const idx = list.findIndex((r) => r.id === refId);
  if (idx === -1) return;
  const [removed] = list.splice(idx, 1);
  URL.revokeObjectURL(removed.src);
  if (!lightboxEl.hidden) {
    closeLightbox();
  }
  renderReferences();
}

function setReferencesCollapsed(collapsed) {
  refDockEl.dataset.collapsed = collapsed ? 'true' : 'false';
  refToggleBtnEl.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  refToggleBtnEl.textContent = collapsed ? 'Mostrar' : 'Ocultar';
}

function setPanelCollapsed(collapsed) {
  workbenchEl.dataset.collapsed = collapsed ? 'true' : 'false';
  shellEl.dataset.panelCollapsed = collapsed ? 'true' : 'false';
  panelToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  panelToggleBtn.textContent = collapsed ? 'Mostrar panel' : 'Ocultar panel';
}

function updateLightboxView() {
  const refs = getAllReferences(state.designId);
  if (refs.length === 0) {
    closeLightbox();
    return;
  }
  const safeIndex = ((state.lightboxIndex % refs.length) + refs.length) % refs.length;
  state.lightboxIndex = safeIndex;
  const ref = refs[safeIndex];
  lightboxImgEl.src = ref.src;
  lightboxImgEl.alt = ref.label;
  lightboxLabelEl.textContent = ref.label;
  lightboxCounterEl.textContent = `${safeIndex + 1} / ${refs.length}`;
  const showArrows = refs.length > 1;
  lightboxPrevBtn.hidden = !showArrows;
  lightboxNextBtn.hidden = !showArrows;
}

function openLightbox(index) {
  state.lightboxIndex = index;
  lightboxEl.hidden = false;
  updateLightboxView();
  lightboxCloseBtn.focus();
}

function closeLightbox() {
  lightboxEl.hidden = true;
  lightboxImgEl.src = '';
  state.lightboxIndex = -1;
}

function stepDesign(delta) {
  const unlocked = DESIGN_REGISTRY.filter((d) => !d.locked);
  if (unlocked.length <= 1) return;
  const currentIdx = unlocked.findIndex((d) => d.id === state.designId);
  const nextIdx = (currentIdx + delta + unlocked.length) % unlocked.length;
  mountDesign(unlocked[nextIdx].id);
}

function mountDesign(designId) {
  const requested = DESIGN_REGISTRY.find((d) => d.id === designId);
  const fallback = DESIGN_REGISTRY.find((d) => !d.locked) || DESIGN_REGISTRY[0];
  if (requested?.locked) return;
  const entry = requested || fallback;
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

  activeCaptionEl.textContent = `Taza ${entry.name}`;
  uploadBoxEl.hidden = !entry.supportsUpload;
  reliefSliderEl.disabled = !entry.supportsRelief;

  for (const card of designListEl.querySelectorAll('.mug-card')) {
    const isActive = card.dataset.designId === entry.id;
    card.classList.toggle('is-active', isActive);
    card.setAttribute('aria-selected', isActive ? 'true' : 'false');
    if (isActive) {
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }

  renderCameraPresets(entry);
  renderLayersPanel(activeDesign.layers);
  renderReferences();
}

// Build left vertical carousel cards
for (const entry of DESIGN_REGISTRY) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'mug-card';
  card.dataset.designId = entry.id;
  card.setAttribute('role', 'option');
  card.setAttribute('aria-selected', 'false');
  card.setAttribute('aria-label', `Taza ${entry.name}`);
  card.style.setProperty('--card-accent', entry.accent || '#b91c2e');

  const icon = createMugIconSvg();
  const number = document.createElement('span');
  number.className = 'mug-card-number';
  number.textContent = entry.name;

  card.append(icon, number);
  if (entry.locked) {
    card.classList.add('is-locked');
    card.disabled = true;
    card.setAttribute('aria-disabled', 'true');
    card.title = 'Próximamente';
    card.appendChild(createLockIconSvg());
  } else {
    card.addEventListener('click', () => mountDesign(entry.id));
  }
  designListEl.appendChild(card);
}

const unlockedCount = DESIGN_REGISTRY.filter((d) => !d.locked).length;
if (unlockedCount <= 1) {
  carouselPrevBtn.disabled = true;
  carouselPrevBtn.setAttribute('aria-disabled', 'true');
  carouselNextBtn.disabled = true;
  carouselNextBtn.setAttribute('aria-disabled', 'true');
}

carouselPrevBtn.addEventListener('click', () => stepDesign(-1));
carouselNextBtn.addEventListener('click', () => stepDesign(1));

mugCarouselEl.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
    event.preventDefault();
    stepDesign(-1);
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
    event.preventDefault();
    stepDesign(1);
  }
});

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
    if (getActiveEntry().supportsUpload) {
      activeDesign?.setTexture?.(tex);
    }
  });
});

// References dock events
refFileInputEl.addEventListener('change', () => {
  addLocalReferences(refFileInputEl.files);
  refFileInputEl.value = '';
});

refToggleBtnEl.addEventListener('click', () => {
  const collapsed = refDockEl.dataset.collapsed === 'true';
  setReferencesCollapsed(!collapsed);
});

refDockEl.addEventListener('dragover', (event) => {
  event.preventDefault();
  refDockEl.classList.add('is-dragover');
});

refDockEl.addEventListener('dragleave', (event) => {
  if (!refDockEl.contains(event.relatedTarget)) {
    refDockEl.classList.remove('is-dragover');
  }
});

refDockEl.addEventListener('drop', (event) => {
  event.preventDefault();
  refDockEl.classList.remove('is-dragover');
  addLocalReferences(event.dataTransfer?.files);
});

// Lightbox events
lightboxCloseBtn.addEventListener('click', closeLightbox);
lightboxPrevBtn.addEventListener('click', () => {
  state.lightboxIndex -= 1;
  updateLightboxView();
});
lightboxNextBtn.addEventListener('click', () => {
  state.lightboxIndex += 1;
  updateLightboxView();
});
lightboxEl.addEventListener('click', (event) => {
  if (event.target === lightboxEl) closeLightbox();
});

window.addEventListener('keydown', (event) => {
  if (lightboxEl.hidden) return;
  if (event.key === 'Escape') {
    closeLightbox();
  } else if (event.key === 'ArrowLeft') {
    state.lightboxIndex -= 1;
    updateLightboxView();
  } else if (event.key === 'ArrowRight') {
    state.lightboxIndex += 1;
    updateLightboxView();
  }
});

panelToggleBtn.addEventListener('click', () => {
  const collapsed = workbenchEl.dataset.collapsed === 'true';
  setPanelCollapsed(!collapsed);
});

captureBtnEl.addEventListener('click', () => {
  const dataUrl = studio.capturePNG();
  const link = document.createElement('a');
  link.download = `muggy-${state.designId}.png`;
  link.href = dataUrl;
  link.click();
  captureStatusEl.textContent = `Captura descargada (${link.download}).`;
});

// Start collapsed on narrow mobile screens so the 3D mug and References dock remain visible
if (window.matchMedia('(max-width: 720px)').matches) {
  setPanelCollapsed(true);
}

// Mount mug 1 on launch
mountDesign(DESIGN_REGISTRY[0].id);
