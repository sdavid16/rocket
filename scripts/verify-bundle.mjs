import { access, readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

const dist = join(process.cwd(), "dist");
const html = await readFile(join(dist, "index.html"), "utf8");
if (!html.includes("assets/") || html.includes("/src/main.ts")) {
  throw new Error("El HTML de producción no apunta a los recursos compilados.");
}

const assetsDir = join(dist, "assets");
const assets = await readdir(assetsDir);
const js = assets.find((name) => /^index-.*\\.js$/.test(name));
const css = assets.find((name) => /^index-.*\\.css$/.test(name));
if (!js || !css) throw new Error("No se generaron los bundles JavaScript y CSS.");

for (const file of [js, css]) {
  await access(join(assetsDir, file));
  const info = await stat(join(assetsDir, file));
  if (!info.isFile() || info.size < 500) throw new Error("Bundle inválido: " + file);
}

const jsText = await readFile(join(assetsDir, js), "utf8");
for (const marker of ["¡GOOOOL!", "CONTINUAR PARTIDO", "TIEMPO EXTRA"]) {
  if (!jsText.includes(marker)) throw new Error("Falta una parte clave de la interfaz: " + marker);
}
console.log("Build verificado: HTML, JavaScript, CSS y elementos principales del juego.");
