const state = {
  data: null,
  network: null,
  activeView: "unified", // unified | walls | single | kworb | profile | watchlist | history
  activeSingleChart: "", // "" = Top 100 Charts directory | chartId = specific chart
  unifiedFilter: "all",
  wallsGroup: "ichart",
  kworbTab: "overview",
  kworbCategory: "all",
  kworbStreamsSort: "total",
  kworbMvSort: "views24h",
  kworbMilestoneKind: "all", // all | song | mv | artist
  extras: null,
  extrasLoading: false,
  extrasError: "",
  extrasTab: "albums", // albums | shows | comebacks
  extrasScope: "kpop", // kpop | all
  comebacksMode: "upcoming", // upcoming | recent
  groupsCatalog: null,
  activeProfileId: "",
  profileData: null,
  profileCache: {},
  profileLoading: false,
  profileError: "",
  profilePrevView: "kworb",
  profileShowAllSongs: false,
  profileSongsSort: "streams", // streams | daily
  profileSongsQuery: "",
  profileDirCat: "all",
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

const FALLBACK_COVER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2a2456"/><stop offset="1" stop-color="#132a3a"/></linearGradient></defs>
      <rect width="120" height="120" rx="18" fill="url(#g)"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="34" font-weight="bold">♪</text>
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

function formatAkRibbonHtml(u) {
  if (!u) return `<div class="ak-ribbon leader">👑 LÍDER GERAL DO K-CHART HUB</div>`;
  const hrs = u.akHours && u.akHours > 0 ? ` • ⏱️ ${u.akHours}h` : "";
  if (u.akTier === "PAK") {
    return `<div class="ak-ribbon pak">🏆 PERFECT ALL-KILL (PAK)${hrs} • #1 BIG 4 + VIBE + SEMANAL</div>`;
  }
  if (u.akTier === "CAK") {
    return `<div class="ak-ribbon cak">💎 CERTIFIED ALL-KILL (CAK)${hrs} • #1 BIG 4 + VIBE DIÁRIO</div>`;
  }
  if (u.akStatus === "ALL-KILL" || u.akTier === "RAK") {
    return `<div class="ak-ribbon all-kill">🔥 REALTIME ALL-KILL (RAK)${hrs} • #1 NO BIG 4 (MELON • GENIE • FLO • BUGS)</div>`;
  }
  if (u.akStatus === "NEAR-AK") {
    return `<div class="ak-ribbon near-ak">⚡ QUASE ALL-KILL (${u.ichartOnes}/4 #1 no Big 4)</div>`;
  }
  return `<div class="ak-ribbon leader">👑 LÍDER GERAL DO K-CHART HUB</div>`;
}

function formatAkBadgeHtml(u) {
  if (!u) return "";
  const hrs = u.akHours && u.akHours > 0 ? ` <span class="ak-hours-pill">⏱️ ${u.akHours}h</span>` : "";
  if (u.akTier === "PAK") return `<span class="mini-pak-tag">🏆 PAK</span>${hrs}`;
  if (u.akTier === "CAK") return `<span class="mini-cak-tag">💎 CAK</span>${hrs}`;
  if (u.akStatus === "ALL-KILL" || u.akTier === "RAK") return `<span class="mini-ak-tag">🔥 RAK</span>${hrs}`;
  if (u.akStatus === "NEAR-AK") return `<span class="mini-ak-tag">⚡ ${u.ichartOnes}/4 Big 4</span>`;
  if (u.totalOnes >= 1) return `<span class="mini-no1-tag">👑 #1</span>`;
  return "";
}

function formatMelonLikesPill(likes) {
  if (!likes || likes <= 0) return "";
  return `<span class="melon-like-pill" title="Contas únicas que curtiram esta música no Melon">♥ ${Number(likes).toLocaleString("pt-BR")}</span>`;
}

function fmtDateBr(isoDate) {
  if (!isoDate || String(isoDate).includes("TBA")) return "TBA";
  const parts = String(isoDate).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const PT_SHORT_MONTHS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

function parseDayMonParts(isoDate, isTba = false) {
  if (isTba || !isoDate) return { day: "TBA", mon: "DATA" };
  const parts = String(isoDate).split("-");
  if (parts.length !== 3) return { day: "?", mon: "" };
  const mo = parseInt(parts[1], 10);
  return {
    day: parts[2],
    mon: PT_SHORT_MONTHS[mo - 1] || parts[1],
  };
}

function computeKstCountdownText(releaseIsoKst, isTba = false) {
  if (isTba || !releaseIsoKst) return "📅 Data a definir (TBA)";
  const targetMs = Date.parse(releaseIsoKst);
  if (isNaN(targetMs)) return "";
  const diffSec = Math.floor((targetMs - Date.now()) / 1000);
  if (diffSec <= 0) {
    const hoursAgo = Math.abs(diffSec) / 3600;
    return hoursAgo <= 30 ? "🎉 Lançado hoje!" : "✅ Já lançado";
  }
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  if (d > 0) return `⏱️ Faltam ${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m`;
  return `⏱️ Faltam ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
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

// Live Seoul (KST) Clock
function updateKstClock() {
  const now = new Date();
  const kstTime = new Date(now.getTime() + 9 * 3600 * 1000);
  const hh = String(kstTime.getUTCHours()).padStart(2, "0");
  const mm = String(kstTime.getUTCMinutes()).padStart(2, "0");
  const ss = String(kstTime.getUTCSeconds()).padStart(2, "0");
  const el = document.getElementById("kstClock");
  if (el) el.textContent = `${hh}:${mm}:${ss}`;

  const minsLeft = 59 - kstTime.getUTCMinutes();
  const secsLeft = 59 - kstTime.getUTCSeconds();
  const nextEl = document.getElementById("kstNextDrop");
  if (nextEl) {
    nextEl.textContent = `Próx. virada em ${minsLeft}m ${String(secsLeft).padStart(2, "0")}s`;
  }

  document.querySelectorAll("[data-countdown-iso]").forEach((badge) => {
    const iso = badge.getAttribute("data-countdown-iso");
    if (iso) badge.textContent = computeKstCountdownText(iso, false);
  });
}

async function loadCharts(forceRefresh = false) {
  const btn = document.getElementById("refreshBtn");
  btn.disabled = true;
  btn.classList.add("spinning");
  try {
    const res = await fetch(forceRefresh ? "/api/refresh" : "/api/charts", {
      method: forceRefresh ? "POST" : "GET",
    });
    const json = await res.json();
    state.data = json;
    if (forceRefresh && (state.activeView === "extras" || state.extras)) {
      ensureKpopExtras(true);
    }
    renderAll();
  } catch (err) {
    document.getElementById("lastUpdatedText").textContent =
      "Erro ao conectar com o servidor: " + err.message;
  } finally {
    btn.disabled = false;
    btn.classList.remove("spinning");
  }
}

function renderStatusStrip() {
  const d = state.data;
  if (!d) return;
  const okCount = Object.values(d.charts).filter((c) => c.count > 0).length;
  document.getElementById("lastUpdatedText").innerHTML =
    `Sincronizado às <strong>${esc(d.updatedAtLocal)}</strong> · ${okCount} paradas coreanas online`;

  const pillsEl = document.getElementById("platformHealthPills");
  pillsEl.innerHTML = MATRIX_COLS.map((cid) => {
    const c = d.charts[cid];
    if (!c) return "";
    const ok = c.count > 0;
    const dotColor = ok ? c.meta.color : "#ef4444";
    return `<span class="health-pill" data-openchart="${cid}" title="${esc(c.meta.name)}: ${c.count} músicas (${c.latencyMs}ms)">
      <span class="health-dot" style="background:${dotColor}"></span>
      ${esc(c.meta.badge)} <span style="color:var(--text-dim)">${c.count}</span>
    </span>`;
  }).join("");

  pillsEl.querySelectorAll("[data-openchart]").forEach((el) => {
    el.addEventListener("click", () => switchToSingleChart(el.dataset.openchart));
  });
}

function renderHero() {
  const d = state.data;
  if (!d || !d.unified) return;
  const uItems = d.unified.items || [];
  const heroSong = d.unified.allKillSong || d.unified.nearAkSong || uItems[0];
  const spotEl = document.getElementById("spotlightCard");

  if (heroSong) {
    const ribbonHtml = formatAkRibbonHtml(heroSong);
    const likesPill = formatMelonLikesPill(heroSong.melonLikes);

    const chips = MATRIX_COLS.filter((cid) => heroSong.ranks[cid] != null)
      .map((cid) => {
        const rk = heroSong.ranks[cid];
        const badge = d.charts[cid]?.meta?.badge || cid;
        return `<span class="spot-rk-chip ${rk === 1 ? "is-one" : ""}">${esc(badge)} #${rk}</span>`;
      })
      .join("");

    spotEl.innerHTML = `
      ${heroSong.image ? `<div class="spot-ambient-bg" style="background-image:url('${esc(heroSong.image)}')"></div>` : ""}
      <div class="spot-content-rel">
        ${ribbonHtml}
        <div class="spot-main">
          <img class="spot-cover" src="${esc(coverSrc(heroSong.image))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
          <div style="min-width:0">
            <div class="spot-title">${esc(heroSong.title)}</div>
            <div class="spot-artist">${esc(heroSong.artist)}</div>
            <div class="spot-score-row">
              <span class="spot-score-badge">${heroSong.score.toFixed(1)} pts</span>
              ${likesPill}
              <span style="font-size:11.5px;color:var(--text-muted)">${heroSong.chartsCount} charts</span>
            </div>
          </div>
        </div>
        <div class="spot-mini-ranks">${chips}</div>
      </div>
      <div class="spot-actions">
        <a class="btn-yt-hero" href="${esc(heroSong.ytUrl)}" target="_blank" rel="noopener">▶ Ouvir no YouTube</a>
        <button class="btn-xray-hero" id="heroXrayBtn">Raio-X</button>
      </div>
    `;
    document.getElementById("heroXrayBtn")?.addEventListener("click", () => openSongModal(heroSong));
  }

  const leadersEl = document.getElementById("leadersGrid");
  const allLeaders = d.unified.leaders || [];
  const big4Ids = new Set(["melon_top100", "genie", "flo", "bugs"]);
  const big4Leaders = allLeaders.filter((l) => big4Ids.has(l.chartId));
  const otherLeaders = allLeaders.filter((l) => !big4Ids.has(l.chartId));

  const renderLeaderCard = (ldr, isBig4) => {
    const s = ldr.song;
    const cls = isBig4 ? "leader-card is-big4-card" : "leader-card is-sub-card";
    if (!s) {
      return `<div class="${cls}" data-openchart="${ldr.chartId}">
        <div class="leader-top">
          <span class="plat-tag" style="background:${ldr.color}">${esc(ldr.badge)}</span>
          <span class="leader-no1">—</span>
        </div>
        <div style="font-size:11.5px;color:var(--text-dim)">Indisponível</div>
      </div>`;
    }
    return `<div class="${cls}" data-openchart="${ldr.chartId}">
      <div class="leader-top">
        <span class="plat-tag" style="background:${ldr.color}">${esc(ldr.badge)}</span>
        <span class="leader-no1">#1</span>
      </div>
      <div class="leader-body">
        <img class="leader-img" src="${esc(coverSrc(s.image))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
        <div class="leader-info">
          <div class="leader-song" title="${esc(s.title)}">${esc(s.title)}</div>
          <div class="leader-artist" title="${esc(s.artist)}">${esc(s.artist)}</div>
        </div>
      </div>
    </div>`;
  };

  leadersEl.innerHTML = `
    <div class="leaders-big4-row">
      ${big4Leaders.map((l) => renderLeaderCard(l, true)).join("")}
    </div>
    <div class="leaders-other-row">
      ${otherLeaders.map((l) => renderLeaderCard(l, false)).join("")}
    </div>
  `;

  leadersEl.querySelectorAll("[data-openchart]").forEach((el) => {
    el.addEventListener("click", () => switchToSingleChart(el.dataset.openchart));
  });
}

function updateSingleTabLabel() {
  const el = document.getElementById("activeSingleLabel");
  if (!el) return;
  const cid = state.activeSingleChart;
  const c = cid ? state.data?.charts?.[cid] : null;
  if (state.activeView === "single" && c?.meta) {
    el.innerHTML = `Top 100 · <em>${esc(c.meta.name.replace(/\s*TOP\s*100/i, ""))}</em>`;
  } else {
    el.textContent = "Top 100 Charts";
  }
}

function renderPlatformBar() {
  const d = state.data;
  if (!d) return;
  updateSingleTabLabel();
  const bar = document.getElementById("platformBar");
  const showPlats = state.activeView === "single";
  bar.classList.toggle("hidden", !showPlats);
  const allBtn = `<button class="plat-pill ${!state.activeSingleChart ? "active" : ""}" data-pickchart="">
    Todos os Charts
  </button>`;
  bar.innerHTML =
    allBtn +
    MATRIX_COLS.map((cid) => {
      const meta = d.charts[cid]?.meta;
      if (!meta) return "";
      const isAct = state.activeView === "single" && state.activeSingleChart === cid;
      return `<button class="plat-pill ${isAct ? "active" : ""}" data-pickchart="${cid}">
      <span class="plat-dot" style="background:${meta.color}"></span>
      ${esc(meta.name)}
    </button>`;
    }).join("");

  bar.querySelectorAll("[data-pickchart]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.pickchart;
      if (!target) {
        state.activeSingleChart = "";
        setActiveView("single");
      } else {
        switchToSingleChart(target);
      }
    });
  });
}

function renderSearchBanner(matchCount) {
  const banner = document.getElementById("searchBanner");
  const clearBtn = document.getElementById("clearSearchBtn");
  if (!state.searchQuery) {
    banner.classList.add("hidden");
    clearBtn.classList.add("hidden");
    return;
  }
  banner.classList.remove("hidden");
  clearBtn.classList.remove("hidden");
  document.getElementById("searchQueryDisplay").textContent = state.searchQuery;
  document.getElementById("searchCountDisplay").textContent =
    matchCount != null ? `(${matchCount})` : "";
}

