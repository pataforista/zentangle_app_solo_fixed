// Fases del libro: Elige → Revisa → Descarga. La fase sale de lo que hay en
// pantalla (dibujo suelto, páginas preparándose o revisión) y queda en
// body[data-phase]; en móvil, la revisión ocupa toda la pantalla con ella.
// También cierra los menús desplegables y da color a los avisos de estado.
import { appState, ui, $ } from "./state.js";
import { reviewIsFresh, showBookReview } from "./review.js";

const currentPhase = () =>
  ui.previewInner?.querySelector(".book-prep") ? "preparing" : ui.previewInner?.querySelector(".book-review") ? "review" : "setup";

export function refreshPhases() {
  const phase = currentPhase(), before = document.body.dataset.phase;
  document.body.dataset.phase = phase;
  if (before && before !== phase) {
    if (ui.previewPanel) ui.previewPanel.scrollTop = 0;
    if (matchMedia("(max-width: 899px)").matches) window.scrollTo(0, 0);
  }
  const fresh = reviewIsFresh(), busy = !!appState.bookJob;
  const saved = fresh && !!(appState.bookReview.done.pdf || appState.bookReview.done.all);
  const set = (name, { current, done, disabled }) => {
    const b = document.querySelector(`.phases [data-phase="${name}"]`);
    if (!b) return;
    b.toggleAttribute("aria-current", current);
    if (current) b.setAttribute("aria-current", "step");
    b.classList.toggle("done", done && !current);
    b.disabled = disabled;
  };
  set("setup", { current: phase === "setup", done: fresh, disabled: busy });
  set("review", { current: phase !== "setup", done: saved, disabled: busy || !fresh });
  set("download", { current: false, done: saved, disabled: busy || !fresh });
}

function initMenus() {
  const closeAll = (except) => document.querySelectorAll("details.menu[open]").forEach((d) => { if (d !== except) d.open = false; });
  document.addEventListener("click", (e) => {
    const menu = e.target.closest?.("details.menu");
    // Elegir una opción cierra el menú; pulsar fuera, también.
    closeAll(e.target.closest?.(".menu-list button") ? null : menu);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = document.querySelector("details.menu[open]");
    if (!open) return;
    open.open = false;
    open.querySelector("summary")?.focus();
  });
}

export function initPhases() {
  document.querySelector('.phases [data-phase="setup"]')?.addEventListener("click", () => {
    if (currentPhase() !== "setup") document.dispatchEvent(new CustomEvent("zt:preview"));
  });
  document.querySelector('.phases [data-phase="review"]')?.addEventListener("click", () => {
    if (currentPhase() !== "review") showBookReview();
  });
  document.querySelector('.phases [data-phase="download"]')?.addEventListener("click", () => {
    if (currentPhase() !== "review") showBookReview();
    $("btnDownloadAll")?.focus();
    ui.status.textContent = "Pulsa «📦 Descargar todo (.zip)»: PDF, portada, fichas y receta juntos";
  });
  if (ui.previewInner) new MutationObserver(refreshPhases).observe(ui.previewInner, { childList: true });
  document.addEventListener("zt:book", refreshPhases);
  let hide = 0;
  const tone = () => {
    const t = ui.status.textContent.trim();
    ui.status.dataset.tone = t.startsWith("✗") ? "error" : t.startsWith("⚠") ? "warn" : "";
    // En la revisión, un «✓ hecho» se retira solo para no tapar páginas; los avisos se quedan.
    clearTimeout(hide);
    ui.status.classList.remove("idle");
    if (t.startsWith("✓")) hide = setTimeout(() => ui.status.classList.toggle("idle", document.body.dataset.phase === "review"), 7000);
  };
  if (ui.status) new MutationObserver(tone).observe(ui.status, { childList: true, characterData: true, subtree: true });
  initMenus();
  refreshPhases();
}
