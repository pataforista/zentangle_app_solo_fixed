// kidsTexts.js
// Textos de los libros infantiles: frases cortas, palabras de todos los días y
// una sola idea por frase. Sustituyen a los de adultos en las páginas que lee
// el niño; los derechos y el aviso de marca no cambian (los lee el adulto).

// Mismas claves que DEFAULT_TEXTS (bookTexts.js). Se usan si el campo está vacío
// o conserva el texto de adultos; un texto escrito por la persona se respeta.
export const KIDS_TEXTS = {
  belongs: "Este libro es de:",
  intro: "¡Hola! En este libro hay animales llenos de dibujitos. Puedes pintarlos como quieras. ¡No hay colores equivocados!",
  tips: [
    "Elige tus colores favoritos.",
    "Pinta primero las partes grandes.",
    "Usa un color distinto para cada dibujito.",
    "Si te cansas, descansa. ¡Tu dibujo te espera!",
  ].join("\n"),
  passportNote: "Pon una marca cuando lo pintes y otra cuando lo dibujes.",
};

export const KIDS_LEVELS = ["", "Fácil", "Medio", "Difícil"];

// id del patrón → [nombre sencillo, cómo se dibuja en una o dos frases].
export const KIDS_TANGLES = {
  cestas: ["Cestas", "Haz cuadros. Pon rayas acostadas en uno y paradas en el otro."],
  abanicos: ["Abanicos", "Dibuja medios círculos en fila. Pon otros más chicos dentro."],
  chevrones: ["Zigzag con bolitas", "Haz dos líneas en zigzag. Pon bolitas en medio."],
  rombos: ["Rombos", "Dibuja un rombo. Pon otro más chico dentro y un punto en medio."],
  hojas: ["Hojas", "Dibuja una hoja. Ponle una línea en medio y rayitas a los lados."],
  rosetas: ["Flores", "Dibuja un círculo pequeño. Ponle seis pétalos alrededor."],
  rayos: ["Soles", "Dibuja un círculo dentro de otro. Únelos con rayitas."],
  peldanos: ["Escaleras", "Dibuja una escalera inclinada. Haz otra a su lado."],
  escamas: ["Escamas con bolita", "Haz filas de arcos. Pon una bolita en cada uno."],
  marcos: ["Cuadros", "Dibuja un cuadro. Pon un rombo dentro y otro cuadro más chico."],
  hollibaugh: ["Cintas", "Dibuja cintas largas. Las nuevas pasan por debajo."],
  printemps: ["Caracoles", "Dibuja una espiral, como la concha de un caracol. Haz muchas."],
  tipple: ["Burbujas", "Dibuja burbujas grandes. Llena los huecos con burbujas chicas."],
  purk: ["Anillos", "Dibuja un círculo. Pon otro más chico dentro."],
  nzeppel: ["Almohadas", "Dibuja cuadritos con las esquinas redondas, muy juntos."],
  bales: ["Hojitas cruzadas", "Haz puntos en filas. Une los puntos con hojitas."],
  cubine: ["Cubos", "Dibuja una figura de seis lados. Une el centro con tres esquinas."],
  paradox: ["Remolino de líneas", "Haz un cuadro. Dibuja líneas que giran hacia el centro."],
  beadlines: ["Collares", "Dibuja dos olas. Pon bolitas en medio, como un collar."],
  keeko: ["Rayitas", "Haz tres rayitas acostadas y tres paradas. Repite."],
  static: ["Zigzag", "Dibuja una línea que sube y baja. Haz otra igual debajo."],
  cadent: ["Bolitas con olas", "Dibuja bolitas en filas. Únelas con líneas curvas."],
  florz: ["Red con rombos", "Dibuja una red de líneas. Pon un rombo donde se cruzan."],
  crescent: ["Lunas", "Dibuja lunas en fila. Pon una bolita debajo de cada una."],
  scallops: ["Escamas", "Dibuja arcos en fila, como las escamas de un pez."],
  ondas: ["Olas", "Dibuja una ola. Haz más olas iguales debajo."],
  semillas: ["Semillas", "Dibuja semillas en fila, una junto a otra."],
  telarana: ["Telaraña", "Haz rayas desde el centro. Únelas dando vueltas."],
  ladrillos: ["Ladrillos", "Dibuja ladrillos en fila, como en una pared."],
  corrientes: ["Ríos", "Dibuja líneas con curvas, como ríos."],
  espinas: ["Espiguitas", "Haz rayitas inclinadas hacia un lado. Luego, hacia el otro."],
  red: ["Red de pescar", "Cruza líneas inclinadas. Pon un punto donde se juntan."],
  gotas: ["Gotas", "Dibuja una gota. Pon otra más chica dentro."],
  lianas: ["Ramas", "Dibuja una línea con curvas. Ponle hojitas."],
  nido: ["Nido", "Da vueltas y vueltas, como un nido de pájaro."],
  panal: ["Panal", "Dibuja figuras de seis lados, como la casa de las abejas."],
  rizos: ["Rizos", "Dibuja un círculo. Pon una espiral dentro."],
  flechas: ["Flechas", "Dibuja una V debajo de otra V. Todas miran al mismo lado."],
  musgo: ["Florecitas", "Dibuja una bolita. Ponle más bolitas alrededor."],
  dunas: ["Montañas", "Dibuja una curva. Haz otra encima, como montañas de arena."],
};
export const kidsName = (id, fallback = "") => KIDS_TANGLES[id]?.[0] || fallback;

// Pie de página: nivel sin minutos y la búsqueda como invitación.
export function kidsFooter(level, hidden) {
  const seek = hidden ? `¡Busca ${hidden === 1 ? "un dibujo escondido" : `${hidden} dibujos escondidos`}!` : "";
  return [level ? `Nivel ${level}` : "", seek].filter(Boolean).join(" · ");
}
