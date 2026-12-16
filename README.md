# Rocket — Turbo Arena 3D

Juego arcade de fútbol vehicular en 3D, inspirado en Rocket League. La interfaz está en español y se ejecuta en el navegador con Vite y Three.js.

## Funciones incluidas en la versión compilada

- Partidas 1v1, 2v2 y 3v3 contra bots.
- Partida local para dos jugadores con pantalla dividida.
- Modo libre, selección de dificultad y duración de partido.
- Aceleración, salto, doble salto, dodge, powerslide, air roll y turbo.
- Cámara del balón, marcador, cronómetro, cuenta atrás y prórroga.
- Efectos de sonido, pausa, revancha y resumen estadístico del partido.

## Ejecutar

Se necesita Node.js compatible con Vite 8 (Node.js 20.19+ o 22.12+).

```bash
npm ci
npm run dev
```

Para generar y comprobar la versión de producción:

```bash
npm run build
npm run preview
```

## Estado del código fuente

El repositorio conserva el bundle funcional de producción (`index-yFZa-oMh.js` y `index-Bl49i4ze.css`). La ruta de entrada antigua `main.ts` referencia módulos de `game/` y `ui/` que no están presentes en el historial disponible del repositorio. Por ello, la aplicación se sirve desde el bundle compilado; el comando de producción no intenta compilar ese punto de entrada incompleto.

El bundle incluye la implementación ejecutable del juego, pero no reemplaza a los módulos TypeScript originales para futuras modificaciones profundas. Para recuperar un flujo de desarrollo TypeScript completamente editable habrá que restaurar esos módulos fuente.
