// Rasterizador para las pruebas en Node (null si resvg no está instalado).
let Resvg = null;
try { ({ Resvg } = await import("@resvg/resvg-js")); } catch { /* sin resvg se omite lo que necesita píxeles */ }
export const tmpRaster = Resvg && (async (svg, w) => { const r = new Resvg(svg, { fitTo: { mode: "width", value: w } }).render(); return { data: r.pixels, width: r.width, height: r.height }; });
