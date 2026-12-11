const state = {
  data: null,
  network: null,
  activeView: "unified", // unified | walls | single | watchlist | history
  activeSingleChart: "melon_top100",
  unifiedFilter: "all",
  matrixSort: "score", // "score" | chartId
  matrixMode: "ledger", // "ledger" | "heatmap"
  wallsGroup: "ichart",
  searchQuery: "",
  deferredInstallPrompt: null,
};

const MATRIX_COLS = [
  "melon_top100",
  "genie",
  "flo",
  "bugs",
  "vibe",
  "youtube_kr",
  "circle",
  "melon_hot100",
  "spotify_kr",
  "apple_kr",
];

const ICHART_COLS = ["melon_top100", "genie", "flo", "bugs", "vibe"];

const ICONS = {
  play: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4.5l14 7.5-14 7.5V4.5z"/></svg>`,
  xray: `<svg class="ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>`,
  star: `<svg class="ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l2.85 5.77 6.37.93-4.61 4.49 1.09 6.34L12 17.33l-5.7 3 1.09-6.34-4.61-4.49 6.37-.93L12 2.8z"/></svg>`,
  external: `<svg class="ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M9 7h8v8"/></svg>`,
  close: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>`,
  copy: `<svg class="ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  check: `<svg class="ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>`,
  globe: `<svg class="ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>`,
  phone: `<svg class="ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/></svg>`,
};

