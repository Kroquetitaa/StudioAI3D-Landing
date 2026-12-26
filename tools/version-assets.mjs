// Ejecutar antes de publicar para que los navegadores con una copia anterior
// en caché solo tengan que descargar los estilos y scripts que hayan cambiado.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = resolve(process.argv[2] || '.');
const pages = ['index.html', 'ia-para-blender/index.html', 'ia-para-unreal-engine/index.html', 'ia-para-trailers/index.html'];
const resource = /\b(src|href)="((?:\.\.\/)?assets\/[\w./-]+\.(?:js|css))(?:\?v=[a-f0-9]+)?"/g;
for (const page of pages) {
  const file = resolve(root, page);
  const html = readFileSync(file, 'utf8');
  const next = html.replace(resource, (_, attribute, url) => {
    const bytes = readFileSync(resolve(dirname(file), url));
    const version = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    return attribute + '="' + url + '?v=' + version + '"';
  });
  if (next !== html) writeFileSync(file, next);
}