function renderUnifiedTable() {
  const d = state.data;
  if (!d) return;
  let rows = d.unified.items || [];

  if (state.unifiedFilter === "no1") {
    rows = rows.filter((r) => r.totalOnes >= 1);
  } else if (state.unifiedFilter === "ichart4") {
    rows = rows.filter((r) => r.ichartCount === 4);
  } else if (state.unifiedFilter === "top10") {
    rows = rows.filter((r) => r.avgRank <= 10);
  }

  if (state.searchQuery) {
    rows = rows.filter((r) => matchesQuery(r.title, r.artist, r.album, state.searchQuery));
  }
  if (state.activeView === "unified") renderSearchBanner(rows.length);

  const tbody = document.getElementById("unifiedTableBody");
  const mobileWrap = document.getElementById("unifiedMobileCards");

  if (!rows.length) {
    const emptyMsg = `<div style="padding:32px;text-align:center;color:var(--text-muted)">Nenhuma música encontrada para este filtro.</div>`;
    tbody.innerHTML = `<tr><td colspan="14">${emptyMsg}</td></tr>`;
    mobileWrap.innerHTML = emptyMsg;
    return;
  }

  // Render Mobile Native Cards
  mobileWrap.innerHTML = rows
    .map((u) => {
      const rkClass = u.unifiedRank <= 3 ? `rk-${u.unifiedRank}` : "";
      const badgeTag = formatAkBadgeHtml(u);
      const likesTag = formatMelonLikesPill(u.melonLikes);

      const pillsHtml = MATRIX_COLS.filter((cid) => u.ranks[cid] != null)
        .map((cid) => {
          const rk = u.ranks[cid];
          const badge = d.charts[cid]?.meta?.badge || cid;
          return `<span class="mpill ${rankTierClass(rk)}">${esc(badge)} <strong>#${rk}</strong></span>`;
        })
        .join("");

      return `<div class="msong-card" data-xray="${esc(u.key)}">
        <div class="msong-top">
          <div class="msong-rk ${rkClass}">${u.unifiedRank}</div>
          <img class="msong-cover" src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
          <div class="msong-info">
            <div class="msong-title">${esc(u.title)} ${badgeTag}</div>
            <div class="msong-artist">${esc(u.artist)} ${likesTag}</div>
          </div>
          <div class="msong-right">
            <span class="score-pill">${u.score.toFixed(0)}</span>
            <a class="msong-play" href="${esc(u.ytUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="YouTube">▶</a>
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

  // Render Desktop Matrix Table
  tbody.innerHTML = rows
    .map((u) => {
      const rkClass = u.unifiedRank <= 3 ? `rk-${u.unifiedRank}` : "";
      const badgeTag = formatAkBadgeHtml(u);
      const likesTag = formatMelonLikesPill(u.melonLikes);

      const colsHtml = MATRIX_COLS.map((cid, cIdx) => {
        const cellCls = cIdx < 4 ? ` class="is-big4-cell"` : "";
        const rk = u.ranks[cid];
        if (rk == null) return `<td${cellCls}><span class="rk-out">·</span></td>`;
        const ch = u.changes[cid] || { type: "same", val: 0 };
        return `<td${cellCls}>
          <div class="rk-badge ${rankTierClass(rk)}">
            <span>#${rk}</span>
            ${formatChangeHtml(ch.type, ch.val)}
          </div>
        </td>`;
      }).join("");

      return `<tr>
        <td class="col-rk ${rkClass}">${u.unifiedRank}</td>
        <td>
          <div class="song-cell" data-xray="${esc(u.key)}">
            <img class="song-cover" src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div class="song-meta">
              <div class="song-title-row">
                <span class="song-title">${esc(u.title)}</span>
                ${badgeTag}
              </div>
              <div class="song-artist" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span>${esc(u.artist)}</span>
                ${likesTag}
              </div>
            </div>
          </div>
        </td>
        <td><span class="score-pill">${u.score.toFixed(1)}</span></td>
        ${colsHtml}
        <td>
          <div class="act-btns">
            <a class="btn-icon-link" href="${esc(u.ytUrl)}" target="_blank" rel="noopener" title="Ouvir no YouTube">▶ YT</a>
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

function renderWalls() {
  const d = state.data;
  if (!d) return;
  const cids =
    state.wallsGroup === "ichart"
      ? ["melon_top100", "genie", "flo", "bugs"]
      : MATRIX_COLS;

  const grid = document.getElementById("wallsGrid");
  grid.style.gridTemplateColumns =
    state.wallsGroup === "ichart"
      ? "repeat(4, minmax(250px, 1fr))"
      : "repeat(auto-fill, minmax(275px, 1fr))";

  let totalMatches = 0;
  grid.innerHTML = cids
    .map((cid) => {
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
              const rkColor = it.rank === 1 ? "color:var(--gold)" : "";
              return `<div class="wall-item" onclick="window.open('${esc(it.ytUrl)}', '_blank')">
                <div class="wall-rk" style="${rkColor}">${it.rank}</div>
                <img class="wall-img" src="${esc(coverSrc(it.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                <div class="wall-text">
                  <div class="wall-song">${esc(it.title)}</div>
                  <div class="wall-artist">${esc(it.artist)}</div>
                </div>
                <div>${formatChangeHtml(it.changeType, it.changeVal)}</div>
              </div>`;
            })
            .join("")
        : `<div style="padding:22px;font-size:12px;color:var(--text-dim);text-align:center">Sem resultados neste chart</div>`;

      return `<div class="wall-col">
        <div class="wall-header" style="border-top: 3px solid ${c.meta.color}">
          <div class="wall-title">
            <span class="plat-dot" style="background:${c.meta.color}"></span>
            ${esc(c.meta.name)}
          </div>
          <button class="wall-open-btn" data-openfull="${cid}">Top ${c.count} →</button>
        </div>
        <div class="wall-list">${listHtml}</div>
      </div>`;
    })
    .join("");

  if (state.activeView === "walls") renderSearchBanner(totalMatches);

  grid.querySelectorAll("[data-openfull]").forEach((btn) => {
    btn.addEventListener("click", () => switchToSingleChart(btn.dataset.openfull));
  });
}

function renderSingleChart() {
  const d = state.data;
  if (!d) return;
  updateSingleTabLabel();

  const dirEl = document.getElementById("singleChartsDirectory");
  const detailWrap = document.getElementById("singleChartDetailWrap");
  const cid = state.activeSingleChart;

  // Directory mode: "Top 100 Charts" (before selecting a specific chart)
  if (!cid || !d.charts[cid]) {
    if (dirEl) dirEl.classList.remove("hidden");
    if (detailWrap) detailWrap.classList.add("hidden");
    if (state.activeView === "single") renderSearchBanner(null);
    if (!dirEl) return;

    const big4Set = new Set(["melon_top100", "genie", "flo", "bugs"]);
    const renderHubCard = (chartId) => {
      const c = d.charts[chartId];
      if (!c) return "";
      const top1 = c.items?.[0];
      return `<div class="chart-hub-card" data-hubpick="${chartId}" style="border-top:3px solid ${c.meta.color}">
        <div class="chart-hub-top">
          <div style="display:flex;align-items:center;gap:8px;min-width:0">
            <span class="plat-tag" style="background:${c.meta.color}">${esc(c.meta.badge)}</span>
            <strong style="font-size:14.5px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.meta.name)}</strong>
          </div>
          <span class="spot-rk-chip">Top ${c.count || 100}</span>
        </div>
        ${
          top1
            ? `<div class="chart-hub-lead">
                <img class="leader-img" src="${esc(coverSrc(top1.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                <div style="min-width:0;flex:1">
                  <div style="font-size:10px;font-weight:800;color:var(--gold)">#1 AGORA</div>
                  <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(top1.title)}</div>
                  <div style="font-size:11.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(top1.artist)}</div>
                </div>
              </div>`
            : `<div style="font-size:12px;color:var(--text-dim);padding:10px 0">Sem dados carregados</div>`
        }
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:11.5px;color:var(--text-muted)">
          <span>${esc(c.meta.typeLabel)}</span>
          <strong style="color:#fff">Abrir Top 100 →</strong>
        </div>
      </div>`;
    };

    const big4Html = MATRIX_COLS.filter((id) => big4Set.has(id)).map(renderHubCard).join("");
    const othersHtml = MATRIX_COLS.filter((id) => !big4Set.has(id)).map(renderHubCard).join("");

    dirEl.innerHTML = `
      <div class="section-toolbar">
        <div>
          <h2>Top 100 Charts — Escolha uma Plataforma</h2>
          <p class="section-desc">
            Selecione qualquer parada abaixo para abrir o <strong>Top 100</strong> completo em tempo real.
          </p>
        </div>
      </div>
      <div class="charts-hub-section-label">🇰🇷 Big 4 da Coreia do Sul (Tempo Real)</div>
      <div class="charts-hub-grid">${big4Html}</div>
      <div class="charts-hub-section-label">🌏 Demais Paradas Coreanas &amp; Streaming</div>
      <div class="charts-hub-grid">${othersHtml}</div>
    `;

    dirEl.querySelectorAll("[data-hubpick]").forEach((card) => {
      card.addEventListener("click", () => switchToSingleChart(card.dataset.hubpick));
    });
    return;
  }

  if (dirEl) dirEl.classList.add("hidden");
  if (detailWrap) detailWrap.classList.remove("hidden");

  const c = d.charts[cid];
  let items = c.items || [];

  const headerEl = document.getElementById("singleChartHeader");
  headerEl.style.borderLeft = `4px solid ${c.meta.color}`;
  headerEl.innerHTML = `
    <div>
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap">
        <button type="button" class="btn-ghost-sm" id="backToAllChartsBtn" style="padding:4px 10px;font-size:11.5px">← Todos os Charts</button>
        <span class="plat-tag" style="background:${c.meta.color};font-size:10.5px;padding:3px 8px">${esc(c.meta.badge)}</span>
        <h2 style="font-size:18.5px;font-weight:800">${esc(c.meta.name)} <span style="color:var(--text-muted);font-weight:500;font-size:13.5px">(${esc(c.meta.krName)})</span></h2>
      </div>
      <div style="font-size:12px;color:var(--text-muted)">
        <strong>${esc(c.meta.typeLabel)}</strong> · ${c.count} músicas (${c.latencyMs}ms)
      </div>
    </div>
    <div>
      <a href="${esc(c.meta.officialUrl)}" target="_blank" rel="noopener" class="btn-icon-link btn-icon-plat" style="padding:7.5px 12px;font-size:12px">
        Site Oficial (${esc(c.meta.badge)}) ↗
      </a>
    </div>
  `;

  document.getElementById("backToAllChartsBtn")?.addEventListener("click", () => {
    state.activeSingleChart = "";
    renderPlatformBar();
    renderSingleChart();
  });

  if (state.searchQuery) {
    items = items.filter((it) => matchesQuery(it.title, it.artist, it.album, state.searchQuery));
  }
  if (state.activeView === "single") renderSearchBanner(items.length);

  const tbody = document.getElementById("singleTableBody");
  const mobileList = document.getElementById("singleMobileList");

  if (!items.length) {
    const empty = `<div style="padding:32px;text-align:center;color:var(--text-muted)">Nenhuma faixa encontrada.</div>`;
    tbody.innerHTML = `<tr><td colspan="6">${empty}</td></tr>`;
    mobileList.innerHTML = empty;
    return;
  }

  // Mobile Native Single-Chart Rows
  mobileList.innerHTML = items
    .map((it) => {
      const rkClass = it.rank <= 3 ? `rk-${it.rank}` : "";
      return `<div class="msong-card" style="padding:10px 12px">
        <div class="msong-top">
          <div style="display:flex;flex-direction:column;align-items:center;width:30px;flex-shrink:0">
            <span class="msong-rk ${rkClass}" style="width:auto">${it.rank}</span>
            ${formatChangeHtml(it.changeType, it.changeVal)}
          </div>
          <img class="msong-cover" src="${esc(coverSrc(it.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
          <div class="msong-info" data-filterartist="${esc(it.artist)}">
            <div class="msong-title">${esc(it.title)}</div>
            <div class="msong-artist">${esc(it.artist)}${it.extra ? ` • <span style="color:#93c5fd">${esc(it.extra)}</span>` : ""}</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <a class="msong-play" href="${esc(it.ytUrl)}" target="_blank" rel="noopener" title="YouTube">▶</a>
          </div>
        </div>
      </div>`;
    })
    .join("");

  // Desktop Table
  tbody.innerHTML = items
    .map((it) => {
      const rkClass = it.rank <= 3 ? `rk-${it.rank}` : "";
      return `<tr>
        <td class="col-rk ${rkClass}">${it.rank}</td>
        <td>${formatChangeHtml(it.changeType, it.changeVal)}</td>
        <td>
          <div class="song-cell" style="cursor:default">
            <img class="song-cover" src="${esc(coverSrc(it.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div class="song-meta">
              <div class="song-title">${esc(it.title)}</div>
              <div class="song-artist" style="cursor:pointer;text-decoration:underline dotted" data-filterartist="${esc(it.artist)}" title="Filtrar por este artista">${esc(it.artist)}</div>
            </div>
          </div>
        </td>
        <td style="text-align:left;color:var(--text-muted);font-size:12.5px">${esc(it.album)}</td>
        <td style="font-weight:700;color:#93c5fd;font-size:12px">${esc(it.extra || "—")}</td>
        <td>
          <div class="act-btns">
            <a class="btn-icon-link" href="${esc(it.ytUrl)}" target="_blank" rel="noopener">▶ YouTube</a>
            <a class="btn-icon-link btn-icon-plat" href="${esc(it.url)}" target="_blank" rel="noopener">Abrir ↗</a>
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

function renderWatchlist() {
  const d = state.data;
  if (!d) return;
  const wl = d.watchlist || [];
  document.getElementById("watchlistBadge").textContent = wl.length;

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
    ? `<span>Toque para seguir:</span>` +
      topArtists.map((a) => `<button class="sug-chip" data-addwl="${esc(a)}">+ ${esc(a)}</button>`).join("")
    : "";

  sugEl.querySelectorAll("[data-addwl]").forEach((btn) => {
    btn.addEventListener("click", () => addArtistWatchlist(btn.dataset.addwl));
  });

  const tagsEl = document.getElementById("pinnedArtistTags");
  tagsEl.innerHTML = wl
    .map(
      (term) => `<span class="pinned-tag">
        ⭐ ${esc(term)}
        <button data-delwl="${esc(term)}" title="Remover">✕</button>
      </span>`
    )
    .join("");

  tagsEl.querySelectorAll("[data-delwl]").forEach((btn) => {
    btn.addEventListener("click", () => removeArtistWatchlist(btn.dataset.delwl));
  });

  const resultsEl = document.getElementById("watchlistResults");
  if (!wl.length) {
    resultsEl.innerHTML = `
      <div class="table-card" style="padding:30px;text-align:center;color:var(--text-muted)">
        Toque em um artista acima ou digite o nome do seu grupo favorito para rastrear todas as músicas dele nos 10 charts!
      </div>`;
    return;
  }

  resultsEl.innerHTML = wl
    .map((term) => {
      const needle = term.toLowerCase();
      const matched = (d.unified.items || []).filter(
        (u) => u.artist.toLowerCase().includes(needle) || u.title.toLowerCase().includes(needle)
      );

      if (!matched.length) {
        return `<div class="artist-report-card">
          <div class="artist-report-head">
            <h3>⭐ ${esc(term)}</h3>
            <span style="font-size:12px;color:var(--text-dim)">Sem músicas no Top 100 agora</span>
          </div>
        </div>`;
      }

      const rowsHtml = matched
        .map((u) => {
          const chips = MATRIX_COLS.filter((cid) => u.ranks[cid] != null)
            .map((cid) => {
              const rk = u.ranks[cid];
              const badge = d.charts[cid]?.meta?.badge || cid;
              return `<span class="spot-rk-chip ${rk === 1 ? "is-one" : ""}">${esc(badge)} #${rk}</span>`;
            })
            .join("");

          return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-top:1px solid var(--border);flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:10px">
              <img class="song-cover" src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
              <div>
                <div style="font-weight:700;font-size:13.5px">${esc(u.title)} <span style="color:var(--text-muted);font-weight:500">(#${u.unifiedRank})</span></div>
                <div style="font-size:12px;color:var(--text-muted)">${esc(u.artist)}</div>
              </div>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap">${chips}</div>
          </div>`;
        })
        .join("");

      return `<div class="artist-report-card">
        <div class="artist-report-head">
          <h3>⭐ ${esc(term)}</h3>
          <span class="spot-score-badge">${matched.length} música${matched.length > 1 ? "s" : ""}</span>
        </div>
        ${rowsHtml}
      </div>`;
    })
    .join("");
}

function fmtInt(n) {
  if (n == null || isNaN(n)) return "—";
  return Number(n).toLocaleString("pt-BR");
}

function fmtSignedInt(n) {
  if (n == null || isNaN(n) || Number(n) === 0) return `<span class="chg-same">0</span>`;
  const v = Number(n);
  const cls = v > 0 ? "chg-up" : "chg-down";
  const sign = v > 0 ? "+" : "";
  return `<span class="${cls}" style="font-weight:700">${sign}${v.toLocaleString("pt-BR")}</span>`;
}

function fmtMillionsToHuman(mVal, unit = "") {
  if (mVal == null || isNaN(mVal)) return "—";
  const v = Number(mVal);
  if (v >= 1000) {
    return `${(v / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} bi${unit}`;
  }
  return `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })} mi${unit}`;
}

function kworbCatBadge(cat) {
  if (cat === "girl") return `<span class="kworb-cat-tag kwcat-girl">GIRL GROUP</span>`;
  if (cat === "boy") return `<span class="kworb-cat-tag kwcat-boy">BOY GROUP</span>`;
  const lbl = cat === "band" ? "K-BAND" : cat === "virtual" ? "VIRTUAL" : "CO-ED";
  return `<span class="kworb-cat-tag kwcat-other">${lbl}</span>`;
}

function matchesKworbCategory(cat) {
  if (state.kworbCategory === "all") return true;
  if (state.kworbCategory === "girl") return cat === "girl";
  if (state.kworbCategory === "boy") return cat === "boy";
  return cat !== "girl" && cat !== "boy";
}

function findKworbGroupOverview(groupId) {
  const groups = state.data?.kworb?.groupsOverview || [];
  return groups.find((g) => g.groupId === groupId) || null;
}

function openKworbGroupModal(groupId) {
  openGroupProfile(groupId);
}

const MEMBER_GRADIENTS = [
  "linear-gradient(135deg, #7c5cff, #3b82f6)",
  "linear-gradient(135deg, #ec4899, #8b5cf6)",
  "linear-gradient(135deg, #10b981, #0ea5e9)",
  "linear-gradient(135deg, #f59e0b, #ef4444)",
  "linear-gradient(135deg, #06b6d4, #6366f1)",
  "linear-gradient(135deg, #f43f5e, #fb923c)",
];

function normGroupLookup(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, "");
}

async function ensureGroupsCatalog() {
  if (state.groupsCatalog) return state.groupsCatalog;
  try {
    const r = await fetch("/api/groups");
    if (r.ok) {
      const j = await r.json();
      state.groupsCatalog = j.groups || [];
    }
  } catch {
    state.groupsCatalog = [];
  }
  return state.groupsCatalog || [];
}

function resolveGroupIdByArtistName(artistStr) {
  if (!artistStr) return "";
  const candidates = [
    artistStr,
    artistStr.split(/[,&/]/)[0].trim(),
    artistStr.replace(/\([^)]*\)/g, "").split(/[,&/]/)[0].trim(),
  ];
  const pm = artistStr.match(/\(([^)]+)\)/);
  if (pm) candidates.push(pm[1]);

  const cat = state.groupsCatalog || [];
  for (const cand of candidates) {
    const nk = normGroupLookup(cand);
    if (!nk) continue;
    for (const g of cat) {
      if ((g.aliases || [g.name, g.krName]).some((al) => normGroupLookup(al) === nk)) {
        return g.id;
      }
    }
    for (const g of state.data?.kworb?.groupsOverview || []) {
      if (normGroupLookup(g.name) === nk || normGroupLookup(g.krName) === nk) {
        return g.groupId;
      }
    }
  }
  return "";
}

function formatBirthAndAge(isoDate) {
  if (!isoDate) return "";
  const parts = String(isoDate).split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts.map(Number);
  if (!y || !m || !d) return isoDate;
  const now = new Date();
  let age = now.getFullYear() - y;
  const hadBday = now.getMonth() + 1 > m || (now.getMonth() + 1 === m && now.getDate() >= d);
  if (!hadBday) age--;
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y} (${age} anos)`;
}

