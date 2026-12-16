import { access, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const html = await readFile(resolve(root, 'index.html'), 'utf8');
const jsName = 'index-yFZa-oMh.js';
const cssName = 'index-Bl49i4ze.css';

if (!html.includes(`src="./${jsName}"`) || !html.includes(`href="./${cssName}"`)) {
  throw new Error('index.html debe apuntar a los bundles locales del juego.');
}

const jsPath = resolve(root, jsName);
const cssPath = resolve(root, cssName);

for (const assetPath of [jsPath, cssPath]) {
  await access(assetPath);
  const details = await stat(assetPath);
  if (!details.isFile() || details.size === 0) {
    throw new Error(`El recurso no existe o está vacío: ${assetPath}`);
  }
}

const [js, css] = await Promise.all([
  readFile(jsPath, 'utf8'),
  readFile(cssPath, 'utf8'),
]);

if (!js.includes('¡GOOOOL!') || !js.includes('match_end')) {
  throw new Error('El bundle JS no contiene las marcas esperadas de la lógica del partido.');
}
if (!css.includes('.scorebug') || !css.includes('.overlay-backdrop')) {
  throw new Error('La hoja CSS no contiene los estilos esenciales de la interfaz.');
}

console.log('Verificación correcta: HTML, bundle del juego y estilos están presentes.');
