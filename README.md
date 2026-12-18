# Muggy

Visor web 3D interactivo de tazas cerámicas para mostrar ideas, relieves y referencias visuales a un artista ceramista.

## Diseños numerados

- **1:** diseño con piezas en relieve esculpidas y capas activables.
- **2:** diseño orgánico en relieve regulable.
- **3:** taza lisa para probar esmaltes y acabados.
- **4:** carga de imagen envolvente propia (PNG, JPG o WebP).

## Imágenes de referencia desde Git

Podés subir imágenes directamente al repositorio dentro de la carpeta del número de taza:

- `references/1/`
- `references/2/`
- `references/3/`
- `references/4/`

Cualquier imagen `.jpg`, `.jpeg`, `.jfif`, `.png`, `.webp`, `.gif`, `.avif`, `.svg` o `.bmp` se detecta automáticamente durante el build (`import.meta.glob`) y aparece en la barra inferior **Referencias** de esa taza sin tocar código.

También podés sumar o arrastrar imágenes desde el botón **+ Imagen** para previsualizarlas en el momento.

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