const FALLBACK_COVER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
      <rect width="120" height="120" fill="#131620"/>
      <rect x="8" y="8" width="104" height="104" fill="none" stroke="#ffffff" stroke-opacity="0.08"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#6b748d" font-family="sans-serif" font-size="32" font-weight="700">음</text>
    </svg>`
  );

function esc(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function coverSrc(url) {
  return url && url.trim() ? url : FALLBACK_COVER;
}

function formatChangeHtml(type, val) {
  if (type === "new") return `<span class="chg-sub chg-new">NEW</span>`;
  if (type === "up") return `<span class="chg-sub chg-up">▲${Math.abs(val || 1)}</span>`;
  if (type === "down") return `<span class="chg-sub chg-down">▼${Math.abs(val || 1)}</span>`;
  return `<span class="chg-sub chg-same">—</span>`;
}

function rankTierClass(rk) {
  if (rk === 1) return "rk-tier-1";
  if (rk <= 3) return "rk-tier-3";
  if (rk <= 10) return "rk-tier-10";
  if (rk <= 50) return "rk-tier-50";
  return "rk-tier-100";
}

function matchesQuery(title, artist, album, q) {
  if (!q) return true;
  const needle = q.toLowerCase().trim();
  return (
    (title && title.toLowerCase().includes(needle)) ||
    (artist && artist.toLowerCase().includes(needle)) ||
    (album && album.toLowerCase().includes(needle))
  );
}

/* =========================================================
   TOAST NOTIFICATION ENGINE
   ========================================================= */
function showToast(message, tone = "jade") {
  const region = document.getElementById("toastRegion");
  if (!region) return;
  const item = document.createElement("div");
  item.className = `toast-item ${tone === "gold" ? "is-gold" : ""}`;
  item.innerHTML = `<span class="toast-bar" aria-hidden="true"></span><span>${esc(message)}</span>`;
  region.appendChild(item);

  setTimeout(() => {
    item.classList.add("is-leaving");
    setTimeout(() => item.remove(), 240);
  }, 2600);
}

/* =========================================================
   MODAL LIFECYCLE
   ========================================================= */
function openModalEl(modal) {
  if (!modal) return;
  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeModalEl(modal) {
  if (!modal) return;
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
  if (!document.querySelector(".modal-backdrop.is-open")) {
    document.body.style.overflow = "";
  }
}

function closeAllModals() {
  document.querySelectorAll(".modal-backdrop.is-open").forEach((m) => closeModalEl(m));
}

/* =========================================================
   SUBTLE POINTER SPOTLIGHT & ARTWORK TILT
   ========================================================= */
function initInteractiveSurfaces() {
  document.addEventListener(
    "pointermove",
    (e) => {
      const surface = e.target.closest?.(".spotlight-surface");
      if (!surface) return;
      const rect = surface.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      surface.style.setProperty("--mx", `${x}px`);
      surface.style.setProperty("--my", `${y}px`);

      if (surface.id === "spotlightCard") {
        const nx = x / rect.width - 0.5;
        const ny = y / rect.height - 0.5;
        surface.style.setProperty("--tilt-x", `${(-ny * 7).toFixed(2)}deg`);
        surface.style.setProperty("--tilt-y", `${(nx * 8).toFixed(2)}deg`);
      }
    },
    { passive: true }
  );

  const spotCard = document.getElementById("spotlightCard");
  spotCard?.addEventListener("pointerleave", () => {
    spotCard.style.setProperty("--tilt-x", "0deg");
    spotCard.style.setProperty("--tilt-y", "0deg");
  });
}

/* =========================================================
   SLIDING TAB INDICATOR
   ========================================================= */
function updateModeTabSlider() {
  const nav = document.getElementById("modeTabs");
  const slider = document.getElementById("modeTabSlider");
  if (!nav || !slider) return;
  const active = nav.querySelector(".mode-tab.active");
  if (!active) return;

  const left = active.offsetLeft;
  const width = active.offsetWidth;
  if (width <= 0) return;

  slider.style.opacity = "1";
  slider.style.width = `${width}px`;
  slider.style.transform = `translate3d(${left}px, 0, 0)`;
}

/* =========================================================
   FLOATING NAVBAR INTERSECTION OBSERVER
   ========================================================= */
function initNavbarScrollObserver() {
  const sentinel = document.getElementById("navSentinel");
  const topbar = document.getElementById("topbarShell");
  if (!sentinel || !topbar || !("IntersectionObserver" in window)) return;

  const io = new IntersectionObserver(
    ([entry]) => {
      topbar.classList.toggle("is-scrolled", !entry.isIntersecting);
    },
    { threshold: 0 }
  );
  io.observe(sentinel);
}

/* =========================================================
   SEOUL (KST) CLOCK + HOURLY PROGRESS
   ========================================================= */
function updateKstClock() {
  const now = new Date();
  const kstTime = new Date(now.getTime() + 9 * 3600 * 1000);
  const hh = pad2(kstTime.getUTCHours());
  const mm = pad2(kstTime.getUTCMinutes());
  const ss = pad2(kstTime.getUTCSeconds());

  const el = document.getElementById("kstClock");
  if (el) el.textContent = `${hh}:${mm}:${ss}`;

  const mins = kstTime.getUTCMinutes();
  const secs = kstTime.getUTCSeconds();
  const minsLeft = 59 - mins;
  const secsLeft = 59 - secs;

  const nextEl = document.getElementById("kstNextDrop");
  if (nextEl) {
    nextEl.textContent = `-${minsLeft}m ${pad2(secsLeft)}s`;
  }

  const fillEl = document.getElementById("kstProgressFill");
  if (fillEl) {
    const pct = ((mins * 60 + secs) / 3600) * 100;
    fillEl.style.width = `${pct.toFixed(1)}%`;
  }
}

/* =========================================================
   DATA FETCH
   ========================================================= */
async function loadCharts(forceRefresh = false) {
  const btn = document.getElementById("refreshBtn");
  btn.disabled = true;
  btn.classList.add("spinning");
  if (forceRefresh) {
    window.KChartGrid?.pulseCenter("gold");
  }
  try {
    const res = await fetch(forceRefresh ? "/api/refresh" : "/api/charts", {
      method: forceRefresh ? "POST" : "GET",
    });
    const json = await res.json();
    state.data = json;
    renderAll();
    if (forceRefresh) {
      const okCount = Object.values(json.charts || {}).filter((c) => c.count > 0).length;
      showToast(`Sincronizado (${okCount}/10 paradas ativas)`);
    }
  } catch (err) {
    document.getElementById("lastUpdatedText").textContent =
      "Erro ao conectar com o servidor: " + err.message;
    if (forceRefresh) {
      showToast("Falha ao sincronizar com o servidor", "gold");
    }
  } finally {
    btn.disabled = false;
    btn.classList.remove("spinning");
  }
}

/* =========================================================
   QUIET INLINE STATUS TICKER (ZERO BLINKING DOTS / PILLS)
   ========================================================= */
function renderStatusStrip() {
  const d = state.data;
  if (!d) return;
  const okCount = Object.values(d.charts).filter((c) => c.count > 0).length;
  document.getElementById("lastUpdatedText").innerHTML =
    `SYNC <strong>${esc(d.updatedAtLocal)}</strong> · <strong>${okCount}/10</strong> ATIVAS`;

  const ledgerEl = document.getElementById("platformHealthPills");
  ledgerEl.innerHTML = MATRIX_COLS.map((cid) => {
    const c = d.charts[cid];
    if (!c) return "";
    const ok = c.count > 0;
    return `<button type="button" class="health-link ${ok ? "" : "is-down"}" data-openchart="${cid}" title="${esc(c.meta.name)}: ${c.count} faixas (${c.latencyMs}ms)">
      <span>${esc(c.meta.badge)}</span>
      <span class="health-link-count">${c.count}</span>
    </button>`;
  }).join("");

  ledgerEl.querySelectorAll("[data-openchart]").forEach((el) => {
    el.addEventListener("click", () => switchToSingleChart(el.dataset.openchart));
  });
}

/* =========================================================
   EDITORIAL HERO: VINYL SLEEVE SPOTLIGHT + 10-PLATFORM LEDGER
   ========================================================= */
function renderHero() {
  const d = state.data;
  if (!d || !d.unified) return;
  const uItems = d.unified.items || [];
  const heroSong = d.unified.allKillSong || d.unified.nearAkSong || uItems[0];
  const spotEl = document.getElementById("spotlightCard");

  if (heroSong) {
    let stampClass = "leader";
    let stampText = "LÍDER UNIFICADO";
    if (heroSong.akStatus === "ALL-KILL") {
      stampClass = "all-kill";
      stampText = "ALL-KILL · 5/5 iCHART";
    } else if (heroSong.akStatus === "NEAR-AK") {
      stampClass = "near-ak";
      stampText = `QUASE ALL-KILL · ${heroSong.ichartOnes}/5`;
    }

    const ledgerCells = MATRIX_COLS.map((cid) => {
      const rk = heroSong.ranks[cid];
      const meta = d.charts[cid]?.meta;
      const shortName = (meta?.badge || cid)
        .replace("YOUTUBE", "YT KR")
        .replace("SPOTIFY", "SPOTIFY")
        .replace("HOT100", "HOT 100");
      const color = rk != null ? meta?.color || "#e8b858" : "rgba(255,255,255,0.12)";
      return `<button type="button" class="spot-ledger-cell ${rk === 1 ? "is-one" : ""}" style="--plat-color:${color}" data-jumpplat="${cid}" title="Abrir ${esc(meta?.name || shortName)}">
        <span class="spot-ledger-name">${esc(shortName)}</span>
        <span class="spot-ledger-rank">${rk != null ? pad2(rk) : "—"}</span>
      </button>`;
    }).join("");

    const cover = coverSrc(heroSong.image);
    const scorePct = Math.max(8, Math.min(100, (heroSong.score / 1000) * 100));

    spotEl.innerHTML = `
      <div class="spot-header-band">
        <span class="spot-stamp ${stampClass}">${esc(stampText)}</span>
        <span class="spot-rank-code">N.º ${pad2(heroSong.unifiedRank)} GERAL</span>
      </div>

      <div class="spot-body">
        <div class="spot-record-stage">
          <div class="vinyl-sleeve-wrap" aria-hidden="true">
            <div class="vinyl-disc"></div>
            <img class="spot-cover" src="${esc(cover)}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
          </div>
          <div class="spot-info">
            <div class="spot-title">${esc(heroSong.title)}</div>
            <div class="spot-artist">${esc(heroSong.artist)}</div>
            <div class="spot-score-readout">
              <div>
                <span class="spot-score-num">${heroSong.score.toFixed(1)}</span>
                <span class="spot-score-unit">/ 1000 PTS</span>
              </div>
              <span class="spot-charts-meta">${heroSong.chartsCount}/10 CHARTS</span>
            </div>
            <div class="spot-score-meter" aria-hidden="true">
              <div class="spot-score-meter-fill" style="width:${scorePct.toFixed(1)}%"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="spot-ledger">${ledgerCells}</div>

      <div class="spot-footer-actions">
        <a class="btn-yt-hero" href="${esc(heroSong.ytUrl)}" target="_blank" rel="noopener">
          <span>Ouvir no YouTube</span>
          ${ICONS.external}
        </a>
        <button type="button" class="btn-xray-hero" id="heroXrayBtn">
          ${ICONS.xray}
          <span>Raio-X</span>
        </button>
      </div>
    `;

    document.getElementById("heroXrayBtn")?.addEventListener("click", () => openSongModal(heroSong));
    spotEl.querySelectorAll("[data-jumpplat]").forEach((btn) => {
      btn.addEventListener("click", () => switchToSingleChart(btn.dataset.jumpplat));
    });
  } else {
    spotEl.innerHTML = `<div class="empty-state">Aguardando primeira coleta dos charts coreanos...</div>`;
  }

  // Seamless 10-Platform Architectural Hairline Matrix (Zero AI Boxes)
  const leadersEl = document.getElementById("leadersGrid");
  leadersEl.innerHTML = (d.unified.leaders || [])
    .map((ldr, idx) => {
      const s = ldr.song;
      const num = pad2(idx + 1);
      if (!s) {
        return `<div class="leader-tile stagger-item" style="--plat-color:${ldr.color};--stagger:${idx}" data-openchart="${ldr.chartId}">
          <span class="leader-watermark" aria-hidden="true">${num}</span>
          <div class="leader-tile-top">
            <span class="leader-plat-label"><span class="plat-ink-bar"></span>${esc(ldr.badge)}</span>
            <span class="leader-arrow">—</span>
          </div>
          <div style="font-size:12px;color:var(--text-dim)">Indisponível</div>
        </div>`;
      }
      return `<div class="leader-tile stagger-item" style="--plat-color:${ldr.color};--stagger:${idx}" data-openchart="${ldr.chartId}">
        <span class="leader-watermark" aria-hidden="true">${num}</span>
        <div class="leader-tile-top">
          <span class="leader-plat-label"><span class="plat-ink-bar"></span>${esc(ldr.badge)}</span>
          <span class="leader-arrow" aria-hidden="true">↗</span>
        </div>
        <div class="leader-body">
          <img class="leader-img" src="${esc(coverSrc(s.image))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
          <div class="leader-info">
            <div class="leader-song" title="${esc(s.title)}">${esc(s.title)}</div>
            <div class="leader-artist" title="${esc(s.artist)}">${esc(s.artist)}</div>
          </div>
        </div>
      </div>`;
    })
    .join("");

  leadersEl.querySelectorAll("[data-openchart]").forEach((el) => {
    el.addEventListener("click", () => switchToSingleChart(el.dataset.openchart));
  });
}

/* =========================================================
   PLATFORM SELECTOR RIBBON (NO DOTS — VERTICAL INK TICKS)
   ========================================================= */
function renderPlatformBar() {
  const d = state.data;
  if (!d) return;
  const bar = document.getElementById("platformBar");
  bar.innerHTML = MATRIX_COLS.map((cid) => {
    const meta = d.charts[cid]?.meta;
    if (!meta) return "";
    const isAct = state.activeView === "single" && state.activeSingleChart === cid;
    return `<button type="button" class="plat-pill ${isAct ? "active" : ""}" style="--plat-color:${meta.color}" data-pickchart="${cid}" role="tab" aria-selected="${isAct}">
      <span class="plat-ink-bar" style="--plat-color:${meta.color}"></span>
      <span>${esc(meta.name)}</span>
    </button>`;
  }).join("");

  bar.querySelectorAll("[data-pickchart]").forEach((btn) => {
    btn.addEventListener("click", () => switchToSingleChart(btn.dataset.pickchart));
  });
}

/* =========================================================
   SEARCH BANNER
   ========================================================= */
function renderSearchBanner(matchCount) {
  const banner = document.getElementById("searchBanner");
  const clearBtn = document.getElementById("clearSearchBtn");
  const kbd = document.getElementById("searchKbd");
  if (!state.searchQuery) {
    banner.classList.add("hidden");
    clearBtn.classList.add("hidden");
    if (kbd) kbd.classList.remove("hidden");
    return;
  }
  banner.classList.remove("hidden");
  clearBtn.classList.remove("hidden");
  if (kbd) kbd.classList.add("hidden");
  document.getElementById("searchQueryDisplay").textContent = state.searchQuery;
  document.getElementById("searchCountDisplay").textContent =
    matchCount != null ? `(${matchCount})` : "";
}

/* =========================================================
   VIEW 1: UNIFIED MATRIX
   ========================================================= */
function formatMatrixDeltaHtml(type, val) {
  if (type === "new") return `<span class="chg-sub chg-new">NEW</span>`;
  if (type === "up") return `<span class="chg-sub chg-up">▲${Math.abs(val || 1)}</span>`;
  if (type === "down") return `<span class="chg-sub chg-down">▼${Math.abs(val || 1)}</span>`;
  return "";
}

function matrixTierClass(rk) {
  if (rk === 1) return "tier-1";
  if (rk <= 3) return "tier-3";
  if (rk <= 10) return "tier-10";
  if (rk <= 50) return "tier-50";
  return "tier-100";
}

function matrixHeatOpacity(rk) {
  if (rk === 1) return 0.92;
  if (rk <= 3) return 0.56;
  if (rk <= 5) return 0.44;
  if (rk <= 10) return 0.34;
  if (rk <= 25) return 0.22;
  if (rk <= 50) return 0.14;
  return 0.08;
}

function updateMatrixSortHeaders() {
  const table = document.getElementById("unifiedMatrixTable");
  if (!table) return;
  const sortKey = state.matrixSort;
  const statusEl = document.getElementById("matrixSortStatus");

  table.querySelectorAll("thead th.is-sortable").forEach((th) => {
    const active = th.dataset.sort === sortKey;
    th.classList.toggle("is-sorted", active);
  });

  table.querySelectorAll("colgroup col[data-col-idx]").forEach((col) => {
    const th = table.querySelector(`thead th[data-col-idx="${col.dataset.colIdx}"]`);
    col.classList.toggle("is-col-sorted", !!(th && th.dataset.sort === sortKey));
  });

  if (statusEl) {
    if (sortKey === "score") {
      statusEl.textContent = "ORDEM · K-SCORE UNIFICADO";
    } else {
      const name = state.data?.charts?.[sortKey]?.meta?.name || sortKey;
      statusEl.textContent = `ORDEM · ${name.toUpperCase()}`;
    }
  }
}

function initMatrixCrosshair() {
  const table = document.getElementById("unifiedMatrixTable");
  const tbody = document.getElementById("unifiedTableBody");
  if (!table || !tbody) return;

  let activeColIdx = null;

  function setHoverCol(idx) {
    if (idx === activeColIdx) return;
    if (activeColIdx != null) {
      table.querySelector(`colgroup col[data-col-idx="${activeColIdx}"]`)?.classList.remove("is-col-hover");
      table.querySelector(`thead th[data-col-idx="${activeColIdx}"]`)?.classList.remove("is-col-hover");
    }
    activeColIdx = idx;
    if (activeColIdx != null) {
      table.querySelector(`colgroup col[data-col-idx="${activeColIdx}"]`)?.classList.add("is-col-hover");
      table.querySelector(`thead th[data-col-idx="${activeColIdx}"]`)?.classList.add("is-col-hover");
    }
  }

  tbody.addEventListener("pointerover", (e) => {
    const td = e.target.closest?.("td[data-col-idx]");
    setHoverCol(td ? td.dataset.colIdx : null);
  });

  tbody.addEventListener("pointerleave", () => setHoverCol(null));
}

function renderUnifiedTable() {
  const d = state.data;
  if (!d) return;
  let rows = [...(d.unified.items || [])];

  if (state.unifiedFilter === "no1") {
    rows = rows.filter((r) => r.totalOnes >= 1);
  } else if (state.unifiedFilter === "ichart5") {
    rows = rows.filter((r) => r.ichartCount === 5);
  } else if (state.unifiedFilter === "top10") {
    rows = rows.filter((r) => r.avgRank <= 10);
  }

  if (state.searchQuery) {
    rows = rows.filter((r) => matchesQuery(r.title, r.artist, r.album, state.searchQuery));
  }

  // Live sorting by unified K-Score or any individual platform column
  if (state.matrixSort !== "score") {
    const cid = state.matrixSort;
    rows.sort((a, b) => {
      const ra = a.ranks[cid] ?? 9999;
      const rb = b.ranks[cid] ?? 9999;
      if (ra !== rb) return ra - rb;
      return b.score - a.score;
    });
  }

  updateMatrixSortHeaders();

  if (state.activeView === "unified") renderSearchBanner(rows.length);

  const tbody = document.getElementById("unifiedTableBody");
  const mobileWrap = document.getElementById("unifiedMobileCards");

  if (!rows.length) {
    const emptyMsg = `<div class="empty-state">Nenhuma música encontrada para este filtro.</div>`;
    tbody.innerHTML = `<tr><td colspan="14">${emptyMsg}</td></tr>`;
    mobileWrap.innerHTML = emptyMsg;
    return;
  }

  mobileWrap.innerHTML = rows
    .map((u, i) => {
      const displayRk = state.matrixSort === "score" ? u.unifiedRank : i + 1;
      const rkClass = displayRk <= 3 ? `rk-${displayRk}` : "";
      let badgeTag = "";
      if (u.akStatus === "ALL-KILL") badgeTag = `<span class="stamp-ak">ALL-KILL</span>`;
      else if (u.akStatus === "NEAR-AK") badgeTag = `<span class="stamp-ak">${u.ichartOnes}/5 #1</span>`;
      else if (u.totalOnes >= 1) badgeTag = `<span class="stamp-no1">#1</span>`;

      const pillsHtml = MATRIX_COLS.filter((cid) => u.ranks[cid] != null)
        .map((cid) => {
          const rk = u.ranks[cid];
          const badge = d.charts[cid]?.meta?.badge || cid;
          return `<span class="mpill ${rankTierClass(rk)}">${esc(badge)} <strong>#${rk}</strong></span>`;
        })
        .join("");

      const stagger = i < 12 ? "stagger-item" : "";
      return `<div class="msong-card ${stagger}" style="--stagger:${Math.min(i, 12)}" data-xray="${esc(u.key)}">
        <div class="msong-top">
          <div class="msong-rk ${rkClass}">${pad2(displayRk)}</div>
          <img class="msong-cover" src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
          <div class="msong-info">
            <div class="msong-title"><span>${esc(u.title)}</span> ${badgeTag}</div>
            <div class="msong-artist">${esc(u.artist)}</div>
          </div>
          <div class="msong-right">
            <span class="score-pill">${u.score.toFixed(0)}</span>
            <a class="msong-play" href="${esc(u.ytUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="YouTube" aria-label="Ouvir no YouTube">${ICONS.play}</a>
          </div>
        </div>
        <div class="msong-badges">${pillsHtml}</div>
      </div>`;
    })
    .join("");

  mobileWrap.querySelectorAll("[data-xray]").forEach((el) => {
    el.addEventListener("click", () => {
      const song = d.unified.items.find((x) => x.key === el.dataset.xray);
      if (song) openSongModal(song);
    });
  });

  tbody.innerHTML = rows
    .map((u, i) => {
      const displayRk = state.matrixSort === "score" ? u.unifiedRank : i + 1;
      const rkClass = displayRk <= 3 ? `rk-${displayRk}` : "";
      const podiumClass = displayRk <= 3 ? "is-podium" : "";
      const stagger = i < 14 ? "stagger-item" : "";
      let badgeTag = "";
      if (u.akStatus === "ALL-KILL") badgeTag = `<span class="stamp-ak">ALL-KILL</span>`;
      else if (u.akStatus === "NEAR-AK") badgeTag = `<span class="stamp-ak">${u.ichartOnes}/5 #1</span>`;
      else if (u.totalOnes >= 1) badgeTag = `<span class="stamp-no1">#1</span>`;

      const scorePct = Math.max(6, Math.min(100, (u.score / 1000) * 100));

      const ichartTicks = ICHART_COLS.map((cid) => {
        const rk = u.ranks[cid];
        const cls = rk === 1 ? "is-one" : rk != null ? "is-in" : "";
        return `<span class="ichart-tick ${cls}"></span>`;
      }).join("");

      const colsHtml = MATRIX_COLS.map((cid, cIdx) => {
        const colNum = cIdx + 3;
        const groupEnd = cIdx === 4 ? "cell-group-end" : "";
        const rk = u.ranks[cid];
        const meta = d.charts[cid]?.meta;
        const platColor = meta?.color || "#e8b858";

        if (rk == null) {
          return `<td class="td-plat ${groupEnd}" data-col-idx="${colNum}" data-xray="${esc(u.key)}" title="${esc(meta?.name || cid)}: Fora do Top 100">
            <div class="mcell"><span class="mcell-out">·</span></div>
          </td>`;
        }

        const ch = u.changes[cid] || { type: "same", val: 0 };
        const deltaHtml = formatMatrixDeltaHtml(ch.type, ch.val);
        const strength = Math.max(8, Math.round(((101 - Math.min(100, rk)) / 100) * 100));
        const strColor = rk === 1 ? "var(--gold)" : rk <= 10 ? platColor : "rgba(255,255,255,0.22)";
        const heat = matrixHeatOpacity(rk);
        const deltaTitle =
          ch.type === "up"
            ? ` (▲${Math.abs(ch.val || 1)})`
            : ch.type === "down"
            ? ` (▼${Math.abs(ch.val || 1)})`
            : ch.type === "new"
            ? " (NEW)"
            : "";

        return `<td class="td-plat ${groupEnd}" data-col-idx="${colNum}" data-xray="${esc(u.key)}" title="${esc(meta?.name || cid)}: #${rk}${deltaTitle} — Clique para Raio-X">
          <div class="mcell ${matrixTierClass(rk)}" style="--plat-color:${platColor};--heat:${heat}">
            <span class="mcell-num">${rk}</span>
            ${deltaHtml}
            <span class="mcell-strength" aria-hidden="true"><span class="mcell-strength-fill" style="--str:${strength}%;--str-color:${strColor}"></span></span>
          </div>
        </td>`;
      }).join("");

      return `<tr class="${podiumClass} ${stagger}" style="--stagger:${Math.min(i, 14)}">
        <td class="col-rk ${rkClass}">${pad2(displayRk)}</td>
        <td>
          <div class="song-cell" data-xray="${esc(u.key)}">
            <img class="song-cover" src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div class="song-meta">
              <div class="song-title-row">
                <span class="song-title" title="${esc(u.title)}">${esc(u.title)}</span>
                ${badgeTag}
              </div>
              <div class="song-sub-row">
                <span class="song-artist" title="${esc(u.artist)}">${esc(u.artist)}</span>
                <span class="ichart-micro-ticks" title="Presença no Big 5 iChart (${u.ichartCount}/5)">${ichartTicks}</span>
              </div>
            </div>
          </div>
        </td>
        <td>
          <div class="score-cell-wrap">
            <div class="score-top-line">
              <span class="score-pill">${u.score.toFixed(1)}</span>
              <span class="score-count-mini">${u.chartsCount}/10</span>
            </div>
            <span class="score-micro-bar" aria-hidden="true">
              <span class="score-micro-fill" style="width:${scorePct.toFixed(1)}%"></span>
            </span>
          </div>
        </td>
        ${colsHtml}
        <td>
          <div class="act-btns">
            <button type="button" class="row-act-btn" data-xray="${esc(u.key)}" title="Abrir Raio-X Multi-Chart" aria-label="Raio-X de ${esc(u.title)}">${ICONS.xray}</button>
            <a class="row-act-btn is-yt" href="${esc(u.ytUrl)}" target="_blank" rel="noopener" title="Ouvir no YouTube" aria-label="Ouvir ${esc(u.title)} no YouTube">${ICONS.play}</a>
          </div>
        </td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("[data-xray]").forEach((el) => {
    el.addEventListener("click", () => {
      const song = d.unified.items.find((x) => x.key === el.dataset.xray);
      if (song) openSongModal(song);
    });
  });
}

/* =========================================================
   VIEW 2: CONTROL ROOM STUDIO COLUMNS (SEAMLESS HAIRLINES)
   ========================================================= */
function renderWalls() {
  const d = state.data;
  if (!d) return;
  const cids = state.wallsGroup === "ichart" ? ICHART_COLS : MATRIX_COLS;

  const grid = document.getElementById("wallsGrid");
  grid.style.gridTemplateColumns =
    state.wallsGroup === "ichart"
      ? "repeat(5, minmax(240px, 1fr))"
      : "repeat(auto-fill, minmax(265px, 1fr))";

  let totalMatches = 0;
  grid.innerHTML = cids
    .map((cid, idx) => {
      const c = d.charts[cid];
      if (!c) return "";
      let items = c.items || [];
      if (state.searchQuery) {
        items = items.filter((it) => matchesQuery(it.title, it.artist, it.album, state.searchQuery));
      } else {
        items = items.slice(0, 30);
      }
      totalMatches += items.length;

      const listHtml = items.length
        ? items
            .map((it) => {
              const rkColor = it.rank === 1 ? "color:var(--gold)" : it.rank <= 3 ? "color:var(--text-main)" : "";
              return `<div class="wall-item" data-yturl="${esc(it.ytUrl)}">
                <div class="wall-rk" style="${rkColor}">${pad2(it.rank)}</div>
                <img class="wall-img" src="${esc(coverSrc(it.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                <div class="wall-text">
                  <div class="wall-song">${esc(it.title)}</div>
                  <div class="wall-artist">${esc(it.artist)}</div>
                </div>
                <div>${formatChangeHtml(it.changeType, it.changeVal)}</div>
              </div>`;
            })
            .join("")
        : `<div class="empty-state" style="padding:24px 14px;font-size:12px">Sem resultados neste chart</div>`;

      return `<div class="wall-col stagger-item" style="--stagger:${idx}">
        <div class="wall-header">
          <div class="wall-title">
            <span class="plat-ink-bar" style="--plat-color:${c.meta.color};height:13px"></span>
            <span>${esc(c.meta.name)}</span>
          </div>
          <button type="button" class="wall-open-btn" data-openfull="${cid}">Top ${c.count} ↗</button>
        </div>
        <div class="wall-list">${listHtml}</div>
      </div>`;
    })
    .join("");

  if (state.activeView === "walls") renderSearchBanner(totalMatches);

  grid.querySelectorAll("[data-openfull]").forEach((btn) => {
    btn.addEventListener("click", () => switchToSingleChart(btn.dataset.openfull));
  });

  grid.querySelectorAll("[data-yturl]").forEach((row) => {
    row.addEventListener("click", () => {
      if (row.dataset.yturl) window.open(row.dataset.yturl, "_blank", "noopener");
    });
  });
}

/* =========================================================
   VIEW 3: SINGLE PLATFORM FULL TOP 100
   ========================================================= */
function renderSingleChart() {
  const d = state.data;
  if (!d) return;
  const cid = state.activeSingleChart;
  const c = d.charts[cid];
  if (!c) return;

  document.getElementById("activeSingleLabel").textContent = c.meta.name;
  updateModeTabSlider();

  const headerEl = document.getElementById("singleChartHeader");
  headerEl.style.setProperty("--plat-color", c.meta.color);
  headerEl.innerHTML = `
    <span class="single-chart-accent-bar" aria-hidden="true"></span>
    <div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span class="panel-index">${esc(c.meta.badge)}</span>
        <h2 class="single-chart-title">${esc(c.meta.name)}<span class="single-chart-kr">${esc(c.meta.krName)}</span></h2>
      </div>
      <div class="single-chart-meta">
        ${esc(c.meta.typeLabel)} · ${c.count} faixas · ${c.latencyMs}ms
      </div>
    </div>
    <div>
      <a href="${esc(c.meta.officialUrl)}" target="_blank" rel="noopener" class="btn-icon-link" style="padding:7px 13px;font-size:12px">
        <span>Site Oficial (${esc(c.meta.badge)})</span>
        ${ICONS.external}
      </a>
    </div>
  `;

  let items = c.items || [];
  if (state.searchQuery) {
    items = items.filter((it) => matchesQuery(it.title, it.artist, it.album, state.searchQuery));
  }
  if (state.activeView === "single") renderSearchBanner(items.length);

  const tbody = document.getElementById("singleTableBody");
  const mobileList = document.getElementById("singleMobileList");

  if (!items.length) {
    const empty = `<div class="empty-state">Nenhuma faixa encontrada.</div>`;
    tbody.innerHTML = `<tr><td colspan="6">${empty}</td></tr>`;
    mobileList.innerHTML = empty;
    return;
  }

  mobileList.innerHTML = items
    .map((it, i) => {
      const rkClass = it.rank <= 3 ? `rk-${it.rank}` : "";
      const stagger = i < 12 ? "stagger-item" : "";
      return `<div class="msong-card ${stagger}" style="--stagger:${Math.min(i, 12)};padding:11px 12px">
        <div class="msong-top">
          <div style="display:flex;flex-direction:column;align-items:center;width:30px;flex-shrink:0">
            <span class="msong-rk ${rkClass}" style="width:auto">${pad2(it.rank)}</span>
            ${formatChangeHtml(it.changeType, it.changeVal)}
          </div>
          <img class="msong-cover" src="${esc(coverSrc(it.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
          <div class="msong-info" data-filterartist="${esc(it.artist)}">
            <div class="msong-title">${esc(it.title)}</div>
            <div class="msong-artist">${esc(it.artist)}${it.extra ? ` · <span style="color:var(--sky)">${esc(it.extra)}</span>` : ""}</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <a class="msong-play" href="${esc(it.ytUrl)}" target="_blank" rel="noopener" title="YouTube" aria-label="Ouvir no YouTube">${ICONS.play}</a>
          </div>
        </div>
      </div>`;
    })
    .join("");

  tbody.innerHTML = items
    .map((it, i) => {
      const rkClass = it.rank <= 3 ? `rk-${it.rank}` : "";
      const podiumClass = it.rank <= 3 ? "is-podium" : "";
      const stagger = i < 14 ? "stagger-item" : "";
      return `<tr class="${podiumClass} ${stagger}" style="--stagger:${Math.min(i, 14)}">
        <td class="col-rk ${rkClass}">${pad2(it.rank)}</td>
        <td>${formatChangeHtml(it.changeType, it.changeVal)}</td>
        <td>
          <div class="song-cell" style="cursor:default">
            <img class="song-cover" src="${esc(coverSrc(it.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div class="song-meta">
              <div class="song-title">${esc(it.title)}</div>
              <div class="song-artist filterable" data-filterartist="${esc(it.artist)}" title="Filtrar por este artista">${esc(it.artist)}</div>
            </div>
          </div>
        </td>
        <td style="text-align:left;color:var(--text-muted);font-size:12.5px">${esc(it.album)}</td>
        <td style="font-family:var(--font-mono);font-weight:600;color:var(--sky);font-size:11.5px">${esc(it.extra || "—")}</td>
        <td>
          <div class="act-btns">
            <a class="btn-icon-link" href="${esc(it.ytUrl)}" target="_blank" rel="noopener">${ICONS.play}<span>YouTube</span></a>
            <a class="btn-icon-link" href="${esc(it.url)}" target="_blank" rel="noopener"><span>Abrir</span>${ICONS.external}</a>
          </div>
        </td>
      </tr>`;
    })
    .join("");

  document.querySelectorAll("#viewSingle [data-filterartist]").forEach((el) => {
    el.addEventListener("click", () => {
      const a = el.dataset.filterartist.split(",")[0].trim();
      setSearchQuery(a);
    });
  });
}

/* =========================================================
   VIEW 4: WATCHLIST / ARTIST DOSSIERS
   ========================================================= */
function renderWatchlist() {
  const d = state.data;
  if (!d) return;
  const wl = d.watchlist || [];
  document.getElementById("watchlistBadge").textContent = wl.length;
  updateModeTabSlider();

  const topArtists = [];
  for (const u of d.unified.items || []) {
    const primary = u.artist.split(",")[0].trim();
    if (primary && !topArtists.includes(primary) && !wl.some((w) => w.toLowerCase() === primary.toLowerCase())) {
      topArtists.push(primary);
    }
    if (topArtists.length >= 8) break;
  }

  const sugEl = document.getElementById("quickArtistSuggestions");
  sugEl.innerHTML = topArtists.length
    ? `<span>Sugestões em alta:</span>` +
      topArtists.map((a) => `<button type="button" class="sug-chip" data-addwl="${esc(a)}">+ ${esc(a)}</button>`).join("")
    : "";

  sugEl.querySelectorAll("[data-addwl]").forEach((btn) => {
    btn.addEventListener("click", () => addArtistWatchlist(btn.dataset.addwl));
  });

  const tagsEl = document.getElementById("pinnedArtistTags");
  tagsEl.innerHTML = wl
    .map(
      (term) => `<span class="pinned-tag">
        <span>${esc(term)}</span>
        <button type="button" data-delwl="${esc(term)}" title="Remover" aria-label="Remover ${esc(term)}">${ICONS.close}</button>
      </span>`
    )
    .join("");

  tagsEl.querySelectorAll("[data-delwl]").forEach((btn) => {
    btn.addEventListener("click", () => removeArtistWatchlist(btn.dataset.delwl));
  });

  const resultsEl = document.getElementById("watchlistResults");
  if (!wl.length) {
    resultsEl.innerHTML = `
      <div class="editorial-frame empty-state">
        Selecione uma sugestão acima ou digite o nome do seu grupo ou solista favorito para acompanhar todas as faixas dele nos 10 charts.
      </div>`;
    return;
  }

  resultsEl.innerHTML = wl
    .map((term, idx) => {
      const needle = term.toLowerCase();
      const matched = (d.unified.items || []).filter(
        (u) => u.artist.toLowerCase().includes(needle) || u.title.toLowerCase().includes(needle)
      );

      if (!matched.length) {
        return `<div class="editorial-frame artist-report-card stagger-item" style="--stagger:${idx}">
          <div class="artist-report-head" style="border-bottom:none">
            <h3><span>${esc(term)}</span></h3>
            <span class="artist-count-label">Sem faixas no Top 100 agora</span>
          </div>
        </div>`;
      }

      const rowsHtml = matched
        .map((u) => {
          const ranksInline = MATRIX_COLS.filter((cid) => u.ranks[cid] != null)
            .map((cid) => {
              const rk = u.ranks[cid];
              const badge = d.charts[cid]?.meta?.badge || cid;
              return `<span class="inline-rank-item ${rk === 1 ? "is-one" : ""}">${esc(badge)}<strong>#${rk}</strong></span>`;
            })
            .join("");

          return `<div class="artist-track-row" data-xray="${esc(u.key)}">
            <div style="display:flex;align-items:center;gap:12px">
              <img class="song-cover" src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
              <div>
                <div style="font-weight:600;font-size:13.5px;color:var(--text-main)">${esc(u.title)} <span style="font-family:var(--font-mono);color:var(--text-muted);font-size:11.5px">#${pad2(u.unifiedRank)}</span></div>
                <div style="font-size:12px;color:var(--text-muted)">${esc(u.artist)}</div>
              </div>
            </div>
            <div class="inline-rank-strip">${ranksInline}</div>
          </div>`;
        })
        .join("");

      return `<div class="editorial-frame artist-report-card spotlight-surface stagger-item" style="--stagger:${idx}">
        <div class="artist-report-head">
          <h3><span>${esc(term)}</span></h3>
          <span class="artist-count-label">${matched.length} FAIXA${matched.length > 1 ? "S" : ""} NO TOP 100</span>
        </div>
        ${rowsHtml}
      </div>`;
    })
    .join("");

  resultsEl.querySelectorAll("[data-xray]").forEach((row) => {
    row.addEventListener("click", () => {
      const song = d.unified.items.find((x) => x.key === row.dataset.xray);
      if (song) openSongModal(song);
    });
  });
}

