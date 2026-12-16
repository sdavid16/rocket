import { access, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const htmlPath = resolve(root, 'index.html');
const html = await readFile(htmlPath, 'utf8');

const jsMatch = html.match(/<script\\b[^>]*src=["']\\.\\/(index-[^"']+\\.js)["']/i);
const cssMatch = html.match(/<link\\b[^>]*href=["']\\.\\/(index-[^"']+\\.css)["']/i);

if (!jsMatch || !cssMatch) {
  throw new Error('index.html debe referenciar el bundle JS y la hoja CSS locales.');
}

const jsPath = resolve(root, jsMatch[1]);
const cssPath = resolve(root, cssMatch[1]);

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
