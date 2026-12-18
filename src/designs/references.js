const rawModules = import.meta.glob(
  '/references/*/*.{jpg,jpeg,jfif,png,webp,gif,avif,svg,bmp,JPG,JPEG,JFIF,PNG,WEBP,GIF,AVIF,SVG,BMP}',
  { eager: true, import: 'default' }
);

const PATH_RE = /^\/references\/([^/]+)\/(.+)$/;

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

function formatLabel(filename) {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const cleaned = withoutExt
    .replace(/^\d+[-_\s]+/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  if (!cleaned) return filename;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

const groupedReferences = new Map();

for (const [modulePath, url] of Object.entries(rawModules)) {
  const match = PATH_RE.exec(modulePath);
  if (!match) continue;
  const [, designId, filename] = match;
  if (!groupedReferences.has(designId)) {
    groupedReferences.set(designId, []);
  }
  groupedReferences.get(designId).push({
    id: `git:${designId}/${filename}`,
    src: url,
    filename,
    label: formatLabel(filename),
    source: 'git',
  });
}

for (const list of groupedReferences.values()) {
  list.sort((a, b) => collator.compare(a.filename, b.filename));
}

/**
 * Returns images committed under references/<designId>/, sorted naturally by filename.
 */
export function getGitReferences(designId) {
  return groupedReferences.get(String(designId)) || [];
}
