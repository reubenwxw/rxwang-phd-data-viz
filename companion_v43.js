/* Dissertation v4.3 Interactive Companion (26 Dec 2026)
 * - Exhaustive, uncapped 335-city Secondary Centres overlay on #workspaceAtlas Leaflet map
 *   + Right Studio inspector & CSV/GeoJSON exports
 * - Chapter 7 §7.3 Exhaustive 335-City Secondary Centres Explorer (#ch7SecondaryExplorer)
 * - Chapter 6 §6.2.1 Economic-Power Covariate Sensitivity Explorer (#ch6WealthSensitivity)
 */
(function () {
  "use strict";

  const DATA = {
    sc: null,
    scLoading: null,
    wealth: null,
    cityMeta: {},
  };

  const STATE = {
    overlayOn: true,
    filterMode: "all",   // all | cap30 | ge1
    searchQuery: "",
    activeMapCity: null,
    selectedCh7City: "London",
    activeWealthSpec: "full_5_block",
    layerGroup: null,
    markerByRank: new Map(),
  };

  const EXEMPLARS = [
    ["Santiago", "Santiago"],
    ["Los_Angeles", "Los Angeles"],
    ["London", "London"],
    ["Tokyo", "Tokyo"],
    ["New_York", "New York"],
    ["Paris", "Paris"],
    ["Shanghai", "Shanghai"],
    ["Hong_Kong", "Hong Kong"],
    ["Singapore", "Singapore"],
  ];

  const WEALTH_SPECS = [
    { key: "full_5_block",                 short: "1. Full 5-Block",       label: "1. Full 5-Block Baseline" },
    { key: "drop_gdp_pc_only",             short: "2. Drop GDP/Cap Only",  label: "2. Drop National GDP/Capita Only" },
    { key: "drop_metropolitan_scale_only", short: "3. Drop Scale Only",    label: "3. Drop Metropolitan Scale Only" },
    { key: "drop_scale_and_wealth",        short: "4. Drop Scale & Wealth",label: "4. Drop Entire Scale & Wealth Block" },
  ];

  const WEALTH_TAKEAWAYS = {
    full_5_block: "<strong>Baseline (Full 5-Block):</strong> Global-city rank drives downtown 0–5 km density (SEM β = +0.191, p = 0.005; Shapley 26.5%) and downtown height (+0.148, p = 0.036), whilst all five citywide indicators remain statistically null. Whole-city 32-D cosine PERMANOVA favours World Region by <strong>29.6:1</strong> (28.0% vs. 0.94%).",
    drop_gdp_pc_only: "<strong>Dropping National Economic Power (log_gdp_pc_ppp) Alone:</strong> Almost nothing changes. Because GaWC rank correlates only weakly with national GDP per capita (r = +0.178), downtown FAR remains virtually identical (27.2%; SEM +0.196, p = 0.003), terrain-adjusted ΔFAR, height, street density, and monocentric decay stay null, and whole-city regional dominance <em>widens</em> to <strong>33.2:1</strong> (31.6% vs. 0.95%).",
    drop_metropolitan_scale_only: "<strong>Dropping Metropolitan Scale (50-km Pop + Satellites) Alone:</strong> Nearly the entire shift occurs here — proving population scale (r = +0.540), not national wealth, drives the change. Downtown FAR jumps to 50.6% Shapley (SEM +0.464, p &lt; 0.001), and citywide FAR (+0.300), ΔFAR (+0.259), height (+0.095), and monocentric decay (+0.154) turn positive. Yet street density remains null (p = 0.096) and whole-city regional dominance stays <strong>31.9:1</strong>.",
    drop_scale_and_wealth: "<strong>Dropping the Entire Scale &amp; Wealth Block:</strong> Scalar intensity metrics mirror Column 3 (downtown FAR 50.6%, citywide ΔFAR +0.262, height +0.096). Crucially, street-network density stays null (SEM p = 0.080; OLS p = 0.120) and whole-city 32-D cosine PERMANOVA still favours World Region by <strong>31.8:1</strong> (32.3% vs. 1.01%; 12.8:1 in the 15–50 km outer ring). Economic mass scales cities upward <em>along regionally inherited forms</em>.",
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtP(p) {
    if (p == null || !Number.isFinite(p)) return "—";
    return p < 0.001 ? "&lt;0.001" : p.toFixed(3);
  }

  async function ensureSecondaryData() {
    if (DATA.sc) return DATA.sc;
    if (DATA.scLoading) return DATA.scLoading;
    DATA.scLoading = Promise.all([
      fetch("data/secondary_centres_335.json").then((r) => r.json()),
      fetch("global_atlas_data/global_atlas_index.json").then((r) => r.json()).catch(() => ({ cities: [] })),
    ]).then(([scJson, idxJson]) => {
      DATA.sc = scJson;
      (idxJson.cities || []).forEach((c) => { DATA.cityMeta[c.raw] = c; });
      return scJson;
    });
    return DATA.scLoading;
  }

  function cityLabel(slug) {
    const m = DATA.cityMeta[slug];
    return m ? m.label : String(slug).replace(/_/g, " ");
  }

  function filteredPeaks(peaks) {
    if (!peaks) return [];
    const q = STATE.searchQuery.trim().toLowerCase();
    return peaks.filter((p) => {
      if (STATE.filterMode === "cap30" && p[8] !== 1) return false;
      if (STATE.filterMode === "ge1" && p[6] < 1.0) return false;
      if (q) {
        const hay = `#${p[0]} ${p[1]} ${p[4]}km ${p[5]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.exportCitySecondaryCsv = function (slug) {
    if (!DATA.sc || !DATA.sc.cities[slug]) return;
    const entry = DATA.sc.cities[slug];
    const lbl = cityLabel(slug);
    const rows = [["city_slug", "city_label", "rank", "h3_res8_id", "lat", "lon", "dist_km", "bearing", "far", "height_m", "in_ch7_cap30"]];
    entry.p.forEach((p) => {
      rows.push([slug, `"${lbl.replace(/"/g, '""')}"`, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8]]);
    });
    downloadBlob(rows.map((r) => r.join(",")).join("\n"), `${slug}_secondary_centres_exhaustive.csv`, "text/csv;charset=utf-8");
  };

  window.exportCitySecondaryGeoJson = function (slug) {
    if (!DATA.sc || !DATA.sc.cities[slug]) return;
    const entry = DATA.sc.cities[slug];
    const fc = {
      type: "FeatureCollection",
      name: `${slug}_secondary_centres`,
      features: entry.p.map((p) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [p[3], p[2]] },
        properties: {
          city: slug,
          rank: p[0],
          h3_id: p[1],
          dist_km: p[4],
          bearing: p[5],
          far: p[6],
          height_m: p[7],
          in_ch7_cap30: Boolean(p[8]),
        },
      })),
    };
    downloadBlob(JSON.stringify(fc, null, 2), `${slug}_secondary_centres_exhaustive.geojson`, "application/geo+json");
  };

  // --- MAP OVERLAY ON #workspaceAtlas ---
  function getMap() {
    return window.__ATLAS_MAP_A || null;
  }

  function renderMapOverlay() {
    const map = getMap();
    if (!map || !DATA.sc) return;

    if (STATE.layerGroup) {
      map.removeLayer(STATE.layerGroup);
      STATE.layerGroup = null;
    }
    STATE.markerByRank.clear();

    const btn = document.getElementById("btnToggleSecondaryCentres");
    if (btn) {
      btn.classList.toggle("bg-cyan-600/35", STATE.overlayOn);
      btn.classList.toggle("border-cyan-400/70", STATE.overlayOn);
      btn.classList.toggle("text-cyan-200", STATE.overlayOn);
    }

    if (!STATE.overlayOn || !STATE.activeMapCity || !DATA.sc.cities[STATE.activeMapCity]) return;

    const entry = DATA.sc.cities[STATE.activeMapCity];
    const peaks = filteredPeaks(entry.p);
    const lg = L.layerGroup();

    peaks.forEach((p) => {
      const [rank, hid, lat, lon, dist, dir, far, h, inCap] = p;
      const col = inCap === 1 ? "#00e5ff" : "#f59e0b";
      const rad = Math.max(4.5, Math.min(11.0, 4.0 + Math.sqrt(Math.max(far, 0.2)) * 2.4));
      const m = L.circleMarker([lat, lon], {
        radius: rad,
        color: "#0f172a",
        weight: 1.4,
        fillColor: col,
        fillOpacity: 0.90,
        pane: "markerPane",
      });
      const tag = inCap === 1 ? "Ch. 7 Cap-30 (5–55 km)" : "Extended (>30 or 55–75 km)";
      const html = `
        <div class="text-xs leading-snug space-y-0.5">
          <div class="font-black text-slate-900">#${rank} Secondary Centre — ${esc(cityLabel(STATE.activeMapCity))}</div>
          <div class="font-mono text-[11px] text-slate-700">${dist.toFixed(1)} km ${dir} of CBD • FAR <strong>${far.toFixed(2)}</strong> • H ${h.toFixed(1)} m</div>
          <div class="font-mono text-[10px] text-slate-500">${lat.toFixed(4)}, ${lon.toFixed(4)} • H3 <code>${hid}</code></div>
          <div class="text-[10px] font-bold ${inCap === 1 ? "text-cyan-700" : "text-amber-700"}">${tag}</div>
        </div>`;
      m.bindTooltip(`#${rank} • ${dist.toFixed(1)}km ${dir} • FAR ${far.toFixed(2)}`, { direction: "top", opacity: 0.94 });
      m.bindPopup(html);
      m.addTo(lg);
      STATE.markerByRank.set(rank, m);
    });

    lg.addTo(map);
    STATE.layerGroup = lg;
  }

  window.toggleSecondaryCentresOverlay = function () {
    STATE.overlayOn = !STATE.overlayOn;
    renderMapOverlay();
    renderStudioPanel();
  };

  window.setSecondaryFilterMode = function (mode) {
    STATE.filterMode = mode;
    renderMapOverlay();
    renderStudioPanel();
  };

  window.onSecondaryStudioSearch = function (val) {
    STATE.searchQuery = val || "";
    renderMapOverlay();
    renderStudioPanel();
  };

  window.flyToSecondaryCentre = function (rank) {
    const map = getMap();
    const m = STATE.markerByRank.get(Number(rank));
    if (!map || !m) return;
    const ll = m.getLatLng();
    map.flyTo(ll, Math.max(map.getZoom(), 13), { duration: 0.55 });
    setTimeout(() => m.openPopup(), 350);
  };

  window.openCityWithSecondaryCentres = async function (slug) {
    STATE.overlayOn = true;
    STATE.filterMode = "all";
    await ensureSecondaryData();
    if (typeof window.openGlobalAtlas === "function") {
      await window.openGlobalAtlas({ city: slug, layer: "far" });
    }
    STATE.activeMapCity = slug;
    setTimeout(() => {
      renderMapOverlay();
      renderStudioPanel();
    }, 350);
  };

  function renderStudioPanel() {
    const host = document.getElementById("secondaryCentresStudioSection");
    if (!host) return;
    if (!DATA.sc || !STATE.activeMapCity || !DATA.sc.cities[STATE.activeMapCity]) {
      host.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div>
            <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400">Exhaustive Peaks • Ch. 7 §7.3 (v4.3)</span>
            <h2 class="text-xs sm:text-sm font-black text-[var(--foreground)]">Secondary Centres (335 Cities)</h2>
          </div>
          <a href="data/secondary_centres_335.csv" download class="px-2 py-1 rounded-md bg-[var(--card)] border border-[var(--border)] text-[10px] font-bold hover:border-cyan-400">⬇ All 335 CSV</a>
        </div>
        <p class="text-[11px] text-[var(--muted-foreground)]">Select any city on the H3 map to plot and inspect all of its uncapped secondary centres (5–75 km, &gt;4 km spacing, FAR ≥ max(0.40, P90)).</p>`;
      return;
    }

    const slug = STATE.activeMapCity;
    const entry = DATA.sc.cities[slug];
    const [totUnc, unc55, cap30, gt1, tau, cMean, oMed, spk, r2] = entry.s;
    const shown = filteredPeaks(entry.p);
    const pillCls = (m) => STATE.filterMode === m
      ? "px-2 py-0.5 rounded-md bg-cyan-600 text-white font-bold text-[10px] cursor-pointer"
      : "px-2 py-0.5 rounded-md bg-[var(--card)] border border-[var(--border)] text-[var(--muted-foreground)] text-[10px] cursor-pointer";

    const rowsHtml = shown.slice(0, 120).map((p) => `
      <tr onclick="window.flyToSecondaryCentre(${p[0]})" class="border-b border-[var(--border)]/50 hover:bg-cyan-500/10 cursor-pointer">
        <td class="px-2 py-1 font-mono font-bold ${p[8] === 1 ? "text-cyan-300" : "text-amber-300"}">#${p[0]}</td>
        <td class="px-2 py-1 font-mono whitespace-nowrap">${p[4].toFixed(1)} km ${p[5]}</td>
        <td class="px-2 py-1 font-mono text-right font-bold">${p[6].toFixed(2)}</td>
        <td class="px-2 py-1 font-mono text-right text-[var(--muted-foreground)]">${p[7].toFixed(1)} m</td>
        <td class="px-2 py-1 text-right text-[10px]">${p[8] === 1 ? '<span class="text-cyan-400 font-bold">Cap-30</span>' : '<span class="text-amber-400">Ext.</span>'}</td>
      </tr>`).join("");

    host.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400">Exhaustive Peaks • Ch. 7 §7.3 (v4.3)</span>
          <h2 class="text-xs sm:text-sm font-black text-[var(--foreground)]">Secondary Centres — ${esc(cityLabel(slug))}</h2>
        </div>
        <button type="button" onclick="window.toggleSecondaryCentresOverlay()" class="px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer ${STATE.overlayOn ? "bg-cyan-600/30 border-cyan-400 text-cyan-200" : "bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)]"}">
          ${STATE.overlayOn ? "★ Markers On" : "☆ Markers Off"}
        </button>
      </div>
      <div class="grid grid-cols-3 gap-1.5 text-[10px]">
        <div class="p-2 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">Uncapped 5–75 km</div><div class="text-sm font-black font-mono text-cyan-300">${totUnc}</div></div>
        <div class="p-2 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">Ch. 7 Cap-30</div><div class="text-sm font-black font-mono text-[var(--foreground)]">${cap30}</div></div>
        <div class="p-2 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">FAR ≥ 1.0 Hexes</div><div class="text-sm font-black font-mono text-rose-300">${gt1}</div></div>
      </div>
      <div class="text-[10px] text-[var(--muted-foreground)] font-mono">
        τ = ${tau.toFixed(2)} • Core ${cMean.toFixed(2)} • Floor (15–50 km med) ${oMed.toFixed(2)} • Spike/Floor <strong>${spk.toFixed(1)}×</strong>${r2 != null ? ` • Decay R² ${r2.toFixed(2)}` : ""}
      </div>
      <div class="flex flex-wrap items-center gap-1">
        <button type="button" onclick="window.setSecondaryFilterMode('all')" class="${pillCls("all")}">All (${totUnc})</button>
        <button type="button" onclick="window.setSecondaryFilterMode('cap30')" class="${pillCls("cap30")}">Cap-30 (${cap30})</button>
        <button type="button" onclick="window.setSecondaryFilterMode('ge1')" class="${pillCls("ge1")}">FAR ≥ 1.0 (${entry.p.filter((x) => x[6] >= 1.0).length})</button>
      </div>
      <input type="text" value="${esc(STATE.searchQuery)}" oninput="window.onSecondaryStudioSearch(this.value)" placeholder="Filter by #rank, H3 ID, bearing…" class="w-full px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[11px]" />
      <div tabindex="0" role="region" aria-label="Secondary centres for ${esc(cityLabel(slug))}" class="max-h-56 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--card)]">
        <table class="w-full text-left border-collapse text-[11px]">
          <thead class="sticky top-0 bg-[var(--muted-bg)] text-[10px] uppercase text-[var(--muted-foreground)] border-b border-[var(--border)]">
            <tr><th class="px-2 py-1.5">#</th><th class="px-2 py-1.5">Location</th><th class="px-2 py-1.5 text-right">FAR</th><th class="px-2 py-1.5 text-right">Height</th><th class="px-2 py-1.5 text-right">Set</th></tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="5" class="p-3 text-center text-[var(--muted-foreground)]">No peaks match filter.</td></tr>'}</tbody>
        </table>
      </div>
      <div class="flex flex-wrap gap-1.5 text-[10px]">
        <button type="button" onclick="window.exportCitySecondaryCsv('${slug}')" class="px-2 py-1 rounded-md bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 font-bold cursor-pointer">⬇ City CSV</button>
        <button type="button" onclick="window.exportCitySecondaryGeoJson('${slug}')" class="px-2 py-1 rounded-md bg-blue-600/20 border border-blue-500/40 text-blue-300 font-bold cursor-pointer">⬇ GeoJSON</button>
        <a href="data/secondary_centres_335.csv" download class="px-2 py-1 rounded-md bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] font-semibold hover:border-cyan-400">⬇ All 335 CSV</a>
      </div>`;
  }

  // --- CHAPTER 7 §7.3 EXHAUSTIVE 335-CITY SECONDARY CENTRES EXPLORER ---
  window.selectCh7SecondaryCity = function (slug) {
    STATE.selectedCh7City = slug;
    renderCh7SecondaryExplorer();
  };

  function renderCh7SecondaryExplorer() {
    const host = document.getElementById("ch7SecondaryExplorer");
    if (!host || !DATA.sc) return;

    const allSlugs = Object.keys(DATA.sc.cities).sort((a, b) => DATA.sc.cities[b].s[0] - DATA.sc.cities[a].s[0]);
    const slug = DATA.sc.cities[STATE.selectedCh7City] ? STATE.selectedCh7City : allSlugs[0];
    const entry = DATA.sc.cities[slug];
    const [totUnc, unc55, cap30, gt1, tau, cMean, oMed, spk, r2] = entry.s;
    const meta = DATA.sc.meta;

    const optHtml = allSlugs.map((s) => {
      const n = DATA.sc.cities[s].s[0];
      return `<option value="${esc(s)}" ${s === slug ? "selected" : ""}>${esc(cityLabel(s))} — ${n} peaks (${DATA.sc.cities[s].s[3]} FAR≥1.0 hexes)</option>`;
    }).join("");

    const chipHtml = EXEMPLARS.map(([s, lbl]) => {
      if (!DATA.sc.cities[s]) return "";
      const active = s === slug;
      return `<button type="button" onclick="window.selectCh7SecondaryCity('${s}')" class="px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${active ? "bg-cyan-600 text-white border-cyan-400" : "bg-[var(--muted-bg)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"}">${lbl}</button>`;
    }).join("");

    const tableRows = entry.p.map((p) => `
      <tr class="border-b border-[var(--border)]/50 hover:bg-[var(--muted-bg)]/70">
        <th scope="row" class="px-2.5 py-1.5 font-mono font-bold ${p[8] === 1 ? "text-cyan-300" : "text-amber-300"}">#${p[0]}</th>
        <td class="px-2.5 py-1.5 font-mono whitespace-nowrap">${p[4].toFixed(1)} km ${p[5]}</td>
        <td class="px-2.5 py-1.5 font-mono whitespace-nowrap text-[var(--muted-foreground)]">${p[2].toFixed(4)}, ${p[3].toFixed(4)}</td>
        <td class="px-2.5 py-1.5 font-mono text-right font-bold">${p[6].toFixed(2)}</td>
        <td class="px-2.5 py-1.5 font-mono text-right">${p[7].toFixed(1)} m</td>
        <td class="px-2.5 py-1.5 font-mono text-[10px] text-sky-300">${p[1]}</td>
        <td class="px-2.5 py-1.5 text-right text-[10px]">${p[8] === 1 ? '<span class="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold">Ch. 7 Cap-30</span>' : '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">Extended</span>'}</td>
      </tr>`).join("");

    host.innerHTML = `
      <div class="bg-[var(--card)] border border-cyan-500/35 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">NEW IN v4.3 • EXHAUSTIVE 335-CITY CATALOGUE</span>
            <h3 class="text-sm sm:text-base font-black text-[var(--foreground)]">Exhaustive Secondary Centres Explorer (${meta.total_peaks_uncapped.toLocaleString()} Uncapped Peaks Across ${meta.total_cities} Cities)</h3>
            <p class="text-[11px] text-[var(--muted-foreground)]">Exact Chapter 7 §7.3.1 rule (τ = max(0.40, P90 FAR), &gt;4.0 km separation) lifted across the full <strong>5–75 km</strong> outer window with <strong>no cap of 30</strong>. Cyan = original Table 7.2 Cap-30 (5–55 km); Amber = extended peaks beyond cap or 55–75 km.</p>
          </div>
          <div class="flex flex-wrap gap-1.5 text-[11px]">
            <button type="button" onclick="window.openCityWithSecondaryCentres('${esc(slug)}')" class="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer transition">🗺️ Plot All ${totUnc} Peaks on H3 Map →</button>
            <a href="data/secondary_centres_335.csv" download class="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 font-bold hover:bg-emerald-600/30">⬇ All 335 CSV</a>
            <a href="data/secondary_centres_335.json" download class="px-2.5 py-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] text-[var(--foreground)] font-semibold hover:border-cyan-400">⬇ JSON</a>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">${chipHtml}</div>

        <div class="flex flex-wrap items-center gap-3">
          <label for="ch7SecondarySelect" class="text-xs font-bold text-[var(--foreground)]">Select any of the 335 cities:</label>
          <select id="ch7SecondarySelect" onchange="window.selectCh7SecondaryCity(this.value)" class="flex-1 min-w-[240px] max-w-md px-3 py-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] text-xs text-[var(--foreground)] font-semibold">${optHtml}</select>
          <button type="button" onclick="window.exportCitySecondaryCsv('${esc(slug)}')" class="px-2.5 py-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] text-xs font-semibold hover:border-emerald-400 cursor-pointer">⬇ ${esc(cityLabel(slug))} CSV</button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[10px] text-[var(--muted-foreground)]">Uncapped (5–75 km)</div><div class="text-lg font-black font-mono text-cyan-300">${totUnc}</div></div>
          <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[10px] text-[var(--muted-foreground)]">Ch. 7 Cap-30 (5–55 km)</div><div class="text-lg font-black font-mono text-[var(--foreground)]">${cap30}</div></div>
          <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[10px] text-[var(--muted-foreground)]">Outer FAR ≥ 1.0 Hexes</div><div class="text-lg font-black font-mono text-rose-300">${gt1}</div></div>
          <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[10px] text-[var(--muted-foreground)]">Outer Floor (15–50 km)</div><div class="text-lg font-black font-mono text-amber-300">${oMed.toFixed(2)}</div></div>
          <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[10px] text-[var(--muted-foreground)]">Spike / Floor Ratio</div><div class="text-lg font-black font-mono text-emerald-300">${spk.toFixed(1)}×</div></div>
          <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[10px] text-[var(--muted-foreground)]">Monocentric Decay R²</div><div class="text-lg font-black font-mono text-purple-300">${r2 != null ? r2.toFixed(2) : "—"}</div></div>
        </div>

        <div tabindex="0" role="region" aria-label="Exhaustive secondary centres table for ${esc(cityLabel(slug))}" class="overflow-auto max-h-[340px] rounded-xl border border-[var(--border)]">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="sticky top-0 bg-[var(--muted-bg)] text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] border-b border-[var(--border)]">
              <tr>
                <th class="px-2.5 py-2">Rank</th>
                <th class="px-2.5 py-2">Dist &amp; Bearing</th>
                <th class="px-2.5 py-2">Lat, Lon</th>
                <th class="px-2.5 py-2 text-right">FAR</th>
                <th class="px-2.5 py-2 text-right">Mean H</th>
                <th class="px-2.5 py-2">H3 Res-8 ID</th>
                <th class="px-2.5 py-2 text-right">Cohort</th>
              </tr>
            </thead>
            <tbody>${tableRows || '<tr><td colspan="7" class="p-4 text-center text-[var(--muted-foreground)]">No outer built hexagons exceeded τ = max(0.40, P90 FAR).</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;
  }

  // --- CHAPTER 6 §6.2.1 ECONOMIC-POWER COVARIATE SENSITIVITY ---
  window.setWealthSpec = function (key) {
    STATE.activeWealthSpec = key;
    renderCh6WealthSensitivity();
  };

  function renderCh6WealthSensitivity() {
    const host = document.getElementById("ch6WealthSensitivity");
    if (!host || !DATA.wealth) return;
    const d = DATA.wealth;
    const col = d.collinearity_with_gawc_score;
    const active = STATE.activeWealthSpec;

    const btns = WEALTH_SPECS.map((sp) => `
      <button type="button" onclick="window.setWealthSpec('${sp.key}')" class="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${active === sp.key ? "bg-rose-600 text-white border-rose-400" : "bg-[var(--muted-bg)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"}">${sp.short}</button>
    `).join("");

    const outOrder = [
      "far_built_mean",
      "delta_far_built_mean",
      "height_built_mean",
      "far_core_0_5km",
      "height_core_0_5km",
      "street_len_built_mean",
      "far_decay_r2_50km",
    ];

    const cellFmt = (s, isAct) => {
      const sig = s.sem_gawc_p < 0.05;
      return `<td class="px-2.5 py-1.5 text-center font-mono whitespace-nowrap ${isAct ? "bg-rose-500/12 font-bold" : ""} ${sig ? "text-rose-300" : "text-[var(--muted-foreground)]"}">${s.gawc_shapley_pct_of_r2.toFixed(1)}%; ${s.sem_gawc_beta >= 0 ? "+" : ""}${s.sem_gawc_beta.toFixed(3)} <span class="text-[10px]">(${fmtP(s.sem_gawc_p)})</span></td>`;
    };

    const rowsHtml = outOrder.map((k) => {
      const o = d.univariate_outcomes[k];
      return `<tr class="border-b border-[var(--border)]/60 hover:bg-[var(--muted-bg)]/50">
        <th scope="row" class="px-2.5 py-1.5 font-semibold text-left whitespace-nowrap">${esc(o.label)}</th>
        ${WEALTH_SPECS.map((sp) => cellFmt(o.specifications[sp.key], sp.key === active)).join("")}
      </tr>`;
    }).join("");

    const permRows = [
      ["Whole-City 32-D PERMANOVA (Reg vs. GaWC)", "whole_city_32d_cosine"],
      ["CBD 0–5 km 32-D PERMANOVA (Reg vs. GaWC)", "cbd_0_5km_32d_cosine"],
      ["Outer 15–50 km 32-D PERMANOVA (Reg vs. GaWC)", "outer_15_50km_32d_cosine"],
    ].map(([lbl, key]) => {
      const pm = d.permanova_32d_cosine_999perm[key];
      const cells = WEALTH_SPECS.map((sp) => {
        const x = pm[sp.key];
        const isAct = sp.key === active;
        return `<td class="px-2.5 py-1.5 text-center font-mono whitespace-nowrap ${isAct ? "bg-blue-500/15 font-bold text-blue-200" : "text-[var(--foreground)]/90"}">${x["Macro-Region"].unique_r2_pct.toFixed(1)}% vs ${x["GaWC Rank"].unique_r2_pct.toFixed(2)}% <span class="text-[10px] text-blue-300">(${x.region_to_gawc_ratio}:1)</span></td>`;
      }).join("");
      return `<tr class="border-b border-[var(--border)]/60 bg-[var(--muted-bg)]/35"><th scope="row" class="px-2.5 py-1.5 font-semibold text-left text-blue-300 whitespace-nowrap">${lbl}</th>${cells}</tr>`;
    }).join("");

    host.innerHTML = `
      <div class="bg-[var(--card)] border border-rose-500/35 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-sm">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="space-y-1">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500/15 border border-rose-500/40 text-rose-300">NEW IN v4.3 • Ch. 6 §6.2.1 • Table 6.2</span>
            <h3 class="text-sm sm:text-base font-black text-[var(--foreground)]">How the Analysis Changes When Economic Power Is Dropped as a Covariate of GaWC Rank</h3>
          </div>
          <a href="data/wealth_sensitivity_full.json" download class="px-2.5 py-1 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] text-[11px] font-semibold hover:border-rose-400">⬇ Audit JSON</a>
        </div>

        <div class="flex flex-wrap gap-2 text-[11px] font-mono">
          <span class="px-2 py-1 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">r(GaWC, GDP/cap) = <strong>+${col.pearson_log_gdp_pc_ppp.r.toFixed(3)}</strong> (R² ${(col.r2_gawc_on_gdp_pc_only * 100).toFixed(1)}%)</span>
          <span class="px-2 py-1 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">r(GaWC, 50-km Pop) = <strong>+${col.pearson_log_pop_2025_50km.r.toFixed(3)}</strong> (R² ${(col.r2_gawc_on_pop_only * 100).toFixed(1)}%)</span>
          <span class="px-2 py-1 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">r(GaWC, Satellites) = <strong>+${col.pearson_satellite_city_count.r.toFixed(3)}</strong></span>
          <span class="px-2 py-1 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">Joint Scale &amp; Wealth R² = <strong>${(col.r2_gawc_on_full_scale_and_wealth * 100).toFixed(1)}%</strong></span>
        </div>

        <div class="flex flex-wrap gap-1.5">${btns}</div>
        <div class="p-3 rounded-xl bg-[var(--muted-bg)] border border-rose-500/25 text-xs leading-relaxed text-[var(--foreground)]/90">${WEALTH_TAKEAWAYS[active]}</div>

        <div tabindex="0" role="region" aria-label="Economic-power sensitivity table across four nested specifications" class="overflow-auto rounded-xl border border-[var(--border)]">
          <table class="w-full text-left border-collapse text-xs">
            <thead class="sticky top-0 bg-[var(--muted-bg)] text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] border-b border-[var(--border)]">
              <tr>
                <th class="px-2.5 py-2">Urban-Form Measure / Matrix</th>
                ${WEALTH_SPECS.map((sp) => `<th class="px-2.5 py-2 text-center whitespace-nowrap ${sp.key === active ? "text-rose-300" : ""}">${sp.short}</th>`).join("")}
              </tr>
            </thead>
            <tbody>${rowsHtml}${permRows}</tbody>
          </table>
        </div>
        <p class="text-[11px] text-[var(--muted-foreground)]">Cells show exact GaWC Shapley share (% of total R²) followed by the k = 8 Spatial Error Model slope β<sub>std</sub> and two-sided p-value (N = 267 Rule B cities; pink = p &lt; 0.05). PERMANOVA rows report unique marginal R² (999 permutations).</p>
      </div>`;
  }

  // --- HOOKS ---
  window.addEventListener("atlas:citychange", async (ev) => {
    const slug = ev.detail && ev.detail.city;
    if (!slug) return;
    STATE.activeMapCity = slug;
    await ensureSecondaryData();
    renderMapOverlay();
    renderStudioPanel();
  });

  document.addEventListener("DOMContentLoaded", () => {
    ensureSecondaryData().then(() => {
      renderStudioPanel();
      renderCh7SecondaryExplorer();
    }).catch(() => {});

    fetch("data/wealth_sensitivity_full.json")
      .then((r) => r.json())
      .then((json) => {
        DATA.wealth = json;
        renderCh6WealthSensitivity();
      })
      .catch(() => {});
  });
})();
