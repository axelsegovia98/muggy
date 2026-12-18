# Muggy

Visor web 3D interactivo de tazas cerámicas con piezas en relieve esculpidas y selector de diseños modulares.

## Diseños incluidos

- **Choso — Sangre Perforante:** manos y mangas junto al asa, orbe y chorro de sangre envolvente, guitarra acústica rota con astillas y cuerdas cortadas, y carta dada vuelta de Yu-Gi-Oh! partida al medio, todo en relieve cerámico regulable.
- **Ondas de Taller:** bandas orgánicas y gotas cerámicas en relieve.
- **Cerámica Base:** taza lisa para probar esmaltes y acabados.
- **Estampado propio:** carga de imágenes PNG, JPG o WebP envolventes.

## Desarrollo local

```bash
npm install
npm run dev
```

## Build de producción

```bash
npm run build
```

La configuración de Vite usa `base: './'` y el workflow `.github/workflows/deploy.yml` publica `./dist` en GitHub Pages automáticamente al hacer push a `main`.