/* =========================================================
   VIEW 5: HISTORY LEDGER (UNIFIED HAIRLINE LOG)
   ========================================================= */
function renderHistory() {
  const d = state.data;
  if (!d) return;
  const list = d.history || [];
  const el = document.getElementById("historyList");
  if (!list.length) {
    el.innerHTML = `<div class="empty-state">Nenhum snapshot registrado ainda.</div>`;
    return;
  }
  el.innerHTML = list
    .map(
      (h, idx) => `<div class="history-row stagger-item" style="--stagger:${Math.min(idx, 12)}">
        <div class="history-times">
          <span class="history-id">#${pad2(h.id)}</span>
          <div>
            <div class="history-local">${esc(h.updatedLocal)}</div>
            <div class="history-kst">${esc(h.updatedKst)}</div>
          </div>
        </div>
        <div class="history-leader">
          <strong>${esc(h.topArtist)}</strong>
          <span>—</span>
          <span>${esc(h.topSong)}</span>
          ${h.akStatus === "ALL-KILL" ? `<span class="stamp-ak">ALL-KILL</span>` : ""}
        </div>
      </div>`
    )
    .join("");
}

/* =========================================================
   SONG X-RAY MODAL (ZERO GLOW, HAIRLINE LEDGER)
   ========================================================= */
