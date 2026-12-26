// Pestañas de ajustes (Tema · Libro · Página · Vender): una sola a la vista.
// Flechas, Inicio y Fin cambian de pestaña con el teclado.
const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
const panelOf = (tab) => document.getElementById(tab.getAttribute("aria-controls"));

// Abre la pestaña que contiene ese elemento (o la de ese id de sección).
export function openTab(target, { focus = false } = {}) {
  const el = typeof target === "string" ? document.getElementById(target) : target;
  const tab = tabs.find((t) => panelOf(t)?.contains(el));
  if (!tab) return;
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    panelOf(t).hidden = !on;
  }
  const scroller = document.querySelector(".panel-scroll");
  if (scroller) scroller.scrollTop = 0;
  // En móvil se desplaza la página entera: la pestaña nueva empieza arriba.
  const bar = document.querySelector(".panel-header");
  if (matchMedia("(max-width: 899px)").matches && bar && scrollY > bar.offsetHeight) scrollTo(0, bar.offsetHeight);
  if (focus) tab.focus();
}

for (const [i, t] of tabs.entries()) {
  t.addEventListener("click", () => openTab(panelOf(t)));
  t.addEventListener("keydown", (e) => {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    openTab(panelOf(tabs[(to + tabs.length) % tabs.length]), { focus: true });
  });
}
document.getElementById("randomHint")?.addEventListener("click", (e) => e.currentTarget.classList.toggle("open"));
