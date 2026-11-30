const state = {
  data: null,
  network: null,
  activeView: "unified", // unified | walls | single | watchlist | history
  activeSingleChart: "melon_top100",
  unifiedFilter: "all",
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
    `Atualizado <strong>${esc(d.updatedAtLocal)}</strong> • <strong>${okCount}/10 charts</strong> ao vivo`;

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
    let ribbonHtml = `<div class="ak-ribbon leader">👑 LÍDER GERAL DO K-CHART HUB</div>`;
    if (heroSong.akStatus === "ALL-KILL") {
      ribbonHtml = `<div class="ak-ribbon all-kill">🔥 ALL-KILL ATIVO! #1 NOS 5 CHARTS DO iCHART</div>`;
    } else if (heroSong.akStatus === "NEAR-AK") {
      ribbonHtml = `<div class="ak-ribbon near-ak">⚡ QUASE ALL-KILL (${heroSong.ichartOnes}/5 #1 no iChart)</div>`;
    }

    const chips = MATRIX_COLS.filter((cid) => heroSong.ranks[cid] != null)
      .map((cid) => {
        const rk = heroSong.ranks[cid];
        const badge = d.charts[cid]?.meta?.badge || cid;
        return `<span class="spot-rk-chip ${rk === 1 ? "is-one" : ""}">${esc(badge)} #${rk}</span>`;
      })
      .join("");

    spotEl.innerHTML = `
      <div>
        ${ribbonHtml}
        <div class="spot-main">
          <img class="spot-cover" src="${esc(coverSrc(heroSong.image))}" onerror="this.src='${FALLBACK_COVER}'" alt="" />
          <div style="min-width:0">
            <div class="spot-title">${esc(heroSong.title)}</div>
            <div class="spot-artist">${esc(heroSong.artist)}</div>
            <div class="spot-score-row">
              <span class="spot-score-badge">${heroSong.score.toFixed(1)} pts</span>
              <span style="font-size:11.5px;color:var(--text-muted)">Em ${heroSong.chartsCount} charts</span>
            </div>
          </div>
        </div>
        <div class="spot-mini-ranks">${chips}</div>
      </div>
      <div class="spot-actions">
        <a class="btn-yt-hero" href="${esc(heroSong.ytUrl)}" target="_blank" rel="noopener">▶ YouTube</a>
        <button class="btn-xray-hero" id="heroXrayBtn">🔍 Raio-X</button>
      </div>
    `;
    document.getElementById("heroXrayBtn")?.addEventListener("click", () => openSongModal(heroSong));
  }

  const leadersEl = document.getElementById("leadersGrid");
  leadersEl.innerHTML = (d.unified.leaders || [])
    .map((ldr) => {
      const s = ldr.song;
      if (!s) {
        return `<div class="leader-card" data-openchart="${ldr.chartId}">
          <div class="leader-top">
            <span class="plat-tag" style="background:${ldr.color}">${esc(ldr.badge)}</span>
            <span class="leader-no1">—</span>
          </div>
          <div style="font-size:12px;color:var(--text-dim)">Indisponível</div>
        </div>`;
      }
      return `<div class="leader-card" data-openchart="${ldr.chartId}">
        <div class="leader-top">
          <span class="plat-tag" style="background:${ldr.color}">${esc(ldr.badge)}</span>
          <span class="leader-no1">#1 AGORA</span>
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

function renderPlatformBar() {
  const d = state.data;
  if (!d) return;
  const bar = document.getElementById("platformBar");
  bar.innerHTML = MATRIX_COLS.map((cid) => {
    const meta = d.charts[cid]?.meta;
    if (!meta) return "";
    const isAct = state.activeView === "single" && state.activeSingleChart === cid;
    return `<button class="plat-pill ${isAct ? "active" : ""}" style="${isAct ? `color:${meta.color}` : ""}" data-pickchart="${cid}">
      <span class="plat-dot" style="background:${meta.color}"></span>
      ${esc(meta.name)}
    </button>`;
  }).join("");

  bar.querySelectorAll("[data-pickchart]").forEach((btn) => {
    btn.addEventListener("click", () => switchToSingleChart(btn.dataset.pickchart));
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
  } else if (state.unifiedFilter === "ichart5") {
    rows = rows.filter((r) => r.ichartCount === 5);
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
      let badgeTag = "";
      if (u.akStatus === "ALL-KILL") badgeTag = `<span class="mini-ak-tag">🔥 ALL-KILL</span>`;
      else if (u.akStatus === "NEAR-AK") badgeTag = `<span class="mini-ak-tag">⚡ ${u.ichartOnes}/5 #1</span>`;
      else if (u.totalOnes >= 1) badgeTag = `<span class="mini-no1-tag">👑 #1</span>`;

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
            <div class="msong-artist">${esc(u.artist)}</div>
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
      let badgeTag = "";
      if (u.akStatus === "ALL-KILL") badgeTag = `<span class="mini-ak-tag">🔥 ALL-KILL</span>`;
      else if (u.akStatus === "NEAR-AK") badgeTag = `<span class="mini-ak-tag">⚡ ${u.ichartOnes}/5 #1</span>`;
      else if (u.totalOnes >= 1) badgeTag = `<span class="mini-no1-tag">👑 #1</span>`;

      const colsHtml = MATRIX_COLS.map((cid) => {
        const rk = u.ranks[cid];
        if (rk == null) return `<td><span class="rk-out">·</span></td>`;
        const ch = u.changes[cid] || { type: "same", val: 0 };
        return `<td>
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
              <div class="song-artist">${esc(u.artist)}</div>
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
      ? ["melon_top100", "genie", "flo", "bugs", "vibe"]
      : MATRIX_COLS;

  const grid = document.getElementById("wallsGrid");
  grid.style.gridTemplateColumns =
    state.wallsGroup === "ichart"
      ? "repeat(5, minmax(250px, 1fr))"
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
  const cid = state.activeSingleChart;
  const c = d.charts[cid];
  if (!c) return;

  document.getElementById("activeSingleLabel").textContent = c.meta.name;

  const headerEl = document.getElementById("singleChartHeader");
  headerEl.style.borderLeft = `5px solid ${c.meta.color}`;
  headerEl.innerHTML = `
    <div>
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap">
        <span class="plat-tag" style="background:${c.meta.color};font-size:11px;padding:3px 8px">${esc(c.meta.badge)}</span>
        <h2 style="font-size:18.5px;font-weight:800">${esc(c.meta.name)} <span style="color:var(--text-muted);font-weight:500;font-size:14px">(${esc(c.meta.krName)})</span></h2>
      </div>
      <div style="font-size:12px;color:var(--text-muted)">
        <strong>${esc(c.meta.typeLabel)}</strong> • ${c.count} músicas (${c.latencyMs}ms)
      </div>
    </div>
    <div>
      <a href="${esc(c.meta.officialUrl)}" target="_blank" rel="noopener" class="btn-icon-link btn-icon-plat" style="padding:8px 13px;font-size:12px">
        🔗 Site Oficial (${esc(c.meta.badge)})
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
          ${h.akStatus === "ALL-KILL" ? `<span class="mini-ak-tag">🔥 ALL-KILL</span>` : ""}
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

  content.innerHTML = `
    <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding-right:28px">
      <img src="${esc(coverSrc(u.image))}" onerror="this.src='${FALLBACK_COVER}'" style="width:76px;height:76px;border-radius:14px;object-fit:cover" alt="" />
      <div style="min-width:0;flex:1">
        <div style="font-size:11px;color:var(--accent-2);font-weight:800">RAIO-X MULTI-CHART (#${u.unifiedRank} GERAL)</div>
        <h2 style="font-size:19px;font-weight:800;margin-top:2px">${esc(u.title)}</h2>
        <div style="color:var(--text-muted);font-size:13px;margin-top:2px">${esc(u.artist)}</div>
        <div style="margin-top:8px;display:flex;gap:7px;flex-wrap:wrap">
          <span class="spot-score-badge">${u.score.toFixed(1)} pts</span>
          <a href="${esc(u.ytUrl)}" target="_blank" rel="noopener" class="btn-icon-link">▶ YouTube</a>
          <button class="btn-secondary-sm" id="modalPinArtistBtn">⭐ Seguir Artista</button>
        </div>
      </div>
    </div>
    <div class="xray-grid">${boxes}</div>
  `;

  modal.classList.remove("hidden");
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

      ${
        net.os !== "Darwin"
          ? `<div class="mac-kit-banner">
              <div style="font-weight:800;font-size:14.5px">🍎 Transferir Sistema Independente 24/7 para o seu Mac mini</div>
              <p style="font-size:12px;color:#cbd5e1;margin-top:4px;line-height:1.45">
                Para deixar rodando 100% independente no seu Mac mini (com reinício automático no boot, proteção anti-suspensão e liberação automática no Firewall):<br/>
                👉 Abra o Safari no Mac mini em <strong style="color:#4ade80">${esc(net.macSetupUrl)}</strong> ou baixe o pacote abaixo:
              </p>
              <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
                <a href="/download/mac-mini-kit.zip" class="btn-refresh" style="text-decoration:none">⬇️ Baixar Sistema Independente Mac mini (.zip)</a>
              </div>
            </div>`
          : `<div class="mac-kit-banner">
              <div style="font-weight:800;font-size:14px;color:#4ade80">✅ Rodando nativamente no macOS (${esc(net.hostname)})</div>
              <p style="font-size:12px;color:#cbd5e1;margin-top:3px">
                Modo servidor independente ativo: acessível por qualquer celular ou computador da casa em <strong>${esc(net.bonjourUrl)}</strong> e configurado para reiniciar automaticamente junto com o Mac.
              </p>
            </div>`
      }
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

function setActiveView(view) {
  state.activeView = view;
  document.querySelectorAll(".mode-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.view === view);
  });
  document.querySelectorAll(".mnav-btn[data-mview]").forEach((b) => {
    b.classList.toggle("active", b.dataset.mview === view);
  });

  document.getElementById("viewUnified").classList.toggle("hidden", view !== "unified");
  document.getElementById("viewWalls").classList.toggle("hidden", view !== "walls");
  document.getElementById("viewSingle").classList.toggle("hidden", view !== "single");
  document.getElementById("viewWatchlist").classList.toggle("hidden", view !== "watchlist");
  document.getElementById("viewHistory").classList.toggle("hidden", view !== "history");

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

  const connectModal = document.getElementById("connectModal");
  document.getElementById("closeConnectModalBtn").addEventListener("click", () => connectModal.classList.add("hidden"));
  connectModal.addEventListener("click", (e) => {
    if (e.target === connectModal) connectModal.classList.add("hidden");
  });

  setInterval(() => loadCharts(false), 180000);
  loadCharts(false);
});