function openSongModal(u) {
  const d = state.data;
  if (!d) return;
  const modal = document.getElementById("songModal");
  const content = document.getElementById("songModalContent");

  const ichartSegs = ICHART_COLS.map((cid) => {
    const meta = d.charts[cid]?.meta;
    const rk = u.ranks[cid];
    const barClass = rk === 1 ? "is-one" : rk != null ? "is-in" : "";
    return `<div class="xray-ak-seg">
      <div class="xray-ak-bar ${barClass}"></div>
      <div class="xray-ak-seg-lbl">${esc(meta?.badge || cid)}${rk != null ? ` #${rk}` : ""}</div>
    </div>`;
  }).join("");

  const barsHtml = MATRIX_COLS.map((cid, idx) => {
    const meta = d.charts[cid]?.meta;
    const rk = u.ranks[cid];
    const strength = rk != null ? Math.max(10, Math.round(((101 - rk) / 100) * 100)) : 4;
    const color = rk != null ? meta?.color || "#e8b858" : "rgba(255,255,255,0.12)";
    const label = (meta?.badge || cid).replace("YOUTUBE", "YT").replace("SPOTIFY", "SP").replace("HOT100", "HOT");
    return `<div class="xray-bar-col" data-jump="${cid}" title="${esc(meta?.name || cid)}: ${rk != null ? `#${rk}` : "Fora"}">
      <span class="xray-bar-val">${rk != null ? `#${rk}` : "—"}</span>
      <div class="xray-bar-track">
        <div class="xray-bar-fill" style="--plat-color:${color};--bar-h:${strength}%;--i:${idx}"></div>
      </div>
      <span class="xray-bar-lbl">${esc(label)}</span>
    </div>`;
  }).join("");

  const boxes = MATRIX_COLS.map((cid) => {
    const meta = d.charts[cid]?.meta;
    const rk = u.ranks[cid];
    const ch = u.changes[cid] || { type: "same", val: 0 };
    return `<div class="xray-box" data-jump="${cid}" title="Abrir Top 100 de ${esc(meta?.name || cid)}">
      <div style="display:flex;align-items:center;gap:9px">
        <span class="plat-ink-bar" style="--plat-color:${meta?.color || "#fff"}"></span>
        <span style="font-weight:600;font-size:12.5px;color:var(--text-main)">${esc(meta?.name || cid)}</span>
      </div>
      <div>
        ${
          rk != null
            ? `<span style="font-family:var(--font-mono);font-weight:700;font-size:13.5px;color:${rk === 1 ? "var(--gold)" : "#fff"}">#${rk}</span> ${formatChangeHtml(ch.type, ch.val)}`
            : `<span style="font-family:var(--font-mono);color:var(--text-dim);font-size:11.5px">Fora</span>`
        }
      </div>
    </div>`;
  }).join("");

  content.innerHTML = `
    <div class="xray-header">
      <img class="xray-cover" src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
      <div style="min-width:0;flex:1">
        <div class="xray-kicker">RAIO-X MULTI-CHART · N.º ${pad2(u.unifiedRank)} GERAL</div>
        <h2 class="xray-title">${esc(u.title)}</h2>
        <div class="xray-artist">${esc(u.artist)}</div>
        <div class="xray-actions">
          <span class="xray-score-readout">${u.score.toFixed(1)} PTS</span>
          <a href="${esc(u.ytUrl)}" target="_blank" rel="noopener" class="btn-icon-link">${ICONS.play}<span>YouTube</span></a>
          <button type="button" class="btn-solid-sm" id="modalPinArtistBtn">${ICONS.star}<span>Seguir Artista</span></button>
        </div>
      </div>
    </div>

    <div class="xray-ak-panel">
      <div class="xray-ak-top">
        <span class="xray-ak-label">PROGRESSO ALL-KILL (BIG 5 iCHART)</span>
        <span class="xray-ak-count">${u.ichartOnes || 0}/5 em #1</span>
      </div>
      <div class="xray-ak-segments">${ichartSegs}</div>
    </div>

    <div class="xray-viz">
      <div class="xray-viz-title">Força nas 10 Plataformas (clique para abrir o chart)</div>
      <div class="xray-bars">${barsHtml}</div>
    </div>

    <div class="xray-ledger">${boxes}</div>
  `;

  openModalEl(modal);

  document.getElementById("modalPinArtistBtn")?.addEventListener("click", async () => {
    const primary = u.artist.split(",")[0].trim();
    await addArtistWatchlist(primary);
    closeModalEl(modal);
    setActiveView("watchlist");
  });

  content.querySelectorAll("[data-jump]").forEach((el) => {
    el.addEventListener("click", () => {
      closeModalEl(modal);
      switchToSingleChart(el.dataset.jump);
    });
  });
}

/* =========================================================
   MOBILE CONNECT + QR MODAL
   ========================================================= */
function formatUptime(sec) {
  if (!sec || sec < 60) return `${sec || 1}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ${h % 24}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

async function openConnectModal() {
  const modal = document.getElementById("connectModal");
  const content = document.getElementById("connectModalContent");
  openModalEl(modal);

  async function renderNetworkState(net) {
    state.network = net;

    const allUrls = [];
    if (net.publicTunnelUrl) {
      allUrls.push({ label: "4G/5G Remoto", url: net.publicTunnelUrl });
    }
    if (net.os === "Darwin" && net.bonjourUrl) {
      allUrls.push({ label: "Wi-Fi Fixo (Bonjour)", url: net.bonjourUrl });
    }
    for (const u of net.lanUrls || []) {
      allUrls.push({ label: "Wi-Fi Local (IP)", url: u });
    }
    if (net.os !== "Darwin" && net.bonjourUrl) {
      allUrls.push({ label: "Hostname Local", url: net.bonjourUrl });
    }
    for (const u of net.tailscaleUrls || []) {
      allUrls.push({ label: "Tailscale VPN", url: u });
    }

    const activeUrl = allUrls[0]?.url || window.location.origin;

    const urlSelectorHtml = allUrls
      .map(
        (item, i) =>
          `<button type="button" class="chip ${i === 0 ? "active" : ""}" data-selectqr="${esc(item.url)}">${esc(item.label)}</button>`
      )
      .join("");

    const isTunnelActive = net.tunnelStatus === "active" && !!net.publicTunnelUrl;
    const isTunnelStarting = net.tunnelStatus === "starting";

    content.innerHTML = `
      <div style="padding-right:34px">
        <div class="connect-status-line">
          <span class="status-bar-mark"></span>
          <span>ONLINE 24/7 · ${esc(net.os === "Darwin" ? "Mac mini" : net.hostname)} · ativo há ${formatUptime(net.uptimeSeconds)}</span>
        </div>
        <h2 class="xray-title" style="margin-top:8px">Acesso Mobile &amp; Servidor 24/7</h2>
        <p style="font-size:13px;color:var(--text-muted);margin-top:4px">
          Escaneie o QR Code com a câmera do celular para abrir agora e salvar na Tela de Início como aplicativo.
        </p>
      </div>

      <div class="filter-chips" style="margin-top:14px" id="qrUrlTabs">
        ${urlSelectorHtml}
      </div>

      <div class="qr-showcase">
        <div class="qr-frame">
          <img id="qrCodeImg" src="/api/qr?url=${encodeURIComponent(activeUrl)}" alt="QR Code de acesso" />
        </div>
        <div style="flex:1;min-width:210px">
          <div style="font-weight:600;font-size:12.5px;color:var(--text-soft)">Link de acesso direto:</div>
          <div class="url-copy-box">
            <span id="activeMobileUrlText" style="flex:1;font-weight:600;color:var(--text-main)">${esc(activeUrl)}</span>
            <button type="button" class="btn-solid-sm" id="copyMobileUrlBtn">${ICONS.copy}<span>Copiar</span></button>
          </div>

          <div class="tunnel-card">
            <div style="flex:1;min-width:170px">
              <div style="font-size:12.5px;font-weight:700;display:flex;align-items:center;gap:6px">${ICONS.globe}<span>Acesso Externo (4G / 5G)</span></div>
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">
                ${
                  isTunnelActive
                    ? "Túnel HTTPS ativo. Funciona em qualquer rede móvel e reconecta no boot."
                    : isTunnelStarting
                    ? "Conectando túnel seguro Cloudflare..."
                    : "Gere um link HTTPS gratuito sem configurar o roteador."
                }
              </div>
            </div>
            <button type="button" id="toggleTunnelBtn" class="${isTunnelActive ? "btn-ghost-sm" : "btn-solid-sm"}">
              ${isTunnelActive ? "Desativar" : isTunnelStarting ? "Ativando..." : "Ativar 4G/5G"}
            </button>
          </div>

          <button type="button" id="pwaInstallBtn" class="btn-cta-pill ${state.deferredInstallPrompt ? "" : "hidden"}" style="margin-top:12px;width:100%">
            <span>Instalar Aplicativo na Tela Inicial</span>
            <span class="btn-cta-orb">${ICONS.phone}</span>
          </button>
        </div>
      </div>

      <div class="connect-tip">
        <strong>Instalar como App:</strong> no Safari (iPhone), toque em <em>Compartilhar → Adicionar à Tela de Início</em>; no Chrome (Android), toque em <em>Menu → Instalar aplicativo</em>.
      </div>
    `;

    content.querySelectorAll("[data-selectqr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        content.querySelectorAll("[data-selectqr]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const u = btn.dataset.selectqr;
        document.getElementById("qrCodeImg").src = `/api/qr?url=${encodeURIComponent(u)}`;
        document.getElementById("activeMobileUrlText").textContent = u;
      });
    });

    document.getElementById("copyMobileUrlBtn")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const u = document.getElementById("activeMobileUrlText").textContent;
      navigator.clipboard?.writeText(u);
      btn.innerHTML = `${ICONS.check}<span>Copiado</span>`;
      showToast("Link copiado para a área de transferência");
      setTimeout(() => {
        btn.innerHTML = `${ICONS.copy}<span>Copiar</span>`;
      }, 1800);
    });

    document.getElementById("toggleTunnelBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = isTunnelActive ? "Desativando..." : "Gerando link...";
      try {
        const r = await fetch("/api/tunnel/toggle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enable: !isTunnelActive }),
        });
        const updatedNet = await r.json();
        await renderNetworkState(updatedNet);
        showToast(!isTunnelActive ? "Túnel 4G/5G ativado" : "Túnel 4G/5G desativado");
      } catch (err) {
        btn.textContent = "Erro";
        btn.disabled = false;
        showToast("Falha ao alternar túnel remoto", "gold");
      }
    });

    document.getElementById("pwaInstallBtn")?.addEventListener("click", async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      document.getElementById("pwaInstallBtn")?.classList.add("hidden");
    });
  }

  try {
    const res = await fetch("/api/network");
    const net = await res.json();
    await renderNetworkState(net);
  } catch (err) {
    content.innerHTML = `<div class="empty-state" style="color:var(--crimson)">Erro ao carregar dados de rede: ${esc(err.message)}</div>`;
  }
}

