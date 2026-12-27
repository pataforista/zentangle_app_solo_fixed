# 📚 Guía: Coloring Books Profesionales para Amazon KDP

## ✅ Requisitos Amazon KDP para Libros para Colorear

### Especificaciones Técnicas Críticas:
- **Resolución:** 300 DPI mínimo ✓
- **Color:** Blanco & Negro (escala de grises) ✓
- **Formato:** PNG o PDF ✓
- **Tamaño de página:** 8.5"×11" (Letter) o A4 ✓
- **Márgenes:** Mínimo 0.5" (12.7mm) desde el borde (valor por defecto de la app)
- **Sangrado:** Con "Sangrado" en 0 (por defecto) el PDF sale a tamaño de corte
  exacto: en KDP selecciona **"Sin sangrado" (No Bleed)**. Con sangrado, el PDF
  sale a la medida que pide KDP (0.125" más de ancho, solo en el corte exterior,
  y 0.125" arriba y abajo: 8.5×11 → 8.625×11.25 in), el archivo termina en
  `_con_sangrado` y en KDP hay que elegir **"Con sangrado" (Bleed)**. El marco
  se extiende hacia el borde: la app avisa si margen − sangrado < 6.35mm.

### Calidad de línea:
- El PDF lleva cada página como imagen a 300 ppp a tamaño de corte.
- Los bordes de las líneas están suavizados (antialiasing): es lo normal y KDP lo imprime bien.
- Sin grises de relleno: la textura de papel y el sombreado nunca llegan al libro.

---

## 🎨 Presets KDP Optimizados Disponibles

### 1. **KDP Balanceado** ⭐ (Recomendado para empezar)
- **Uso:** Adultos, nivel intermedio
- **Característica:** Equilibrio perfecto entre detalle y espacio
- **Áreas coloreables:** ~45-50% de la página
- **Complejidad:** Moderada (2-3 horas de coloreo)
- **Ideal para:** Mercado principal

### 2. **KDP Intrincado**
- **Uso:** Adultos avanzados
- **Característica:** Muy detallado, paciencia requerida
- **Áreas coloreables:** ~35-40% de la página
- **Complejidad:** Alta (4-6+ horas)
- **Ideal para:** Minfulness, terapia, artistas

### 3. **KDP Relajado**
- **Uso:** Principiantes, personas con ansiedad
- **Característica:** Espacioso, simple
- **Áreas coloreables:** ~55-60% de la página
- **Complejidad:** Baja (30-60 minutos)
- **Mercado:** Gente que busca relajación rápida

### 4. **KDP Orgánico**
- **Uso:** Amantes de la naturaleza
- **Característica:** Formas naturales, fluidas
- **Áreas coloreables:** ~40-45% de la página
- **Complejidad:** Moderada-Alta
- **Visual:** Menos geométrico, más artístico

### 5. **KDP Geométrico Art**
- **Uso:** Arte abstracto, geometría
- **Característica:** Panal de hexágonos, regular
- **Áreas coloreables:** ~40-45% de la página
- **Complejidad:** Moderada
- **Mercado:** Adultos que aman geometría

### 6. **KDP Denso Meditativo**
- **Uso:** Meditación profunda, artistas profesionales
- **Característica:** Ultra detallado, zen
- **Áreas coloreables:** ~25-30% de la página
- **Complejidad:** Muy alta (8+ horas)
- **Ideal para:** Terapia intensiva, artistas profesionales

### 7. **KDP Masterpiece**
- **Uso:** Edición premium ultra-densidad
- **Característica:** Máxima complejidad y densidad
- **Áreas coloreables:** ~20-25% de la página
- **Complejidad:** Experto
- **Mercado:** Coleccionistas, artistas avanzados

### 8. **KDP Variety Mix** ⭐ (Recomendado para libros completos)
- **Uso:** Libros de muchas páginas donde la monotonía mata las reseñas
- **Característica:** Cada página sortea su propia paleta de patrones de
  TODA la biblioteca (`patternFamily: "mixed"`), así dos páginas nunca
  usan el mismo repertorio. La celda más grande recibe un patrón vistoso
  ("escaparate") que ancla la composición.
- **Complejidad:** Moderada
- **Ideal para:** Volúmenes de 30-100 páginas

---

### 9. **Figura zentangle** ⭐⭐ (el formato de los libros líderes)
- **Estilos:** `zen_figure` (fondo con tangles) y `zen_figure_light` (fondo ligero)
- **Qué es:** una figura grande a página completa. Tres repertorios:
  - **Adultas** («Figura zentangle», por defecto): koi, colibrí, pluma,
    nautilus, polilla luna, mano hamsa, ánfora, loto, mariposa, libélula,
    hoja, flor, luna y corazón.
  - **Abstractas** (en el mismo estilo): cintas, gotas, orbes y cristales.
  - **Animales tiernos** («Animales tiernos (infantil)»): búho, gato, pez,
    tortuga, elefante, caracol, pájaro, ballena, hongo, árbol, oso, conejo,
    pingüino y zorro; y juguetes de figuras básicas (cohete, robot, tren, velero…).
    Los huecos del fondo llevan motivos sueltos (nubes, lunas, mariposas, brillos)
    y las páginas de texto usan la versión infantil (`js/core/kidsTexts.js`).
  - **Temas** (un libro por tema): «Dinosaurios y prehistoria» (25, todos con patrones: T. rex, triceratops, estegosaurio…),
    «Biología» (24: neurona, ADN, células, virus, ameba, tardígrado, escarabajo, matraz, brote…) y «Críptidos del mundo»
    (27: Pie Grande, Nessie, yeti, chupacabras, Mothman, kraken, kappa, ningen, trol…),
    «Tarot» (78 cartas en orden, sin texto, en estilo animado u oscuro), «Siete bellas artes» (28), «Maravillas del mundo» (24), «Gatos» (24), «Océano» (24),
    «Aves» (24) y «Navidad» (24). Las figuritas escondidas son del mismo tema.
  - Para adultos también: rosa, suculenta, caballito de mar, pavo real, gato sentado,
    tetera, sol, lobo y caballo.
- **Encuadre variable:** la figura sale centrada, más pequeña en un lado o en
  primer plano recortada por el marco.
- **Sin huecos vacíos:** solo quedan lisas secciones pequeñas (≤ 2 % del
  marco). En la figura para adultos, `npm test` exige que el mayor círculo
  vacío mida < 15 mm de radio; en los libros completos (`audit:books`) la
  media debe quedar < 15 mm y ninguna página ≥ 20 mm. Infantil y vitral
  quedan fuera a propósito: fondo ligero con huecos amplios (30–44 mm) y
  piezas de vitral grandes y lisas (≈ 16 mm). Strings curvos dividen su interior en
  secciones y cada una lleva un tangle clásico denso (Hollibaugh, Printemps,
  Purk, Bales, 'Nzeppel, Cubine, Paradox, Keeko, Cadent, Florz…). Auras de
  eco la rodean y el fondo lleva secciones con tangles más abiertos; algunas
  quedan lisas para colorear con calma.
- **Relleno rico:** además de los tangles, algunas secciones llevan una banda
  de eco junto a sus bordes y las grandes un «orbe» con otro tangle. Un margen
  blanco fino junto a cuerdas, auras y marco evita las astillas (≈ 26 zonas
  difíciles por página, antes ≈ 50).
- **Figuras escondidas:** la figura lleva una copia pequeña de sí misma
  escondida dentro (como el corazón dentro del corazón) y el fondo esconde
  2–3 figuritas camufladas. El pie de cada página dice cuántas buscar. Una
  sola aura (1–2) para que la figura se funda con el fondo; «fondo ligero»
  mantiene 2–4 auras y es la versión fácil.
- **Sin negros:** todo es contorno, apto para marcadores y lápices.
- **En un libro:** recorre todas las figuras del tema (24 o más en los temáticos) antes de repetir ninguna; si vuelve
  a salir una, va en espejo y con otra paleta de tangles.
- **Variantes:** «Figura facetada» (cortes rectos, estilo cubista u origami,
  con piezas lisas grandes) y «Vitral» (piezas pequeñas y lisas con plomo
  grueso, la página más fácil de colorear: casi sin zonas difíciles).
- **Figuras por página:** en los libros temáticos, una de cada tres páginas lleva
  de dos a cinco figuras (una manda, las demás acompañan) en siete composiciones:
  protagonista, dúo, trío, escalera, constelación, superpuesta y reunión. El
  control «Figuras por página» permite una sola, la mezcla o varias en todas.
- **Más vendidos** dedica 8 de cada 20 páginas a figuras: 6 zentangle,
  1 facetada y 1 vitral.

---

## 🎲 Controles de Variedad del Motor

El motor incluye mecanismos anti-repetición aplicables a CUALQUIER preset:

- **Penalización por reuso** (`repetitionPenalty`, default 2.2): cada vez que
  un patrón se usa en la página, su probabilidad de volver a salir se divide.
  La página recorre toda la paleta antes de repetir. `0` = comportamiento libre.
- **Patrones invitados** (`guestPatternCount`, default 2): con familia fija,
  cada seed añade N patrones de las otras familias a la paleta de la página —
  las páginas de un libro comparten estilo pero no repertorio exacto.
- **Paleta mixta** (`patternFamily: "mixed"` + `paletteSize`, default 10):
  la paleta completa se sortea de toda la biblioteca por página.
- **Celda escaparate** (`showcaseEnabled`, default activo): la celda más
  grande recibe siempre un patrón protagonista (flor, paradox, espirales…)
  y nunca queda vacía. En celdas muy alargadas se eligen motivos que
  rellenan toda la banda (no radiales).

---

## 🖥️ Cómo producir el libro

El proceso completo, paso a paso, con la lista de control antes de subir y
los huecos que la app aún no cubre, está en **[PRODUCCION.md](PRODUCCION.md)**.

---

## 💡 Consejos Profesionales

### Para Maximizar Ventas:
1. **Variedad:** Ofrece diferentes niveles (Relajado, Balanceado, Intrincado)
2. **Temas:** Crea series temáticas (Flores, Animales, Geometría, etc.)
3. **Descripción:** Describe el nivel de dificultad en el título
   - "Beginner Friendly Coloring Book"
   - "Intricate Designs for Advanced Artists"
   - "Zen Patterns for Stress Relief"

### Control de Calidad:
- ✓ Revisa el PDF final a 200 %: las miniaturas de la revisión no muestran defectos finos
- ✓ Guarda la 🧾 receta del libro junto al PDF

### Optimización Visual:
- **Más blanco:** Usa presets con más `whiteSpaceMm` (KDP Relajado)
- **Más denso:** Usa presets con `cellCount` más alto (KDP Masterpiece)
- **Más orgánico:** Usa layouts Voronoi (KDP Orgánico)
- **Más geométrico:** Usa layouts Hex (KDP Geométrico)

---

## 🔧 Problemas frecuentes

- **Patrones demasiado simples o complejos**: cambia de estilo o activa
  📈 Dificultad progresiva; en «Más vendidos» los ajustes finos no aplican.
- **No se descarga el PDF**: jsPDF se carga desde internet; revisa la conexión y recarga.
- **Aviso de margen en el resumen**: sube el margen hasta la cifra que indica.

---

## 📊 Tabla Rápida: Preset vs. Mercado

| Preset | Edad | Experiencia | Tiempo | Precio Sugerido |
|--------|------|-------------|--------|-----------------|
| Relajado | 6+ | Principiante | 30-60m | $4.99-5.99 |
| Balanceado | 13+ | Intermedio | 2-3h | $6.99-7.99 |
| Orgánico | 18+ | Intermedio | 2-4h | $7.99-8.99 |
| Geométrico | 18+ | Intermedio | 2-3h | $7.99-8.99 |
| Intrincado | 18+ | Avanzado | 4-6h | $8.99-9.99 |
| Denso Meditativo | 18+ | Profesional | 8+h | $9.99-11.99 |
| Masterpiece | 18+ | Experto | 10+h | $11.99-14.99 |

---

## 🔵 Muestrarios (un motivo por unidad)

Retícula de círculos o cuadros iguales; cada unidad lleva un motivo distinto.
Elige el estilo en **Muestrarios** y usa **Celdas** para el número de unidades.

| Preset | Para qué sirve |
|---|---|
| **Iconos para colorear** (`sampler_icons`) | El más memorable: siluetas con el interior lleno de tangles (búho, mariposa, peces, corazones, tulipanes, cactus, luna) y otros iconos (sol, gato, loto, paraguas, hongos, estrellas, pluma, taza, globo aerostático, pájaro, caracol, ballena, casa, árbol, arcoíris): 22 en total. Unidades grandes (12), sin rellenos negros. ~20 regiones no coloreables por página (media de 20 semillas; `kdp_balanced` ronda 62). Los tangles agregan detalle: puntas de pétalos, alrededor de los ojos. |
| Iconos (tinta) (`sampler_icons_ink`) | Mismos iconos con detalles en negro (ojos, manchas, puntos). Los corazones nunca van rellenos: llevan tangles. |
| Círculos (tinta) / cuadros (tinta) | Texturas y motivos variados con masas negras repartidas. ~34 y ~35 regiones no coloreables por página (media de 20 semillas). |
| Círculos (para colorear) | Texturas sin rellenos negros. ~29 regiones no coloreables por página. |
| Mini (30 unidades) | Hoja de muestras con unidades chicas (~35 mm), que ya se puede colorear. |

Notas:
- En modo para colorear los motivos repetidos que el borde cortaría se omiten
  (dejaban astillas imposibles de rellenar).
- `npm run colorability -- sampler_icons` mide las regiones no coloreables; usa
  `SEEDS=20` para promediar más semillas (con 3 la cifra varía mucho).
- Ajusta el slider **Sketchy** para más (o menos) trazo a mano.

---

## 📖 Opciones del libro que no ofrecen otros libros

En **③ Tu libro**:

| Opción | Qué hace |
|---|---|
| 📈 **Dificultad progresiva** | El primer diseño es el más fácil (huecos amplios, pocas secciones, tangles sencillos) y el último el más difícil. Cada página lleva en el margen inferior su nivel (1–5) y un tiempo aproximado de coloreado (tarot, artes y maravillas no: sus ilustraciones van sin texto). |
| 🎚 **Dificultad del zentangle** | En «Tema»: nivel fijo del 1 (muy fácil) al 5 (muy difícil) para toda la página o el libro; «Automática» deja el del estilo. Con dificultad progresiva se elige en qué nivel empieza y termina. Al cambiar una página suelta también se puede pedir su nivel. |
| 📘 **Guía y pasaporte** | Abre el libro con una guía paso a paso de los tangles que salen en él (3 pasos, el tangle terminado y un recuadro para practicar). Al final, un pasaporte para marcar cada tangle coloreado y dibujado. |
| ↔️ **Dobles páginas** | 1 de cada 8 diseños es una figura que cruza el lomo: izquierda + derecha, con los strings empalmados. En libros de una cara sus dos reversos quedan en blanco. Junto al lomo queda una franja libre del ancho de los márgenes interiores. |
| ✏️ **«Tu turno»** | Al final, figuras con las secciones vacías para que quien colorea dibuje sus propios tangles. |

El tiempo por página es una estimación por nivel, no una medición.

### Guía de tangles: niveles, origen y combinaciones

- La guía abre con **«Antes de empezar»**: de dónde vienen los nombres
  (varios son tangles oficiales del método Zentangle®, creado por Rick
  Roberts y Maria Thomas; se marcan con una estrella ✦ solo los verificados),
  cómo leer los niveles y 5 reglas para combinar tangles.
- Las fichas van de **básico (●○○)** a **intermedio (●●○)** y **avanzado
  (●●●)**; cada una trae «Combina: …» con qué tangle ponerlo al lado.
- Cierra con **«Combina» (nivel 4)**: el mismo cuadro dividido en 2, 3 y 4
  secciones, con ejemplo y práctica.
- Crédito incluido: «Libro inspirado en el método Zentangle®. Zentangle® es
  una marca registrada de Zentangle, Inc.». Zentangle, Inc. pide **no** usar
  su nombre ni su logo en el título o la portada de productos de terceros.

### Libros grandes

- Por defecto 50 diseños; hasta 300. El resumen avisa si se pasa de las 828
  páginas que admite KDP en blanco y negro.
- La revisión guarda miniaturas; los SVG completos solo mientras caben en
  memoria y el resto se regenera idéntico al crear el PDF.
- Cada página del PDF pesa ~0.5 MB: un libro de 300 diseños ronda los
  350–400 MB (KDP admite hasta 650 MB).

---

## ⚖️ Propiedad intelectual (cómo lo cumple la app)

| Regla | Cómo se cumple |
|---|---|
| «Zentangle» es marca registrada: no en título, subtítulo, portada ni palabras clave | Las páginas del libro solo la nombran en «Antes de empezar», con ®, como atribución: «Inspirado en el método Zentangle® de dibujo de patrones (zentangle.com)… no es un producto oficial ni está afiliado». El botón **📝 Texto para la ficha de KDP** genera títulos, subtítulo y 7 palabras clave sin marcas ajenas y pone la atribución en la descripción. |
| Sin logotipos | La app no dibuja ningún logotipo. |
| Los tangles oficiales no tienen copyright | Se nombran 10 tangles oficiales verificados (✦): Tipple, Keeko, Static, Crescent Moon, Printemps, 'Nzeppel, Hollibaugh, Bales, Paradox, Cadent. |
| Tangles creados por artistas concretos: no publicar su nombre ni sus pasos sin permiso | Los patrones de autoría individual o no verificada llevan nombres propios del libro: Anillos, Cubos, Perlas en ondas, Rombos en red, Escamas. |
| No copiar páginas ni «paso a paso» de otros | Todo el arte lineal y los pasos de la guía los genera la app; no hay imágenes ni textos de terceros. |
| Evitar nombres de series ajenas | Ni «Zendoodle» (serie de otra editorial) ni «Zendala» (marca de Zentangle, Inc.). |

No es asesoría legal: ante la duda, consulta a Zentangle, Inc. o a un abogado de propiedad intelectual.

---

## ↔️ Dobles páginas y 📄 papel grueso

- **Dobles páginas**: siempre con franja segura en el lomo (blanca, del
  ancho de los dos márgenes interiores) y un marco por página: el dibujo
  sigue en la página de enfrente sin tocar el margen interior que pide KDP.
- **Sin hojas en blanco**: «Reverso de cada diseño → Otro diseño (papel
  grueso)». En KDP elige *Tinta y papel: color prémium*, el papel más
  grueso que ofrece (60–71 lb frente a 50–61 lb del blanco y negro). Cuesta
  más por página y reduce el traspaso, pero no lo elimina.
- **Margen interior**: el resumen avisa si el margen es menor que el mínimo
  de KDP para el número de páginas (0.375" hasta 150 págs, 0.5" hasta 300,
  0.625" hasta 500, 0.75" hasta 700, 0.875" hasta 828).
