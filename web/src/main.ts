// Grand Theft Fail: one page, one payload. Renders /api/standings.json client-side.
// Falls back to the placeholder mock when the API is not there (or with ?mock).

import type { Standings } from "../../src/types/standings.ts";
import type { SortKey } from "./copy.ts";
import { agoMins } from "./format.ts";
import { ASC_DEFAULT, censusPopover, desk, dotCard, footer, header, leaders, rulesPopover, standings, ticker, watcherPopover, type ViewState } from "./view.ts";

const API_URL = (import.meta.env.VITE_STANDINGS_URL as string | undefined) ?? "/api/standings.json";
const MOCK_URL = "/standings.mock.json";
const REFRESH_MS = 15 * 60 * 1000;
const NARROW = window.matchMedia("(max-width: 759.98px)");
const THEME_KEY = "gtf-theme";

const app = document.getElementById("app")!;
let data: Standings | null = null;
const view: ViewState = { sortKey: "rank", sortDir: 1, usingMock: false, theme: "light" };

type PopKind = "watcher" | "rules" | "census";
let pop: { kind: PopKind; id: string; trigger: HTMLElement | null; el: HTMLElement; scrim: HTMLElement } | null = null;
let tipEl: HTMLElement | null = null;
let tipFor: Element | null = null;
let pinnedDot: string | null = null;

// ---------- data ----------

async function fetchJson(url: string): Promise<Standings> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Standings;
}

async function load(): Promise<void> {
  const forceMock = new URLSearchParams(location.search).has("mock");
  try {
    if (forceMock) throw new Error("mock requested");
    data = await fetchJson(API_URL);
    view.usingMock = false;
  } catch {
    try {
      data = await fetchJson(MOCK_URL);
      view.usingMock = true;
    } catch {
      if (!data) app.innerHTML = `<p class="loading">The league table could not be loaded. The referee has been notified, and is a cron job.</p>`;
      return;
    }
  }
  render();
}

// ---------- theme ----------

function storedTheme(): "light" | "dark" | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
}

function applyTheme(t: "light" | "dark") {
  view.theme = t;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#0F0B18" : "#F4F2EE");
}

function initTheme() {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  applyTheme(storedTheme() ?? (mq.matches ? "dark" : "light"));
  mq.addEventListener("change", (e) => {
    if (storedTheme()) return;
    applyTheme(e.matches ? "dark" : "light");
    swapThemeButton(false);
  });
}

function toggleTheme() {
  const next = view.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* private mode: in-memory only */
  }
  applyTheme(next);
  swapThemeButton(true);
}

/** Only the toggle's icon and label change; the rest of the DOM (and focus) stays put. */
function swapThemeButton(focus: boolean) {
  const btn = document.querySelector<HTMLElement>("[data-theme-toggle]");
  if (!data || !btn) return;
  const tmp = document.createElement("div");
  tmp.innerHTML = header(data, view);
  const fresh = tmp.querySelector<HTMLElement>("[data-theme-toggle]")!;
  btn.replaceWith(fresh);
  if (focus) fresh.focus();
}

// ---------- render ----------

function render() {
  if (!data) return;
  const scrollY = window.scrollY;
  hideTip();
  app.innerHTML = `${header(data, view)}${ticker(data)}<main class="main">${desk(data)}${standings(data, view)}${leaders(data)}</main>${footer(view)}`;
  window.scrollTo(0, scrollY);
}

function renderStandings(focusKey?: SortKey) {
  if (!data) return;
  const old = app.querySelector('[data-sec="standings"]');
  if (!old) return render();
  const tmp = document.createElement("div");
  tmp.innerHTML = standings(data, view);
  old.replaceWith(tmp.firstElementChild!);
  if (focusKey) app.querySelector<HTMLElement>(`[data-sort="${focusKey}"]`)?.focus();
}

function sortBy(key: SortKey) {
  if (view.sortKey === key) view.sortDir = view.sortDir === 1 ? -1 : 1;
  else {
    view.sortKey = key;
    view.sortDir = ASC_DEFAULT.has(key) ? 1 : -1;
  }
  hideTip();
  renderStandings(key);
}

function tickChecked() {
  const el = app.querySelector("[data-checked]");
  if (el && data) el.textContent = agoMins((Date.now() - Date.parse(data.last_check_at)) / 60_000);
}

// ---------- popovers: anchored on desktop, bottom sheets under 760px ----------

const POP_WIDTH: Record<PopKind, number> = { watcher: 920, rules: 440, census: 480 };

