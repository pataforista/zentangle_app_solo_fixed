# Cómo funciona el motor de figuras

Mapa corto para revisar y decidir mejoras. El motor vive casi entero en
`js/generators/figure.js` (~2600 líneas, 210 figuras con figurePlay.js y figureNature.js, por planos geométricos); el resto lo orquesta.

## Recorrido de una página

```
app.js ──► zentangle.generator.js ──► figure.js (generateZenFigure) ──► SVG
 (libro)     elige figura, paleta,       dibuja la página                │
             espejo; relleno de huecos                                    ▼
                                                     pageQuality.js: control de calidad
```

1. **Elección** (`zentangle.generator.js`): el estilo trae un repertorio
   (`figures`: adultas, dinos, biología, críptidos, infantil, gatos, océano, aves,
   Navidad, tarot; `origamiMix` y `origamiEvery` pueden mezclar páginas origami, hoy sin uso).
   El tarot (78 cartas, dos estilos) va en orden, sin espejo, y sin texto (`card` solo guarda su número y nombre); las oscuras (`gothic`) llevan telarañas, ojivas y ojos de fondo. Bellas artes y maravillas (`figureSeries.js`) siguen la misma regla. A las cuatro series las rodean objetos de su tema (`figureCharms.js`): pocos y lisos en los niveles fáciles, más y con facetas en los difíciles. En un libro,
   `figureForPage` recorre todo el repertorio antes de repetir; la repetida
   va en espejo, con otra **paleta de 8 tangles** (`figurePalette`, rebarajada
   cada 3 páginas), **otro encuadre y otro fondo** (`figureCycle`). Entre
   vueltas, una figura espera al menos media vuelta antes de volver. El orden
   lleva la sal del tipo de libro: con la misma semilla, «Adultos» y «Mezcla»
   no repiten figuras en el mismo orden.
2. **Encaje** (`generateZenFigure`): la silueta se escala al marco y se
   coloca según el **encuadre** sorteado: centrada (40 %), más pequeña en un
   lado (35 %) o en primer plano recortada (25 %).
3. **Fondo**: rayos, strings o facetas, con tangles amplios (`BG_POOL`).
4. **Auras**: 1–2 ecos del contorno (2–4 en «fondo ligero»).
5. **Figuritas escondidas** en el fondo: 2–3 siluetas del mismo tema.
6. **Figura**: `back` (piezas detrás) → `parts` (se subdividen) → `front`
   (piezas delante, con halo blanco) → copia escondida dentro → `deco`
   (ojos, picos, líneas).
7. **Subdivisión de cada parte** (`makeSections`): dos familias de cuerdas
   curvas (A y B) cortan la parte en secciones; cada sección lleva un
   tangle, a veces una banda de eco o un orbe; pocas quedan lisas.
   Facetado/vitral usan `facetSections` (cortes rectos).
8. **Calidad** (`pageQuality.js`): cuenta zonas donde no cabe la punta del
   rotulador y el mayor hueco vacío.

## Cómo se define una figura

Coordenadas en unidades de figura (x, y de −1 a 1, y hacia abajo):

```js
trex: {
  parts:  [{ cmds: TREX2, strings: { angle: 0.35, a: [2, 3], b: [2, 3] } }], // se subdivide
  back:   [{ cmds: FAR_LEG2, tangle: "round" }],    // detrás, con un tangle amplio
  front:  [{ cmds: NEAR_LEG2, tangle: "round" }, { cmds: ARM2, tangle: null }], // delante
  deco:   () => [{ cmds: ell(0.74, -0.46, 0.028), fill: W }],             // ojo
  silhouette: [TREX2, FAR_LEG2],  // contorno exterior (auras, encaje)
  branch: 0.9,                    // suelo a esta altura
  science: "dino", hide: true,    // tema; puede esconderse como figurita
}
```

Formas: `smoothPoly(puntos)` (contorno suave), `taper(puntos, w0, w1)`
(ramas, patas, tentáculos), `ell(cx, cy, rx, ry)`, `xform(...)` (mover,
girar, escalar), comandos `M/L/Q/C/Z`.

## Perillas principales

