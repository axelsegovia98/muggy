import { createChosoDesign } from './chosoDesign.js';
import { createRippleDesign } from './rippleDesign.js';
import { createBlankDesign } from './blankDesign.js';
import { createCustomUploadDesign } from './customUploadDesign.js';

const DEFAULT_PRESETS = [
  { id: 'full', label: 'Completa', theta: 58, y: 3.4, dist: 27.0, targetY: -2.15 },
  { id: 'front', label: 'Frente', theta: 180, y: 1.4, dist: 20.5, targetY: -1.1 },
  { id: 'handle', label: 'Asa', theta: 0, y: 1.6, dist: 21.0, targetY: -1.1 },
  { id: 'back', label: 'Dorso', theta: 270, y: 1.4, dist: 20.5, targetY: -1.1 },
];

export const DESIGN_REGISTRY = [
  {
    id: '1',
    name: '1',
    locked: false,
    accent: '#b91c2e',
    supportsRelief: true,
    supportsLayers: true,
    supportsUpload: false,
    presets: [
      { id: 'full', label: 'Completa', theta: 58, y: 3.4, dist: 27.0, targetY: -2.15 },
      { id: 'hands', label: 'Manos', theta: 46, y: 2.8, dist: 16.2, targetY: -0.55 },
      { id: 'guitar', label: 'Guitarra', theta: 152, y: 1.4, dist: 20.4, targetY: -0.82 },
      { id: 'card', label: 'Carta', theta: 256, y: 0.7, dist: 18.0, targetY: -1.15 },
      { id: 'tip', label: 'Punta', theta: 318, y: 0.9, dist: 16.2, targetY: -1.1 },
    ],
    create: createChosoDesign,
  },
  {
    id: '2',
    name: '2',
    locked: true,
    accent: '#7ea2b8',
    supportsRelief: true,
    supportsLayers: false,
    supportsUpload: false,
    presets: DEFAULT_PRESETS,
    create: createRippleDesign,
  },
  {
    id: '3',
    name: '3',
    locked: true,
    accent: '#d8c7ae',
    supportsRelief: false,
    supportsLayers: false,
    supportsUpload: false,
    presets: DEFAULT_PRESETS,
    create: createBlankDesign,
  },
  {
    id: '4',
    name: '4',
    locked: true,
    accent: '#dfc49a',
    supportsRelief: false,
    supportsLayers: false,
    supportsUpload: true,
    presets: DEFAULT_PRESETS,
    create: createCustomUploadDesign,
  },
];