function openPopover(kind: PopKind, id: string, trigger: HTMLElement | null) {
  if (!data) return;
  const w = kind === "watcher" ? data.watchers.find((x) => x.id === id) : null;
  if (kind === "watcher" && !w) return;
  closePopover(false);
  hideTip();
  hideDot(true);

  const html = kind === "watcher" ? watcherPopover(data, w!) : kind === "rules" ? rulesPopover(data) : censusPopover(data);
  const label = kind === "watcher" ? "Club card" : kind === "rules" ? "Official Rulebook" : "League Census";
  const sheet = NARROW.matches;

  const scrim = document.createElement("button");
  scrim.type = "button";
  scrim.className = `scrim${sheet ? " scrim-sheet" : ""}`;
  scrim.setAttribute("aria-label", "Close");
  scrim.tabIndex = -1;

  const el = document.createElement("div");
  el.className = `pop pop-${kind}${sheet ? " sheet" : ""}`;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", label);
  el.tabIndex = -1;
  el.innerHTML = (sheet ? `<div class="grab" data-grab><span aria-hidden="true"></span></div>` : "") + html;

  document.body.append(scrim, el);
  pop = { kind, id, trigger, el, scrim };
  if (sheet) {
    document.documentElement.classList.add("sheet-open");
    enableSwipe(el);
  } else {
    el.style.width = `${Math.min(POP_WIDTH[kind], document.documentElement.clientWidth - 24)}px`;
    place(el, trigger);
  }
  el.focus({ preventScroll: true });
}

/** Below the trigger; above it if it only fits there. */
function place(el: HTMLElement, trigger: HTMLElement | null) {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const W = el.offsetWidth;
  const h = el.offsetHeight;
  const a = trigger?.getBoundingClientRect() ?? new DOMRect(vw / 2, 140, 0, 0);
  let left = a.width > 500 ? a.left + 48 : a.left + a.width / 2 - W / 2;
  left = Math.max(12, Math.min(left, vw - W - 12));
  let top: number;
  if (a.bottom + 8 + h <= vh - 12) top = a.bottom + 8;
  else if (a.top - 8 - h >= 12) top = a.top - 8 - h;
  // Taller than the space either side: hang it below a trigger in the top half (the page scrolls to the rest),
  // otherwise start it near the top of the viewport.
  else top = a.top < vh / 2 ? a.bottom + 8 : Math.max(12, vh - h - 12);
  el.style.left = `${Math.round(left + window.scrollX)}px`;
  el.style.top = `${Math.round(top + window.scrollY)}px`;
}

function closePopover(restoreFocus = true) {
  if (!pop) return;
  const { el, scrim, trigger } = pop;
  pop = null;
  el.remove();
  scrim.remove();
  hideTip();
  document.documentElement.classList.remove("sheet-open");
  if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
}

function enableSwipe(el: HTMLElement) {
  const grab = el.querySelector<HTMLElement>("[data-grab]");
  if (!grab) return;
  let y0: number | null = null;
  grab.addEventListener("touchstart", (e) => (y0 = e.touches[0]?.clientY ?? null), { passive: true });
  grab.addEventListener(
    "touchmove",
    (e) => {
      if (y0 == null) return;
      el.style.transform = `translateY(${Math.max(0, (e.touches[0]?.clientY ?? y0) - y0)}px)`;
    },
    { passive: true },
  );
  grab.addEventListener("touchend", (e) => {
    const y = e.changedTouches[0]?.clientY;
    const swiped = y0 != null && y != null && y - y0 > 60;
    y0 = null;
    if (swiped) closePopover();
    else el.style.transform = "";
  });
}

