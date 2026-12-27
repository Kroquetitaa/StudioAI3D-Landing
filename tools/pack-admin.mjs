import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(import.meta.url);
const root = dirname(dirname(file));
const read = name => readFileSync(resolve(root, name), 'utf8');

// Los recursos del panel solo existen dentro del Worker, nunca como archivos de Pages.
export function packedWorker() {
  const sources = {};
  for (const page of ['login', 'panel']) {
    for (const type of ['html', 'css', 'js']) {
      const key = page + '.' + type;
      sources[key] = read('admin/' + key);
      if (!sources[key].trim()) throw Error(key);
    }
  }
  return [read('_worker.js'), 'const adminFiles = ' + JSON.stringify(sources) + ';',
    read('admin/router.js'), read('admin/mail.js')].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === file) {
  const dir = resolve(process.argv[2] || root);
  if (dir === root || existsSync(resolve(dir, 'admin'))) {
    throw Error('Se necesita una carpeta de publicación separada, sin el código fuente del panel.');
  }
  writeFileSync(resolve(dir, '_worker.js'), packedWorker());
}