function getKoreanChartSongsForGroup(profile) {
  const unifiedItems = state.data?.unified?.items || [];
  const aliasesNorm = new Set((profile.aliases || [profile.name, profile.krName]).map(normGroupLookup).filter(Boolean));
  return unifiedItems.filter((u) => {
    const rawParts = String(u.artist || "").split(/[,&/]/);
    for (const part of rawParts) {
      const clean = normGroupLookup(part.replace(/\([^)]*\)/g, ""));
      if (aliasesNorm.has(clean)) return true;
      const pm = part.match(/\(([^)]+)\)/);
      if (pm && aliasesNorm.has(normGroupLookup(pm[1]))) return true;
    }
    return aliasesNorm.has(normGroupLookup(u.artistKey));
  });
}

async function openGroupProfile(groupId) {
  if (!groupId) return;
  ensureKpopExtras(false);
  if (state.activeView !== "profile") {
    state.profilePrevView = state.activeView;
  }
  state.activeProfileId = groupId;
  state.profileShowAllSongs = false;
  state.profileSongsSort = "streams";
  state.profileSongsQuery = "";
  state.profileError = "";

  if (state.profileCache[groupId]) {
    state.profileData = state.profileCache[groupId];
    state.profileLoading = false;
    setActiveView("profile");
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  state.profileData = null;
  state.profileLoading = true;
  setActiveView("profile");
  window.scrollTo({ top: 0, behavior: "smooth" });

  try {
    const res = await fetch(`/api/profile?id=${encodeURIComponent(groupId)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    state.profileCache[groupId] = json;
    if (state.activeProfileId === groupId) {
      state.profileData = json;
    }
  } catch (err) {
    if (state.activeProfileId === groupId) {
      state.profileError = err.message || "Falha ao carregar perfil do grupo";
    }
  } finally {
    if (state.activeProfileId === groupId) {
      state.profileLoading = false;
      renderProfileView();
    }
  }
}

function openPhotoLightbox(url, caption) {
  const modal = document.getElementById("songModal");
  const content = document.getElementById("songModalContent");
  content.innerHTML = `
    <div style="text-align:center;padding-top:6px">
      <img src="${esc(url)}" style="max-width:100%;max-height:70vh;border-radius:14px;object-fit:contain;background:#090b12" alt="" />
      ${caption ? `<div style="margin-top:10px;font-size:13px;color:var(--text-muted);font-weight:600">${esc(caption)}</div>` : ""}
    </div>`;
  modal.classList.remove("hidden");
}

function renderSpotifyDiscographySection() {
  const wrap = document.getElementById("profileSpotifySectionBody");
  const p = state.profileData;
  if (!wrap || !p) return;

  const kwSongs = p.kworbSongs || {};
  const allSongs = kwSongs.songs || [];
  const summary = kwSongs.summary || {};

  if (!allSongs.length) {
    wrap.innerHTML = `<div style="padding:20px;color:var(--text-muted);text-align:center">
      Discografia detalhada no Kworb indisponível no momento para este grupo.
    </div>`;
    return;
  }

  let filtered = [...allSongs];
  if (state.profileSongsQuery.trim()) {
    const q = state.profileSongsQuery.toLowerCase().trim();
    filtered = filtered.filter((s) => s.title.toLowerCase().includes(q));
  }
  if (state.profileSongsSort === "daily") {
    filtered.sort((a, b) => b.daily - a.daily || b.streams - a.streams);
  } else {
    filtered.sort((a, b) => b.streams - a.streams);
  }

  const isFiltering = Boolean(state.profileSongsQuery.trim());
  const visible = state.profileShowAllSongs || isFiltering ? filtered : filtered.slice(0, 10);

  const stSum = summary.streams || {};
  const dySum = summary.daily || {};
  const trSum = summary.tracks || {};

  const summaryHtml = stSum.total
    ? `<div class="sp-summary">
        <span class="spot-rk-chip">Total Exato: <strong style="color:#4ade80">${fmtInt(stSum.total)}</strong></span>
        <span class="spot-rk-chip">Streams Hoje: <strong style="color:#86efac">+${fmtInt(dySum.total)}/dia</strong></span>
        <span class="spot-rk-chip">Faixas no Spotify: <strong>${fmtInt(trSum.total || allSongs.length)}</strong></span>
        ${stSum.solo ? `<span class="spot-rk-chip">Só Grupo: <strong>${fmtInt(stSum.solo)}</strong></span>` : ""}
        ${stSum.asFeature ? `<span class="spot-rk-chip">Colaborações (Feat): <strong>${fmtInt(stSum.asFeature)}</strong></span>` : ""}
      </div>`
    : "";

  const rowsHtml = visible
    .map(
      (s, idx) => `<tr>
        <td class="col-rk ${idx < 3 ? `rk-${idx + 1}` : ""}">${idx + 1}</td>
        <td class="ttl">
          <div style="font-weight:700;color:#fff;font-size:13.5px">
            ${esc(s.title)}
            ${s.isFeature ? `<span class="sp-feat-tag">FEAT</span>` : ""}
          </div>
        </td>
        <td class="num" style="color:#4ade80">+${fmtInt(s.daily)}</td>
        <td class="num" style="color:#fff">${fmtInt(s.streams)}</td>
        <td class="hide-mobile">
          ${
            s.spotifyUrl
              ? `<a href="${esc(s.spotifyUrl)}" target="_blank" rel="noopener" class="btn-icon-link" style="background:rgba(29,185,84,0.16);color:#4ade80;border-color:rgba(29,185,84,0.4)">🟢 Ouvir</a>`
              : "—"
          }
        </td>
      </tr>`
    )
    .join("");

  const expandBtnHtml =
    !isFiltering && filtered.length > 10
      ? `<button class="sp-expand-btn" id="toggleAllSpotifySongsBtn">
          ${
            state.profileShowAllSongs
              ? `▲ Mostrar apenas o Top 10 do Spotify`
              : `▼ Mostrar todas as ${fmtInt(filtered.length)} músicas no Spotify (Streams Diários e Totais)`
          }
        </button>`
      : "";

  wrap.innerHTML = `
    ${summaryHtml}
    <div class="table-card" style="border-radius:14px">
      <div class="table-scroll">
        <table class="sp-table">
          <thead>
            <tr>
              <th class="col-rk">#</th>
              <th style="text-align:left">Música no Spotify</th>
              <th class="num">Streams Diários (24h)</th>
              <th class="num">Streams Totais</th>
              <th class="hide-mobile">Spotify</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
    ${expandBtnHtml}
  `;

  document.getElementById("toggleAllSpotifySongsBtn")?.addEventListener("click", () => {
    state.profileShowAllSongs = !state.profileShowAllSongs;
    renderSpotifyDiscographySection();
  });
}

function renderProfileDirectory(container) {
  ensureGroupsCatalog().then(() => {
    if (state.activeView === "profile" && !state.activeProfileId && !state._dirRenderedCat) {
      state._dirRenderedCat = true;
      renderProfileView();
    }
  });

  const kwOverview = state.data?.kworb?.groupsOverview || [];
  const kwById = Object.fromEntries(kwOverview.map((g) => [g.groupId, g]));
  const catList = state.groupsCatalog || [];

  const mergedMap = new Map();
  for (const g of kwOverview) {
    mergedMap.set(g.groupId, {
      id: g.groupId,
      name: g.name,
      krName: g.krName,
      category: g.category,
      image: g.image || "",
      listeners: g.spotifyListeners?.listeners || 0,
      totalMillions: g.spotifyStreams?.totalMillions || 0,
      hasProfile: catList.find((x) => x.id === g.groupId)?.hasProfile || false,
      power: g.compositePower || 0,
    });
  }
  for (const c of catList) {
    if (!mergedMap.has(c.id)) {
      const kw = kwById[c.id];
      mergedMap.set(c.id, {
        id: c.id,
        name: c.name,
        krName: c.krName,
        category: c.category,
        image: kw?.image || "",
        listeners: kw?.spotifyListeners?.listeners || 0,
        totalMillions: kw?.spotifyStreams?.totalMillions || 0,
        hasProfile: c.hasProfile,
        power: kw?.compositePower || (c.hasProfile ? 10 : 0),
      });
    }
  }

  let items = [...mergedMap.values()].sort((a, b) => (b.hasProfile ? 1 : 0) - (a.hasProfile ? 1 : 0) || b.power - a.power);
  if (state.profileDirCat !== "all") {
    items = items.filter((g) =>
      state.profileDirCat === "girl"
        ? g.category === "girl"
        : state.profileDirCat === "boy"
        ? g.category === "boy"
        : g.category !== "girl" && g.category !== "boy"
    );
  }
  if (state.searchQuery) {
    items = items.filter((g) => matchesQuery(g.name, g.krName, g.category, state.searchQuery));
  }
  if (state.activeView === "profile") renderSearchBanner(items.length);

  container.innerHTML = `
    <div class="section-toolbar">
      <div>
        <h2>👤 Perfis Completos — Grupos de K-Pop</h2>
        <p class="section-desc">
          Toque em qualquer grupo para ver integrantes com fotos, curiosidades, charts na Coreia e a discografia completa do Spotify no Kworb (Top 10 expansível para todas as músicas).
        </p>
      </div>
      <div class="filter-chips" id="profileDirCatChips">
        <button class="chip ${state.profileDirCat === "all" ? "active" : ""}" data-pcat="all">Todos (${mergedMap.size})</button>
        <button class="chip ${state.profileDirCat === "girl" ? "active" : ""}" data-pcat="girl">Girl Groups</button>
        <button class="chip ${state.profileDirCat === "boy" ? "active" : ""}" data-pcat="boy">Boy Groups</button>
        <button class="chip ${state.profileDirCat === "other" ? "active" : ""}" data-pcat="other">Bandas / Co-ed / Virtuais</button>
      </div>
    </div>
    <div class="groups-dir-grid">
      ${items
        .map(
          (g) => `<div class="group-dir-card" data-openprofile="${esc(g.id)}">
            <img class="group-dir-img" src="${esc(coverSrc(g.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div style="min-width:0;flex:1">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span style="font-weight:800;font-size:14.5px;color:#fff">${esc(g.name)}</span>
                ${kworbCatBadge(g.category)}
              </div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:2px">${esc(g.krName)}</div>
              <div style="font-size:11px;color:#4ade80;font-weight:700;margin-top:4px">
                ${
                  g.listeners
                    ? `🎧 ${fmtInt(g.listeners)} ouvintes`
                    : g.totalMillions
                    ? `🟢 ${fmtMillionsToHuman(g.totalMillions)} streams`
                    : g.hasProfile
                    ? `✨ Perfil completo + Membros`
                    : `📊 Ver dados & Kworb`
                }
              </div>
            </div>
          </div>`
        )
        .join("")}
    </div>
  `;

  container.querySelectorAll("#profileDirCatChips [data-pcat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.profileDirCat = btn.dataset.pcat;
      renderProfileView();
    });
  });

  container.querySelectorAll("[data-openprofile]").forEach((card) => {
    card.addEventListener("click", () => openGroupProfile(card.dataset.openprofile));
  });
}

function renderProfileView() {
  const container = document.getElementById("profileContainer");
  if (!container) return;

  if (!state.activeProfileId) {
    renderProfileDirectory(container);
    return;
  }

  if (state.activeView === "profile") renderSearchBanner(null);

  if (state.profileLoading) {
    const kwGroup = findKworbGroupOverview(state.activeProfileId);
    container.innerHTML = `
      <button class="profile-back-btn" id="profileBackToListBtn">← Todos os Grupos</button>
      <div class="profile-section profile-loading">
        <div style="font-size:17px;font-weight:800;color:#fff;margin-bottom:6px">
          Carregando perfil completo de ${esc(kwGroup?.name || state.activeProfileId.toUpperCase())}...
        </div>
        <div style="font-size:13px">Buscando fotos dos membros, curiosidades e todas as músicas do Spotify no Kworb.net</div>
      </div>`;
    document.getElementById("profileBackToListBtn")?.addEventListener("click", () => {
      state.activeProfileId = "";
      renderProfileView();
    });
    return;
  }

  if (state.profileError || !state.profileData) {
    container.innerHTML = `
      <button class="profile-back-btn" id="profileBackToListBtn">← Todos os Grupos</button>
      <div class="profile-section profile-loading" style="color:#fb7185">
        Erro ao carregar perfil: ${esc(state.profileError || "Grupo não encontrado")}
      </div>`;
    document.getElementById("profileBackToListBtn")?.addEventListener("click", () => {
      state.activeProfileId = "";
      renderProfileView();
    });
    return;
  }

  const p = state.profileData;
  const kwGroup = findKworbGroupOverview(p.groupId) || {};
  const krSongs = getKoreanChartSongsForGroup(p);
  const heroImg = p.photoLarge || p.photo || kwGroup.image || krSongs[0]?.image || "";

  const kwSongs = p.kworbSongs || {};
  const spSumStreams = kwSongs.summary?.streams?.total || (kwGroup.spotifyStreams ? kwGroup.spotifyStreams.totalMillions * 1e6 : 0);
  const spSumDaily = kwSongs.summary?.daily?.total || (kwGroup.spotifyStreams ? kwGroup.spotifyStreams.dailyMillions * 1e6 : 0);
  const spTracksTotal = kwSongs.summary?.tracks?.total || (kwSongs.songs || []).length;
  const sl = kwGroup.spotifyListeners;
  const ya = kwGroup.youtubeArtist;
  const gd = kwGroup.globalDigital;

  // Facts chips
  const factItems = [
    p.debut ? ["Debut", p.debut] : null,
    p.agency ? ["Agência", p.agency] : null,
    p.fandom ? ["Fandom", p.fandom] : null,
    p.generation ? ["Geração", p.generation] : null,
    p.members?.length ? ["Integrantes", `${p.members.length} membros`] : null,
    p.colors ? ["Cores", p.colors] : null,
  ].filter(Boolean);

  // Members HTML
  const membersHtml = (p.members || []).length
    ? `<div class="profile-section">
        <div class="profile-section-head">
          <h3>👥 Integrantes de ${esc(p.name)} (${p.members.length})</h3>
          <span style="font-size:12px;color:var(--text-muted)">Fotos oficiais Wikimedia Commons &amp; ficha completa</span>
        </div>
        <div class="members-grid">
          ${p.members
            .map((m, idx) => {
              const grad = MEMBER_GRADIENTS[idx % MEMBER_GRADIENTS.length];
              const initials = esc((m.krName || m.stageName || "?").slice(0, 2));
              const photoTag = m.photo
                ? `<img class="member-photo" src="${esc(m.photo)}" loading="lazy" alt="${esc(m.stageName)}" onerror="this.outerHTML='<div class=&quot;member-photo-fallback&quot; style=&quot;background:${grad}&quot;>${initials}</div>'" />`
                : `<div class="member-photo-fallback" style="background:${grad}">${initials}</div>`;
              return `<div class="member-card">
                ${photoTag}
                <div class="member-body">
                  <div class="member-stage">
                    <span>${esc(m.stageName)}</span>
                    ${m.krName ? `<small>${esc(m.krName)}</small>` : ""}
                  </div>
                  ${m.positions ? `<div class="member-pos">${esc(m.positions)}</div>` : ""}
                  ${m.fullName ? `<div class="member-line"><b>Nome:</b> ${esc(m.fullName)}</div>` : ""}
                  ${m.birthDate ? `<div class="member-line"><b>Nasc.:</b> ${esc(formatBirthAndAge(m.birthDate))}</div>` : ""}
                  ${m.nationality ? `<div class="member-line"><b>Origem:</b> ${esc(m.nationality)}</div>` : ""}
                  ${m.fact ? `<div class="member-fact">💡 ${esc(m.fact)}</div>` : ""}
                </div>
              </div>`;
            })
            .join("")}
        </div>
      </div>`
    : "";

  // Curiosities HTML
  const curiositiesHtml = (p.curiosities || []).length
    ? `<div class="profile-section">
        <div class="profile-section-head">
          <h3>💡 Curiosidades &amp; Recordes Históricos</h3>
        </div>
        <ul class="curiosity-list">
          ${p.curiosities.map((c) => `<li><span>✨</span><span>${esc(c)}</span></li>`).join("")}
        </ul>
      </div>`
    : "";

  // Photo Gallery (Wikimedia gallery + Hero photo + Top YouTube MV HQ thumbnails)
  const galleryPhotos = [];
  const seenUrls = new Set();
  const pushPhoto = (url, caption) => {
    if (url && !seenUrls.has(url)) {
      seenUrls.add(url);
      galleryPhotos.push({ url, caption });
    }
  };
  if (p.photoLarge) pushPhoto(p.photoLarge, `${p.name} — Foto Principal`);
  for (const gp of p.gallery || []) pushPhoto(gp.url, gp.caption);
  for (const mv of (kwGroup.topMvs || []).slice(0, 6)) {
    if (mv.videoId) {
      pushPhoto(`https://i.ytimg.com/vi/${mv.videoId}/hqdefault.jpg`, `MV: ${mv.title} (${fmtInt(mv.views)} views)`);
    }
  }
  for (const ks of krSongs.slice(0, 4)) {
    if (ks.image) pushPhoto(ks.image, `Álbum: ${ks.album || ks.title}`);
  }

  const galleryHtml = galleryPhotos.length
    ? `<div class="profile-section">
        <div class="profile-section-head">
          <h3>📸 Fotos &amp; Galeria Visual (${galleryPhotos.length})</h3>
          <span style="font-size:12px;color:var(--text-muted)">Toque em qualquer foto para ampliar</span>
        </div>
        <div class="profile-gallery-grid">
          ${galleryPhotos
            .slice(0, 12)
            .map(
              (ph) => `<div class="profile-gallery-item" data-lightbox="${esc(ph.url)}" data-caption="${esc(ph.caption || "")}">
                <img src="${esc(ph.url)}" loading="lazy" onerror="this.closest('.profile-gallery-item').style.display='none'" alt="" />
                ${ph.caption ? `<div class="profile-gallery-cap">${esc(ph.caption)}</div>` : ""}
              </div>`
            )
            .join("")}
        </div>
      </div>`
    : "";

  // Group Charts (Korean 10 charts + Global Kworb charts)
  const krSongsHtml = krSongs.length
    ? krSongs
        .map((u) => {
          const chips = MATRIX_COLS.filter((cid) => u.ranks[cid] != null)
            .map((cid) => {
              const rk = u.ranks[cid];
              const badge = state.data?.charts?.[cid]?.meta?.badge || cid;
              return `<span class="spot-rk-chip ${rk === 1 ? "is-one" : ""}">${esc(badge)} #${rk}</span>`;
            })
            .join("");
          return `<div class="profile-song-row">
            <img class="song-cover" src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
            <div style="min-width:0;flex:1">
              <div style="font-weight:800;font-size:13.5px;color:#fff">${esc(u.title)} <span style="color:var(--text-muted);font-weight:600">(#${u.unifiedRank} Geral • ${u.score.toFixed(1)} pts)</span></div>
              <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px">${chips}</div>
            </div>
            <a href="${esc(u.ytUrl)}" target="_blank" rel="noopener" class="btn-icon-link">▶ YT</a>
          </div>`;
        })
        .join("")
    : `<div style="padding:16px;color:var(--text-muted);font-size:13px;background:var(--bg-surface-2);border-radius:12px">
        Nenhuma faixa no Top 100 em tempo real da Coreia neste exato momento.
      </div>`;

  const globalEntries = [
    ...(kwGroup.spotifyGlobalSongs || []).map((s) => ({ plat: "SPOTIFY GLOBAL", color: "#1DB954", rk: s.globalRank, title: s.title, metric: `${fmtInt(s.dailyStreams)} streams/dia`, url: s.spotifyUrl || s.ytUrl })),
    ...(kwGroup.appleWwSongs || []).map((s) => ({ plat: "APPLE MUSIC WW", color: "#FA243C", rk: s.globalRank, title: s.title, metric: `${fmtInt(s.points)} pts`, url: s.ytUrl })),
    ...(kwGroup.itunesWwSongs || []).map((s) => ({ plat: "iTUNES WW", color: "#a855f7", rk: s.globalRank, title: s.title, metric: `${fmtInt(s.points)} pts`, url: s.ytUrl })),
    ...(kwGroup.trendingMvs || []).map((t) => ({ plat: "YT TRENDING WW", color: "#FF204E", rk: t.globalRank, title: t.title, metric: `${t.countriesCount} países`, url: t.ytUrl })),
  ];

  const topMvsMiniHtml = (kwGroup.topMvs || [])
    .slice(0, 5)
    .map(
      (mv) => `<a href="${esc(mv.ytUrl)}" target="_blank" rel="noopener" class="profile-song-row" style="text-decoration:none;color:inherit">
        <img class="mv-thumb" src="${esc(coverSrc(mv.thumbnail))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
        <div style="min-width:0;flex:1">
          <div style="font-weight:700;font-size:13px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(mv.title)}</div>
          <div style="font-size:11.5px;color:var(--text-muted)">Total: <strong>${fmtInt(mv.views)}</strong> • 24h: <strong style="color:#fb7185">+${fmtInt(mv.views24h)}</strong></div>
        </div>
        <span style="font-size:12px;color:var(--text-muted)">↗</span>
      </a>`
    )
    .join("");

  const globalChartsColHtml = `
    ${
      globalEntries.length
        ? globalEntries
            .map(
              (g) => `<a href="${esc(g.url)}" target="_blank" rel="noopener" class="profile-song-row" style="text-decoration:none;color:inherit;justify-content:space-between">
                <div style="display:flex;align-items:center;gap:8px;min-width:0">
                  <span class="plat-tag" style="background:${g.color}">${g.plat}</span>
                  <strong style="color:var(--gold)">#${g.rk}</strong>
                  <span style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.title)}</span>
                </div>
                <span style="font-size:11.5px;color:#93c5fd;font-weight:700;flex-shrink:0">${g.metric} ↗</span>
              </a>`
            )
            .join("")
        : ""
    }
    ${
      topMvsMiniHtml
        ? `<div style="font-size:11.5px;font-weight:800;color:var(--text-muted);margin:10px 0 6px">🎬 TOP MVs DO GRUPO NO YOUTUBE (KWORB)</div>${topMvsMiniHtml}`
        : !globalEntries.length
        ? `<div style="padding:16px;color:var(--text-muted);font-size:13px;background:var(--bg-surface-2);border-radius:12px">Sem entradas ativas nos Top 200 globais hoje.</div>`
        : ""
    }
  `;

  container.innerHTML = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <button class="profile-back-btn" style="margin-bottom:0" id="profileAllGroupsBtn">👤 Todos os Grupos</button>
      ${
        state.profilePrevView && state.profilePrevView !== "profile"
          ? `<button class="profile-back-btn" style="margin-bottom:0;background:transparent" id="profileReturnPrevBtn">← Voltar para aba anterior</button>`
          : ""
      }
    </div>

    <div class="profile-hero">
      ${heroImg ? `<div class="profile-hero-bg" style="background-image:url('${esc(heroImg)}')"></div>` : ""}
      <div class="profile-hero-inner">
        <img class="profile-hero-photo" src="${esc(coverSrc(heroImg))}" onerror="this.src='${FALLBACK_COVER}'" alt="${esc(p.name)}" />
        <div class="profile-hero-info">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">
            ${kworbCatBadge(p.category)}
            ${gd ? `<span class="spot-score-badge">🌍 Global Digital #${gd.globalRank} (${fmtInt(gd.points)} pts)</span>` : ""}
          </div>
          <h1 class="profile-name">${esc(p.name)}</h1>
          <div class="profile-krname">${esc(p.krName)}</div>
          <div class="profile-facts">
            ${factItems.map(([k, v]) => `<span class="profile-fact"><b>${esc(k)}:</b> ${esc(v)}</span>`).join("")}
          </div>
          <div class="profile-links">
            <button class="btn-secondary-sm" id="profileFollowBtn">⭐ Seguir Grupo</button>
            ${p.spotifyUrl ? `<a href="${esc(p.spotifyUrl)}" target="_blank" rel="noopener" class="btn-icon-link" style="background:rgba(29,185,84,0.18);color:#4ade80;border-color:rgba(29,185,84,0.45);padding:6px 12px">🟢 Abrir Spotify</a>` : ""}
            ${kwSongs.url ? `<a href="${esc(kwSongs.url)}" target="_blank" rel="noopener" class="btn-icon-link btn-icon-plat" style="padding:6px 12px">📊 Página Kworb ↗</a>` : ""}
            ${p.wikiUrl ? `<a href="${esc(p.wikiUrl)}" target="_blank" rel="noopener" class="btn-icon-link btn-icon-plat" style="padding:6px 12px">📖 Wikipedia ↗</a>` : ""}
          </div>
        </div>
      </div>
    </div>

    <div class="profile-stats">
      <div class="profile-stat">
        <div class="profile-stat-label">🇰🇷 Charts Coreia Agora</div>
        <div class="profile-stat-val" style="color:var(--gold)">${krSongs.length} ${krSongs.length === 1 ? "música" : "músicas"}</div>
        <div class="profile-stat-sub">${krSongs[0] ? `Melhor: #${krSongs[0].unifiedRank} (${krSongs[0].title})` : "Nos 10 charts KR"}</div>
      </div>
      <div class="profile-stat">
        <div class="profile-stat-label">🎧 Ouvintes Mensais</div>
        <div class="profile-stat-val" style="color:#4ade80">${sl ? fmtInt(sl.listeners) : "—"}</div>
        <div class="profile-stat-sub">${sl ? `Global #${sl.globalRank} • Pico ${fmtInt(sl.peakListeners)}` : "Spotify Monthly"}</div>
      </div>
      <div class="profile-stat">
        <div class="profile-stat-label">🟢 Streams Totais Spotify</div>
        <div class="profile-stat-val">${spSumStreams ? fmtInt(Math.round(spSumStreams)) : "—"}</div>
        <div class="profile-stat-sub">${spTracksTotal ? `${spTracksTotal} músicas rastreadas` : "Acumulado Kworb"}</div>
      </div>
      <div class="profile-stat">
        <div class="profile-stat-label">⚡ Streams Diários Spotify</div>
        <div class="profile-stat-val" style="color:#86efac">${spSumDaily ? `+${fmtInt(Math.round(spSumDaily))}` : "—"}</div>
        <div class="profile-stat-sub">Última atualização diária</div>
      </div>
      <div class="profile-stat">
        <div class="profile-stat-label">🔴 YouTube Oficial</div>
        <div class="profile-stat-val" style="color:#fca5a5">${ya ? fmtMillionsToHuman(ya.totalViewsMillions) : "—"}</div>
        <div class="profile-stat-sub">${ya ? `${ya.videos100m} MVs acima de 100M views` : "Canal Kworb"}</div>
      </div>
      <div class="profile-stat">
        <div class="profile-stat-label">🏆 Troféus Music Shows</div>
        <div class="profile-stat-val" style="color:#fcd34d">${(() => {
          const w26 = (state.extras?.musicShows?.leaderboard || []).find((x) => x.groupId === p.groupId)?.wins || 0;
          const tot = Math.max(p.musicShowWinsTotal || 0, w26);
          return tot ? `${fmtInt(tot)} 🏆` : "—";
        })()}</div>
        <div class="profile-stat-sub">${(() => {
          const w26 = (state.extras?.musicShows?.leaderboard || []).find((x) => x.groupId === p.groupId)?.wins || 0;
          return w26 ? `+${w26} vitórias em ${state.extras?.musicShows?.year || 2026}` : "Total histórico na TV";
        })()}</div>
      </div>
    </div>

    ${(() => {
      const spMs = (p.spotifyMilestones || []).map((m) => ({
        platform: "SPOTIFY",
        color: "#1DB954",
        title: m.title,
        url: m.spotifyUrl || p.spotifyUrl || "",
        image: heroImg,
        ...m,
      }));
      const ytMs = (state.data?.kworb?.milestones || []).filter(
        (m) => m.groupId === p.groupId && m.kind === "mv"
      );
      const combined = [...spMs, ...ytMs]
        .sort((a, b) => a.daysLeft - b.daysLeft || b.progressPct - a.progressPct)
        .slice(0, 6);
      if (!combined.length) return "";
      return `
        <div class="profile-section">
          <div class="profile-section-head">
            <div>
              <h3>🎯 Próximos Marcos de ${esc(p.name)} (Previsor 100M / 500M / 1B+)</h3>
              <div style="font-size:12px;color:var(--text-muted);margin-top:2px">
                Projeção automática baseada no ritmo diário atual de streams e visualizações.
              </div>
            </div>
          </div>
          <div class="milestones-grid" style="margin-top:12px">
            ${combined
              .map(
                (m) => `<div class="milestone-card">
                  <div class="ms-top">
                    <div style="min-width:0;flex:1">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                        <span class="plat-tag" style="background:${m.platformColor || m.color}">${esc(m.platform)}</span>
                        <span class="ms-target-pill">🎯 Rumo a ${esc(m.targetLabel)}</span>
                      </div>
                      <div style="font-weight:800;font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.title)}</div>
                    </div>
                    ${m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener" class="btn-icon-link btn-icon-plat">↗</a>` : ""}
                  </div>
                  <div>
                    <div class="ms-meta-row" style="margin-bottom:5px">
                      <span>Atual: <strong style="color:#fff">${fmtInt(m.current)}</strong></span>
                      <strong style="color:#4ade80">${m.progressPct}%</strong>
                    </div>
                    <div class="ms-bar-track"><div class="ms-bar-fill" style="width:${Math.min(100, Math.max(3, m.progressPct))}%"></div></div>
                  </div>
                  <div class="ms-meta-row">
                    <span>Ritmo: <strong style="color:#86efac">+${fmtInt(m.daily)}/dia</strong></span>
                    <span>⏳ ~<strong>${m.daysLeft}d</strong> (${fmtDateBr(m.projectedDate)})</span>
                  </div>
                </div>`
              )
              .join("")}
          </div>
        </div>
      `;
    })()}

    ${(() => {
      const ex = state.extras;
      if (!ex) return "";
      const grpAlbums = (ex.circleAlbums?.items || []).filter((a) => a.groupId === p.groupId);
      const grpWins = (ex.musicShows?.recentWins || []).filter((w) => w.groupId === p.groupId);
      const grpUpcoming = (ex.comebacks?.upcoming || []).filter((c) => c.groupId === p.groupId);
      const grpRecentCb = (ex.comebacks?.recent || []).filter((c) => c.groupId === p.groupId);
      if (!grpAlbums.length && !grpWins.length && !grpUpcoming.length && !grpRecentCb.length) return "";

      return `
        <div class="profile-section">
          <div class="profile-section-head">
            <h3>💿 Álbuns Físicos (Circle), Music Shows &amp; Comebacks de ${esc(p.name)}</h3>
          </div>
          <div class="profile-charts-grid" style="margin-top:10px">
            <div>
              <div style="font-size:12px;font-weight:800;color:var(--text-muted);margin-bottom:8px">💿 CIRCLE ALBUM CHART (${esc(ex.circleAlbums?.weekLabel || "Semanal")})</div>
              ${
                grpAlbums.length
                  ? grpAlbums
                      .map(
                        (a) => `<div class="profile-song-row">
                          <img class="song-cover" src="${esc(coverSrc(a.image))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
                          <div style="min-width:0;flex:1">
                            <div style="font-weight:800;font-size:13.5px;color:#fff">#${a.rank} ${esc(a.album)}</div>
                            <div style="font-size:12px;color:var(--text-muted);margin-top:2px">
                              Semana: <strong style="color:#4ade80">${fmtInt(a.weeklySales)} cópias</strong> • Total: <strong style="color:#fff">${fmtInt(a.totalSales)}</strong>
                            </div>
                          </div>
                        </div>`
                      )
                      .join("")
                  : `<div style="padding:12px;font-size:12.5px;color:var(--text-muted);background:var(--bg-surface-2);border-radius:12px">Sem álbum no Top 100 semanal do Circle agora.</div>`
              }
            </div>
            <div>
              <div style="font-size:12px;font-weight:800;color:var(--text-muted);margin-bottom:8px">🏆 MUSIC SHOWS &amp; COMEBACKS</div>
              ${grpUpcoming
                .map(
                  (c) => `<div class="profile-song-row" style="border:1px solid rgba(0,212,255,0.35)">
                    <div style="min-width:0;flex:1">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                        <span class="plat-tag" style="background:#7c5cff">📅 ${esc(c.releaseKind.toUpperCase())}</span>
                        ${
                          c.isTba
                            ? `<span class="cb-tba-pill">TBA</span>`
                            : `<span class="cb-countdown-pill" data-countdown-iso="${esc(c.releaseIsoKst)}">${esc(computeKstCountdownText(c.releaseIsoKst, false))}</span>`
                        }
                      </div>
                      <div style="font-weight:800;font-size:13.5px;color:#fff;margin-top:4px">${esc(c.albumTitle || c.songTitle || "Novo Lançamento")}</div>
                      <div style="font-size:11.5px;color:var(--text-muted)">${fmtDateBr(c.date)} • ${esc(c.kstTimeLabel || "18:00 KST")}</div>
                    </div>
                  </div>`
                )
                .join("")}
              ${
                grpWins.length
                  ? grpWins
                      .slice(0, 4)
                      .map(
                        (w) => `<div class="profile-song-row">
                          <span class="show-network-tag" style="background:${w.color}">${esc(w.showName)}</span>
                          <div style="min-width:0;flex:1">
                            <div style="font-weight:700;font-size:13px;color:#fff">🏆 ${esc(w.song)}</div>
                            <div style="font-size:11.5px;color:var(--text-muted)">${fmtDateBr(w.date)}${w.points ? ` • ${fmtInt(w.points)} pts` : ""}</div>
                          </div>
                        </div>`
                      )
                      .join("")
                  : !grpUpcoming.length
                  ? grpRecentCb
                      .slice(0, 2)
                      .map(
                        (c) => `<div class="profile-song-row">
                          <span class="plat-tag" style="background:#0ea5e9">LANÇADO</span>
                          <div style="min-width:0;flex:1">
                            <div style="font-weight:700;font-size:13px;color:#fff">${esc(c.albumTitle || c.songTitle || c.releaseKind)}</div>
                            <div style="font-size:11.5px;color:var(--text-muted)">${fmtDateBr(c.date)}</div>
                          </div>
                        </div>`
                      )
                      .join("") || `<div style="padding:12px;font-size:12.5px;color:var(--text-muted);background:var(--bg-surface-2);border-radius:12px">Sem vitórias recentes nas últimas semanas.</div>`
                  : ""
              }
            </div>
          </div>
        </div>
      `;
    })()}

    ${
      p.bio
        ? `<div class="profile-section">
            <div class="profile-section-head"><h3>📖 Sobre ${esc(p.name)}</h3></div>
            <p class="profile-bio">${esc(p.bio)}</p>
          </div>`
        : ""
    }

    <!-- COMPLETE KWORB SPOTIFY DISCOGRAPHY (TOP 10 INITIAL -> EXPAND ALL) -->
    <div class="profile-section">
      <div class="profile-section-head">
        <div>
          <h3>🟢 Músicas de ${esc(p.name)} no Spotify (Página Completa do Kworb)</h3>
          <div style="font-size:12px;color:var(--text-muted);margin-top:2px">
            Mostrando o <strong>Top 10</strong> inicialmente — expanda abaixo para ver todas as músicas com streams diários e totais.
          </div>
        </div>
        <div class="sp-tools">
          <input type="search" id="profileSpotifySearchInp" placeholder="Buscar música do grupo..." value="${esc(state.profileSongsQuery)}" />
          <button class="chip ${state.profileSongsSort === "streams" ? "active" : ""}" data-pspsort="streams">Total</button>
          <button class="chip ${state.profileSongsSort === "daily" ? "active" : ""}" data-pspsort="daily">Diário (24h)</button>
        </div>
      </div>
      <div id="profileSpotifySectionBody"></div>
    </div>

    <!-- GROUP ACTIVE CHARTS (KOREA + GLOBAL) -->
    <div class="profile-section">
      <div class="profile-section-head">
        <h3>📊 Charts Ativos de ${esc(p.name)} (Coreia do Sul &amp; Mundo)</h3>
      </div>
      <div class="profile-charts-grid">
        <div>
          <div style="font-size:12px;font-weight:800;color:var(--text-muted);margin-bottom:8px">🇰🇷 NOS CHARTS COREANOS AGORA (BIG 4 + KR)</div>
          ${krSongsHtml}
        </div>
        <div>
          <div style="font-size:12px;font-weight:800;color:var(--text-muted);margin-bottom:8px">🌍 CHARTS MUNDIAIS &amp; YOUTUBE KWORB</div>
          ${globalChartsColHtml}
        </div>
      </div>
    </div>

    ${membersHtml}
    ${curiositiesHtml}
    ${galleryHtml}
  `;

  renderSpotifyDiscographySection();

  document.getElementById("profileAllGroupsBtn")?.addEventListener("click", () => {
    state.activeProfileId = "";
    renderProfileView();
  });

  document.getElementById("profileReturnPrevBtn")?.addEventListener("click", () => {
    setActiveView(state.profilePrevView || "kworb");
  });

  document.getElementById("profileFollowBtn")?.addEventListener("click", () => {
    addArtistWatchlist(p.name);
    setActiveView("watchlist");
  });

  document.getElementById("profileSpotifySearchInp")?.addEventListener("input", (e) => {
    state.profileSongsQuery = e.target.value;
    renderSpotifyDiscographySection();
  });

  container.querySelectorAll("[data-pspsort]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.profileSongsSort = btn.dataset.pspsort;
      container.querySelectorAll("[data-pspsort]").forEach((b) => b.classList.toggle("active", b.dataset.pspsort === state.profileSongsSort));
      renderSpotifyDiscographySection();
    });
  });

  container.querySelectorAll("[data-lightbox]").forEach((el) => {
    el.addEventListener("click", () => openPhotoLightbox(el.dataset.lightbox, el.dataset.caption));
  });
}

function renderKworb() {
  const d = state.data;
  if (!d) return;
  const kw = d.kworb || {};
  const rankings = kw.rankings || {};
  const overview = kw.groupsOverview || [];
  const hl = kw.highlights || {};

  const badgeEl = document.getElementById("kworbGroupsBadge");
  if (badgeEl) badgeEl.textContent = overview.length || 0;

  // Render 4 KPI Cards
  const kpiGrid = document.getElementById("kworbHighlightsGrid");
  const topGd = hl.topGlobalDigitalGroup;
  const topSl = hl.topListenersGroup;
  const topSd = hl.topDailyStreamsGroup;
  const topMv24 = hl.top24hMv;

  const imgOf = (gid, fallback = "") => findKworbGroupOverview(gid)?.image || fallback;

  kpiGrid.innerHTML = [
    topGd
      ? `<div class="kworb-kpi-card" data-kwgroup="${esc(topGd.groupId)}">
          <div class="kworb-kpi-head"><span>👑 #1 GLOBAL DIGITAL (K-POP)</span><span>GLOBAL #${topGd.globalRank}</span></div>
          <div class="kworb-kpi-body">
            <img class="kworb-kpi-img" src="${esc(coverSrc(imgOf(topGd.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
            <div style="min-width:0">
              <div class="kworb-kpi-title">${esc(topGd.name)}</div>
              <div class="kworb-kpi-val">${fmtInt(topGd.points)} pts hoje</div>
              <div class="kworb-kpi-sub">Em ${topGd.countriesCount} países (Top: ${esc(topGd.topCountry)})</div>
            </div>
          </div>
        </div>`
      : "",
    topSl
      ? `<div class="kworb-kpi-card" data-kwgroup="${esc(topSl.groupId)}">
          <div class="kworb-kpi-head"><span>🎧 #1 OUVINTES MENSAIS</span><span>GLOBAL #${topSl.globalRank}</span></div>
          <div class="kworb-kpi-body">
            <img class="kworb-kpi-img" src="${esc(coverSrc(imgOf(topSl.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
            <div style="min-width:0">
              <div class="kworb-kpi-title">${esc(topSl.name)}</div>
              <div class="kworb-kpi-val">${fmtInt(topSl.listeners)} ouvintes</div>
              <div class="kworb-kpi-sub">Pico: ${fmtInt(topSl.peakListeners)} (#${topSl.peakGlobalRank})</div>
            </div>
          </div>
        </div>`
      : "",
    topSd
      ? `<div class="kworb-kpi-card" data-kwgroup="${esc(topSd.groupId)}">
          <div class="kworb-kpi-head"><span>🟢 #1 STREAMS DIÁRIOS SPOTIFY</span><span>GLOBAL #${topSd.globalRank}</span></div>
          <div class="kworb-kpi-body">
            <img class="kworb-kpi-img" src="${esc(coverSrc(imgOf(topSd.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
            <div style="min-width:0">
              <div class="kworb-kpi-title">${esc(topSd.name)}</div>
              <div class="kworb-kpi-val">${fmtMillionsToHuman(topSd.dailyMillions, "/dia")}</div>
              <div class="kworb-kpi-sub">Total: ${fmtMillionsToHuman(topSd.totalMillions)} streams</div>
            </div>
          </div>
        </div>`
      : "",
    topMv24
      ? `<div class="kworb-kpi-card" onclick="window.open('${esc(topMv24.ytUrl)}', '_blank')">
          <div class="kworb-kpi-head"><span>🔴 MV MAIS VISTO (24H)</span><span>YOUTUBE ↗</span></div>
          <div class="kworb-kpi-body">
            <img class="kworb-kpi-img" src="${esc(coverSrc(topMv24.thumbnail))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
            <div style="min-width:0">
              <div class="kworb-kpi-title">${esc(topMv24.groupName)} — ${esc(topMv24.title)}</div>
              <div class="kworb-kpi-val" style="color:#fb7185">+${fmtInt(topMv24.views24h)} views/24h</div>
              <div class="kworb-kpi-sub">Total: ${fmtInt(topMv24.views)} views</div>
            </div>
          </div>
        </div>`
      : "",
  ].join("");

  kpiGrid.querySelectorAll("[data-kwgroup]").forEach((el) => {
    el.addEventListener("click", () => openKworbGroupModal(el.dataset.kwgroup));
  });

  // Update active subtab buttons
  document.querySelectorAll("#kworbSubtabs [data-kwtab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.kwtab === state.kworbTab);
  });

  const mobileEl = document.getElementById("kworbMobileList");
  const desktopEl = document.getElementById("kworbDesktopContainer");
  const sortBar = document.getElementById("kworbSortBar");
  sortBar.classList.add("hidden");
  sortBar.innerHTML = "";

  if (!overview.length) {
    const emptyKw = `<div class="table-card" style="padding:36px;text-align:center;color:var(--text-muted)">
      <div style="font-size:15px;font-weight:700;color:#fff;margin-bottom:6px">Dados do Kworb ainda não sincronizados neste snapshot</div>
      <div style="font-size:12.5px;margin-bottom:14px">Clique em <strong>Atualizar Agora</strong> para buscar ao vivo os rankings globais de grupos de K-Pop no Kworb.net.</div>
      <button class="btn-primary" id="syncKworbNowBtn">🔄 Sincronizar Kworb Agora</button>
    </div>`;
    mobileEl.innerHTML = emptyKw;
    desktopEl.innerHTML = emptyKw;
    document.querySelectorAll("#syncKworbNowBtn").forEach((b) => b.addEventListener("click", () => loadCharts(true)));
    return;
  }

  const q = state.searchQuery;
  const filterGroupRow = (name, krName, category, extraTitle = "") =>
    matchesKworbCategory(category) && matchesQuery(extraTitle || name, `${name} ${krName || ""}`, category, q);

  // TAB 1: OVERVIEW
  if (state.kworbTab === "overview") {
    const rows = overview.filter((g) => filterGroupRow(g.name, g.krName, g.category));
    if (state.activeView === "kworb") renderSearchBanner(rows.length);

    mobileEl.innerHTML = rows.length
      ? rows
          .map((g, i) => {
            const sl = g.spotifyListeners;
            const ss = g.spotifyStreams;
            const ya = g.youtubeArtist;
            const gd = g.globalDigital;
            return `<div class="msong-card" data-kwgroup="${esc(g.groupId)}">
              <div class="msong-top">
                <div class="msong-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</div>
                <img class="msong-cover" src="${esc(coverSrc(g.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                <div class="msong-info">
                  <div class="msong-title">${esc(g.name)} ${kworbCatBadge(g.category)}</div>
                  <div class="msong-artist">${esc(g.krName)}</div>
                </div>
              </div>
              <div class="msong-badges">
                ${gd ? `<span class="mpill rk-tier-1">🌍 Digital #${gd.globalRank} (${fmtInt(gd.points)} pts)</span>` : ""}
                ${sl ? `<span class="mpill rk-tier-3">🎧 ${fmtInt(sl.listeners)} ouvintes</span>` : ""}
                ${ss ? `<span class="mpill rk-tier-10">🟢 ${fmtMillionsToHuman(ss.totalMillions)} (${fmtMillionsToHuman(ss.dailyMillions, "/d")})</span>` : ""}
                ${ya ? `<span class="mpill rk-tier-50">🔴 YT ${fmtMillionsToHuman(ya.totalViewsMillions)}</span>` : ""}
              </div>
            </div>`;
          })
          .join("")
      : `<div style="padding:28px;text-align:center;color:var(--text-muted)">Nenhum grupo encontrado.</div>`;

    desktopEl.innerHTML = `<div class="table-card"><div class="table-scroll"><table>
      <thead>
        <tr>
          <th class="col-rk">#</th>
          <th class="col-song">Grupo de K-Pop</th>
          <th>Tipo</th>
          <th>Global Digital</th>
          <th>Spotify Ouvintes</th>
          <th>Spotify Total</th>
          <th>Spotify / Dia</th>
          <th>YouTube Total</th>
          <th>MVs 100M+</th>
          <th>Charts Globais</th>
        </tr>
      </thead>
      <tbody>
        ${
          rows.length
            ? rows
                .map((g, i) => {
                  const gd = g.globalDigital;
                  const sl = g.spotifyListeners;
                  const ss = g.spotifyStreams;
                  const ya = g.youtubeArtist;
                  return `<tr data-kwgroup="${esc(g.groupId)}" style="cursor:pointer">
                    <td class="col-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</td>
                    <td>
                      <div class="song-cell">
                        <img class="song-cover" src="${esc(coverSrc(g.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                        <div class="song-meta">
                          <div class="song-title">${esc(g.name)}</div>
                          <div class="song-artist">${esc(g.krName)}</div>
                        </div>
                      </div>
                    </td>
                    <td>${kworbCatBadge(g.category)}</td>
                    <td>${gd ? `<span class="score-pill">#${gd.globalRank} (${fmtInt(gd.points)} pts)</span>` : `<span class="rk-out">—</span>`}</td>
                    <td style="font-weight:700">${sl ? fmtInt(sl.listeners) : `<span class="rk-out">—</span>`}</td>
                    <td style="font-weight:700;color:#4ade80">${ss ? fmtMillionsToHuman(ss.totalMillions) : `<span class="rk-out">—</span>`}</td>
                    <td style="font-weight:700;color:#86efac">${ss ? fmtMillionsToHuman(ss.dailyMillions, "/dia") : `<span class="rk-out">—</span>`}</td>
                    <td style="font-weight:700;color:#fca5a5">${ya ? fmtMillionsToHuman(ya.totalViewsMillions) : `<span class="rk-out">—</span>`}</td>
                    <td>${ya ? `<strong>${ya.videos100m}</strong>` : `<span class="rk-out">—</span>`}</td>
                    <td>${g.activeGlobalChartsCount ? `<span class="spot-score-badge">${g.activeGlobalChartsCount} ativas</span>` : `<span class="rk-out">0</span>`}</td>
                  </tr>`;
                })
                .join("")
            : `<tr><td colspan="10" style="padding:30px;color:var(--text-muted)">Nenhum grupo encontrado para este filtro.</td></tr>`
        }
      </tbody>
    </table></div></div>`;
  }

  // TAB 2: SPOTIFY MONTHLY LISTENERS
  else if (state.kworbTab === "spotify_listeners") {
    const rows = (rankings.spotifyListeners || []).filter((r) => filterGroupRow(r.name, r.krName, r.category));
    if (state.activeView === "kworb") renderSearchBanner(rows.length);

    mobileEl.innerHTML = rows
      .map(
        (r, i) => `<div class="msong-card" data-kwgroup="${esc(r.groupId)}">
          <div class="msong-top">
            <div class="msong-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</div>
            <img class="msong-cover" src="${esc(coverSrc(imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div class="msong-info">
              <div class="msong-title">${esc(r.name)} ${kworbCatBadge(r.category)}</div>
              <div class="msong-artist">${fmtInt(r.listeners)} ouvintes • ${fmtSignedInt(r.dailyChange)}</div>
            </div>
            <div class="msong-right">
              <span class="score-pill">#${r.globalRank} WW</span>
            </div>
          </div>
        </div>`
      )
      .join("");

    desktopEl.innerHTML = `<div class="table-card"><div class="table-scroll"><table>
      <thead>
        <tr>
          <th class="col-rk"># K-Pop</th>
          <th>Pos. Global</th>
          <th class="col-song">Grupo</th>
          <th>Tipo</th>
          <th>Ouvintes Mensais</th>
          <th>Variação Diária</th>
          <th>Pico Global</th>
          <th>Pico de Ouvintes</th>
          <th>Links</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (r, i) => `<tr data-kwgroup="${esc(r.groupId)}" style="cursor:pointer">
              <td class="col-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</td>
              <td><span class="score-pill">#${r.globalRank}</span></td>
              <td>
                <div class="song-cell">
                  <img class="song-cover" src="${esc(coverSrc(imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                  <div class="song-meta">
                    <div class="song-title">${esc(r.name)}</div>
                    <div class="song-artist">${esc(r.krName)}</div>
                  </div>
                </div>
              </td>
              <td>${kworbCatBadge(r.category)}</td>
              <td style="font-weight:800;font-size:14px;color:#4ade80">${fmtInt(r.listeners)}</td>
              <td>${fmtSignedInt(r.dailyChange)}</td>
              <td>#${fmtInt(r.peakGlobalRank)}</td>
              <td style="color:var(--text-muted)">${fmtInt(r.peakListeners)}</td>
              <td onclick="event.stopPropagation()">
                <div class="act-btns">
                  ${r.spotifyUrl ? `<a class="btn-icon-link" style="background:rgba(29,185,84,0.16);color:#4ade80;border-color:rgba(29,185,84,0.4)" href="${esc(r.spotifyUrl)}" target="_blank" rel="noopener">Spotify</a>` : ""}
                  <a class="btn-icon-link btn-icon-plat" href="${esc(r.kworbUrl)}" target="_blank" rel="noopener">Kworb ↗</a>
                </div>
              </td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table></div></div>`;
  }

  // TAB 3: SPOTIFY STREAMS (ALL-TIME & DAILY)
  else if (state.kworbTab === "spotify_streams") {
    sortBar.classList.remove("hidden");
    sortBar.innerHTML = `
      <span>Fonte: <strong>kworb.net/spotify/artists.html</strong> (Streams acumulados na história e média diária atual)</span>
      <div class="filter-chips">
        <button class="chip ${state.kworbStreamsSort === "total" ? "active" : ""}" data-kwssort="total">Ordenar: Total na História</button>
        <button class="chip ${state.kworbStreamsSort === "daily" ? "active" : ""}" data-kwssort="daily">Ordenar: Streams Diários</button>
      </div>`;
    sortBar.querySelectorAll("[data-kwssort]").forEach((b) => {
      b.addEventListener("click", () => {
        state.kworbStreamsSort = b.dataset.kwssort;
        renderKworb();
      });
    });

    const rows = [...(rankings.spotifyStreams || [])]
      .filter((r) => filterGroupRow(r.name, r.krName, r.category))
      .sort((a, b) => (state.kworbStreamsSort === "daily" ? b.dailyMillions - a.dailyMillions : b.totalMillions - a.totalMillions));
    if (state.activeView === "kworb") renderSearchBanner(rows.length);

    mobileEl.innerHTML = rows
      .map(
        (r, i) => `<div class="msong-card" data-kwgroup="${esc(r.groupId)}">
          <div class="msong-top">
            <div class="msong-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</div>
            <img class="msong-cover" src="${esc(coverSrc(imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div class="msong-info">
              <div class="msong-title">${esc(r.name)} ${kworbCatBadge(r.category)}</div>
              <div class="msong-artist">Total: <strong>${fmtMillionsToHuman(r.totalMillions)}</strong> • Hoje: <strong style="color:#4ade80">${fmtMillionsToHuman(r.dailyMillions, "/dia")}</strong></div>
            </div>
            <span class="score-pill">#${r.globalRank} WW</span>
          </div>
        </div>`
      )
      .join("");

    desktopEl.innerHTML = `<div class="table-card"><div class="table-scroll"><table>
      <thead>
        <tr>
          <th class="col-rk"># K-Pop</th>
          <th>Pos. Global</th>
          <th class="col-song">Grupo</th>
          <th>Tipo</th>
          <th>Total de Streams</th>
          <th>Streams Diários</th>
          <th>Como Principal (Lead)</th>
          <th>Só Grupo (Sem Feat)</th>
          <th>Como Feat</th>
          <th>Links</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (r, i) => `<tr data-kwgroup="${esc(r.groupId)}" style="cursor:pointer">
              <td class="col-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</td>
              <td><span class="score-pill">#${r.globalRank}</span></td>
              <td>
                <div class="song-cell">
                  <img class="song-cover" src="${esc(coverSrc(imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                  <div class="song-meta">
                    <div class="song-title">${esc(r.name)}</div>
                    <div class="song-artist">${esc(r.krName)}</div>
                  </div>
                </div>
              </td>
              <td>${kworbCatBadge(r.category)}</td>
              <td style="font-weight:800;color:#fff">${fmtMillionsToHuman(r.totalMillions)}</td>
              <td style="font-weight:800;color:#4ade80">${fmtMillionsToHuman(r.dailyMillions, "/dia")}</td>
              <td style="color:var(--text-muted)">${fmtMillionsToHuman(r.leadMillions)}</td>
              <td style="color:var(--text-muted)">${fmtMillionsToHuman(r.soloMillions)}</td>
              <td style="color:var(--text-muted)">${fmtMillionsToHuman(r.featureMillions)}</td>
              <td onclick="event.stopPropagation()">
                <a class="btn-icon-link btn-icon-plat" href="${esc(r.kworbUrl)}" target="_blank" rel="noopener">Músicas no Kworb ↗</a>
              </td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table></div></div>`;
  }

  // TAB 4: SPOTIFY GLOBAL TOP 200 SONGS (K-POP GROUPS ONLY)
  else if (state.kworbTab === "spotify_global") {
    const rows = (rankings.spotifyGlobalSongs || []).filter((r) =>
      filterGroupRow(r.groupName, r.krName, r.category, `${r.title} ${r.artist}`)
    );
    if (state.activeView === "kworb") renderSearchBanner(rows.length);

    const emptySongs = `<div class="table-card" style="padding:30px;text-align:center;color:var(--text-muted)">Nenhuma música de grupo de K-Pop encontrada no Top 200 Global para este filtro.</div>`;

    mobileEl.innerHTML = rows.length
      ? rows
          .map(
            (r) => `<div class="msong-card" data-kwgroup="${esc(r.groupId)}">
              <div class="msong-top">
                <div style="display:flex;flex-direction:column;align-items:center;width:38px;flex-shrink:0">
                  <span class="msong-rk" style="width:auto;font-size:14px">#${r.globalRank}</span>
                  ${formatChangeHtml(r.changeType, r.changeVal)}
                </div>
                <img class="msong-cover" src="${esc(coverSrc(r.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                <div class="msong-info">
                  <div class="msong-title">${esc(r.title)}</div>
                  <div class="msong-artist">${esc(r.artist)} • <span style="color:#4ade80">${fmtInt(r.dailyStreams)}/dia</span></div>
                </div>
              </div>
            </div>`
          )
          .join("")
      : emptySongs;

    desktopEl.innerHTML = rows.length
      ? `<div class="table-card"><div class="table-scroll"><table>
          <thead>
            <tr>
              <th>Global #</th>
              <th>Var.</th>
              <th class="col-song">Música / Grupo</th>
              <th>Streams / Dia</th>
              <th>Var. Streams</th>
              <th>Streams 7 Dias</th>
              <th>Total no Chart</th>
              <th>Pico</th>
              <th>Dias</th>
              <th>Links</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `<tr data-kwgroup="${esc(r.groupId)}" style="cursor:pointer">
                  <td class="col-rk">#${r.globalRank}</td>
                  <td>${formatChangeHtml(r.changeType, r.changeVal)}</td>
                  <td>
                    <div class="song-cell">
                      <img class="song-cover" src="${esc(coverSrc(r.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                      <div class="song-meta">
                        <div class="song-title-row"><span class="song-title">${esc(r.title)}</span> ${kworbCatBadge(r.category)}</div>
                        <div class="song-artist">${esc(r.artist)}</div>
                      </div>
                    </div>
                  </td>
                  <td style="font-weight:800;color:#4ade80">${fmtInt(r.dailyStreams)}</td>
                  <td>${fmtSignedInt(r.dailyStreamsDiff)}</td>
                  <td>${fmtInt(r.sevenDayStreams)}</td>
                  <td style="color:var(--text-muted)">${fmtInt(r.totalChartStreams)}</td>
                  <td>#${r.peak}</td>
                  <td>${r.days}d</td>
                  <td onclick="event.stopPropagation()">
                    <div class="act-btns">
                      ${r.spotifyUrl ? `<a class="btn-icon-link" style="background:rgba(29,185,84,0.16);color:#4ade80;border-color:rgba(29,185,84,0.4)" href="${esc(r.spotifyUrl)}" target="_blank" rel="noopener">Spotify</a>` : ""}
                      <a class="btn-icon-link" href="${esc(r.ytUrl)}" target="_blank" rel="noopener">▶ YT</a>
                    </div>
                  </td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table></div></div>`
      : emptySongs;
  }

  // TAB 5: YOUTUBE MVs (24H VIEWS & ALL-TIME VIEWS)
  else if (state.kworbTab === "youtube_mvs") {
    sortBar.classList.remove("hidden");
    sortBar.innerHTML = `
      <span>Fonte: <strong>kworb.net/youtube/topvideos_korean.html</strong> (Filtrado exclusivamente para MVs de grupos de K-Pop)</span>
      <div class="filter-chips">
        <button class="chip ${state.kworbMvSort === "views24h" ? "active" : ""}" data-kwmvsort="views24h">🔥 Mais Vistos nas Últimas 24h</button>
        <button class="chip ${state.kworbMvSort === "viewsAll" ? "active" : ""}" data-kwmvsort="viewsAll">👑 Mais Vistos da História</button>
      </div>`;
    sortBar.querySelectorAll("[data-kwmvsort]").forEach((b) => {
      b.addEventListener("click", () => {
        state.kworbMvSort = b.dataset.kwmvsort;
        renderKworb();
      });
    });

    const rows = [...(rankings.youtubeMvs || [])]
      .filter((r) => filterGroupRow(r.groupName, r.krName, r.category, `${r.title} ${r.fullVideoTitle}`))
      .sort((a, b) => (state.kworbMvSort === "views24h" ? b.views24h - a.views24h : b.views - a.views));
    if (state.activeView === "kworb") renderSearchBanner(rows.length);

    mobileEl.innerHTML = rows
      .slice(0, 120)
      .map(
        (r, i) => `<div class="msong-card" onclick="window.open('${esc(r.ytUrl)}', '_blank')">
          <div class="msong-top">
            <div class="msong-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</div>
            <img class="mv-thumb" src="${esc(coverSrc(r.thumbnail))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div class="msong-info">
              <div class="msong-title">${esc(r.title)}</div>
              <div class="msong-artist">${esc(r.groupName)} • <strong style="color:#fb7185">+${fmtInt(r.views24h)}/24h</strong></div>
              <div style="font-size:11px;color:var(--text-dim)">Total: ${fmtInt(r.views)} views</div>
            </div>
          </div>
        </div>`
      )
      .join("");

    desktopEl.innerHTML = `<div class="table-card"><div class="table-scroll"><table>
      <thead>
        <tr>
          <th class="col-rk">#</th>
          <th class="col-song">MV / Grupo de K-Pop</th>
          <th>Tipo</th>
          <th>Views nas Últimas 24h</th>
          <th>Views Totais</th>
          <th>Links</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .slice(0, 150)
          .map(
            (r, i) => `<tr>
              <td class="col-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</td>
              <td>
                <div class="song-cell" data-kwgroup="${esc(r.groupId)}">
                  <img class="mv-thumb" src="${esc(coverSrc(r.thumbnail))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                  <div class="song-meta">
                    <div class="song-title">${esc(r.title)}</div>
                    <div class="song-artist"><strong>${esc(r.groupName)}</strong> (${esc(r.krName)})</div>
                  </div>
                </div>
              </td>
              <td>${kworbCatBadge(r.category)}</td>
              <td style="font-weight:800;color:#fb7185">+${fmtInt(r.views24h)}</td>
              <td style="font-weight:800;color:#fff">${fmtInt(r.views)}</td>
              <td>
                <div class="act-btns">
                  <a class="btn-icon-link" href="${esc(r.ytUrl)}" target="_blank" rel="noopener">▶ Assistir</a>
                  <a class="btn-icon-link btn-icon-plat" href="${esc(r.kworbUrl)}" target="_blank" rel="noopener">Kworb ↗</a>
                </div>
              </td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table></div></div>`;
  }

  // TAB 6: YOUTUBE ARTISTS TOTALS & TRENDING WORLDWIDE
  else if (state.kworbTab === "youtube_artists") {
    const artistRows = (rankings.youtubeArtists || []).filter((r) => filterGroupRow(r.name, r.krName, r.category));
    const trendingRows = (rankings.youtubeTrending || []).filter((r) =>
      filterGroupRow(r.groupName, r.krName, r.category, `${r.title} ${r.fullVideoTitle}`)
    );
    if (state.activeView === "kworb") renderSearchBanner(artistRows.length + trendingRows.length);

    mobileEl.innerHTML = artistRows
      .map(
        (r, i) => `<div class="msong-card" data-kwgroup="${esc(r.groupId)}">
          <div class="msong-top">
            <div class="msong-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</div>
            <img class="msong-cover" src="${esc(coverSrc(imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div class="msong-info">
              <div class="msong-title">${esc(r.name)} ${kworbCatBadge(r.category)}</div>
              <div class="msong-artist">${fmtMillionsToHuman(r.totalViewsMillions)} views • <strong>${r.videos100m} MVs 100M+</strong></div>
            </div>
            <span class="score-pill">#${r.globalRank} WW</span>
          </div>
        </div>`
      )
      .join("");

    const trendingHtml = trendingRows.length
      ? `<div class="table-card" style="margin-bottom:16px"><div style="padding:13px 16px;border-bottom:1px solid var(--border);font-weight:800;font-size:14px">🔥 MVs de Grupos de K-Pop no YouTube Trending Mundial Agora</div>
        <div class="table-scroll"><table>
          <thead><tr><th>Global #</th><th>Var.</th><th class="col-song">MV / Grupo</th><th>Países</th><th class="col-album">Destaques por País</th><th>Assistir</th></tr></thead>
          <tbody>
            ${trendingRows
              .map(
                (t) => `<tr>
                  <td class="col-rk">#${t.globalRank}</td>
                  <td>${formatChangeHtml(t.changeType, t.changeVal)}</td>
                  <td>
                    <div class="song-cell" data-kwgroup="${esc(t.groupId)}">
                      <img class="mv-thumb" src="${esc(coverSrc(t.thumbnail))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                      <div class="song-meta">
                        <div class="song-title">${esc(t.title)}</div>
                        <div class="song-artist">${esc(t.groupName)}</div>
                      </div>
                    </div>
                  </td>
                  <td><span class="spot-score-badge">${t.countriesCount} países</span></td>
                  <td style="text-align:left;font-size:12px;color:var(--text-muted)">${esc(t.highlights)}</td>
                  <td><a class="btn-icon-link" href="${esc(t.ytUrl)}" target="_blank" rel="noopener">▶ YT</a></td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table></div></div>`
      : "";

    desktopEl.innerHTML = `
      ${trendingHtml}
      <div class="table-card"><div class="table-scroll"><table>
        <thead>
          <tr>
            <th class="col-rk"># K-Pop</th>
            <th>Pos. Global</th>
            <th class="col-song">Grupo de K-Pop</th>
            <th>Tipo</th>
            <th>Total de Views no YouTube</th>
            <th>Vídeos Acima de 100 Milhões</th>
            <th>Kworb</th>
          </tr>
        </thead>
        <tbody>
          ${artistRows
            .map(
              (r, i) => `<tr data-kwgroup="${esc(r.groupId)}" style="cursor:pointer">
                <td class="col-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</td>
                <td><span class="score-pill">#${r.globalRank}</span></td>
                <td>
                  <div class="song-cell">
                    <img class="song-cover" src="${esc(coverSrc(imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                    <div class="song-meta">
                      <div class="song-title">${esc(r.name)}</div>
                      <div class="song-artist">${esc(r.krName)}</div>
                    </div>
                  </div>
                </td>
                <td>${kworbCatBadge(r.category)}</td>
                <td style="font-weight:800;color:#fca5a5">${fmtMillionsToHuman(r.totalViewsMillions)}</td>
                <td><span class="spot-score-badge">${r.videos100m} MVs</span></td>
                <td onclick="event.stopPropagation()"><a class="btn-icon-link btn-icon-plat" href="${esc(r.kworbUrl)}" target="_blank" rel="noopener">Canal Kworb ↗</a></td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table></div></div>`;
  }

  // TAB 7: GLOBAL DIGITAL ARTIST RANKING + WORLDWIDE iTUNES & APPLE MUSIC
  else if (state.kworbTab === "global_digital") {
    const gdRows = (rankings.globalDigital || []).filter((r) => filterGroupRow(r.name, r.krName, r.category));
    const itRows = (rankings.itunesWwSongs || []).filter((r) =>
      filterGroupRow(r.groupName, r.krName, r.category, `${r.title} ${r.artist}`)
    );
    const apRows = (rankings.appleWwSongs || []).filter((r) =>
      filterGroupRow(r.groupName, r.krName, r.category, `${r.title} ${r.artist}`)
    );
    if (state.activeView === "kworb") renderSearchBanner(gdRows.length + itRows.length + apRows.length);

    mobileEl.innerHTML = gdRows
      .map(
        (r, i) => `<div class="msong-card" data-kwgroup="${esc(r.groupId)}">
          <div class="msong-top">
            <div class="msong-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</div>
            <img class="msong-cover" src="${esc(coverSrc(imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
            <div class="msong-info">
              <div class="msong-title">${esc(r.name)} ${kworbCatBadge(r.category)}</div>
              <div class="msong-artist">Global #${r.globalRank} • <strong>${fmtInt(r.points)} pts</strong> • ${r.countriesCount} países</div>
            </div>
          </div>
          <div class="msong-badges">
            <span class="mpill rk-tier-3">Spotify ${r.spotifyPts}</span>
            <span class="mpill rk-tier-10">Apple ${r.appleMusicPts}</span>
            <span class="mpill rk-tier-50">iTunes ${r.itunesPts}</span>
            <span class="mpill rk-tier-50">YT ${r.youtubePts}</span>
          </div>
        </div>`
      )
      .join("");

    const renderWwSongMiniTable = (title, badgeColor, list) => `
      <div class="table-card">
        <div style="padding:13px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between">
          <span style="font-weight:800;font-size:14px">${title}</span>
          <span class="plat-tag" style="background:${badgeColor}">${list.length} faixas</span>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Global #</th><th>Var.</th><th class="col-song">Música / Grupo</th><th>Pontos</th><th>Pico</th></tr></thead>
            <tbody>
              ${
                list.length
                  ? list
                      .map(
                        (s) => `<tr data-kwgroup="${esc(s.groupId)}" style="cursor:pointer">
                          <td class="col-rk">#${s.globalRank}</td>
                          <td>${formatChangeHtml(s.changeType, s.changeVal)}</td>
                          <td>
                            <div class="song-cell" style="min-width:180px">
                              <img class="song-cover" src="${esc(coverSrc(s.image))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                              <div class="song-meta">
                                <div class="song-title">${esc(s.title)}</div>
                                <div class="song-artist">${esc(s.artist)}</div>
                              </div>
                            </div>
                          </td>
                          <td style="font-weight:800;color:#c4b5fd">${fmtInt(s.points)}</td>
                          <td>#${s.peak}</td>
                        </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="5" style="padding:22px;color:var(--text-muted)">Nenhuma faixa de grupo de K-Pop no Top 200 agora.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>`;

    desktopEl.innerHTML = `
      <div class="table-card"><div class="table-scroll"><table>
        <thead>
          <tr>
            <th class="col-rk"># K-Pop</th>
            <th>Global #</th>
            <th>Var.</th>
            <th class="col-song">Grupo</th>
            <th>Pontos Totais</th>
            <th>Spotify</th>
            <th>Apple M.</th>
            <th>iTunes</th>
            <th>YouTube</th>
            <th>Shazam</th>
            <th>Deezer</th>
            <th>Top País (# Países)</th>
          </tr>
        </thead>
        <tbody>
          ${
            gdRows.length
              ? gdRows
                  .map(
                    (r, i) => `<tr data-kwgroup="${esc(r.groupId)}" style="cursor:pointer">
                      <td class="col-rk ${i < 3 ? `rk-${i + 1}` : ""}">${i + 1}</td>
                      <td><span class="score-pill">#${r.globalRank}</span></td>
                      <td>${formatChangeHtml(r.changeType, r.changeVal)}</td>
                      <td>
                        <div class="song-cell">
                          <img class="song-cover" src="${esc(coverSrc(imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                          <div class="song-meta">
                            <div class="song-title-row"><span class="song-title">${esc(r.name)}</span> ${kworbCatBadge(r.category)}</div>
                            <div class="song-artist">${esc(r.krName)}</div>
                          </div>
                        </div>
                      </td>
                      <td style="font-weight:800;color:var(--gold)">${fmtInt(r.points)}</td>
                      <td>${fmtInt(r.spotifyPts)}</td>
                      <td>${fmtInt(r.appleMusicPts)}</td>
                      <td>${fmtInt(r.itunesPts)}</td>
                      <td>${fmtInt(r.youtubePts)}</td>
                      <td>${fmtInt(r.shazamPts)}</td>
                      <td>${fmtInt(r.deezerPts)}</td>
                      <td style="font-size:12px;color:var(--text-muted)"><strong>${esc(r.topCountry)}</strong> (${r.countriesCount})</td>
                    </tr>`
                  )
                  .join("")
              : `<tr><td colspan="12" style="padding:26px;color:var(--text-muted)">Nenhum grupo no Top 300 Global Digital para este filtro.</td></tr>`
          }
        </tbody>
      </table></div></div>
      <div class="kworb-dual-grid">
        ${renderWwSongMiniTable("🟣 Worldwide iTunes Song Chart (Grupos K-Pop)", "#a855f7", itRows)}
        ${renderWwSongMiniTable("🍎 Worldwide Apple Music Song Chart (Grupos K-Pop)", "#FA243C", apRows)}
      </div>`;
  } else if (state.kworbTab === "milestones") {
    let msRows = (kw.milestones || []).filter((m) => matchesKworbCategory(m.category));
    if (state.kworbMilestoneKind !== "all") {
      msRows = msRows.filter((m) => m.kind === state.kworbMilestoneKind);
    }
    if (state.searchQuery) {
      msRows = msRows.filter((m) => matchesQuery(m.title, m.groupName, m.krName, state.searchQuery));
    }
    if (state.activeView === "kworb") renderSearchBanner(msRows.length);

    sortBar.classList.remove("hidden");
    sortBar.innerHTML = `
      <span>🎯 Previsão automática de marcos (<strong>100M • 200M • 500M • 1B • 2B+</strong>) pelo ritmo diário atual:</span>
      <div class="filter-chips">
        <button class="chip ${state.kworbMilestoneKind === "all" ? "active" : ""}" data-mskind="all">Todos</button>
        <button class="chip ${state.kworbMilestoneKind === "mv" ? "active" : ""}" data-mskind="mv">🎬 YouTube MVs</button>
        <button class="chip ${state.kworbMilestoneKind === "song" ? "active" : ""}" data-mskind="song">🟢 Faixas Spotify</button>
        <button class="chip ${state.kworbMilestoneKind === "artist" ? "active" : ""}" data-mskind="artist">🏆 Catálogo do Grupo</button>
      </div>
    `;
    sortBar.querySelectorAll("[data-mskind]").forEach((b) => {
      b.addEventListener("click", () => {
        state.kworbMilestoneKind = b.dataset.mskind;
        renderKworb();
      });
    });

    const cardsHtml = msRows.length
      ? `<div class="milestones-grid">
          ${msRows
            .map(
              (m) => `<div class="milestone-card" data-kwgroup="${esc(m.groupId)}" style="cursor:pointer">
                <div class="ms-top">
                  <img class="ms-cover" src="${esc(coverSrc(m.image || imgOf(m.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                  <div style="min-width:0;flex:1">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px">
                      <span class="plat-tag" style="background:${m.platformColor}">${esc(m.platform)}</span>
                      <span class="ms-target-pill">🎯 Rumo a ${esc(m.targetLabel)}</span>
                    </div>
                    <div style="font-weight:800;font-size:13.5px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.title)}</div>
                    <div style="font-size:12px;color:var(--text-muted)">${esc(m.groupName)}</div>
                  </div>
                  ${
                    m.url
                      ? `<a href="${esc(m.url)}" target="_blank" rel="noopener" class="btn-icon-link btn-icon-plat" onclick="event.stopPropagation()">↗</a>`
                      : ""
                  }
                </div>
                <div>
                  <div class="ms-meta-row" style="margin-bottom:5px">
                    <span>Atual: <strong style="color:#fff">${fmtInt(m.current)}</strong> (faltam ${fmtInt(m.remaining)})</span>
                    <strong style="color:#4ade80">${m.progressPct}%</strong>
                  </div>
                  <div class="ms-bar-track"><div class="ms-bar-fill" style="width:${Math.min(100, Math.max(3, m.progressPct))}%"></div></div>
                </div>
                <div class="ms-meta-row">
                  <span>Ritmo: <strong style="color:#86efac">+${fmtInt(m.daily)}/dia</strong></span>
                  <span>⏳ ~<strong style="color:var(--gold)">${m.daysLeft} ${m.daysLeft === 1 ? "dia" : "dias"}</strong> (${fmtDateBr(m.projectedDate)})</span>
                </div>
              </div>`
            )
            .join("")}
        </div>`
      : `<div class="table-card" style="padding:28px;text-align:center;color:var(--text-muted)">Nenhum marco iminente encontrado para este filtro.</div>`;

    mobileEl.innerHTML = cardsHtml;
    desktopEl.innerHTML = cardsHtml;
  }

  // Bind group modal clicks
  document.querySelectorAll("#viewKworb [data-kwgroup]").forEach((el) => {
    if (el.closest("#kworbHighlightsGrid")) return;
    el.addEventListener("click", () => openKworbGroupModal(el.dataset.kwgroup));
  });
}

function renderHistory() {
  const d = state.data;
  if (!d) return;
  const list = d.history || [];
  const el = document.getElementById("historyList");
  if (!list.length) {
    el.innerHTML = `<div style="color:var(--text-muted)">Nenhum histórico registrado ainda.</div>`;
    return;
  }
  el.innerHTML = list
    .map(
      (h) => `<div class="history-card">
        <div>
          <div style="font-weight:700;font-size:13.5px">📸 #${h.id} — ${esc(h.updatedLocal)}</div>
          <div style="font-size:11.5px;color:var(--text-muted)">${esc(h.updatedKst)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="font-size:12.5px"><strong>${esc(h.topArtist)} — ${esc(h.topSong)}</strong></span>
          ${
            h.akStatus === "PAK"
              ? `<span class="mini-pak-tag">🏆 PAK</span>`
              : h.akStatus === "CAK"
              ? `<span class="mini-cak-tag">💎 CAK</span>`
              : h.akStatus === "ALL-KILL" || h.akStatus === "RAK"
              ? `<span class="mini-ak-tag">🔥 RAK</span>`
              : h.akStatus === "NEAR-AK"
              ? `<span class="mini-ak-tag">⚡ QUASE AK</span>`
              : ""
          }
        </div>
      </div>`
    )
    .join("");
}

function openSongModal(u) {
  const d = state.data;
  if (!d) return;
  const modal = document.getElementById("songModal");
  const content = document.getElementById("songModalContent");

  const boxes = MATRIX_COLS.map((cid) => {
    const meta = d.charts[cid]?.meta;
    const rk = u.ranks[cid];
    const ch = u.changes[cid] || { type: "same", val: 0 };
    return `<div class="xray-box">
      <div style="display:flex;align-items:center;gap:8px">
        <span class="plat-dot" style="background:${meta?.color || "#fff"}"></span>
        <span style="font-weight:700;font-size:13px">${esc(meta?.name || cid)}</span>
      </div>
      <div>
        ${
          rk != null
            ? `<span style="font-weight:800;font-size:15px;color:${rk === 1 ? "var(--gold)" : "#fff"}">#${rk}</span> ${formatChangeHtml(ch.type, ch.val)}`
            : `<span style="color:var(--text-dim);font-size:12px">Fora</span>`
        }
      </div>
    </div>`;
  }).join("");

  const matchedGid = resolveGroupIdByArtistName(u.artist);

  content.innerHTML = `
    <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding-right:28px">
      <img src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" style="width:76px;height:76px;border-radius:14px;object-fit:cover" alt="" />
      <div style="min-width:0;flex:1">
        <div style="font-size:11px;color:var(--accent-2);font-weight:800">RAIO-X MULTI-CHART (#${u.unifiedRank} GERAL)</div>
        <h2 style="font-size:19px;font-weight:800;margin-top:2px">${esc(u.title)}</h2>
        <div style="color:var(--text-muted);font-size:13px;margin-top:2px">${esc(u.artist)}</div>
        <div style="margin-top:8px;display:flex;gap:7px;flex-wrap:wrap;align-items:center">
          <span class="spot-score-badge">${u.score.toFixed(1)} pts</span>
          ${formatAkBadgeHtml(u)}
          ${formatMelonLikesPill(u.melonLikes)}
          <a href="${esc(u.ytUrl)}" target="_blank" rel="noopener" class="btn-icon-link">▶ YouTube</a>
          ${matchedGid ? `<button class="btn-secondary-sm" style="background:linear-gradient(135deg,#10b981,#0ea5e9)" id="modalOpenGroupProfileBtn">👤 Perfil do Grupo</button>` : ""}
          <button class="btn-secondary-sm" id="modalPinArtistBtn">⭐ Seguir Artista</button>
        </div>
      </div>
    </div>
    <div class="xray-grid">${boxes}</div>
  `;

  modal.classList.remove("hidden");
  document.getElementById("modalOpenGroupProfileBtn")?.addEventListener("click", () => {
    modal.classList.add("hidden");
    openGroupProfile(matchedGid);
  });
  document.getElementById("modalPinArtistBtn")?.addEventListener("click", () => {
    const primary = u.artist.split(",")[0].trim();
    addArtistWatchlist(primary);
    modal.classList.add("hidden");
    setActiveView("watchlist");
  });
}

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
  modal.classList.remove("hidden");

  async function renderNetworkState(net) {
    state.network = net;

    const allUrls = [];
    if (net.publicTunnelUrl) {
      allUrls.push({ label: "🌎 Celular 4G/5G (Qualquer Lugar)", url: net.publicTunnelUrl });
    }
    if (net.os === "Darwin" && net.bonjourUrl) {
      allUrls.push({ label: "🍎 Endereço Fixo Wi-Fi (Bonjour)", url: net.bonjourUrl });
    }
    for (const u of net.lanUrls || []) {
      allUrls.push({ label: "📶 Rede Wi-Fi Local (IP)", url: u });
    }
    if (net.os !== "Darwin" && net.bonjourUrl) {
      allUrls.push({ label: "🏠 Hostname Local", url: net.bonjourUrl });
    }
    for (const u of net.tailscaleUrls || []) {
      allUrls.push({ label: "🔒 Tailscale VPN", url: u });
    }

    const activeUrl = allUrls[0]?.url || window.location.origin;

    const urlSelectorHtml = allUrls
      .map(
        (item, i) =>
          `<button class="chip ${i === 0 ? "active" : ""}" data-selectqr="${esc(item.url)}">${esc(item.label)}</button>`
      )
      .join("");

    const isTunnelActive = net.tunnelStatus === "active" && !!net.publicTunnelUrl;
    const isTunnelStarting = net.tunnelStatus === "starting";

    content.innerHTML = `
      <div style="padding-right:30px">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="font-size:11px;font-weight:800;color:#4ade80;background:rgba(34,197,94,0.15);padding:3px 9px;border-radius:999px">
            ● ONLINE 24/7 (${esc(net.os === "Darwin" ? "Mac mini" : net.hostname)} • ativo há ${formatUptime(net.uptimeSeconds)})
          </span>
        </div>
        <h2 style="font-size:20px;font-weight:800;margin-top:6px">📱 Acessar no Celular &amp; Servidor 24/7</h2>
        <p style="font-size:12.5px;color:var(--text-muted);margin-top:3px">
          Escaneie o QR Code com a câmera do celular para abrir agora e salvar na Tela de Início como aplicativo.
        </p>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px" id="qrUrlTabs">
        ${urlSelectorHtml}
      </div>

      <div class="qr-showcase">
        <div class="qr-frame">
          <img id="qrCodeImg" src="/api/qr?url=${encodeURIComponent(activeUrl)}" alt="QR Code" />
        </div>
        <div style="flex:1;min-width:210px">
          <div style="font-weight:700;font-size:13px">Link de acesso para outros dispositivos:</div>
          <div class="url-copy-box">
            <span id="activeMobileUrlText" style="flex:1;font-weight:700;color:#a78bfa">${esc(activeUrl)}</span>
            <button class="btn-secondary-sm" id="copyMobileUrlBtn">Copiar</button>
          </div>

          <div style="margin-top:10px;padding:10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid var(--border)">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <div>
                <div style="font-size:12.5px;font-weight:800">🌎 Acesso Fora de Casa (4G / 5G)</div>
                <div style="font-size:11px;color:var(--text-muted)">
                  ${
                    isTunnelActive
                      ? "Túnel HTTPS ativo! Funciona em qualquer rede móvel e religa sozinho no boot."
                      : isTunnelStarting
                      ? "Conectando túnel seguro Cloudflare..."
                      : "Crie um link HTTPS gratuito sem precisar mexer no roteador."
                  }
                </div>
              </div>
              <button id="toggleTunnelBtn" class="${isTunnelActive ? "btn-ghost-sm" : "btn-secondary-sm"}">
                ${isTunnelActive ? "Desativar 4G/5G" : isTunnelStarting ? "Ativando..." : "Ativar Link 4G/5G"}
              </button>
            </div>
          </div>

          <button id="pwaInstallBtn" class="btn-primary ${state.deferredInstallPrompt ? "" : "hidden"}" style="margin-top:10px;width:100%">
            📲 Instalar Aplicativo na Tela Inicial
          </button>
        </div>
      </div>

      <div style="font-size:11.5px;color:var(--text-muted);padding:10px 12px;background:rgba(255,255,255,0.03);border-radius:10px;border:1px solid var(--border)">
        💡 <strong>Para adicionar como App no celular:</strong> no Safari (iPhone), toque em <em>Compartilhar → Adicionar à Tela de Início</em>; no Chrome (Android), toque em <em>⋮ → Instalar aplicativo</em>.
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
      const u = document.getElementById("activeMobileUrlText").textContent;
      navigator.clipboard?.writeText(u);
      e.target.textContent = "Copiado!";
      setTimeout(() => (e.target.textContent = "Copiar"), 1800);
    });

    document.getElementById("toggleTunnelBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = isTunnelActive ? "Desativando..." : "Gerando link (~5s)...";
      try {
        const r = await fetch("/api/tunnel/toggle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enable: !isTunnelActive }),
        });
        const updatedNet = await r.json();
        await renderNetworkState(updatedNet);
      } catch (err) {
        btn.textContent = "Erro";
        btn.disabled = false;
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
    content.innerHTML = `<div style="padding:20px;color:#f43f5e">Erro ao carregar dados de rede: ${esc(err.message)}</div>`;
  }
}

async function addArtistWatchlist(term) {
  if (!term || !term.trim()) return;
  const res = await fetch("/api/watchlist", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ term: term.trim() }),
  });
  const json = await res.json();
  if (state.data) state.data.watchlist = json.watchlist;
  renderWatchlist();
}

async function removeArtistWatchlist(term) {
  const res = await fetch(`/api/watchlist?term=${encodeURIComponent(term)}`, {
    method: "DELETE",
  });
  const json = await res.json();
  if (state.data) state.data.watchlist = json.watchlist;
  renderWatchlist();
}

async function ensureKpopExtras(force = false) {
  if (!force && state.extras) return state.extras;
  if (state.extrasLoading && !force) return null;
  state.extrasLoading = true;
  state.extrasError = "";
  if (state.activeView === "extras") renderExtrasView();
  try {
    const res = await fetch(force ? "/api/kpop-extras?refresh=1" : "/api/kpop-extras");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    state.extras = json;
  } catch (err) {
    state.extrasError = err.message || "Falha ao carregar dados extras";
  } finally {
    state.extrasLoading = false;
    if (state.activeView === "extras") renderExtrasView();
    if (state.activeView === "profile" && state.activeProfileId) renderProfileView();
  }
  return state.extras;
}

function renderExtrasView() {
  const container = document.getElementById("extrasContainer");
  if (!container) return;

  document.querySelectorAll("#extrasSubtabs [data-extab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.extab === state.extrasTab);
  });
  document.querySelectorAll("#extrasScopeChips .chip").forEach((ch) => {
    ch.classList.toggle("active", ch.dataset.exscope === state.extrasScope);
  });

  if (state.extrasLoading && !state.extras) {
    container.innerHTML = `<div class="table-card" style="padding:36px;text-align:center;color:var(--text-muted)">
      <div style="font-size:15px;font-weight:800;color:#fff;margin-bottom:6px">Sincronizando Circle Album Chart, Music Shows &amp; Comebacks...</div>
      <div style="font-size:12.5px">Consultando dados oficiais da Coreia do Sul em tempo real.</div>
    </div>`;
    return;
  }

  if (state.extrasError && !state.extras) {
    container.innerHTML = `<div class="table-card" style="padding:32px;text-align:center;color:#fb7185">
      Erro ao carregar dados: ${esc(state.extrasError)}
      <div style="margin-top:10px"><button class="btn-secondary-sm" id="retryExtrasBtn">Tentar Novamente</button></div>
    </div>`;
    document.getElementById("retryExtrasBtn")?.addEventListener("click", () => ensureKpopExtras(true));
    return;
  }

  const ex = state.extras;
  if (!ex) return;
  const kpopOnly = state.extrasScope === "kpop";
  const imgOf = (gid, fallback = "") => findKworbGroupOverview(gid)?.image || fallback;

  if (state.extrasTab === "albums") {
    const ca = ex.circleAlbums || {};
    let rows = ca.items || [];
    if (kpopOnly) rows = rows.filter((r) => r.isKpopGroup);
    if (state.searchQuery) {
      rows = rows.filter((r) => matchesQuery(r.album, r.artist, r.company, state.searchQuery));
    }
    if (state.activeView === "extras") renderSearchBanner(rows.length);

    container.innerHTML = `
      <div class="kworb-sort-bar">
        <div>
          💿 <strong>Circle Physical Album Chart</strong> ${ca.weekLabel ? `• Semana <strong>${esc(ca.weekLabel)}</strong>` : ""}
          <span style="margin-left:8px;color:var(--text-dim)">(${rows.length} álbuns exibidos)</span>
        </div>
        <a href="${esc(ca.sourceUrl || "https://circlechart.kr/page_chart/album.circle")}" target="_blank" rel="noopener" class="btn-icon-link btn-icon-plat">🔗 Circle Chart Oficial ↗</a>
      </div>

      <div class="mobile-cards-list">
        ${
          rows.length
            ? rows
                .map(
                  (r, i) => `<div class="msong-card" ${r.groupId ? `data-exgroup="${esc(r.groupId)}" style="cursor:pointer"` : ""}>
                    <div class="msong-top">
                      <div style="display:flex;flex-direction:column;align-items:center;width:30px;flex-shrink:0">
                        <span class="msong-rk ${i < 3 ? `rk-${i + 1}` : ""}" style="width:auto">${r.rank}</span>
                        ${formatChangeHtml(r.changeType, r.changeVal)}
                      </div>
                      <img class="msong-cover" src="${esc(coverSrc(r.image || imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                      <div class="msong-info">
                        <div class="msong-title">${esc(r.album)}</div>
                        <div class="msong-artist">${esc(r.artist)}</div>
                      </div>
                    </div>
                    <div class="msong-badges">
                      <span class="mpill rk-tier-3">Semana: <strong>${fmtInt(r.weeklySales)}</strong> cópias</span>
                      <span class="mpill rk-tier-10">Acumulado: <strong>${fmtInt(r.totalSales)}</strong></span>
                    </div>
                  </div>`
                )
                .join("")
            : `<div style="padding:28px;text-align:center;color:var(--text-muted)">Nenhum álbum encontrado.</div>`
        }
      </div>

      <div class="table-card desktop-single-wrap">
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th class="col-rk">Circle #</th>
                <th class="col-chg">Var.</th>
                <th class="col-song">Álbum Físico / Artista</th>
                <th style="text-align:right">Vendas na Semana</th>
                <th style="text-align:right">Vendas Acumuladas</th>
                <th>Distribuidora</th>
              </tr>
            </thead>
            <tbody>
              ${
                rows.length
                  ? rows
                      .map(
                        (r, i) => `<tr ${r.groupId ? `data-exgroup="${esc(r.groupId)}" style="cursor:pointer"` : ""}>
                          <td class="col-rk ${i < 3 ? `rk-${i + 1}` : ""}">#${r.rank}</td>
                          <td>${formatChangeHtml(r.changeType, r.changeVal)}</td>
                          <td>
                            <div class="song-cell">
                              <img class="song-cover" src="${esc(coverSrc(r.image || imgOf(r.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                              <div class="song-meta">
                                <div class="song-title-row">
                                  <span class="song-title">${esc(r.album)}</span>
                                  ${r.isKpopGroup ? `<span class="mini-no1-tag">GRUPO K-POP</span>` : ""}
                                </div>
                                <div class="song-artist">${esc(r.artist)}</div>
                              </div>
                            </div>
                          </td>
                          <td style="text-align:right;font-weight:800;color:#4ade80;font-variant-numeric:tabular-nums">${fmtInt(r.weeklySales)} cópias</td>
                          <td style="text-align:right;font-weight:800;color:#fff;font-variant-numeric:tabular-nums">${fmtInt(r.totalSales)}</td>
                          <td style="font-size:12px;color:var(--text-muted)">${esc(r.company || "—")}</td>
                        </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="6" style="padding:28px;text-align:center;color:var(--text-muted)">Nenhum álbum encontrado para este filtro.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (state.extrasTab === "shows") {
    const ms = ex.musicShows || {};
    const latest = ms.latestByShow || [];
    let recent = kpopOnly ? ms.kpopRecentWins || [] : ms.recentWins || [];
    let board = ms.leaderboard || [];

    if (state.searchQuery) {
      recent = recent.filter((w) => matchesQuery(w.song, w.artist, w.showName, state.searchQuery));
      board = board.filter((b) => matchesQuery(b.groupName, b.latestSong, "", state.searchQuery));
    }
    if (state.activeView === "extras") renderSearchBanner(recent.length);

    container.innerHTML = `
      <div style="font-size:12.5px;font-weight:800;color:var(--text-muted);margin-bottom:10px">
        📺 ÚLTIMO CAMPEÃO DE CADA PROGRAMA MUSICAL COREANO (${ms.year || 2026})
      </div>
      <div class="shows-latest-grid">
        ${latest
          .map(
            (w) => `<div class="show-win-card" ${w.groupId ? `data-exgroup="${esc(w.groupId)}" style="cursor:pointer;border-top:3px solid ${w.color}"` : `style="border-top:3px solid ${w.color}"`}>
              <div class="show-card-top">
                <span class="show-network-tag" style="background:${w.color}">${esc(w.network)} • ${esc(w.showName)}</span>
                <span style="font-size:11.5px;color:var(--text-muted)">${esc(w.broadcastDay)} • ${fmtDateBr(w.date)}</span>
              </div>
              <div style="display:flex;align-items:center;gap:10px;margin-top:2px">
                <img class="song-cover" src="${esc(coverSrc(imgOf(w.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
                <div style="min-width:0;flex:1">
                  <div style="font-weight:800;font-size:14.5px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">🏆 ${esc(w.artist)}</div>
                  <div style="font-size:12.5px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">“${esc(w.song)}”</div>
                  <div style="font-size:11px;color:var(--gold);font-weight:700;margin-top:2px">
                    ${w.points ? `${fmtInt(w.points)} pontos` : "1º Lugar Oficial"}${w.episode ? ` • Ep. ${esc(w.episode)}` : ""}
                  </div>
                </div>
              </div>
            </div>`
          )
          .join("")}
      </div>

      <div class="kworb-dual-grid" style="margin-top:6px">
        <div class="table-card">
          <div style="padding:13px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between">
            <span style="font-weight:800;font-size:14px">🏆 Ranking de Grupos com Mais Vitórias em ${ms.year || 2026}</span>
            <span class="plat-tag" style="background:#f59e0b">${board.length} grupos</span>
          </div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th class="col-rk">#</th>
                  <th class="col-song">Grupo de K-Pop</th>
                  <th>Troféus ${ms.year || 2026}</th>
                  <th>Músicas Campeãs</th>
                </tr>
              </thead>
              <tbody>
                ${
                  board.length
                    ? board
                        .map(
                          (g, idx) => `<tr data-exgroup="${esc(g.groupId)}" style="cursor:pointer">
                            <td class="col-rk ${idx < 3 ? `rk-${idx + 1}` : ""}">${g.rank}</td>
                            <td>
                              <div class="song-cell" style="min-width:150px">
                                <img class="song-cover" src="${esc(coverSrc(imgOf(g.groupId)))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />
                                <div class="song-meta">
                                  <div class="song-title">${esc(g.groupName)}</div>
                                  <div class="song-artist">Última: ${fmtDateBr(g.latestWinDate)}</div>
                                </div>
                              </div>
                            </td>
                            <td><span class="spot-score-badge">🏆 ${g.wins}</span></td>
                            <td style="font-size:12px;color:var(--text-muted)">
                              ${(g.topSongs || []).map((s) => `${esc(s.song)} (<strong>${s.wins}x</strong>)`).join(", ")}
                            </td>
                          </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="4" style="padding:22px;color:var(--text-muted)">Sem dados para este filtro.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="table-card">
          <div style="padding:13px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between">
            <span style="font-weight:800;font-size:14px">🕒 Histórico Recente de Episódios (${ms.totalEpisodesTracked || 0} em ${ms.year || 2026})</span>
            <span class="plat-tag" style="background:#7c5cff">${recent.length}</span>
          </div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Programa</th>
                  <th class="col-song">Vencedor / Música</th>
                  <th style="text-align:right">Pontos</th>
                </tr>
              </thead>
              <tbody>
                ${
                  recent.length
                    ? recent
                        .slice(0, 35)
                        .map(
                          (w) => `<tr ${w.groupId ? `data-exgroup="${esc(w.groupId)}" style="cursor:pointer"` : ""}>
                            <td style="font-size:12px;white-space:nowrap;color:var(--text-muted)">${fmtDateBr(w.date)}</td>
                            <td><span class="show-network-tag" style="background:${w.color}">${esc(w.showName)}</span></td>
                            <td>
                              <div style="font-weight:800;font-size:13px;color:#fff">${esc(w.artist)}</div>
                              <div style="font-size:11.5px;color:var(--text-muted)">${esc(w.song)}</div>
                            </td>
                            <td style="text-align:right;font-weight:700;color:var(--gold)">${w.points ? fmtInt(w.points) : "1º"}</td>
                          </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="4" style="padding:22px;color:var(--text-muted)">Nenhum episódio encontrado.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  } else if (state.extrasTab === "comebacks") {
    const cb = ex.comebacks || {};
    let list = state.comebacksMode === "upcoming" ? cb.upcoming || [] : cb.recent || [];
    if (kpopOnly) list = list.filter((c) => c.isKpopGroup);
    if (state.searchQuery) {
      list = list.filter((c) => matchesQuery(c.artist, c.albumTitle, c.songTitle, state.searchQuery));
    }
    if (state.activeView === "extras") renderSearchBanner(list.length);

    container.innerHTML = `
      <div class="kworb-sort-bar">
        <span>📅 Hoje em Seul: <strong>${fmtDateBr(cb.todayKst)} (KST)</strong> • Contagem regressiva oficial sincronizada com a Coreia:</span>
        <div class="filter-chips">
          <button class="chip ${state.comebacksMode === "upcoming" ? "active" : ""}" data-cbmode="upcoming">🚀 Próximos Comebacks</button>
          <button class="chip ${state.comebacksMode === "recent" ? "active" : ""}" data-cbmode="recent">✨ Lançamentos Recentes</button>
        </div>
      </div>

      ${
        list.length
          ? `<div class="comebacks-grid">
              ${list
                .map((c) => {
                  const dm = parseDayMonParts(c.date, c.isTba);
                  const cover = c.image || imgOf(c.groupId);
                  return `<div class="comeback-card" ${c.groupId ? `data-exgroup="${esc(c.groupId)}" style="cursor:pointer"` : ""}>
                    <div class="cb-date-box">
                      <span class="cb-date-day">${esc(dm.day)}</span>
                      <span class="cb-date-mon">${esc(dm.mon)}</span>
                    </div>
                    ${
                      cover
                        ? `<img class="ms-cover" src="${esc(coverSrc(cover))}" onerror="this.src='${FALLBACK_COVER}'" loading="lazy" alt="" />`
                        : ""
                    }
                    <div style="min-width:0;flex:1">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                        ${
                          c.isTba
                            ? `<span class="cb-tba-pill">📅 Data TBA</span>`
                            : state.comebacksMode === "upcoming"
                            ? `<span class="cb-countdown-pill" data-countdown-iso="${esc(c.releaseIsoKst)}">${esc(computeKstCountdownText(c.releaseIsoKst, false))}</span>`
                            : `<span class="plat-tag" style="background:#0ea5e9">LANÇADO ${fmtDateBr(c.date)}</span>`
                        }
                        ${c.albumType ? `<span class="spot-rk-chip" style="padding:1px 7px;font-size:10.5px">${esc(c.albumType)}</span>` : ""}
                      </div>
                      <div style="font-weight:800;font-size:15px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.artist)}</div>
                      <div style="font-size:12.5px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
                        ${
                          c.albumTitle
                            ? `💿 <strong>${esc(c.albumTitle)}</strong>${c.songTitle ? ` • ♪ “${esc(c.songTitle)}”` : ""}`
                            : c.songTitle
                            ? `♪ “<strong>${esc(c.songTitle)}</strong>”`
                            : `${esc(c.releaseKind)} Confirmado`
                        }
                      </div>
                      <div style="font-size:11px;color:var(--text-muted);margin-top:3px">
                        ${c.isTba ? "Aguardando dia exato" : `${fmtDateBr(c.date)} • ${esc(c.kstTimeLabel || "18:00 KST")}`}
                      </div>
                    </div>
                  </div>`;
                })
                .join("")}
            </div>`
          : `<div class="table-card" style="padding:30px;text-align:center;color:var(--text-muted)">
              Nenhum lançamento encontrado para este filtro${kpopOnly ? ` — experimente alternar para "Todos os Artistas" acima` : ""}.
            </div>`
      }
    `;

    container.querySelectorAll("[data-cbmode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.comebacksMode = btn.dataset.cbmode;
        renderExtrasView();
      });
    });
  }

  container.querySelectorAll("[data-exgroup]").forEach((el) => {
    el.addEventListener("click", () => openGroupProfile(el.dataset.exgroup));
  });
}

function setActiveView(view) {
  state.activeView = view;
  if (view !== "single") {
    state.activeSingleChart = "";
  }
  updateSingleTabLabel();
  if (view === "extras") ensureKpopExtras(false);
  document.querySelectorAll(".mode-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.view === view);
  });
  document.querySelectorAll(".mnav-btn[data-mview]").forEach((b) => {
    b.classList.toggle("active", b.dataset.mview === view);
  });

  // Mostra o painel superior dos charts coreanos (Hero #1 + Status Strip) apenas na tela Geral (unified)
  document.getElementById("heroSection")?.classList.toggle("hidden", view !== "unified");
  document.getElementById("statusStrip")?.classList.toggle("hidden", view !== "unified");

  document.getElementById("viewUnified").classList.toggle("hidden", view !== "unified");
  document.getElementById("viewWalls").classList.toggle("hidden", view !== "walls");
  document.getElementById("viewSingle").classList.toggle("hidden", view !== "single");
  document.getElementById("viewKworb").classList.toggle("hidden", view !== "kworb");
  document.getElementById("viewProfile").classList.toggle("hidden", view !== "profile");
  document.getElementById("viewExtras")?.classList.toggle("hidden", view !== "extras");
  document.getElementById("viewWatchlist").classList.toggle("hidden", view !== "watchlist");
  document.getElementById("viewHistory").classList.toggle("hidden", view !== "history");

  renderPlatformBar();
  renderAllViewsOnly();
}

function switchToSingleChart(cid) {
  state.activeSingleChart = cid;
  setActiveView("single");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setSearchQuery(q) {
  state.searchQuery = q;
  document.getElementById("globalSearch").value = q;
  renderAllViewsOnly();
}

function renderAllViewsOnly() {
  if (!state.data) {
    if (state.activeView === "extras") renderExtrasView();
    return;
  }
  renderUnifiedTable();
  renderWalls();
  renderSingleChart();
  renderKworb();
  renderProfileView();
  renderExtrasView();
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
}

// Register PWA Service Worker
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

  document.getElementById("refreshBtn").addEventListener("click", () => loadCharts(true));

  document.getElementById("brandHome").addEventListener("click", () => {
    setSearchQuery("");
    setActiveView("unified");
  });

  document.querySelectorAll(".mode-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.view === "profile") state.activeProfileId = "";
      if (tab.dataset.view === "single") state.activeSingleChart = "";
      setActiveView(tab.dataset.view);
    });
  });

  document.querySelectorAll(".mnav-btn[data-mview]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.mview === "profile") state.activeProfileId = "";
      if (btn.dataset.mview === "single") state.activeSingleChart = "";
      setActiveView(btn.dataset.mview);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  document.querySelectorAll("[data-fview]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.fview === "profile") state.activeProfileId = "";
      if (btn.dataset.fview === "single") state.activeSingleChart = "";
      setActiveView(btn.dataset.fview);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  document.querySelectorAll("[data-jump]").forEach((th) => {
    th.addEventListener("click", () => switchToSingleChart(th.dataset.jump));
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

  document.querySelectorAll("#kworbSubtabs [data-kwtab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.kworbTab = btn.dataset.kwtab;
      renderKworb();
    });
  });

  document.querySelectorAll("#kworbCategoryChips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#kworbCategoryChips .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      state.kworbCategory = chip.dataset.kwcat;
      renderKworb();
    });
  });

  document.querySelectorAll("#extrasSubtabs [data-extab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.extrasTab = btn.dataset.extab;
      renderExtrasView();
    });
  });

  document.querySelectorAll("#extrasScopeChips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      state.extrasScope = chip.dataset.exscope;
      renderExtrasView();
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
  document.getElementById("closeModalBtn").addEventListener("click", () => songModal.classList.add("hidden"));
  songModal.addEventListener("click", (e) => {
    if (e.target === songModal) songModal.classList.add("hidden");
  });

  ensureGroupsCatalog();
  setInterval(() => loadCharts(false), 180000);
  loadCharts(false);
});
