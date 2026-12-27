// js/ui/pageEditor.js
// Editor de páginas del libro: elegir entre varias propuestas, añadir, quitar,
// mover y deshacer. Cada página guarda con qué se dibujó (puesto, semilla y, si
// se eligió, figura o estilo), así moverla no la cambia y la receta la rehace.
import { $, ui, appState, isRandomKey, styleLabel, bookKey, bookPlan, pageGeometry, saveSettings, MAX_DESIGNS } from "./state.js";
import {
  makeBookPage, slotOf, historyWith, keepOrDropSvg, svgSize, isFlagged, renderBookGrid, refreshExtras, updateBookSummary,
  updateBookButton, updateQualitySummary, reviewIsFresh, showBookReview
} from "./review.js";
import { pageDifficulty, difficultyOfLevel } from "../core/bookPlan.js";
import { pageSeed } from "../core/bookSeeds.js";
import { saveCurrentBook } from "../core/bookStorage.js";
import { figureNameEs } from "../core/figureNames.js";
import { SPREAD_FIGURES } from "../generators/spread.js";
import { ZENTANGLE_PRESETS } from "../generators/zentangle.presets.js";

const PROPOSALS = 6;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/* ------------------ Cambios de estructura: añadir, quitar, mover ------------------ */

// Tras cambiar páginas de sitio o de número: el libro sigue «al día» (el nº de
// diseños de los ajustes acompaña al libro) y se rehace lo que depende de ello.
function commit(review, wasFresh, focus) {
  review.n = review.pages.length;
  review.done = {};
  if (wasFresh) {
    ui.bookPages.value = String(review.n);
    const plan = bookPlan();
    review.turnPages = plan.turnPages;
    review.key = bookKey(pageGeometry(), plan);
    saveSettings();
    updateBookSummary();
  }
  renderBookGrid();
  refreshExtras(review);
  updateBookButton();
  updateQualitySummary();
  saveCurrentBook(review);
  if (focus) document.querySelector(focus)?.focus({ preventScroll: true });
}
const editable = () => (appState.bookReview && !appState.bookJob ? appState.bookReview : null);
const remember = (review, op) => { (review.edits ||= []).push(op); if (review.edits.length > 30) dropEdit(review.edits.shift()); };
const dropEdit = (op) => { if (op?.type === "remove") URL.revokeObjectURL(op.page.url); };

export function removeBookPage(i) {
  const review = editable();
  if (!review?.pages[i]) return;
  if (review.pages.length === 1) { ui.status.textContent = "⚠ El libro necesita al menos un diseño"; return; }
  const fresh = reviewIsFresh(), [page] = review.pages.splice(i, 1);
  remember(review, { type: "remove", i, page });
  commit(review, fresh, `.book-tile[data-index="${Math.min(i, review.pages.length - 1)}"] .tile-remove`);
  ui.status.textContent = `✓ Diseño ${i + 1} quitado: quedan ${review.n}. «↩ Deshacer» lo devuelve`;
}

export function moveBookPage(from, to) {
  const review = editable();
  if (!review || from === to || !review.pages[from] || to < 0 || to >= review.pages.length) return;
  const fresh = reviewIsFresh();
  review.pages.splice(to, 0, ...review.pages.splice(from, 1));
  remember(review, { type: "move", from, to });
  const side = to < from ? "prev" : "next";
  commit(review, fresh, `.book-tile[data-index="${to}"] .tile-${side}:not(:disabled), .book-tile[data-index="${to}"] .tile-${side === "prev" ? "next" : "prev"}`);
  ui.status.textContent = `✓ El diseño ${from + 1} ahora es el ${to + 1}`;
}

