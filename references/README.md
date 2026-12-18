# Referencias por taza

Subí tus imágenes de referencia dentro de la carpeta del número de taza que corresponda:

- `references/1/` — imágenes de referencia para la taza **1**
- `references/2/` — imágenes de referencia para la taza **2**
- `references/3/` — imágenes de referencia para la taza **3**
- `references/4/` — imágenes de referencia para la taza **4**

## Formatos soportados

`.jpg`, `.jpeg`, `.jfif`, `.png`, `.webp`, `.gif`, `.avif`, `.svg`, `.bmp` (mayúsculas o minúsculas).

## Cómo funciona

Cada vez que subís una imagen a Git y se ejecuta el build/deploy en GitHub Pages, **Muggy** la detecta automáticamente y la muestra en la barra inferior **Referencias** de esa taza, sin tener que editar código.

El nombre del archivo se usa como etiqueta debajo de la miniatura (por ejemplo, `pose-manos.jpg` se muestra como `pose manos`). Se ordenan de forma natural (1, 2, 10).
