# Generador de libros de patrones para colorear

App web (sin servidor ni compilación) que genera diseños para colorear con
patrones de líneas —figuras grandes llenas de tangles, estrellas,
muestrarios— y arma el libro completo en PDF listo para Amazon KDP.

## Cómo usarla

**Windows:** doble clic en **`Abrir app.bat`** (necesita [Node.js](https://nodejs.org)). La app se abre
sola en el navegador; cierra la ventana negra para terminar.

**Otros sistemas:** `node iniciar.mjs` (o `npm start`) y abre `http://localhost:8000`. También vale
cualquier servidor estático; abrir `index.html` directamente no funciona (los módulos ES no cargan
desde `file://`).

En 4 pasos (el detalle y la lista de control están en
**[PRODUCCION.md](PRODUCCION.md)**):

1. **Tema**: elige un tipo de libro (adultos, mezcla más vendida, vitral, dinosaurios,
   solo origami, biología, críptidos, flujo de patrones, infantil, tarot (dos estilos), siete bellas artes, maravillas del mundo, gatos, océano,
   aves, Navidad, insectos, zentangle camuflado): una tarjeta con miniatura fija estilo, nº de diseños y opciones. Debajo
   se puede elegir cualquier estilo a mano o usar una silueta o foto propia.
2. **Página**: tamaño de papel, margen, semilla y ajustes finos del estilo.
3. **Libro**: título, nº de diseños (hasta 300), reverso en blanco o papel
   grueso, dificultad progresiva, guía de tangles y pasaporte, dobles páginas
   y páginas «Tu turno».
4. **▶ Preparar mi libro → revisar → 📦 Descargar todo**. La app revisa la calidad
   de cada página (✓ / ⚠) y rehace sola las marcadas; tocas una página para
   verla a tamaño real con las zonas difíciles en rojo. Cambias las que no te
   gusten (↻, o 🎨 para elegir entre seis propuestas), y añades, quitas o
   mueves páginas. «Descargar todo» baja el PDF del interior, la ficha de
   KDP (título, descripción, palabras clave, medidas de portada) y la receta
   (semillas de cada página). La pestaña **Vender** baja por separado portada, fichas,
   mockups y lotes.

El PDF se genera en el navegador (jsPDF cargado desde `js/vendor/`, sin necesidad de conexión).

## Desarrollo

```bash
npm install
npm test             # pruebas de generadores, libro y propiedad intelectual (Node), en paralelo
                     # (JOBS=2 con poca memoria; node _samples/testParallel.mjs 4 corre solo la parte 4)
npm run e2e          # libro completo en Chromium: revisión, receta, PDF y ficha KDP
npm run e2e:editor   # editor del libro (elegir, añadir, quitar, mover) y «foto a dibujo»
npm run e2e:buttons  # pulsa todos los botones de cada pantalla (MOBILE=1 en tamaño móvil)
                     # (PW_EXEC=/ruta/a/chromium para usar un Chromium ya instalado)
node _samples/recipeThumbs.mjs # miniaturas de los tipos de libro (assets/recipes)
npm run colorability # regiones no coloreables por estilo
npm run golden       # huellas de salida por (estilo, semilla); -- --update tras un cambio intencionado
npm run audit:books  # libros completos de cada tipo: calidad y variedad (≈ 7 min)
npm run sheet -- dino 24   # hoja de contactos de un libro (_samples/book_dino.png)
```

`npm test` ejecuta las pruebas (incluida la compuerta de colorabilidad por relleno) y las
huellas golden. `npm run audit:patterns` muestra, por relleno y forma de celda, cuántas
regiones blancas no se pueden colorear.

Si cambia el dibujo, sube `js/core/engineVersion.js` y regenera las huellas y las
miniaturas. Una receta de otra versión se abre, pero sus páginas pueden salir distintas.

## Estructura

| Carpeta / archivo | Qué hace |
|---|---|
| `js/ui/pageEditor.js` | Editor de páginas del libro: propuestas, añadir, quitar, mover, deshacer |
| `js/core/lineArt.js`, `js/generators/photoPage.js` | Foto → líneas vectoriales y zonas con patrón |
| `js/generators/patterns/refinedTangles.js` | Tangles de formas cerradas |
| `js/generators/crumbs.js` | Borra los trocitos de línea sueltos que deja el recorte |
| `index.html`, `js/app.js` | Interfaz, revisión del libro, descarga de PDF |
| `js/core/bookPlan.js` | Orden de páginas, dificultad, margen interior de KDP |
| `js/core/kdpListing.js` | Ficha de KDP, medidas de portada y términos de marca bloqueados |
| `js/core/pageQuality.js` | Control de calidad de página (zonas no coloreables, tinta) |
| `js/core/export.js` | PNG a 300 ppp y PDF por secuencia de páginas |
| `js/generators/zentangle.generator.js` | Punto de entrada: elige el estilo y lo dibuja |
| `js/generators/figure.js` | Figuras grandes subdivididas con strings y tangles |
| `js/generators/figureShapes.js`, `figureThemes.js`, `figureTarot.js`, `tarotKit.js`, `figureSeries.js`, `figureCryptids.js` | Dibujos por puntos: redibujados, temas (críptidos, gatos, Navidad, aves, océano) y los 22 arcanos |
| `js/ui/stepNav.js` | Pestañas de ajustes: Tema, Libro, Página, Vender |
| `js/generators/spread.js` | Dobles páginas |
| `js/generators/bookExtras.js` | Guía, pasaporte, pie de página |
| `js/generators/patterns/classicTangles.js` | Tangles clásicos densos |
| `js/generators/randomStyle.js` | Modo «Más vendidos» y aleatorio |
| `Abrir app.bat`, `iniciar.mjs` | Abren la app con doble clic (servidor local) |
| `test_verify.mjs`, `_samples/testParallel.mjs` | Pruebas automáticas y su reparto en paralelo |
| `_samples/` | Scripts de muestra, colorabilidad y prueba e2e |

`KDP_GUIDE.md` explica los ajustes para KDP y las reglas de propiedad
intelectual. `ARCHITECTURE.md`, `IMPLEMENTATION_GUIDE.md`, `QUICK_START.md`,
`README_PARA_DESARROLLO.md`, `INDICE.md`, `RESUMEN_EJECUTIVO.md` y
`PR_DETAILS.md` son planes antiguos (un editor Electron que no se construyó)
y no describen la app actual.

## Propiedad intelectual

Zentangle® es una marca registrada de Zentangle, Inc. Los libros solo la
mencionan como atribución («Inspirado en el método Zentangle®…»), nunca en el
título ni en las palabras clave. Todo el arte lo genera la app. Detalles en
`KDP_GUIDE.md`.