/* =========================================================
   WATCHLIST MUTATIONS
   ========================================================= */
async function addArtistWatchlist(term) {
  if (!term || !term.trim()) return;
  const clean = term.trim();
  const res = await fetch("/api/watchlist", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ term: clean }),
  });
  const json = await res.json();
  if (state.data) state.data.watchlist = json.watchlist;
  renderWatchlist();
  showToast(`Monitorando "${clean}"`, "gold");
}

async function removeArtistWatchlist(term) {
  const res = await fetch(`/api/watchlist?term=${encodeURIComponent(term)}`, {
    method: "DELETE",
  });
  const json = await res.json();
  if (state.data) state.data.watchlist = json.watchlist;
  renderWatchlist();
  showToast(`"${term}" removido dos favoritos`);
}

/* =========================================================
   VIEW NAVIGATION & STATE DISPATCH
   ========================================================= */
function setActiveView(view) {
  state.activeView = view;
  document.querySelectorAll(".mode-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.view === view);
  });
  document.querySelectorAll(".mnav-btn[data-mview]").forEach((b) => {
    b.classList.toggle("active", b.dataset.mview === view);
  });

  const viewMap = {
    unified: "viewUnified",
    walls: "viewWalls",
    single: "viewSingle",
    watchlist: "viewWatchlist",
    history: "viewHistory",
  };

  Object.entries(viewMap).forEach(([key, id]) => {
    const el = document.getElementById(id);
    if (!el) return;
    const isTarget = key === view;
    el.classList.toggle("hidden", !isTarget);
    if (isTarget) {
      el.style.animation = "none";
      void el.offsetWidth;
      el.style.animation = "";
    }
  });

  updateModeTabSlider();
  renderPlatformBar();
  renderAllViewsOnly();
}