/** Keep Tab inside an open popover. */
function trapFocus(e: KeyboardEvent) {
  if (!pop || e.key !== "Tab") return;
  const items = [...pop.el.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")].filter((x) => x.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || active === pop.el)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}

// ---------- tooltips (stat labels) ----------

function showTip(target: Element) {
  const text = target.getAttribute("data-tip");
  if (!text) return;
  if (tipFor === target && tipEl && !tipEl.hidden) return;
  if (!tipEl) {
    tipEl = document.createElement("div");
    tipEl.className = "tip";
    tipEl.setAttribute("role", "tooltip");
    tipEl.id = "gtf-tip";
    document.body.append(tipEl);
  }
  tipFor?.removeAttribute("aria-describedby");
  tipFor = target;
  target.setAttribute("aria-describedby", "gtf-tip");
  tipEl.textContent = text;
  tipEl.hidden = false;
  const r = target.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const left = Math.max(8, Math.min(r.left, vw - tipEl.offsetWidth - 8));
  let top = r.bottom + 6;
  if (top + tipEl.offsetHeight > window.innerHeight - 8) top = r.top - tipEl.offsetHeight - 6;
  tipEl.style.left = `${Math.round(left + window.scrollX)}px`;
  tipEl.style.top = `${Math.round(top + window.scrollY)}px`;
}

function hideTip() {
  if (tipEl) tipEl.hidden = true;
  tipFor?.removeAttribute("aria-describedby");
  tipFor = null;
}

// ---------- strip-plot dots ----------

function showDot(btn: HTMLElement) {
  const w = data?.watchers.find((x) => x.id === btn.dataset.dot);
  const strip = btn.closest<HTMLElement>("[data-strip]");
  const card = strip?.querySelector<HTMLElement>(".dot-card");
  if (!w || !strip || !card) return;
  strip.querySelectorAll(".pdot.sel").forEach((x) => x.classList.remove("sel"));
  btn.classList.add("sel");
  card.innerHTML = dotCard(w);
  card.hidden = false;
  const p = Math.max(0, Math.min(100, w.leader_completion_pct ?? 0));
  const top = parseFloat(btn.style.top) || 0;
  card.style.left = `${p}%`;
  card.style.bottom = `${strip.offsetHeight - top + 6}px`;
  card.style.transform = p > 70 ? "translateX(-88%)" : p < 30 ? "translateX(-12%)" : "translateX(-50%)";
}

function hideDot(force = false) {
  if (pinnedDot && !force) return;
  pinnedDot = null;
  app.querySelectorAll(".pdot.sel").forEach((x) => x.classList.remove("sel"));
  const card = app.querySelector<HTMLElement>(".dot-card");
  if (card) card.hidden = true;
}

// ---------- events ----------

document.addEventListener("click", (e) => {
  const t = e.target as Element;
  if (t.closest("a[href]")) return; // site names open the site, nothing else
  if (pop && (t === pop.scrim || t.closest("[data-close]"))) return closePopover();

  const sortBtn = t.closest<HTMLElement>("[data-sort]");
  if (sortBtn) return sortBy(sortBtn.dataset.sort as SortKey);
  const opener = t.closest<HTMLElement>("[data-open]");
  if (opener) return openPopover(opener.dataset.open as PopKind, "", opener);
  const club = t.closest<HTMLElement>("[data-watcher]");
  if (club) return openPopover("watcher", club.dataset.watcher!, club);
  if (t.closest("[data-theme-toggle]")) return toggleTheme();

  const dot = t.closest<HTMLElement>("[data-dot]");
  if (dot) {
    const same = pinnedDot === dot.dataset.dot;
    hideDot(true);
    if (!same) {
      pinnedDot = dot.dataset.dot!;
      showDot(dot);
    }
    return;
  }
  if (pinnedDot) hideDot(true);

  // Tapping a stat label toggles its definition (touch has no hover).
  const tip = t.closest("button.tip-btn[data-tip]");
  if (tip) {
    if (lastPointer === "mouse") showTip(tip);
    else if (tipFor === tip && tipEl && !tipEl.hidden) hideTip();
    else showTip(tip);
  } else hideTip();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (tipEl && !tipEl.hidden) hideTip();
    if (app.querySelector(".pdot.sel")) hideDot(true);
    if (pop) closePopover();
    return;
  }
  trapFocus(e);
});

// Touch screens fire synthetic mouseovers before the click; hover behaviour is for real mice only.
let lastPointer = "mouse";
document.addEventListener("pointerdown", (e) => (lastPointer = e.pointerType), { capture: true, passive: true });

document.addEventListener("mouseover", (e) => {
  if (lastPointer !== "mouse") return;
  const t = e.target as Element;
  const tip = t.closest?.("[data-tip]");
  if (tip) showTip(tip);
  else if (tipFor && !(tipFor as HTMLElement).matches(":focus-visible")) hideTip();
  const dot = t.closest?.<HTMLElement>("[data-dot]");
  if (dot && !pinnedDot) showDot(dot);
});

document.addEventListener("mouseout", (e) => {
  const t = e.target as Element;
  const to = e.relatedTarget as Element | null;
  if (t.closest?.("[data-dot]") && !to?.closest?.("[data-dot]")) hideDot();
});

document.addEventListener("focusin", (e) => {
  const t = e.target as Element;
  if (t.matches("[data-tip]") && t.matches(":focus-visible")) showTip(t);
  else if (tipFor && tipFor !== t) hideTip();
  if (t.matches("[data-dot]")) showDot(t as HTMLElement);
});

document.addEventListener("focusout", (e) => {
  const t = e.target as Element;
  if (t.matches("[data-dot]") && !pinnedDot) hideDot();
});

window.addEventListener("scroll", () => tipEl && !tipEl.hidden && hideTip(), { passive: true, capture: true });
window.addEventListener("resize", () => {
  hideTip();
  if (!pop) return;
  // Crossing the breakpoint swaps sheet and anchored popover.
  const isSheet = pop.el.classList.contains("sheet");
  if (isSheet !== NARROW.matches) openPopover(pop.kind, pop.id, pop.trigger);
  else if (!isSheet) {
    pop.el.style.width = `${Math.min(POP_WIDTH[pop.kind], document.documentElement.clientWidth - 24)}px`;
    place(pop.el, pop.trigger?.isConnected ? pop.trigger : null);
  }
});

// ---------- boot ----------

initTheme();
void load();
setInterval(tickChecked, 60_000);
setInterval(() => {
  // Don't swap the page out from under an open card; try again next round.
  if (!pop && document.visibilityState === "visible") void load();
}, REFRESH_MS);