| Qué | Dónde | Valor actual |
|---|---|---|
| Cuántos cortes por parte | `strings.a` / `strings.b` de cada figura | 1–5 |
| Tamaño mínimo de sección con tangle | `partSvg`: `gap * gap * 14` | ~50 mm² |
| Secciones lisas | `partSvg`: 1 por parte, < 12 % | 25 % de prob. |
| Encuadres | `layouts` en `generateZenFigure` | 40/35/25 %; en un libro, cada aparición de la figura usa otro |
| Figura delgada | `SMALL_FIGURE_COVER`: en «offset» se encoge al 86–94 % y no al 66–80 % | silueta < 15 % del marco |
| Auras | `figureAuras` del estilo | 1–2 |
| Figuritas escondidas | `nHidden` | 2–3 |
| Márgenes antiastillas | `gap * 1.5` en cuerdas, aristas, marco, piezas con tangle y orbes | — |
| Secciones muy alargadas | `partSvg`: proporción > 4.5 y ancho < 5 huecos quedan lisas | — |
| Límite de calidad | `QUALITY_LIMITS` en `pageQuality.js` | 13 zonas/dm², 25 % tinta |

## Ideas de mejora (para decidir juntos)

1. **Siluetas dibujadas a mano**: importar SVG de un ilustrador para las
   figuras clave (el motor ya acepta cualquier contorno cerrado). Es el
   salto de calidad más grande: las formas por puntos tienen techo.
2. **Cuerdas que siguen la anatomía**: hoy cortan en ángulo fijo; podrían
   seguir el eje del cuerpo (cuello, cola, patas) como en los libros hechos
   a mano.
3. **Tangle según la zona**: escamas en el lomo, rayas en la cola, puntos en
   el vientre, en vez de sorteo libre.
4. **Escenas**: 2–3 figuras del mismo tema en una página (manada, arrecife).
5. **Fondos temáticos**: helechos y volcanes en prehistoria, estrellas en
   críptidos, moléculas en biología.
6. **Grosor de línea variable**: contorno grueso, detalles finos (más
   «hecho a mano»).
7. **Página de soluciones** para las figuritas escondidas.

## Dos maneras de dibujar una figura

- **Por puntos** (`smoothPoly`, `taper`, `ell`): la mayoría. Rápido, pero
  una silueta de 20–30 puntos tiende a verse «de juguete».
- **Por esqueleto** (`bone`, `unionOutline`): huesos con grosor cuyo contorno
  exterior se calcula como unión (dinosaurios bípedos). Da patas y colas
  creíbles, pero hoy esos dinosaurios solo salen en origami.
- **Origami** (`figureAngular`, `angularize`): cualquier silueta se simplifica
  a pocos vértices (Douglas-Peucker) y se divide en facetas rectas. Salvó a
  los dinosaurios y críptidos que no se leían con contorno suave.

## Páginas con varias figuras

`figureGroup.js` decide qué figuras van, en qué orden, dónde y de qué tamaño;
`generateZenScene` las dibuja sobre un solo fondo.

- **Siete composiciones:** protagonista (4 figuras), dúo, trío, escalera (4),
  constelación (5), superpuesta (3) y reunión (3). El libro
  las recorre todas antes de repetir, con espejo horizontal y vertical al azar.
- **Sin repetidas:** ninguna página lleva dos veces la misma figura; con pocas
  figuras marcadas solo se usan las composiciones que alcancen a llenarse.
- **La primera manda:** es la figura que le toca a la página. Las demás llevan
  contorno más fino y patrones más sencillos según su tamaño.
- **Acomodo:** la zona es la intención. Si la silueta real pisa a otra, se corre
  lo menos posible y, si no cabe, se achica (nunca por debajo de 42 mm salvo que
  su zona ya fuera menor). Solo «superpuesta» admite tapar un poco.
- **Compañía:** geométricas con geométricas y tiernas con tiernas; en infantil
  acompañan siempre los juguetes de formas básicas.
- **`figureGroups`:** `"some"` (una de cada tres páginas; valor de los libros
  temáticos), `"all"` u `"off"`. Tarot, artes y maravillas van una por hoja.

## Auditoría de libros

`npm run audit:books [-- adult,dino]` genera cada tipo de libro como la app
(semillas, dificultad, dobles páginas, arreglo automático) y mide calidad
(páginas marcadas, zonas difíciles, tinta, hueco vacío) y variedad (figuras
distintas, repeticiones, encuadres, fondos, paletas y parecido visual entre
páginas). `npm run sheet -- kids 28` dibuja una hoja de contactos del libro
en `_samples/book_kids.png` para revisarlo de un vistazo.

## Textos infantiles

Con el estilo `zen_figure_kids`, `js/ui/review.js` pasa `texts.kids = true` y las
páginas de texto usan `js/core/kidsTexts.js`: frases cortas, nombres sencillos de
los patrones y pies como «Nivel 2 · ¡Busca 3 dibujos escondidos!». Un campo que la
persona haya cambiado se respeta. La página de derechos no cambia.
