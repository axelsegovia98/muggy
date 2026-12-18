import { createChosoDesign } from './chosoDesign.js';
import { createRippleDesign } from './rippleDesign.js';
import { createBlankDesign } from './blankDesign.js';
import { createCustomUploadDesign } from './customUploadDesign.js';

export const DESIGN_REGISTRY = [
  {
    id: 'choso',
    name: 'Choso — Sangre Perforante',
    subtitle: 'Manos, chorro envolvente, guitarra rota y carta Yu-Gi-Oh! en relieve',
    supportsRelief: true,
    supportsLayers: true,
    supportsUpload: false,
    create: createChosoDesign,
  },
  {
    id: 'ripple',
    name: 'Ondas de Taller',
    subtitle: 'Bandas orgánicas y gotas cerámicas en relieve',
    supportsRelief: true,
    supportsLayers: false,
    supportsUpload: false,
    create: createRippleDesign,
  },
  {
    id: 'blank',
    name: 'Cerámica Base',
    subtitle: 'Taza lisa para probar colores y esmaltes',
    supportsRelief: false,
    supportsLayers: false,
    supportsUpload: false,
    create: createBlankDesign,
  },
  {
    id: 'custom',
    name: 'Estampado propio',
    subtitle: 'Subí tu imagen PNG o JPG envolvente',
    supportsRelief: false,
    supportsLayers: false,
    supportsUpload: true,
    create: createCustomUploadDesign,
  },
];
