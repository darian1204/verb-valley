<div align="center">

# Verb Valley

**Un platformer pixel-art donde aprendes inglés respondiendo preguntas al golpear bloques `?`.**

![HTML5](https://img.shields.io/badge/HTML5-Canvas-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-pixel%20UI-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)
![Dependencias](https://img.shields.io/badge/dependencias-0-38b764)
![Build](https://img.shields.io/badge/build-ninguno-3b5dc9)

</div>

## Qué es

Juego web para practicar inglés nivel básico-intermedio (A1-B1). Controlas a **Tobi**, un robot, a través de 5 mundos. Golpea los bloques `?`, contesta antes de que se acabe el tiempo y vence a un jefe por mundo. **Professor Owl** explica cada error.

No tiene build, ni dependencias, ni recursos externos. Todo el arte y el sonido se generan por código.

## Funcionalidades

- **5 mundos, 15 niveles:** 2 niveles y 1 jefe por mundo.
- **60 preguntas de opción múltiple** con explicación corta en inglés simple.
- **Temas por mundo:** verbo *to be*, presente simple, artículos y plurales, *there is/are* y preposiciones, pasado simple y preguntas.
- **60 segundos por pregunta**, 3 vidas, estrellas por nivel según tus aciertos.
- **Jefes:** cada respuesta correcta le quita 1 HP; las que fallas vuelven a la cola.
- **Pixel art procedural** y música y efectos chiptune con Web Audio.
- **Móvil y escritorio:** controles táctiles en horizontal, teclado en escritorio.
- **Progreso guardado** en `localStorage`.
- **Validador de niveles** que comprueba estructura, saltos y alcance.

## Arquitectura

```mermaid
flowchart TD
    HTML["index.html<br/>canvas 320x192 + #ui"] --> CORE["core.js<br/>VV, constantes, WORLDS, Input"]
    CORE --> SPR["sprites.js<br/>pixel art procedural"]
    CORE --> AUD["audio.js<br/>Web Audio chiptune"]
    CORE --> QST["questions.js<br/>60 preguntas"]
    CORE --> LVL["levels.js<br/>15 mapas de tiles"]
    CORE --> SAV["save.js<br/>localStorage"]
    SAV --> UI["ui.js + style.css<br/>menús, HUD, quiz, touch"]
    UI --> ENG["engine.js<br/>loop 60 Hz, física, entidades"]
    MAIN["main.js<br/>arranque"] --> ENG
    MAIN --> UI

    ENG -- "askQuestion(q)" --> UI
    UI -- "Promise: correcta / tiempo" --> ENG
    ENG -- "updateHUD · onLevelComplete" --> UI
    ENG --> SPR
    ENG --> AUD
    ENG --> LVL
    UI --> QST
    VAL["tools/validate-levels.js"] -. "vm: core + levels" .-> LVL
```

Todo vive en un solo namespace global, `window.VV`. Cada archivo es un IIFE con `'use strict'`, se carga con `<script>` en orden y también funciona desde `file://`.

| Módulo | Rol |
|---|---|
| `js/core.js` | Namespace `VV`, constantes (canvas 320x192, tiles de 16 px, física, puntos), `WORLDS` e `Input`. |
| `js/sprites.js` | Todo el pixel art dibujado por código: Tobi, slimes, tiles, jefes, escenarios. |
| `js/audio.js` | Efectos y música con osciladores y ruido (Web Audio). Sin archivos de audio. |
| `js/questions.js` | Banco de 60 preguntas: 5 mundos x (2 niveles x 4 + jefe x 4). |
| `js/levels.js` | 15 mapas de tiles, 12 filas cada uno, en texto. |
| `js/save.js` | Progreso, estrellas y mejor puntaje en `localStorage`. |
| `js/ui.js` + `css/style.css` | Pantallas, HUD, modal de preguntas, controles táctiles y layout responsivo. |
| `js/engine.js` | Game loop de paso fijo (60 Hz), colisiones AABB, enemigos, jefes y cámara. |
| `tools/validate-levels.js` | Valida los niveles con una simulación de alcance. Sin dependencias. |
| `docs/CONTRACT.md` | Contrato entre módulos: APIs, reglas de nivel y de preguntas. |

### Flujo principal

1. `main.js` inicia la UI y el motor; el jugador elige un nivel en el mapa.
2. `engine.js` carga el mapa de `levels.js` y corre el loop a 60 Hz.
3. Tobi golpea un bloque `?` desde abajo: el mundo se congela.
4. El motor llama a `VV.UI.askQuestion()`, que muestra el modal con cuenta regresiva.
5. La promesa devuelve si acertó, si se acabó el tiempo y cuántos segundos quedaban.
6. Acierto suma puntos y bonus de tiempo; fallo o tiempo agotado cuesta 1 corazón.
7. Al tocar la bandera, `save.js` guarda estrellas y puntaje, y se desbloquea el siguiente nivel.

## Controles

| Acción | Teclado | Móvil |
|---|---|---|
| Moverse | Flechas o `A` / `D` | Botones en pantalla |
| Saltar | `Espacio` | Botón en pantalla |
| Responder | `1`-`4` o `A`-`D` | Tocar opción |
| Pausa / silencio | `Esc` o `P` / `M` | Botón de pausa |

## Stack

| Pieza | Tecnología |
|---|---|
| Render | HTML5 Canvas 2D, 320x192 escalado con `image-rendering: pixelated` |
| Lógica | JavaScript vanilla (ES5, un namespace global) |
| Interfaz | DOM + CSS, sin fuentes ni imágenes externas |
| Audio | Web Audio API |
| Guardado | `localStorage` |
| Validación | Node.js (solo para `tools/validate-levels.js`) |

## Cómo correrlo

```sh
# opción 1: abrir index.html en el navegador
# opción 2: servir la carpeta
npx serve .

# validar los 15 niveles (estructura, reglas de salto, alcance)
node tools/validate-levels.js
```

Modo debug con `?debug=1` en la URL: desbloquea todos los niveles, `K` completa el nivel actual y `H` muestra hitboxes.

## Estructura

```
.
├── index.html
├── css/style.css
├── js/
│   ├── core.js  sprites.js  audio.js  questions.js
│   ├── levels.js  save.js  ui.js  engine.js  main.js
├── tools/validate-levels.js
└── docs/CONTRACT.md
```

## Estado

Jugable de principio a fin. Pendiente: obligar a contestar todas las preguntas de un nivel antes de pasar al siguiente.

## Autor

**Darian Maynez** · [github.com/darian1204](https://github.com/darian1204)
