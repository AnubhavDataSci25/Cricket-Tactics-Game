import "./ui-banners.css";

const BANNER_META = {
  SIX: {
    label: "SIX!",
    kicker: "MAXIMUM",
    defaultSub: "6 RUNS",
    duration: 1800,
    position: "center",
    className: "ct-banner--six",
    sparkles: true,
  },
  FOUR: {
    label: "FOUR!",
    kicker: "BOUNDARY",
    defaultSub: "4 RUNS",
    duration: 1800,
    position: "center",
    className: "ct-banner--four",
    sheen: true,
  },
  WICKET: {
    label: "WICKET!",
    kicker: "OUT",
    defaultSub: "DISMISSAL",
    duration: 1800,
    position: "center",
    className: "ct-banner--wicket",
  },
  WIDE: {
    label: "WIDE!",
    kicker: "EXTRA",
    defaultSub: "+1 EXTRA",
    duration: 1200,
    position: "bottom",
    className: "ct-banner--wide",
  },
  WIN: {
    label: "VICTORY!",
    kicker: "MATCH CHAMPION",
    defaultSub: "YOU WON THE MATCH",
    duration: 4200,
    position: "center",
    className: "ct-banner--win",
    sparkles: true,
    sheen: true,
  },
  LOSS: {
    label: "MATCH OVER",
    kicker: "FULL TIME",
    defaultSub: "BETTER LUCK NEXT MATCH",
    duration: 3800,
    position: "center",
    className: "ct-banner--loss",
  },
  TIE: {
    label: "MATCH TIED!",
    kicker: "FULL TIME",
    defaultSub: "SCORES LEVEL",
    duration: 3800,
    position: "center",
    className: "ct-banner--tie",
    sheen: true,
  },
};

const SPARKLE_VECTORS = [
  { tx: "-148px", ty: "-54px", rot: "145deg", d: "0.04s" },
  { tx: "-110px", ty: "-82px", rot: "-120deg", d: "0.08s" },
  { tx: "-48px", ty: "-96px", rot: "160deg", d: "0.02s" },
  { tx: "46px", ty: "-94px", rot: "-150deg", d: "0.06s" },
  { tx: "118px", ty: "-76px", rot: "130deg", d: "0.03s" },
  { tx: "152px", ty: "-40px", rot: "-170deg", d: "0.09s" },
  { tx: "-140px", ty: "48px", rot: "115deg", d: "0.07s" },
  { tx: "-74px", ty: "76px", rot: "-140deg", d: "0.05s" },
  { tx: "82px", ty: "74px", rot: "165deg", d: "0.04s" },
  { tx: "142px", ty: "44px", rot: "-110deg", d: "0.08s" },
];

const DEBOUNCE_MS = 220;
const MAX_QUEUE = 3;

let layerEl = null;
let activeTimer = null;
let activeType = null;
let lastTriggerType = null;
let lastTriggerAt = 0;
let queue = [];

function normalizeType(type) {
  if (typeof type !== "string") return null;
  const key = type.trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(BANNER_META, key) ? key : null;
}

function ensureLayer() {
  if (layerEl && layerEl.isConnected) return layerEl;
  const host = document.querySelector(".scene") || document.body;
  const el = document.createElement("div");
  el.className = "ct-banner-layer";
  el.setAttribute("aria-live", "polite");
  el.setAttribute("aria-atomic", "true");
  host.appendChild(el);
  layerEl = el;
  return layerEl;
}

/**
 * Mount the banner overlay container inside a specific element (e.g. `.scene`).
 * Calling this again with the same connected element is a no-op.
 */
export function mountEventBanners(host) {
  if (!host) return null;
  if (layerEl && layerEl.parentElement === host && layerEl.isConnected) {
    return layerEl;
  }
  destroyEventBanners();
  const el = document.createElement("div");
  el.className = "ct-banner-layer";
  el.setAttribute("aria-live", "polite");
  el.setAttribute("aria-atomic", "true");
  host.appendChild(el);
  layerEl = el;
  return layerEl;
}

