// bookTexts.js
// Textos del libro que se pueden editar. El editor los trae ya escritos; si uno
// se borra, los de contenido vuelven al texto por defecto y los de contacto
// sencillamente no se imprimen.
import { KIDS_TEXTS } from "./kidsTexts.js";

export const CONTACT_EMAIL = "miniappsminisoluciones@gmail.com";
export const PUBLISHER = "MiniApps MiniSoluciones";
// Datos de la editorial: borrarlos es una decisión y se respeta.
const OPTIONAL = { publisher: PUBLISHER, email: CONTACT_EMAIL };

export const DEFAULT_TEXTS = {
  ...OPTIONAL,
  rights: "Todos los derechos reservados. Queda prohibida la reproducción total o parcial de esta obra sin autorización escrita de quien tiene sus derechos. Puedes colorearla para tu uso personal.",
  belongs: "Este libro pertenece a",
  dedication: "",
  intro: "Un «tangle» es un patrón que se construye repitiendo trazos sencillos. Varios de los nombres de esta guía vienen del método Zentangle®, creado por Rick Roberts y Maria Thomas: cada tangle tiene un nombre propio y se aprende paso a paso.",
  tips: [
    "Alterna rectas y curvas: al lado de un tangle de líneas, uno de círculos o espirales.",
    "Alterna denso y abierto: una sección muy cargada descansa junto a otra con aire.",
    "Elige un protagonista: un solo tangle vistoso (Paradox, Printemps…) y el resto de apoyo.",
    "Repite para dar unidad: usa el mismo tangle en dos secciones que no se toquen.",
    "Deja respirar: una sección lisa también es una decisión; ahí luce el color.",
  ].join("\n"),
  passportNote: "Marca cada tangle cuando lo colorees y cuando lo dibujes por tu cuenta.",
};

// key del texto → id del campo en la página.
export const TEXT_FIELDS = {
  publisher: "txPublisher", email: "txEmail", web: "txWeb", year: "txYear",
  rights: "txRights", belongs: "txBelongs", dedication: "txDedication",
  intro: "txIntro", tips: "txTips", passportNote: "txPassportNote",
};

// Caracteres que un SVG (XML) no admite; llegan al pegar desde otros programas.
const clean = (v) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").trim();

// Completa con los textos por defecto lo que falte o esté vacío. Con `texts.kids`
// los textos que nadie ha cambiado pasan a su versión infantil.
export function resolveTexts(texts = {}) {
  const out = {};
  for (const key of Object.keys(TEXT_FIELDS)) {
    const fallback = key in OPTIONAL && texts[key] !== undefined ? "" : DEFAULT_TEXTS[key];
    out[key] = clean(texts[key]) || fallback || "";
    if (texts.kids && KIDS_TEXTS[key] && out[key] === DEFAULT_TEXTS[key]) out[key] = KIDS_TEXTS[key];
  }
  out.kids = !!texts.kids;
  return out;
}