function switchToSingleChart(cid) {
  state.activeSingleChart = cid;
  setActiveView("single");
}

function setSearchQuery(q) {
  state.searchQuery = q;
  document.getElementById("globalSearch").value = q;
  renderAllViewsOnly();
}

function renderAllViewsOnly() {
  if (!state.data) return;
  renderUnifiedTable();
  renderWalls();
  renderSingleChart();
  renderWatchlist();
  renderHistory();
  if (state.activeView === "watchlist" || state.activeView === "history") {
    renderSearchBanner(null);
  }
}

function renderAll() {
  renderStatusStrip();
  renderHero();
  renderPlatformBar();
  renderAllViewsOnly();
  requestAnimationFrame(updateModeTabSlider);
}

/* =========================================================
   KEYBOARD COMMANDS
   ========================================================= */
function initKeyboardShortcuts() {
  const viewsByDigit = {
    "1": "unified",
    "2": "walls",
    "3": "single",
    "4": "watchlist",
    "5": "history",
  };

  document.addEventListener("keydown", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    const isTyping = tag === "input" || tag === "textarea" || e.target.isContentEditable;

    if (e.key === "Escape") {
      if (document.querySelector(".modal-backdrop.is-open")) {
        closeAllModals();
        return;
      }
      if (isTyping && e.target.id === "globalSearch") {
        setSearchQuery("");
        e.target.blur();
      }
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      document.getElementById("globalSearch")?.focus();
      return;
    }

    if (isTyping) return;

    if (e.key === "/") {
      e.preventDefault();
      document.getElementById("globalSearch")?.focus();
      return;
    }

    if (e.key.toLowerCase() === "r" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      loadCharts(true);
      return;
    }

    if (viewsByDigit[e.key] && !e.metaKey && !e.ctrlKey && !e.altKey) {
      setActiveView(viewsByDigit[e.key]);
    }
  });
}