function buildBannerElement(meta, subtitle) {
  const wrap = document.createElement("div");
  wrap.className = `ct-banner ${meta.className}`;
  wrap.setAttribute("role", "status");

  const clip = document.createElement("div");
  clip.className = "ct-banner-clip";

  if (meta.kicker) {
    const kicker = document.createElement("span");
    kicker.className = "ct-banner-kicker";
    kicker.textContent = meta.kicker;
    clip.appendChild(kicker);
  }

  const label = document.createElement("span");
  label.className = "ct-banner-label";
  label.textContent = meta.label;
  clip.appendChild(label);

  const subText =
    typeof subtitle === "string" ? subtitle.trim() : meta.defaultSub;
  if (subText) {
    const sub = document.createElement("span");
    sub.className = "ct-banner-sub";
    sub.textContent = subText;
    clip.appendChild(sub);
  }

  if (meta.sheen) {
    const sheen = document.createElement("span");
    sheen.className = "ct-banner-sheen";
    sheen.setAttribute("aria-hidden", "true");
    clip.appendChild(sheen);
  }

  wrap.appendChild(clip);

  if (meta.sparkles) {
    const burst = document.createElement("div");
    burst.className = "ct-sparkles";
    burst.setAttribute("aria-hidden", "true");
    for (const v of SPARKLE_VECTORS) {
      const s = document.createElement("span");
      s.className = "ct-sparkle";
      s.style.setProperty("--tx", v.tx);
      s.style.setProperty("--ty", v.ty);
      s.style.setProperty("--rot", v.rot);
      s.style.setProperty("--d", v.d);
      burst.appendChild(s);
    }
    wrap.appendChild(burst);
  }

  return wrap;
}

function playNext() {
  if (!queue.length) {
    activeType = null;
    if (layerEl) {
      layerEl.classList.remove("ct-pos-bottom");
      layerEl.textContent = "";
    }
    return;
  }

  const item = queue.shift();
  const meta = BANNER_META[item.type];
  const container = ensureLayer();
  if (!container) return;

  activeType = item.type;
  container.classList.toggle("ct-pos-bottom", meta.position === "bottom");
  container.textContent = "";
  container.appendChild(buildBannerElement(meta, item.subtitle));

  activeTimer = window.setTimeout(() => {
    activeTimer = null;
    playNext();
  }, meta.duration);
}

/**
 * Show a TV-broadcast style pop-up banner for a cricket event.
 * Uses a debounce guard + bounded queue so rapid events never overlap or stick.
 *
 * @param {'SIX' | 'FOUR' | 'WICKET' | 'WIDE'} type
 * @param {string} [optionalSubtitle]
 */
export function showEventBanner(type, optionalSubtitle) {
  const normalized = normalizeType(type);
  if (!normalized) return;

  const now = performance.now();
  if (lastTriggerType === normalized && now - lastTriggerAt < DEBOUNCE_MS) {
    return;
  }
  lastTriggerType = normalized;
  lastTriggerAt = now;

  if (queue.length >= MAX_QUEUE) {
    queue.shift();
  }
  queue.push({ type: normalized, subtitle: optionalSubtitle });

  if (activeTimer === null && activeType === null) {
    playNext();
  }
}

/**
 * Immediately dismiss any active banner, clear pending queue, and cancel timers.
 * Call this on match restart or innings reset.
 */
export function clearEventBanners() {
  if (activeTimer !== null) {
    window.clearTimeout(activeTimer);
    activeTimer = null;
  }
  activeType = null;
  lastTriggerType = null;
  lastTriggerAt = 0;
  queue = [];
  if (layerEl) {
    layerEl.classList.remove("ct-pos-bottom");
    layerEl.textContent = "";
  }
}

/**
 * Clear timers and remove the banner overlay element from the DOM.
 */
export function destroyEventBanners() {
  clearEventBanners();
  if (layerEl && layerEl.parentElement) {
    layerEl.parentElement.removeChild(layerEl);
  }
  layerEl = null;
}

if (typeof window !== "undefined") {
  window.showEventBanner = showEventBanner;
  window.clearEventBanners = clearEventBanners;
}
