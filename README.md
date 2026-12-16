# Rocket — Turbo Arena 3D

Juego arcade de fútbol vehicular en 3D, inspirado en Rocket League. La interfaz está en español y está construido con TypeScript, Three.js y Vite.

## Sistemas de juego

- Modos 1v1, 2v2 y 3v3 contra bots, partida local para dos jugadores y modo libre.
- Tres niveles de dificultad de IA y partidas de tres o cinco minutos.
- Movimiento terrestre y aéreo, turbo, salto, doble salto, dodge y derrape.
- Física arcade para el balón, impactos contra coches, paredes y porterías.
- Recogida y reaparición de pads de turbo.
- Marcador, cuenta atrás, prórroga, pausa, revancha y tabla de resultados.
- Arena 3D, cámaras de seguimiento y pantalla dividida local.
- Audio procedural generado con Web Audio API.

## Arquitectura

`src/main.ts` coordina el bucle principal. La lógica está separada en:

- `src/game/types.ts`: contratos de estado, controles y eventos.
- `src/game/constants.ts`: dimensiones de arena y parámetros físicos.
- `src/game/input.ts`: teclado, ratón y gamepad.
- `src/game/ai.ts`: comportamiento de los bots.
- `src/game/physics.ts`: movimiento de coches, balón, colisiones y goles.
- `src/game/simulation.ts`: estados de partido, equipos, reinicios y eventos.
- `src/game/renderer.ts`: arena y escena 3D de Three.js.
- `src/game/sound.ts`: audio procedural.
- `src/ui/hud.ts`: menú, marcador, controles, pausa y resultados.

La estructura TypeScript se ha reconstruido como una implementación editable tomando el bundle histórico como referencia de comportamiento y parámetros. No es una recuperación literal de los archivos originales que faltan en el historial.

## Requisitos y ejecución

Se necesita Node.js 20.19+ o 22.12+.

```bash
npm ci
npm run dev
```

Para comprobar tipos y generar la versión de producción:

```bash
npm run typecheck
npm run build
npm run preview
```

El build ejecuta TypeScript en modo estricto, genera los recursos con Vite y comprueba que el HTML y los bundles principales estén presentes.