/* =========================================================
   PWA & BOOTSTRAP
   ========================================================= */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.deferredInstallPrompt = e;
});

document.addEventListener("DOMContentLoaded", () => {
  updateKstClock();
  setInterval(updateKstClock, 1000);

  initInteractiveSurfaces();
  initNavbarScrollObserver();
  initKeyboardShortcuts();
  initMatrixCrosshair();

  requestAnimationFrame(updateModeTabSlider);
  window.addEventListener("resize", updateModeTabSlider, { passive: true });
  document.fonts?.ready?.then(updateModeTabSlider);

  document.getElementById("refreshBtn").addEventListener("click", () => loadCharts(true));
  document.getElementById("openConnectBtn").addEventListener("click", openConnectModal);
  document.getElementById("mobileConnectNavBtn").addEventListener("click", openConnectModal);

  document.getElementById("brandHome").addEventListener("click", () => {
    setSearchQuery("");
    setActiveView("unified");
  });

  document.querySelectorAll(".mode-tab").forEach((tab) => {
    tab.addEventListener("click", () => setActiveView(tab.dataset.view));
  });

  document.querySelectorAll(".mnav-btn[data-mview]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveView(btn.dataset.mview);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  // Live matrix column sorting (click platform header or K-SCORE to sort; click ↗ to open Top 100)
  document.querySelectorAll("#unifiedMatrixTable thead th.is-sortable").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.sort;
      state.matrixSort = state.matrixSort === key && key !== "score" ? "score" : key;
      renderUnifiedTable();
    });
  });

  document.querySelectorAll("#unifiedMatrixTable [data-openplat]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      switchToSingleChart(btn.dataset.openplat);
    });
  });

  document.querySelectorAll("#matrixDisplayMode .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#matrixDisplayMode .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      state.matrixMode = chip.dataset.mmode;
      document.getElementById("unifiedMatrixTable")?.setAttribute("data-mode", state.matrixMode);
    });
  });

  document.querySelectorAll("#unifiedFilterChips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#unifiedFilterChips .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      state.unifiedFilter = chip.dataset.ufilter;
      renderUnifiedTable();
    });
  });

  document.querySelectorAll("#wallsGroupChips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#wallsGroupChips .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      state.wallsGroup = chip.dataset.wgroup;
      renderWalls();
    });
  });

  const searchInput = document.getElementById("globalSearch");
  searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderAllViewsOnly();
  });

  document.getElementById("clearSearchBtn").addEventListener("click", () => setSearchQuery(""));
  document.getElementById("resetSearchBannerBtn").addEventListener("click", () => setSearchQuery(""));
  document.getElementById("pinSearchTermBtn").addEventListener("click", async () => {
    if (state.searchQuery.trim()) {
      await addArtistWatchlist(state.searchQuery.trim());
      setSearchQuery("");
      setActiveView("watchlist");
    }
  });

  document.getElementById("watchlistForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = document.getElementById("watchlistInput");
    if (inp.value.trim()) {
      await addArtistWatchlist(inp.value.trim());
      inp.value = "";
    }
  });

  const songModal = document.getElementById("songModal");
  document.getElementById("closeModalBtn").addEventListener("click", () => closeModalEl(songModal));
  songModal.addEventListener("click", (e) => {
    if (e.target === songModal) closeModalEl(songModal);
  });

  const connectModal = document.getElementById("connectModal");
  document.getElementById("closeConnectModalBtn").addEventListener("click", () => closeModalEl(connectModal));
  connectModal.addEventListener("click", (e) => {
    if (e.target === connectModal) closeModalEl(connectModal);
  });

  setInterval(() => loadCharts(false), 180000);
  loadCharts(false);
});
