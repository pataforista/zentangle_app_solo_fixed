// svgNest.js
// Coloca una página SVG completa dentro de otro SVG (libro abierto, mockups).
// Quitar la etiqueta <svg> y pegar el contenido no basta:
//  - se pierde el viewBox: la mitad derecha de una doble página (viewBox que
//    empieza en x = ancho) quedaba fuera del lienzo y la izquierda invadía la otra;
//  - los id de clipPath se repiten entre páginas y una recortaba a la otra.
export function nestSvg(svg, { x = 0, y = 0, w, h, prefix = "n" } = {}) {
  const src = String(svg || "");
  const open = src.match(/<svg\b[^>]*>/);
  if (!open) return "";
  const viewBox = (open[0].match(/viewBox="([^"]+)"/) || [])[1];
  const inner = src.slice(open.index + open[0].length, src.lastIndexOf("</svg>"))
    .replace(/\bid="([^"]+)"/g, `id="${prefix}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${prefix}-$1)`)
    .replace(/href="#([^"]+)"/g, `href="#${prefix}-$1"`);
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}"${viewBox ? ` viewBox="${viewBox}"` : ""} preserveAspectRatio="xMidYMid meet" overflow="hidden">${inner}</svg>`;
}