function insertBookPage(page, at) {
  const review = editable();
  if (!review) return;
  const fresh = reviewIsFresh();
  review.pages.splice(at, 0, page);
  keepOrDropSvg(review, page);
  remember(review, { type: "add", page });
  commit(review, fresh);
  document.querySelector(`.book-tile[data-index="${at}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  ui.status.textContent = `✓ Diseño añadido en el puesto ${at + 1}: el libro tiene ${review.n}`;
}

export function undoEdit() {
  const review = editable(), op = review?.edits?.pop();
  if (!op) return;
  const fresh = reviewIsFresh();
  if (op.type === "remove") review.pages.splice(Math.min(op.i, review.pages.length), 0, op.page);
  else if (op.type === "move") review.pages.splice(op.from, 0, ...review.pages.splice(op.to, 1));
  else {
    // La página añadida pudo cambiarse después con ↻: se reconoce por su puesto propio.
    const i = review.pages.findIndex((p) => p.slot === op.page.slot);
    if (i >= 0) URL.revokeObjectURL(review.pages.splice(i, 1)[0].url);
  }
  commit(review, fresh);
  ui.status.textContent = { remove: "✓ Diseño devuelto a su sitio", move: "✓ Orden anterior restaurado", add: "✓ Diseño añadido retirado" }[op.type];
}

/* ------------------ Elegir entre propuestas ------------------ */

// Qué se puede pedir en este libro: [{ value, label, group, picks }] donde
// picks(k) dice con qué se dibuja la propuesta k.
function choicesFor(review, page) {
  const { g } = review, random = isRandomKey(g.zPresetKey), spread = page?.kind === "spread";
  const own = g.opts.figures || ZENTANGLE_PRESETS[g.zPresetKey]?.figures;
  let figs = random ? ZENTANGLE_PRESETS.zen_figure.figures : ZENTANGLE_PRESETS[g.zPresetKey]?.flowPage ? [] : own || [];
  if (spread) { const wide = SPREAD_FIGURES.filter((f) => !own || own.includes(f)); figs = wide.length ? wide : figs; }
  const withFig = (figure) => (random && !spread ? { style: "zen_figure", figure } : { figure });
  // Primero las figuras que el libro todavía no tiene.
  const count = (f) => review.pages.filter((p) => p.figure === f).length;
  const start = Math.floor(Math.random() * Math.max(1, figs.length));
  const order = [...figs.slice(start), ...figs.slice(0, start)].filter((f) => f !== page?.figure).sort((a, b) => count(a) - count(b));
  const styles = random && !spread ? [...new Set(review.pages.map((p) => p.presetName))].filter(Boolean) : [];
  const out = [];
  if (random && !spread) out.push({ value: "mix", label: "Variado: estilos del libro", picks: (k) => (styles[k % styles.length] === "zen_figure" ? withFig(order[k % order.length]) : { style: styles[k % styles.length] }) });
  else if (order.length) out.push({ value: "mix", label: "Figuras distintas", picks: (k) => withFig(order[k % order.length]) });
  if (page) out.push({ value: "same", label: page.figure ? `La misma figura: ${figureNameEs(page.figure)}` : "El mismo estilo", picks: () => (page.pick || (page.figure && !random ? { figure: page.figure } : random ? { style: page.presetName, ...(page.figure ? { figure: page.figure } : {}) } : null)) });
  if (!out.length) out.push({ value: "same", label: "El estilo del libro", picks: () => null });
  figs.map((f) => [f, cap(figureNameEs(f))]).sort((a, b) => a[1].localeCompare(b[1], "es"))
    .forEach(([f, label]) => out.push({ value: `f:${f}`, label: label + (count(f) ? ` (ya hay ${count(f)})` : ""), group: "Figura", picks: () => withFig(f) }));
  styles.map((s) => [s, styleLabel(s)]).sort((a, b) => a[1].localeCompare(b[1], "es"))
    .forEach(([s, label]) => out.push({ value: `s:${s}`, label, group: "Estilo", picks: () => ({ style: s }) }));
  return out;
}

// i = diseño que se cambia; null = añadir uno nuevo.
export function openChooser(i = null) {
  const review = editable();
  if (!review || document.querySelector("dialog.chooser")) return;
  const old = i === null ? null : review.pages[i];
  if (i === null && review.pages.length >= MAX_DESIGNS) { ui.status.textContent = `⚠ El máximo es ${MAX_DESIGNS} diseños`; return; }
  // Una página añadida estrena puesto: su semilla no choca con ninguna otra.
  const slot = old ? slotOf(old, i) : Math.max(review.planN, ...review.pages.map((p, k) => slotOf(p, k) + 1), ...(review.edits || []).map((o) => (o.page?.slot ?? -1) + 1));
  const choices = choicesFor(review, old);
  let tries = old ? old.tries || 0 : -1, token = 0, made = [], closed = false;

  const sel = el("select", { id: "chooserWhat" });
  let group = null;
  for (const c of choices) {
    if (c.group && group?.label !== c.group) { group = el("optgroup", { label: c.group }); sel.append(group); }
    (c.group ? group : sel).append(el("option", { value: c.value, textContent: c.label }));
  }
  const where = el("select", { id: "chooserWhere" }, el("option", { value: String(review.pages.length), textContent: "Al final" }), el("option", { value: "0", textContent: "Al principio" }),
    ...review.pages.slice(0, -1).map((_, k) => el("option", { value: String(k + 1), textContent: `Después del ${k + 1}` })));
  const hard = el("select", { id: "chooserLevel" }, el("option", { value: "", textContent: old ? "La que tiene" : "La que le toca" }),
    ...["muy fácil", "fácil", "media", "difícil", "muy difícil"].map((t, k) => el("option", { value: String(k + 1), textContent: `${k + 1} · ${t}` })));
  const more = el("button", { type: "button", className: "btn btn-secondary", id: "chooserMore", textContent: `↻ Otras ${PROPOSALS}` });
  const close = el("button", { type: "button", className: "btn btn-secondary", textContent: "✕ Cerrar" });
  const field = (text, control) => el("label", { className: "chooser-field" }, el("span", { textContent: text }), control);
  const grid = el("div", { className: "chooser-grid" });
  const dlg = el("dialog", { className: "chooser" },
    el("div", { className: "chooser-head" }, el("h2", { id: "chooserTitle", textContent: old ? `Cambiar el diseño ${i + 1}` : "Añadir un diseño" }), close),
    el("p", { className: "hint", textContent: "Toca el que más te guste. Todos pasan por el mismo control de calidad que el resto del libro." }),
    el("div", { className: "chooser-bar" }, field("Qué dibujar", sel), field("Dificultad", hard), ...(old ? [] : [field("Dónde", where)]), more), grid);
  dlg.setAttribute("aria-labelledby", "chooserTitle");
  if (choices.length < 2) sel.disabled = true;

  const release = (keep) => { made.forEach((p) => p !== keep && URL.revokeObjectURL(p.url)); made = []; };
  const finish = (keep = null) => { closed = true; token++; release(keep); dlg.close(); dlg.remove(); };

  const use = (page) => {
    if (appState.bookReview !== review || appState.bookJob) return finish();
    finish(page);
    if (!old) return insertBookPage(page, Math.min(Number(where.value), review.pages.length));
    page.history = historyWith(old, i);
    page.pinned = !!old.pinned;
    keepOrDropSvg(review, page, svgSize(old));
    review.pages[i] = page;
    URL.revokeObjectURL(old.url);
    review.done = {};
    renderBookGrid();
    refreshExtras(review);
    updateQualitySummary();
    saveCurrentBook(review);
    document.querySelector(`.book-tile[data-index="${i}"] .tile-pick`)?.focus({ preventScroll: true });
    ui.status.textContent = `✓ Diseño ${i + 1} cambiado. «← Deshacer», en la página, recupera el anterior`;
  };

  async function fill() {
    const mine = ++token, choice = choices.find((c) => c.value === sel.value) || choices[0];
    release();
    const cells = Array.from({ length: PROPOSALS }, () => el("button", { type: "button", className: "chooser-item", disabled: true }, el("span", { className: "chooser-wait", textContent: "Dibujando…" })));
    grid.replaceChildren(...(old ? [el("figure", { className: "chooser-now" }, el("img", { src: old.url, alt: "" }), el("figcaption", { textContent: "Ahora" }))] : []), ...cells);
    for (let k = 0; k < PROPOSALS; k++) {
      const t = ++tries;
      // Dificultad: la de su puesto; la de una página nueva, según dónde caiga.
      const auto = old ? old.level : review.flags?.progressive ? pageDifficulty({ t: Number(where.value) / Math.max(1, review.pages.length), flags: review.flags }) : undefined;
      const level = hard.value ? difficultyOfLevel(hard.value) : auto;
      let page;
      try {
        page = await makeBookPage(review.g, pageSeed(review.baseSeed, slot, t), slot, review.baseSeed, review, { pick: choice.picks(k) || undefined, level });
      } catch (err) {
        if (mine !== token || closed) return;
        cells[k].replaceChildren(el("span", { className: "chooser-wait", textContent: "No se pudo dibujar" }));
        console.error("Propuesta fallida:", err);
        continue;
      }
      if (mine !== token || closed) { URL.revokeObjectURL(page.url); return; }
      page.tries = t;
      made.push(page);
      const name = page.figure ? cap(figureNameEs(page.figure)) : isRandomKey(review.g.zPresetKey) ? styleLabel(page.presetName) : `Propuesta ${k + 1}`;
      const bad = isFlagged(page);
      cells[k].replaceChildren(el("img", { src: page.url, alt: "" }), el("span", { textContent: `${name} ${bad ? "· ⚠ revisar" : "· ✓"}` }));
      cells[k].setAttribute("aria-label", `Usar ${name}${bad ? " (con zonas difíciles)" : ""}`);
      cells[k].disabled = false;
      cells[k].onclick = () => use(page);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  sel.addEventListener("change", fill);
  if (review.flags?.progressive) where.addEventListener("change", fill);
  more.addEventListener("click", fill);
  close.addEventListener("click", () => finish());
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); finish(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) finish(); });
  document.body.append(dlg);
  dlg.showModal();
  fill();
}

/* ------------------ Botones de cada página ------------------ */

export function tileTools(i, review, onPin) {
  const page = review.pages[i];
  const b = (cls, text, label, fn, disabled = false) => {
    const x = el("button", { type: "button", className: `btn btn-secondary ${cls}`, textContent: text, title: label, disabled });
    x.setAttribute("aria-label", `${label} (diseño ${i + 1})`);
    x.addEventListener("click", fn);
    return x;
  };
  const pin = b(`tile-pin${page.pinned ? " active" : ""}`, "📌", page.pinned ? "Desfijar" : "Fijar: se conserva al preparar de nuevo", onPin);
  pin.setAttribute("aria-pressed", String(!!page.pinned));
  return el("div", { className: "tile-tools" },
    b("tile-prev", "◀", "Mover antes", () => moveBookPage(i, i - 1), i === 0),
    b("tile-next", "▶", "Mover después", () => moveBookPage(i, i + 1), i === review.pages.length - 1),
    pin,
    b("tile-remove", "🗑", "Quitar del libro", () => removeBookPage(i)));
}

// Arrastrar una página a otro puesto (ratón; con teclado o dedo, ◀ ▶).
export function makeDraggable(tile, i) {
  tile.draggable = true;
  tile.addEventListener("dragstart", (e) => { if (!editable()) return e.preventDefault(); e.dataTransfer.setData("text/zt-page", String(i)); e.dataTransfer.effectAllowed = "move"; tile.classList.add("dragging"); });
  tile.addEventListener("dragend", () => tile.classList.remove("dragging"));
  tile.addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("text/zt-page")) { e.preventDefault(); tile.classList.add("drop"); } });
  tile.addEventListener("dragleave", () => tile.classList.remove("drop"));
  tile.addEventListener("drop", (e) => { const from = e.dataTransfer.getData("text/zt-page"); tile.classList.remove("drop"); if (from === "") return; e.preventDefault(); moveBookPage(Number(from), i); });
}

export function addTile() {
  const b = el("button", { type: "button", id: "btnAddPage", className: "add-tile" }, el("b", { textContent: "＋" }), el("span", { textContent: "Añadir un diseño" }));
  b.addEventListener("click", () => openChooser(null));
  return b;
}
