/* ============================================================================
 * Planetary Urban Morphometrics Visual Analytics Engine (Dissertation V4.0)
 * Powers Chapters 5, 6, 7 & Appendices C-E (335 GaWC Cities, 267 Rule B, 1.17B Bldgs)
 * Visual Analytics Rules of the Road:
 *   1. Overview First -> Zoom & Filter -> Details-on-Demand (Shneiderman)
 *   2. Perceptual, colourblind-safe palettes & direct data annotations
 *   3. Cross-view linking (select a city anywhere -> inspect its full dossier)
 *   4. Zero external analytics dependencies beyond bundled Leaflet + Tailwind
 * ============================================================================ */

(function () {
  "use strict";

  let ATLAS = null;
  let ch5Map = null;
  let ch5TileLayer = null;
  let ch5LabelLayer = null;
  let ch5MarkersLayer = null;
  let ch5OutlierMap = null;
  let ch5OutlierTileLayer = null;
  let ch5OutlierLabelLayer = null;
  let ch5OutlierMarkersLayer = null;
  let selectedCityRaw = "London";

  // Interactive UI state
  const UI = {
    // Chapter 5
    mapColorBy: "clade",
    mapSearch: "",
    mapRegion: "ALL",
    mapAueReg: "ALL",
    mapTier: "ALL",
    mapKept: "ALL",
    mapClade: "ALL",
    terrainMode: "bcr_all", // bcr_all | height_ns | far_ns | orient_all
    regTab: "ns_diff",      // ns_diff | built_all | built_north | built_south | full_transect | audit
    regDomain: "ALL",
    regUnit: "std",         // std | raw
    outlierType: "ALL",
    outlierBasemap: "satellite", // satellite | dark | light
    selectedOutlierId: null,
    m12RegMode: "un",       // un | aue
    // Chapter 6
    shapleyRegSpec: "un",   // un | aue | sdg
    shapleySelected: "delta_far_built_mean",
    dispMetric: "cbd",      // whole | cbd | outer | pre75 | post95
    pcaColorBy: "clade",    // clade | aue_reg | reg | tier
    aueBarMetric: "laid_out", // laid_out | informal | housing_proj | infill | ucdb_vol
    // Chapter 7
    eraFilterReg: "ALL",
    pdpMetric: "far_core_0_5km", // far_core_0_5km | height_core_0_5km | delta_far_built_mean
    mlGroup: "rings",       // rings | epochs | smod | all
    orderStrat: "GaWC Tier", // GaWC Tier | AUE World Region | GHSL/WB Income Group | Urbanisation Era
    sensSelectedIdx: 0,
    // Appendices C-E
    appTab: "master335",    // master335 | aue70
    appSearch: "",
    appRegion: "ALL",
    appTier: "ALL",
    appOnlyKept: false,
    appSortCol: "gawc",
    appSortAsc: false
  };

  // Perceptual colourblind-safe palettes
  const CLADE_COLORS = {
    1: "#dc2626", // C1 Hyper-Vertical East Asian & Gulf
    2: "#2563eb", // C2 Dense Anglo-American & Oceanic
    3: "#ea580c", // C3 Mainland Chinese Developmental Superblocks
    4: "#d97706", // C4 Mediterranean, Japanese & Southern Dense Grids
    5: "#0ea5e9", // C5 Northern & North American Auto-Suburban
    6: "#7c3aed", // C6 Western European Compact Core-and-Belt
    7: "#059669", // C7 Latin American & SE Asian Hybrid
    8: "#db2777"  // C8 South Asian, African & Emerging Fine-Grain
  };

  const AUE_REG_COLORS = {
    "East Asia and the Pacific": "#dc2626",
    "Europe and Japan": "#2563eb",
    "Land-Rich Developed Countries": "#0ea5e9",
    "Latin America and the Caribbean": "#059669",
    "South and Central Asia": "#d97706",
    "Southeast Asia": "#14b8a6",
    "Sub-Saharan Africa": "#db2777",
    "Western Asia and North Africa": "#8b5cf6"
  };

  const UN_REG_COLORS = {
    "East Asia": "#dc2626",
    "Western Europe": "#2563eb",
    "North America": "#0ea5e9",
    "Latin America & Caribbean": "#059669",
    "Eastern Europe & Eurasia": "#7c3aed",
    "MENA": "#d97706",
    "South Asia": "#ea580c",
    "Southeast Asia": "#14b8a6",
    "Sub-Saharan Africa": "#db2777",
    "Oceania": "#6366f1"
  };

  const TIER_COLORS = {
    "Alpha++": "#dc2626",
    "Alpha+": "#ef4444",
    "Alpha": "#f97316",
    "Alpha-": "#f59e0b",
    "Beta+": "#eab308",
    "Beta": "#84cc16",
    "Beta-": "#22c55e",
    "Gamma+": "#14b8a6",
    "Gamma": "#06b6d4",
    "Gamma-": "#3b82f6",
    "High Sufficiency": "#6366f1",
    "Sufficiency": "#94a3b8"
  };

  const M12_COLORS = [
    "#38bdf8", "#0284c7", "#1e3a8a", "#d9480f", "#f97316", "#fdba74",
    "#d6b98c", "#a78bfa", "#94a3b8", "#facc15", "#65a30d", "#22c55e"
  ];

  const SHAPLEY_COLORS = {
    phys: "#10b981",
    scale: "#f59e0b",
    era: "#8b5cf6",
    reg: "#3b82f6",
    gawc: "#ef4444"
  };

  // Utility helpers
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  const fmt = (v, d = 2, suffix = "") =>
    (v === null || v === undefined || Number.isNaN(v)) ? "—" : Number(v).toFixed(d) + suffix;

  function seqColor(val, minV, maxV, palette = "viridis") {
    if (val === null || val === undefined || Number.isNaN(val)) return "#64748b";
    const t = Math.max(0, Math.min(1, (val - minV) / Math.max(1e-9, maxV - minV)));
    const stops = palette === "warm"
      ? [[30, 58, 138], [14, 165, 233], [245, 158, 11], [220, 38, 38]]
      : [[68, 1, 84], [49, 104, 142], [53, 183, 121], [253, 231, 37]];
    const scaled = t * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(scaled));
    const f = scaled - i;
    const c = [0, 1, 2].map(k => Math.round(stops[i][k] + (stops[i + 1][k] - stops[i][k]) * f));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  function getCityColor(c, mode) {
    if (!c.kept && (mode === "clade" || mode === "kept")) return "#64748b";
    if (mode === "clade") return CLADE_COLORS[c.clade] || "#64748b";
    if (mode === "aue_reg") return AUE_REG_COLORS[c.aue_reg] || "#64748b";
    if (mode === "reg") return UN_REG_COLORS[c.reg] || "#64748b";
    if (mode === "tier") return TIER_COLORS[c.tier] || "#94a3b8";
    if (mode === "cbd_far") return seqColor(c.cbd_far, 0.1, 2.2, "warm");
    if (mode === "saiz") return seqColor(c.saiz, 0, 55, "warm");
    if (mode === "redev") return seqColor(c.redev, 3, 28, "warm");
    if (mode === "smod_uc") return seqColor(c.smod_uc, 0, 45, "viridis");
    return "#3b82f6";
  }

  // Floating tooltip singleton
  let tipEl = null;
  function ensureTip() {
    if (!tipEl) {
      tipEl = document.createElement("div");
      tipEl.id = "vaFloatingTip";
      tipEl.className = "fixed z-[70] pointer-events-none hidden max-w-xs px-3 py-2 rounded-xl border border-slate-600/80 bg-slate-950/95 text-slate-100 text-[11px] shadow-2xl backdrop-blur-sm leading-snug";
      document.body.appendChild(tipEl);
    }
    return tipEl;
  }
  function showTip(evt, html) {
    const el = ensureTip();
    el.innerHTML = html;
    el.classList.remove("hidden");
    const pad = 14;
    let x = evt.clientX + pad;
    let y = evt.clientY + pad;
    const rect = el.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 10) x = evt.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 10) y = evt.clientY - rect.height - pad;
    el.style.left = Math.max(8, x) + "px";
    el.style.top = Math.max(8, y) + "px";
  }
  function hideTip() {
    if (tipEl) tipEl.classList.add("hidden");
  }

  // Universal Figure Plate Lightbox
  window.openPlateLightbox = function (src, title, caption, refTag) {
    const m = document.getElementById("plateLightbox");
    if (!m) return;
    document.getElementById("plateLbTitle").textContent = title || "Dissertation Plate";
    document.getElementById("plateLbRef").textContent = refTag || "";
    document.getElementById("plateLbCaption").textContent = caption || "";
    document.getElementById("plateLbImg").src = src;
    document.getElementById("plateLbOpenRaw").href = src;
    m.classList.remove("hidden");
  };
  window.closePlateLightbox = function () {
    const m = document.getElementById("plateLightbox");
    if (m) m.classList.add("hidden");
  };

  // ==========================================================================
  // Bootstrap: Load JSON & Initialize Active Views
  // ==========================================================================
  async function loadAtlasData() {
    try {
      const resp = await fetch("data/atlas_v4_data.json");
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      ATLAS = await resp.json();
      populateFilterDropdowns();
      renderAllChapters();
      const initialHash = window.location.hash.replace(/^#/, "");
      if (initialHash && typeof window.onPlanetaryTabActivated === "function") {
        window.onPlanetaryTabActivated(initialHash);
      }
      console.log(`[OK] Planetary Atlas v${ATLAS.version} loaded (${ATLAS.cities.length} cities)`);
    } catch (err) {
      console.error("[!] Failed to load atlas_v4_data.json:", err);
      document.querySelectorAll(".va-async-slot").forEach(el => {
        el.innerHTML = `<div class="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">Failed to load <code>data/atlas_v4_data.json</code>: ${esc(err.message)}</div>`;
      });
    }
  }

  function populateFilterDropdowns() {
    const unRegs = [...new Set(ATLAS.cities.map(c => c.reg).filter(Boolean))].sort();
    const aueRegs = [...new Set(ATLAS.cities.map(c => c.aue_reg).filter(Boolean))].sort();
    const tiers = ["Alpha++", "Alpha+", "Alpha", "Alpha-", "Beta+", "Beta", "Beta-", "Gamma+", "Gamma", "Gamma-", "High Sufficiency", "Sufficiency"];

    const fillSel = (id, items, defaultLabel) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML = `<option value="ALL">${defaultLabel}</option>` +
        items.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
    };
    fillSel("ch5FilterRegion", unRegs, "All 10 UN Regions");
    fillSel("ch5FilterAueReg", aueRegs, "All 8 AUE World Regions");
    fillSel("ch5FilterTier", tiers, "All 12 GaWC Tiers");
    fillSel("ch7EraFilterReg", unRegs, "All 10 UN Regions");
    fillSel("appFilterRegion", unRegs, "All 10 UN Regions");
    fillSel("appFilterTier", tiers, "All 12 GaWC Tiers");

    const cladeSel = document.getElementById("ch5FilterClade");
    if (cladeSel) {
      cladeSel.innerHTML = `<option value="ALL">All 8 Global City Families</option>` +
        ATLAS.clades.map(cl => `<option value="${cl.id}">${esc(cl.name)} (${cl.n})</option>`).join("");
    }
  }

  function renderAllChapters() {
    if (!ATLAS) return;
    renderCh5MapMarkers();
    renderCityDossier(selectedCityRaw);
    renderCh5TerrainChart();
    renderCh5RegExplorer();
    renderCh5Outliers();
    renderCh5MorphotypeMatrix();
    renderCh6ShapleyExplorer();
    renderCh6DispersionChart();
    renderCh6PcaScatter();
    renderCh6AueValidation();
    renderCh6Twins();
    renderCh7EraScatter();
    renderCh7PdpCurve();
    renderCh7MultilevelChart();
    renderCh7SpatialOrder();
    renderCh7Sensitivity();
    renderAppendicesTable();
  }

  // Called by index.html switchTab() whenever a tab becomes visible
  window.onPlanetaryTabActivated = function (tabId) {
    if (!ATLAS) return;
    if (tabId === "ch5-sample") {
      initCh5LeafletMap();
      setTimeout(() => {
        if (ch5Map) ch5Map.invalidateSize();
      }, 120);
    }
    if (tabId === "ch5-terrain") {
      renderCh5TerrainChart();
      renderCh5RegExplorer();
      initCh5OutlierMap();
      setTimeout(() => {
        if (ch5OutlierMap) ch5OutlierMap.invalidateSize();
      }, 120);
      renderCh5MorphotypeMatrix();
    }
    if (tabId === "ch6-convergence") { renderCh6ShapleyExplorer(); renderCh6DispersionChart(); }
    if (tabId === "ch6-clades") { renderCh6PcaScatter(); renderCh6AueValidation(); renderCh6Twins(); }
    if (tabId === "ch7-era") { renderCh7EraScatter(); renderCh7PdpCurve(); }
    if (tabId === "ch7-internal") { renderCh7MultilevelChart(); renderCh7SpatialOrder(); }
    if (tabId === "ch7-verdict") { renderCh7Sensitivity(); }
    if (tabId === "appendices-data") { renderAppendicesTable(); }
  };

  window.onPlanetaryThemeChanged = function () {
    updateCh5BasemapTheme();
    if (ATLAS) renderAllChapters();
  };

  // ==========================================================================
  // CHAPTER 5.2: INTERACTIVE 335-CITY LEAFLET WORLD EXPLORER (100% KEYLESS)
  // ==========================================================================
  function getTileConfigForTheme() {
    const isLight = document.documentElement.classList.contains("light");
    return isLight
      ? {
          base: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
          labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
          attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ"
        }
      : {
          base: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
          labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
          attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ"
        };
  }

  function updateCh5BasemapTheme() {
    if (!ch5Map || !ch5TileLayer) return;
    const cfg = getTileConfigForTheme();
    ch5TileLayer.setUrl(cfg.base);
    if (ch5LabelLayer) ch5LabelLayer.setUrl(cfg.labels);
  }

  function initCh5LeafletMap() {
    const container = document.getElementById("ch5WorldMap");
    if (!container || typeof L === "undefined") return;
    if (ch5Map) {
      ch5Map.invalidateSize();
      renderCh5MapMarkers();
      return;
    }
    ch5Map = L.map(container, {
      center: [22, 12],
      zoom: 2,
      minZoom: 1,
      maxZoom: 10,
      worldCopyJump: true,
      preferCanvas: true
    });
    const cfg = getTileConfigForTheme();
    let tileErrors = 0;
    let tileLoads = 0;
    let fellBackToOsm = false;
    ch5TileLayer = L.tileLayer(cfg.base, {
      attribution: cfg.attribution,
      maxNativeZoom: 16,
      maxZoom: 19
    }).addTo(ch5Map);
    ch5LabelLayer = L.tileLayer(cfg.labels, {
      attribution: "",
      maxNativeZoom: 16,
      maxZoom: 19,
      opacity: 0.85
    }).addTo(ch5Map);
    ch5TileLayer.on("tileload", () => { tileLoads++; });
    ch5TileLayer.on("tileerror", () => {
      tileErrors++;
      if (!fellBackToOsm && tileErrors >= 4 && tileLoads === 0) {
        fellBackToOsm = true;
        ch5TileLayer.setUrl("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
        if (ch5LabelLayer) {
          try { ch5Map.removeLayer(ch5LabelLayer); } catch (e) {}
          ch5LabelLayer = null;
        }
      }
    });
    ch5MarkersLayer = L.layerGroup().addTo(ch5Map);
    renderCh5MapMarkers();
  }

  function getFilteredCh5Cities() {
    if (!ATLAS) return [];
    const q = UI.mapSearch.trim().toLowerCase();
    return ATLAS.cities.filter(c => {
      if (q && !(c.c.toLowerCase().includes(q) || (c.iso || "").toLowerCase().includes(q) || (c.reg || "").toLowerCase().includes(q))) return false;
      if (UI.mapRegion !== "ALL" && c.reg !== UI.mapRegion) return false;
      if (UI.mapAueReg !== "ALL" && c.aue_reg !== UI.mapAueReg) return false;
      if (UI.mapTier !== "ALL" && c.tier !== UI.mapTier) return false;
      if (UI.mapKept === "KEPT" && !c.kept) return false;
      if (UI.mapKept === "MERGED" && c.kept) return false;
      if (UI.mapKept === "AUE" && !c.aue_m) return false;
      if (UI.mapClade !== "ALL" && String(c.clade) !== String(UI.mapClade)) return false;
      return true;
    });
  }

  function renderCh5MapMarkers() {
    if (!ATLAS) return;
    const filtered = getFilteredCh5Cities();
    const countEl = document.getElementById("ch5MapCountBadge");
    if (countEl) {
      const keptN = filtered.filter(c => c.kept).length;
      const aueN = filtered.filter(c => c.aue_m && c.kept).length;
      countEl.textContent = `Showing ${filtered.length} / 335 cities (${keptN} Rule B independent • ${aueN} AUE-matched)`;
    }
    renderCh5MapLegend();
    if (!ch5Map || !ch5MarkersLayer) return;

    ch5MarkersLayer.clearLayers();
    filtered.forEach(c => {
      if (c.lat == null || c.lon == null) return;
      const col = getCityColor(c, UI.mapColorBy);
      const isSel = c.raw === selectedCityRaw;
      const radius = isSel ? 9.5 : (c.kept ? Math.max(4.5, Math.min(9, 4 + Math.sqrt(c.pop_m || 1) * 1.05)) : 4);
      const marker = L.circleMarker([c.lat, c.lon], {
        radius,
        color: isSel ? "#ffffff" : (c.kept ? "#0f172a" : "#94a3b8"),
        weight: isSel ? 2.8 : (c.kept ? 1.1 : 1.4),
        dashArray: c.kept ? null : "2,2",
        fillColor: col,
        fillOpacity: c.kept ? 0.88 : 0.45
      });
      marker.bindTooltip(
        `<div style="font-size:11px;line-height:1.35"><strong>${esc(c.c)}</strong> (${esc(c.iso)})<br/>` +
        `${esc(c.tier)} • ${c.kept ? esc(c.clade_name || "Rule B Kept") : "Merged into " + esc(c.abs_by)}<br/>` +
        `0–5 km CBD FAR: <strong>${fmt(c.cbd_far, 2)}</strong> • Pop: ${fmt(c.pop_m, 2)}M</div>`,
        { direction: "top", offset: [0, -6] }
      );
      marker.on("click", () => {
        selectedCityRaw = c.raw;
        renderCityDossier(c.raw);
        renderCh5MapMarkers();
      });
      marker.addTo(ch5MarkersLayer);
    });
  }

  function renderCh5MapLegend() {
    const leg = document.getElementById("ch5MapLegend");
    if (!leg || !ATLAS) return;
    if (UI.mapColorBy === "clade") {
      leg.innerHTML = ATLAS.clades.map(cl =>
        `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--muted-bg)] border border-[var(--border)] text-[10px]">` +
        `<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${CLADE_COLORS[cl.id]}"></span>` +
        `<span>C${cl.id}: ${esc(cl.name.replace(/^C\d+:\s*/, "").split(" ").slice(0, 3).join(" "))}</span></span>`
      ).join("") + `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--muted-bg)] border border-dashed border-slate-500 text-[10px] text-slate-400">Dashed = Merged (68)</span>`;
    } else if (UI.mapColorBy === "aue_reg") {
      leg.innerHTML = Object.entries(AUE_REG_COLORS).map(([k, col]) =>
        `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--muted-bg)] border border-[var(--border)] text-[10px]">` +
        `<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${col}"></span>${esc(k)}</span>`
      ).join("");
    } else if (UI.mapColorBy === "reg") {
      leg.innerHTML = Object.entries(UN_REG_COLORS).map(([k, col]) =>
        `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--muted-bg)] border border-[var(--border)] text-[10px]">` +
        `<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${col}"></span>${esc(k)}</span>`
      ).join("");
    } else if (UI.mapColorBy === "tier") {
      leg.innerHTML = ["Alpha++", "Alpha+", "Alpha", "Beta", "Gamma", "Sufficiency"].map(t =>
        `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--muted-bg)] border border-[var(--border)] text-[10px]">` +
        `<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${TIER_COLORS[t]}"></span>${esc(t)}</span>`
      ).join("");
    } else {
      const labels = {
        cbd_far: ["Downtown 0–5 km FAR", "0.1 (Low)", "2.2+ (Hyper-Dense)"],
        saiz: ["Steep/Water-Constrained Land", "0% (Flat)", "55%+ (Mountainous)"],
        redev: ["Pre-1975 Core 90th-Pct Height", "3m (Preserved)", "28m+ (Rebuilt High-Rise)"],
        smod_uc: ["UN Urban Centre Share (SMOD 30)", "0%", "45%+"]
      }[UI.mapColorBy] || ["Metric", "Low", "High"];
      const grad = UI.mapColorBy === "smod_uc"
        ? "linear-gradient(90deg, #440154, #31688e, #35b779, #fde725)"
        : "linear-gradient(90deg, #1e3a8a, #0ea5e9, #f59e0b, #dc2626)";
      leg.innerHTML = `<div class="flex items-center gap-2 text-[10px] w-full">` +
        `<span class="font-bold text-[var(--foreground)]">${labels[0]}:</span>` +
        `<span class="text-[var(--muted-foreground)]">${labels[1]}</span>` +
        `<span class="h-2.5 flex-1 max-w-[180px] rounded-full" style="background:${grad}"></span>` +
        `<span class="text-[var(--muted-foreground)]">${labels[2]}</span></div>`;
    }
  }

  function renderCityDossier(cityRaw) {
    const box = document.getElementById("ch5CityDossier");
    if (!box || !ATLAS) return;
    const c = ATLAS.cities.find(x => x.raw === cityRaw) || ATLAS.cities[0];
    if (!c) return;

    const statusBadge = c.kept
      ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">✓ Rule B Independent (N=267)</span>`
      : `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">Merged into ${esc(c.abs_by)}</span>`;

    const cladeBadge = c.clade
      ? `<div class="text-[11px] font-semibold mt-1 flex items-center gap-1.5">` +
        `<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${CLADE_COLORS[c.clade]}"></span>` +
        `<span>${esc(c.clade_name)}</span></div>`
      : `<div class="text-[11px] text-[var(--muted-foreground)] mt-1">Excluded from primary 267-city regression to avoid metropolitan double-counting.</div>`;

    let m12Html = "";
    if (c.m12 && c.m12.length >= 12) {
      const topIndices = c.m12.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 6);
      m12Html = `<div class="pt-2 border-t border-[var(--border)] space-y-1.5">
        <div class="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">Top 6 Universal Neighbourhood Types (M0–M11)</div>
        ${topIndices.map(([pct, idx]) => {
          const prof = ATLAS.morphotypes[idx];
          return `<div class="space-y-0.5">
            <div class="flex justify-between text-[10px]">
              <span class="truncate pr-2"><strong class="font-mono">M${idx}</strong> ${esc(prof ? prof.label : "")}</span>
              <span class="font-mono font-bold shrink-0">${pct.toFixed(1)}%</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-[var(--muted-bg)] overflow-hidden">
              <div class="h-full rounded-full" style="width:${Math.min(100, pct * 1.4)}%;background:${M12_COLORS[idx]}"></div>
            </div>
          </div>`;
        }).join("")}
      </div>`;
    }

    const aueHtml = c.aue_m
      ? `<div class="pt-2 border-t border-[var(--border)] space-y-1">
          <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-400">AUE (2016) Ground-Truth Street &amp; Block Audit</div>
          <div class="grid grid-cols-3 gap-1.5 text-[10px]">
            <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">Laid Out</div><div class="font-mono font-bold text-emerald-400">${fmt(c.aue_laid, 0, "%")}</div></div>
            <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">Informal</div><div class="font-mono font-bold text-rose-400">${fmt(c.aue_inf, 0, "%")}</div></div>
            <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">Block Size</div><div class="font-mono font-bold">${fmt(c.aue_blk, 1, " ha")}</div></div>
          </div>
        </div>`
      : "";

    const crossLinks = `<div class="pt-2 border-t border-[var(--border)] flex flex-wrap gap-1.5">
        <button type="button" onclick="window.openGlobalAtlas({ city: '${esc(c.raw)}', layer: 'ease' })" class="w-full text-center px-2.5 py-1.5 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-500/45 text-cyan-300 text-[11px] font-bold cursor-pointer transition">Explore ${esc(c.c)} H3 Hexagons (4-Zone Layer) →</button>
        ${c.kept ? `<button onclick="window.inspectCityInTab('${esc(c.raw)}','ch6-clades')" class="px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-blue-300 text-[10px] font-bold cursor-pointer transition">Locate in Ch. 6 Morphospace →</button>
        <button onclick="window.inspectCityInTab('${esc(c.raw)}','ch7-era')" class="px-2.5 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/40 text-purple-300 text-[10px] font-bold cursor-pointer transition">Locate in Ch. 7 Era Plot →</button>` : ""}
      </div>`;

    box.innerHTML = `
      <div class="space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-base font-black text-[var(--foreground)] leading-tight">${esc(c.c)} <span class="text-xs font-mono text-[var(--muted-foreground)]">(${esc(c.iso)})</span></div>
            <div class="text-[11px] text-[var(--muted-foreground)]">${esc(c.reg)} • ${esc(c.aue_reg || "—")}</div>
          </div>
          <span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold text-white shrink-0" style="background:${TIER_COLORS[c.tier] || "#475569"}">${esc(c.tier)}</span>
        </div>
        <div class="flex flex-wrap gap-1.5">${statusBadge}
          <span class="px-2 py-0.5 rounded-md text-[10px] bg-[var(--muted-bg)] border border-[var(--border)] text-[var(--muted-foreground)]">${esc(c.wb_inc || "—")}</span>
        </div>
        ${cladeBadge}
        <div class="grid grid-cols-2 gap-1.5 text-[11px]">
          <div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">0–5 km CBD FAR</div>
            <div class="font-mono font-black text-rose-400 text-sm">${fmt(c.cbd_far, 2)}</div>
          </div>
          <div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">Outer 15–50 km FAR</div>
            <div class="font-mono font-black text-blue-400 text-sm">${fmt(c.out_far, 3)}</div>
          </div>
          <div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">Pre-1975 Core P90 Height</div>
            <div class="font-mono font-bold text-[var(--foreground)]">${fmt(c.redev, 1, " m")}</div>
          </div>
          <div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">Post-1980 Built Share</div>
            <div class="font-mono font-bold text-[var(--foreground)]">${fmt(c.p80, 1, "%")}</div>
          </div>
          <div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">Monocentric Decay R²</div>
            <div class="font-mono font-bold text-[var(--foreground)]">${fmt(c.decay, 2)}</div>
          </div>
          <div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">Secondary Sub-Centres</div>
            <div class="font-mono font-bold text-[var(--foreground)]">${fmt(c.subc, 0)}</div>
          </div>
          <div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">Mapped Buildings</div>
            <div class="font-mono font-bold text-[var(--foreground)]">${fmt(c.bldgs_m, 2, "M")}</div>
          </div>
          <div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">Terrain-Constrained %</div>
            <div class="font-mono font-bold text-[var(--foreground)]">${fmt(c.saiz, 1, "%")}</div>
          </div>
        </div>
        ${m12Html}
        ${aueHtml}
        ${crossLinks}
      </div>`;
  }

  window.inspectCityInTab = function (cityRaw, tabId) {
    selectedCityRaw = cityRaw;
    if (typeof window.switchTab === "function") window.switchTab(tabId);
    renderAllChapters();
  };

  // Chapter 5 filter handlers
  window.updateCh5MapFilters = function () {
    const g = (id) => (document.getElementById(id) ? document.getElementById(id).value : "ALL");
    UI.mapSearch = g("ch5SearchCity");
    UI.mapRegion = g("ch5FilterRegion");
    UI.mapAueReg = g("ch5FilterAueReg");
    UI.mapTier = g("ch5FilterTier");
    UI.mapKept = g("ch5FilterKept");
    UI.mapClade = g("ch5FilterClade");
    UI.mapColorBy = g("ch5MapColorBy");
    renderCh5MapMarkers();
  };
  window.resetCh5MapFilters = function () {
    ["ch5SearchCity"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
    ["ch5FilterRegion", "ch5FilterAueReg", "ch5FilterTier", "ch5FilterKept", "ch5FilterClade"].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = "ALL";
    });
    const cb = document.getElementById("ch5MapColorBy");
    if (cb) cb.value = "clade";
    window.updateCh5MapFilters();
    if (ch5Map) ch5Map.setView([22, 12], 2);
  };

  // ==========================================================================
  // CHAPTER 5.3–5.4: TERRAIN SLOPE CURVES & 12 MORPHOTYPES
  // ==========================================================================
  window.setTerrainMode = function (mode) {
    UI.terrainMode = mode;
    document.querySelectorAll(".terrain-mode-btn").forEach(b => {
      const act = b.dataset.mode === mode;
      b.classList.toggle("bg-emerald-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh5TerrainChart();
  };

  function renderCh5TerrainChart() {
    const slot = document.getElementById("ch5TerrainSvgSlot");
    const note = document.getElementById("ch5TerrainTakeaway");
    if (!slot || !ATLAS) return;
    const tc = ATLAS.terrain_curves;

    const W = 680, H = 285, mL = 62, mR = 24, mT = 26, mB = 54;
    const pw = W - mL - mR, ph = H - mT - mB;
    const isLight = document.documentElement.classList.contains("light");
    const gridCol = isLight ? "#e2e8f0" : "#1e293b";
    const textCol = isLight ? "#334155" : "#cbd5e1";

    let series = [];
    let bins = [];
    let yLabel = "";
    let zeroLine = false;
    let takeaway = "";

    if (UI.terrainMode === "bcr_all") {
      bins = tc.bcr_all.bins;
      series = [{ name: "Global Footprint Coverage (% Change vs Flat)", vals: tc.bcr_all.rel_pct, raw: tc.bcr_all.mean, color: "#ef4444" }];
      yLabel = "% Change vs. Flat Ground (0–2°)";
      zeroLine = true;
      takeaway = "<strong>What the data see (Ch. 5 §5.3):</strong> Across 267 cities and 8,057,383 unique Voronoi hexagons, gravity is universal—footprint coverage collapses by <strong>−94.6%</strong> once slopes exceed 25° (matching the −93.7% measured in the 29-city Chapter 4 pilot).";
    } else if (UI.terrainMode === "height_ns") {
      bins = tc.height_north.bins;
      series = [
        { name: "Global North (GDP ≥ $30k PPP, G=146)", vals: tc.height_north.rel_pct, raw: tc.height_north.mean, color: "#3b82f6" },
        { name: "Global South (GDP < $30k PPP, G=119)", vals: tc.height_south.rel_pct, raw: tc.height_south.mean, color: "#f97316" }
      ];
      yLabel = "Mean Building Height (% vs. Flat 0–2°)";
      zeroLine = true;
      takeaway = "<strong>Wealth changes how cities build on hills (Ch. 5 §5.3):</strong> In built urban neighbourhoods, wealthy Global North cities build significantly taller on steeper terrain (within-city slope elasticity <strong>β = +0.0513**, t = +2.93</strong>), whereas developing Global South cities stay low-rise (<strong>β = +0.0057, t = +0.52</strong>; North–South divergence Welch <strong>p = 0.0291</strong>).";
    } else if (UI.terrainMode === "far_ns") {
      bins = tc.far_north.bins;
      series = [
        { name: "Global North (GDP ≥ $30k PPP, G=146)", vals: tc.far_north.rel_pct, raw: tc.far_north.mean, color: "#3b82f6" },
        { name: "Global South (GDP < $30k PPP, G=119)", vals: tc.far_south.rel_pct, raw: tc.far_south.mean, color: "#f97316" }
      ];
      yLabel = "Built-Area FAR (% vs. Flat 0–2°)";
      zeroLine = true;
      takeaway = "<strong>Floor-Area Ratio divergence on hillsides (Ch. 5 §5.3):</strong> Because wealthy cities substitute height for ground coverage, total floor space stays statistically flat on slopes in the Global North (<strong>β = −0.0148, n.s.</strong>) while falling sharply in the Global South (<strong>β = −0.0529***, t = −6.05</strong>).";
    } else {
      bins = tc.orient_all.bins;
      series = [{ name: "Street Orientation Entropy (% vs Flat)", vals: tc.orient_all.rel_pct, raw: tc.orient_all.mean, color: "#10b981" }];
      yLabel = "Street Grid Disorder (% vs. Flat 0–2°)";
      zeroLine = true;
      takeaway = "<strong>Contour-following streets (Ch. 5 §5.3):</strong> Both rich and developing cities twist identically onto topographic contours on 10–15° hillsides (+29.5% orientation entropy; Global North <strong>β = +0.2156***</strong> vs. Global South <strong>β = +0.2091***</strong>, difference p = 0.85).";
    }

    const allVals = series.flatMap(s => s.vals).filter(v => v != null);
    let minY = Math.min(0, ...allVals);
    let maxY = Math.max(0, ...allVals);
    const pad = Math.max(5, (maxY - minY) * 0.16);
    minY = Math.floor((minY - pad) / 5) * 5;
    maxY = Math.ceil((maxY + pad) / 5) * 5;

    const xOf = (i) => mL + (bins.length === 1 ? pw / 2 : (i / (bins.length - 1)) * pw);
    const yOf = (v) => mT + ph - ((v - minY) / Math.max(1e-6, maxY - minY)) * ph;

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">`;
    // Gridlines
    const ticks = 5;
    for (let i = 0; i <= ticks; i++) {
      const val = minY + (i / ticks) * (maxY - minY);
      const y = yOf(val);
      svg += `<line x1="${mL}" y1="${y}" x2="${W - mR}" y2="${y}" stroke="${gridCol}" stroke-width="1"/>`;
      svg += `<text x="${mL - 8}" y="${y + 4}" text-anchor="end" fill="${textCol}" font-size="10" font-family="monospace">${val > 0 ? "+" : ""}${val.toFixed(0)}%</text>`;
    }
    if (zeroLine) {
      const y0 = yOf(0);
      svg += `<line x1="${mL}" y1="${y0}" x2="${W - mR}" y2="${y0}" stroke="${textCol}" stroke-dasharray="4,3" stroke-opacity="0.55" stroke-width="1.2"/>`;
    }
    // X axis labels
    bins.forEach((b, i) => {
      const x = xOf(i);
      const shortB = b.split(" ")[0];
      const subB = b.includes("(") ? b.slice(b.indexOf("(")) : "";
      svg += `<text x="${x}" y="${H - 28}" text-anchor="middle" fill="${textCol}" font-size="10" font-weight="bold">${esc(shortB)}</text>`;
      svg += `<text x="${x}" y="${H - 14}" text-anchor="middle" fill="${textCol}" opacity="0.7" font-size="9">${esc(subB)}</text>`;
    });
    // Y axis title
    svg += `<text transform="translate(15,${mT + ph / 2}) rotate(-90)" text-anchor="middle" fill="${textCol}" font-size="10" font-weight="bold">${esc(yLabel)}</text>`;

    // Lines & points
    series.forEach((s, si) => {
      const pts = s.vals.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
      svg += `<polyline fill="none" stroke="${s.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/>`;
      s.vals.forEach((v, i) => {
        const cx = xOf(i), cy = yOf(v);
        const labelY = cy + (si === 0 ? -10 : 16);
        svg += `<circle cx="${cx}" cy="${cy}" r="5.5" fill="${s.color}" stroke="#0f172a" stroke-width="1.5" class="cursor-pointer"
          data-tip-title="${esc(s.name)}" data-tip-body="${esc(bins[i])}: <strong>${v > 0 ? "+" : ""}${v.toFixed(1)}%</strong> vs flat (mean: ${fmt(s.raw[i], 3)})"/>`;
        svg += `<text x="${cx}" y="${labelY}" text-anchor="middle" fill="${s.color}" font-size="10" font-weight="bold" font-family="monospace">${v > 0 ? "+" : ""}${v.toFixed(1)}%</text>`;
      });
    });

    // Legend top right
    series.forEach((s, si) => {
      const lx = mL + 10, ly = mT + 10 + si * 16;
      svg += `<rect x="${lx}" y="${ly - 6}" width="12" height="3" fill="${s.color}" rx="1.5"/>`;
      svg += `<text x="${lx + 17}" y="${ly - 1}" fill="${textCol}" font-size="10" font-weight="bold">${esc(s.name)}</text>`;
    });
    svg += `</svg>`;

    slot.innerHTML = svg;
    bindSvgTooltips(slot);
    if (note) note.innerHTML = takeaway;
  }

  // ==========================================================================
  // CHAPTER 5.3: ECONOMETRIC REGRESSION EXPLORER & OUTLYING HEXAGON MAP
  // ==========================================================================
  function starsOf(p) {
    if (p == null) return "";
    if (p < 0.001) return "***";
    if (p < 0.01) return "**";
    if (p < 0.05) return "*";
    if (p < 0.10) return ".";
    return "";
  }
  function fmtP(p) {
    if (p == null) return "—";
    return p < 1e-4 ? Number(p).toExponential(2) : Number(p).toFixed(4);
  }
  function fmtSigned(v, d = 4) {
    if (v == null || Number.isNaN(v)) return "—";
    return (v >= 0 ? "+" : "") + Number(v).toFixed(d);
  }
  function fmtRawNum(v) {
    if (v == null || Number.isNaN(v)) return "—";
    const av = Math.abs(v);
    if (av === 0) return "0.000";
    if (av >= 100) return (v >= 0 ? "+" : "") + Number(v).toFixed(1);
    if (av >= 0.01) return (v >= 0 ? "+" : "") + Number(v).toFixed(4);
    return Number(v).toExponential(2);
  }

  window.setCh5RegTab = function (tab) {
    UI.regTab = tab;
    document.querySelectorAll(".ch5-reg-tab").forEach(b => {
      const act = b.dataset.regtab === tab;
      b.classList.toggle("bg-emerald-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh5RegExplorer();
  };

  window.setCh5RegDomain = function (dom) {
    UI.regDomain = dom;
    renderCh5RegExplorer();
  };

  window.setCh5RegUnit = function (unit) {
    UI.regUnit = unit;
    document.querySelectorAll(".ch5-reg-unit").forEach(b => {
      const act = b.dataset.regunit === unit;
      b.classList.toggle("bg-blue-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh5RegExplorer();
  };

  function renderCh5RegExplorer() {
    const forestSlot = document.getElementById("ch5RegForestSvg");
    const tblSlot = document.getElementById("ch5RegTableSlot");
    const noteEl = document.getElementById("ch5RegNote");
    const unitWrap = document.getElementById("ch5RegUnitWrap");
    const domSel = document.getElementById("ch5RegDomainFilter");
    if (!tblSlot || !ATLAS || !ATLAS.terrain_regressions) return;

    const TR = ATLAS.terrain_regressions;
    const isSampleTab = ["full_transect", "built_all", "built_north", "built_south"].includes(UI.regTab);
    if (unitWrap) unitWrap.classList.toggle("hidden", !isSampleTab);
    if (domSel) domSel.classList.toggle("hidden", UI.regTab === "audit");

    if (forestSlot) {
      if (UI.regTab === "ns_diff") {
        forestSlot.classList.remove("hidden");
        const keyMap = [
          ["bcr", "Ground Coverage (BCR)"],
          ["building_orientation_entropy", "Orientation Entropy"],
          ["edge_linearity_mean", "Street Linearity"],
          ["far", "Floor Area Ratio (FAR)"],
          ["height_mean", "Mean Height (m)"],
          ["street_length_density_km_km2", "Street Length Density"],
          ["intersection_density_km2", "Intersection Density"],
          ["tess_convexity_mean", "Voronoi Plot Convexity"],
        ];
        const byF = {};
        TR.ns_tests.forEach(r => { byF[r.f] = r; });
        const W = 820, H = 265, mL = 175, mR = 26, mT = 28, mB = 34;
        const pw = W - mL - mR, ph = H - mT - mB;
        const isLight = document.documentElement.classList.contains("light");
        const gridCol = isLight ? "#e2e8f0" : "#1e293b";
        const textCol = isLight ? "#334155" : "#cbd5e1";
        const minX = -0.18, maxX = 0.30;
        const xOf = (v) => mL + ((v - minX) / (maxX - minX)) * pw;
        const yOf = (i) => mT + ((i + 0.5) / keyMap.length) * ph;

        let svg = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">`;
        [-0.15, -0.10, -0.05, 0.0, 0.05, 0.10, 0.15, 0.20, 0.25].forEach(xv => {
          const x = xOf(xv);
          svg += `<line x1="${x}" y1="${mT}" x2="${x}" y2="${H - mB}" stroke="${xv === 0 ? textCol : gridCol}" stroke-opacity="${xv === 0 ? 0.55 : 1}" stroke-dasharray="${xv === 0 ? "4,3" : ""}" stroke-width="1"/>`;
          svg += `<text x="${x}" y="${H - 14}" text-anchor="middle" fill="${textCol}" font-size="9.5" font-family="monospace">${xv > 0 ? "+" : ""}${xv.toFixed(2)}</text>`;
        });
        svg += `<text x="${mL + pw / 2}" y="${H - 2}" text-anchor="middle" fill="${textCol}" font-size="10" font-weight="bold">Standardized Within-City Slope Elasticity (β_std ± 95% CR1 CI)</text>`;
        keyMap.forEach(([fk, fl], idx) => {
          const r = byF[fk];
          if (!r) return;
          const yc = yOf(idx);
          const ciN = 1.9765 * r.sen, ciS = 1.9803 * r.ses;
          const divCol = r.p_welch < 0.05 ? "#10b981" : "#64748b";
          svg += `<text x="${mL - 10}" y="${yc + 3}" text-anchor="end" fill="${textCol}" font-size="10.5" font-weight="${r.p_welch < 0.05 ? "bold" : "normal"}">${esc(fl)}</text>`;
          // North bar
          svg += `<line x1="${xOf(r.bn - ciN)}" y1="${yc - 4}" x2="${xOf(r.bn + ciN)}" y2="${yc - 4}" stroke="#3b82f6" stroke-width="2"/>`;
          svg += `<circle cx="${xOf(r.bn)}" cy="${yc - 4}" r="4.2" fill="#3b82f6" stroke="#0f172a" stroke-width="1" class="cursor-pointer"
            data-tip-title="${esc(fl)} — Global North (G=146)" data-tip-body="β = ${fmtSigned(r.bn)}${starsOf(r.pn)} (SE ${r.sen.toFixed(4)})<br>Welch N vs S: Δβ = ${fmtSigned(r.delta)}, p = ${fmtP(r.p_welch)}"/>`;
          // South bar
          svg += `<line x1="${xOf(r.bs - ciS)}" y1="${yc + 4}" x2="${xOf(r.bs + ciS)}" y2="${yc + 4}" stroke="#f97316" stroke-width="2"/>`;
          svg += `<rect x="${xOf(r.bs) - 3.6}" y="${yc + 0.4}" width="7.2" height="7.2" fill="#f97316" stroke="#0f172a" stroke-width="1" class="cursor-pointer"
            data-tip-title="${esc(fl)} — Global South (G=119)" data-tip-body="β = ${fmtSigned(r.bs)}${starsOf(r.ps)} (SE ${r.ses.toFixed(4)})<br>Welch N vs S: Δβ = ${fmtSigned(r.delta)}, p = ${fmtP(r.p_welch)}"/>`;
          svg += `<text x="${W - mR}" y="${yc + 3}" text-anchor="end" fill="${divCol}" font-size="9" font-family="monospace">${r.p_welch < 0.05 ? "p=" + fmtP(r.p_welch) + "*" : "Same"}</text>`;
        });
        svg += `<circle cx="${mL + 8}" cy="13" r="4" fill="#3b82f6"/><text x="${mL + 16}" y="16" fill="${textCol}" font-size="10" font-weight="bold">Global North (GDP ≥ $30k, G=146)</text>`;
        svg += `<rect x="${mL + 235}" y="9" width="7.5" height="7.5" fill="#f97316"/><text x="${mL + 247}" y="16" fill="${textCol}" font-size="10" font-weight="bold">Global South (GDP &lt; $30k, G=119)</text>`;
        svg += `</svg>`;
        forestSlot.innerHTML = svg;
        bindSvgTooltips(forestSlot);
      } else {
        forestSlot.classList.add("hidden");
      }
    }

    if (UI.regTab === "ns_diff") {
      const rows = TR.ns_tests.filter(r => UI.regDomain === "ALL" || r.d === UI.regDomain);
      tblSlot.innerHTML = `<table class="w-full text-left border-collapse">
        <thead class="sticky top-0 bg-[var(--muted-bg)] text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] z-10">
          <tr>
            <th class="p-2.5">Domain</th>
            <th class="p-2.5">Urban Outcome</th>
            <th class="p-2.5 text-right">North β (SE)</th>
            <th class="p-2.5 text-right">South β (SE)</th>
            <th class="p-2.5 text-right">Gap Δβ</th>
            <th class="p-2.5 text-right">z-stat</th>
            <th class="p-2.5 text-right">Welch p</th>
            <th class="p-2.5 text-left">Verdict</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => {
            const vBadge = r.p_welch < 0.05
              ? '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-[10px]">Wealth-Gated</span>'
              : (r.p_welch < 0.10
                ? '<span class="px-1.5 py-0.5 rounded bg-blue-500/15 border border-blue-500/35 text-blue-300 text-[10px]">Borderline</span>'
                : '<span class="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px]">Universal Law</span>');
            return `<tr class="border-t border-[var(--border)] hover:bg-[var(--card-hover)] text-[11px]">
              <td class="p-2 text-[var(--muted-foreground)]">${esc(r.d)}</td>
              <td class="p-2 font-bold text-[var(--foreground)]">${esc(r.l)}</td>
              <td class="p-2 text-right font-mono text-blue-300">${fmtSigned(r.bn)}${starsOf(r.pn)} <span class="text-[10px] text-[var(--muted-foreground)]">(${r.sen.toFixed(4)})</span></td>
              <td class="p-2 text-right font-mono text-amber-300">${fmtSigned(r.bs)}${starsOf(r.ps)} <span class="text-[10px] text-[var(--muted-foreground)]">(${r.ses.toFixed(4)})</span></td>
              <td class="p-2 text-right font-mono font-bold">${fmtSigned(r.delta)}</td>
              <td class="p-2 text-right font-mono">${r.z >= 0 ? "+" : ""}${r.z.toFixed(2)}</td>
              <td class="p-2 text-right font-mono ${r.p_welch < 0.05 ? "text-amber-300 font-bold" : ""}">${fmtP(r.p_welch)}</td>
              <td class="p-2">${vBadge}</td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>`;
      if (noteEl) noteEl.innerHTML = "<strong>Reading guide:</strong> Each row tests whether the within-city effect of steep terrain (<code>slope_median</code>) inside built urban neighbourhoods differs between wealthy Global North cities (GDP ≥ $30k PPP, G = 146, N = 127,993) and developing Global South cities (G = 119, N = 152,915). Footprint shrinkage (BCR) and contour-bending (Orientation Entropy) are statistically identical worldwide (p > 0.80), while vertical compensation (Height p = 0.029, FAR p = 0.050) and dense hillside streets (p = 0.0016) are wealth-gated.";
    } else if (isSampleTab) {
      const samp = TR.samples[UI.regTab];
      const rows = samp.rows.filter(r => UI.regDomain === "ALL" || r.d === UI.regDomain);
      const isRaw = UI.regUnit === "raw";
      const fmtCell = (obj) => isRaw
        ? `<span class="font-mono font-bold">${fmtRawNum(obj.raw)}</span><span class="text-[10px] text-[var(--muted-foreground)]">${starsOf(obj.p)}</span>`
        : `<span class="font-mono font-bold">${fmtSigned(obj.b)}${starsOf(obj.p)}</span><br><span class="text-[10px] text-[var(--muted-foreground)]">(${obj.se.toFixed(4)}, t=${obj.t >= 0 ? "+" : ""}${obj.t.toFixed(2)})</span>`;
      tblSlot.innerHTML = `<table class="w-full text-left border-collapse">
        <thead class="sticky top-0 bg-[var(--muted-bg)] text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] z-10">
          <tr>
            <th class="p-2.5">Outcome (${esc(samp.label)}: G=${samp.n_cities}, N=${samp.n_obs.toLocaleString()})</th>
            <th class="p-2.5 text-right">Within R²</th>
            <th class="p-2.5 text-right">Slope (°)</th>
            <th class="p-2.5 text-right">Landform TPI (m)</th>
            <th class="p-2.5 text-right">Surface Water</th>
            <th class="p-2.5 text-right">Coast (≤5 km)</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `<tr class="border-t border-[var(--border)] hover:bg-[var(--card-hover)] text-[11px]">
            <td class="p-2"><span class="font-bold text-[var(--foreground)]">${esc(r.l)}</span> <span class="text-[10px] text-[var(--muted-foreground)]">• ${esc(r.d)}</span></td>
            <td class="p-2 text-right font-mono">${r.r2.toFixed(2)}%</td>
            <td class="p-2 text-right">${fmtCell(r.slope)}</td>
            <td class="p-2 text-right">${fmtCell(r.tpi)}</td>
            <td class="p-2 text-right">${fmtCell(r.water)}</td>
            <td class="p-2 text-right">${fmtCell(r.coast)}</td>
          </tr>`).join("")}
        </tbody>
      </table>`;
      if (noteEl) noteEl.innerHTML = `<strong>Sample view:</strong> Showing all ${rows.length} morphological outcomes for <strong>${esc(samp.label)}</strong> (G = ${samp.n_cities} city fixed effects absorbed; N = ${samp.n_obs.toLocaleString()} hexagons). Switch between <em>Standardized β</em> (SD change per 1 SD terrain shift) and <em>Physical Units</em> (raw effect per +1° slope / +1 m TPI / full water / shoreline).`;
    } else {
      // Audit view: VIF + GNN Leakage + 335-city Taxonomy
      tblSlot.innerHTML = `<div class="p-3 space-y-4 text-[11px]">
        <div>
          <div class="font-bold text-[var(--foreground)] mb-1.5">1. Multicollinearity Audit Across 8,057,383 Unique Hexagons (VIF)</div>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
            ${TR.vif.summary.map(s => `<div class="p-2.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]">
              <div class="font-mono font-bold text-blue-300">${esc(s.set)} (${s.n_factors} factors)</div>
              <div>Mean VIF: <strong>${s.mean_vif}</strong> • Max VIF: <strong class="${s.max_vif >= 10 ? "text-rose-400" : "text-emerald-400"}">${s.max_vif}</strong></div>
            </div>`).join("")}
          </div>
        </div>
        <div>
          <div class="font-bold text-[var(--foreground)] mb-1.5">2. Global GNN Terrain-Orthogonalisation Audit (108 Rule B Cities)</div>
          <table class="w-full text-left border-collapse border border-[var(--border)]">
            <thead class="bg-[var(--muted-bg)] text-[10px] uppercase"><tr><th class="p-2">Partition</th><th class="p-2 text-right">Cities</th><th class="p-2 text-right">Raw R²(C4→Z)</th><th class="p-2 text-right">FiLM+Ortho R²(C4→Z)</th><th class="p-2 text-right">Leakage Reduction</th></tr></thead>
            <tbody>${TR.gnn_leakage.map(l => `<tr class="border-t border-[var(--border)]"><td class="p-2 font-bold">${esc(l.label)}</td><td class="p-2 text-right font-mono">${l.n}</td><td class="p-2 text-right font-mono">${l.raw_c4}%</td><td class="p-2 text-right font-mono text-emerald-400">${l.ortho_c4}%</td><td class="p-2 text-right font-mono font-bold text-emerald-400">−${l.red_c4_pct}%</td></tr>`).join("")}</tbody>
          </table>
        </div>
        <div>
          <div class="font-bold text-[var(--foreground)] mb-1.5">3. Global 335-City Physical Terrain Taxonomy</div>
          <table class="w-full text-left border-collapse border border-[var(--border)]">
            <thead class="bg-[var(--muted-bg)] text-[10px] uppercase"><tr><th class="p-2">Physical Regime</th><th class="p-2 text-right">All 335</th><th class="p-2 text-right">Rule B (267)</th><th class="p-2 text-right">Mean Slope</th><th class="p-2 text-right">Saiz Unbuildable %</th><th class="p-2 text-right">Coastal ≤5km %</th></tr></thead>
            <tbody>${TR.taxonomy.regimes.map(r => `<tr class="border-t border-[var(--border)]"><td class="p-2 font-bold">${esc(r.regime)}</td><td class="p-2 text-right font-mono">${r.n_all} (${r.pct_all}%)</td><td class="p-2 text-right font-mono">${r.n_rb} (${r.pct_rb}%)</td><td class="p-2 text-right font-mono">${r.mean_slope}°</td><td class="p-2 text-right font-mono">${r.saiz_pct}%</td><td class="p-2 text-right font-mono">${r.coast_pct}%</td></tr>`).join("")}</tbody>
          </table>
        </div>
      </div>`;
      if (noteEl) noteEl.innerHTML = "<strong>Audit summary:</strong> Dropping five collinear slope metrics cuts max VIF from 122.79 to 1.08; FiLM + Orthogonality conditioning eliminates 52.1% of residual bare-earth terrain leakage in the GNN embeddings (48.6% out-of-sample across 61 unseen cities).";
    }
  }

  const OUTLIER_COLORS = {
    "Vertical Hillside Marvel": "#3b82f6",
    "Global South Steep Low-Rise": "#f59e0b",
    "Waterfront & Reclaimed Towers": "#06b6d4",
    "Skyscraper Vertical Surplus": "#ef4444",
    "Extreme Contour-Twisting Grid": "#10b981",
  };

  function getOutlierTileUrls(mode) {
    if (mode === "satellite") {
      return {
        base: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        attr: "Imagery &copy; Esri, Maxar, Earthstar Geographics"
      };
    }
    if (mode === "light") {
      return {
        base: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
        attr: "Tiles &copy; Esri"
      };
    }
    return {
      base: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      attr: "Tiles &copy; Esri"
    };
  }

  function initCh5OutlierMap() {
    const container = document.getElementById("ch5OutlierMap");
    if (!container || typeof L === "undefined") return;
    if (ch5OutlierMap) {
      ch5OutlierMap.invalidateSize();
      renderCh5Outliers();
      return;
    }
    ch5OutlierMap = L.map(container, { center: [20, 8], zoom: 2, minZoom: 1, maxZoom: 18, worldCopyJump: true });
    const cfg = getOutlierTileUrls(UI.outlierBasemap);
    ch5OutlierTileLayer = L.tileLayer(cfg.base, { attribution: cfg.attr, maxNativeZoom: 18, maxZoom: 19 }).addTo(ch5OutlierMap);
    ch5OutlierLabelLayer = L.tileLayer(cfg.labels, { attribution: "", maxNativeZoom: 16, maxZoom: 19, opacity: 0.9 }).addTo(ch5OutlierMap);
    ch5OutlierMarkersLayer = L.layerGroup().addTo(ch5OutlierMap);
    renderCh5Outliers();
  }

  window.setCh5OutlierType = function (arch) {
    UI.outlierType = arch;
    document.querySelectorAll(".ch5-out-type").forEach(b => {
      const act = b.dataset.otype === arch;
      b.classList.toggle("bg-amber-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh5Outliers();
  };

  window.setCh5OutlierBasemap = function (mode) {
    UI.outlierBasemap = mode;
    document.querySelectorAll(".ch5-out-base").forEach(b => {
      const act = b.dataset.obase === mode;
      b.classList.toggle("bg-blue-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    if (ch5OutlierTileLayer) {
      const cfg = getOutlierTileUrls(mode);
      ch5OutlierTileLayer.setUrl(cfg.base);
      if (ch5OutlierLabelLayer) ch5OutlierLabelLayer.setUrl(cfg.labels);
    }
  };

  window.resetCh5OutlierMap = function () {
    UI.selectedOutlierId = null;
    if (ch5OutlierMap) ch5OutlierMap.flyTo([20, 8], 2, { duration: 0.7 });
    renderCh5Outliers();
  };

  window.focusOutlierHex = function (hexId) {
    if (!ATLAS || !ATLAS.outlier_hexagons) return;
    const h = ATLAS.outlier_hexagons.find(x => x.id === hexId);
    if (!h) return;
    UI.selectedOutlierId = hexId;
    renderCh5Outliers();
    if (ch5OutlierMap) ch5OutlierMap.flyTo([h.lat, h.lon], 15, { duration: 0.85 });
  };

  function renderCh5Outliers() {
    const listEl = document.getElementById("ch5OutlierList");
    const dosEl = document.getElementById("ch5OutlierDossier");
    const statEl = document.getElementById("ch5OutlierMapStatus");
    if (!ATLAS || !ATLAS.outlier_hexagons) return;

    const items = ATLAS.outlier_hexagons.filter(h => UI.outlierType === "ALL" || h.arch === UI.outlierType);
    if (!UI.selectedOutlierId || !items.some(x => x.id === UI.selectedOutlierId)) {
      UI.selectedOutlierId = items.length ? items[0].id : null;
    }
    if (statEl) statEl.textContent = `Showing ${items.length} extreme outlying H3 Resolution 8 hexagons (${UI.outlierType === "ALL" ? "all 5 archetypes" : UI.outlierType}).`;

    if (ch5OutlierMarkersLayer) {
      ch5OutlierMarkersLayer.clearLayers();
      items.forEach(h => {
        const col = OUTLIER_COLORS[h.arch] || "#f59e0b";
        const sel = h.id === UI.selectedOutlierId;
        if (h.poly && h.poly.length >= 3) {
          const polyLayer = L.polygon(h.poly, {
            color: sel ? "#ffffff" : col,
            weight: sel ? 3 : 2,
            fillColor: col,
            fillOpacity: sel ? 0.22 : 0.12,
          });
          polyLayer.on("click", () => window.focusOutlierHex(h.id));
          polyLayer.addTo(ch5OutlierMarkersLayer);
        }
        const m = L.circleMarker([h.lat, h.lon], {
          radius: sel ? 8 : 5.5,
          color: sel ? "#ffffff" : "#0f172a",
          weight: sel ? 2 : 1.2,
          fillColor: col,
          fillOpacity: 0.92,
        });
        m.bindTooltip(`<strong>${esc(h.c)}</strong> • ${esc(h.arch)}<br>Slope ${h.sl}° | Height ${h.h}m | FAR ${h.far}`, { sticky: true });
        m.on("click", () => window.focusOutlierHex(h.id));
        m.addTo(ch5OutlierMarkersLayer);
      });
    }

    const active = items.find(x => x.id === UI.selectedOutlierId) || items[0];
    if (dosEl && active) {
      const col = OUTLIER_COLORS[active.arch] || "#f59e0b";
      const gmapsUrl = `https://www.google.com/maps/@${active.lat},${active.lon},16z/data=!3m1!1e3`;
      dosEl.innerHTML = `
        <div class="flex items-start justify-between gap-2 mb-1.5">
          <div>
            <span class="px-1.5 py-0.5 rounded text-[10px] font-bold text-white" style="background:${col}">${esc(active.arch)}</span>
            <h4 class="text-sm font-black text-[var(--foreground)] mt-1">${esc(active.c)}, ${esc(active.ctry)}</h4>
            <div class="font-mono text-[10px] text-[var(--muted-foreground)]">${esc(active.id)} • (${active.lat}, ${active.lon}) • ${active.cbd} km from CBD</div>
          </div>
          <a href="${gmapsUrl}" target="_blank" rel="noopener" class="px-2 py-1 rounded bg-blue-600/20 border border-blue-500/40 text-blue-300 text-[10px] font-bold shrink-0">Satellite ↗</a>
        </div>
        <div class="grid grid-cols-3 gap-1.5 my-2 text-[10px]">
          <div class="p-1.5 rounded bg-[var(--card)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">Slope</div><div class="font-mono font-bold">${active.sl}°</div></div>
          <div class="p-1.5 rounded bg-[var(--card)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">Height (ΔH)</div><div class="font-mono font-bold">${active.h}m (${active.dh >= 0 ? "+" : ""}${active.dh})</div></div>
          <div class="p-1.5 rounded bg-[var(--card)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">FAR (ΔFAR)</div><div class="font-mono font-bold">${active.far} (${active.dfar >= 0 ? "+" : ""}${active.dfar})</div></div>
          <div class="p-1.5 rounded bg-[var(--card)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">BCR / Bldgs</div><div class="font-mono font-bold">${active.bcr}% / ${active.bldgs}</div></div>
          <div class="p-1.5 rounded bg-[var(--card)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">Orient Ent.</div><div class="font-mono font-bold">${active.ent}</div></div>
          <div class="p-1.5 rounded bg-[var(--card)] border border-[var(--border)]"><div class="text-[var(--muted-foreground)]">Water Share</div><div class="font-mono font-bold">${active.w}%</div></div>
        </div>
        <p class="text-[11px] text-[var(--foreground)]/90 leading-snug">${esc(active.why)}</p>`;
    }

    if (listEl) {
      listEl.innerHTML = items.map(h => {
        const col = OUTLIER_COLORS[h.arch] || "#f59e0b";
        const sel = h.id === UI.selectedOutlierId;
        return `<button onclick="window.focusOutlierHex('${esc(h.id)}')" class="w-full text-left p-2 rounded-lg border transition cursor-pointer ${sel ? "bg-amber-500/15 border-amber-400" : "bg-[var(--muted-bg)] border-[var(--border)] hover:bg-[var(--card-hover)]"}">
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <span class="font-bold text-[var(--foreground)]"><span class="inline-block w-2 h-2 rounded-full mr-1.5" style="background:${col}"></span>${esc(h.c)}</span>
            <span class="font-mono text-[10px] text-[var(--muted-foreground)]">Slope ${h.sl}° • H ${h.h}m • FAR ${h.far}</span>
          </div>
          <div class="text-[10px] text-[var(--muted-foreground)] truncate mt-0.5">${esc(h.arch)} • ${esc(h.id)}</div>
        </button>`;
      }).join("");
    }
  }

  window.setM12RegMode = function (mode) {
    UI.m12RegMode = mode;
    document.querySelectorAll(".m12-reg-btn").forEach(b => {
      const act = b.dataset.mode === mode;
      b.classList.toggle("bg-blue-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh5MorphotypeMatrix();
  };

  function renderCh5MorphotypeMatrix() {
    const cardsEl = document.getElementById("ch5M12Cards");
    const barsEl = document.getElementById("ch5RegionalBars");
    if (!ATLAS) return;
    if (cardsEl) {
      cardsEl.innerHTML = ATLAS.morphotypes.map((m, i) => `
        <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)] flex flex-col justify-between gap-1">
          <div class="flex items-center justify-between gap-1">
            <span class="inline-flex items-center gap-1.5 text-[11px] font-black">
              <span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:${M12_COLORS[i]}"></span>${esc(m.id)}
            </span>
            <span class="text-[10px] font-mono font-bold text-[var(--muted-foreground)]">${m.share.toFixed(1)}%</span>
          </div>
          <div class="text-[10px] font-semibold leading-tight text-[var(--foreground)]">${esc(m.label)}</div>
          <div class="text-[9px] font-mono text-[var(--muted-foreground)]">FAR ${fmt(m.far, 2)} • H ${fmt(m.h, 1)}m • BCR ${fmt(m.bcr, 0)}%</div>
        </div>`).join("");
    }
    if (barsEl) {
      const rows = ATLAS.regional_m12[UI.m12RegMode] || [];
      barsEl.innerHTML = rows.map(r => {
        const segs = r.shares.map((pct, i) => {
          const prof = ATLAS.morphotypes[i];
          return pct > 0.3
            ? `<div style="width:${pct}%;background:${M12_COLORS[i]}" class="h-full transition-opacity hover:opacity-80 cursor-pointer"
                data-tip-title="${esc(r.name)} (N=${r.n})"
                data-tip-body="<strong>M${i}: ${esc(prof.label)}</strong><br/>Regional average share: <strong>${pct.toFixed(1)}%</strong> of built neighbourhoods"></div>`
            : "";
        }).join("");
        const vShare = (r.shares[0] + r.shares[1] + r.shares[2]).toFixed(1);
        return `<div class="space-y-1">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-bold text-[var(--foreground)]">${esc(r.name)} <span class="text-[10px] font-normal text-[var(--muted-foreground)]">(N=${r.n})</span></span>
            <span class="font-mono text-[10px] text-rose-400 font-bold">High-Intensity Core M0–M2: ${vShare}%</span>
          </div>
          <div class="w-full h-5 rounded-lg overflow-hidden flex border border-[var(--border)] bg-[var(--muted-bg)]">${segs}</div>
        </div>`;
      }).join("");
      bindSvgTooltips(barsEl);
    }
  }

  // ==========================================================================
  // CHAPTER 6.2–6.3: SHAPLEY VARIANCE DECOMPOSITION & CONVERGENCE DISPERSION
  // ==========================================================================
  window.setShapleyRegSpec = function (spec) {
    UI.shapleyRegSpec = spec;
    document.querySelectorAll(".shap-reg-btn").forEach(b => {
      const act = b.dataset.spec === spec;
      b.classList.toggle("bg-blue-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh6ShapleyExplorer();
  };

  window.selectShapleyOutcome = function (outcome) {
    UI.shapleySelected = outcome;
    renderCh6ShapleyExplorer();
  };

  function renderCh6ShapleyExplorer() {
    const barsEl = document.getElementById("ch6ShapleyBars");
    const detailEl = document.getElementById("ch6ShapleyDetail");
    const permEl = document.getElementById("ch6PermanovaCards");
    if (!ATLAS || !barsEl) return;

    const regField = UI.shapleyRegSpec === "aue" ? "aue_reg" : (UI.shapleyRegSpec === "sdg" ? "sdg_reg" : "reg");
    const r2Field = UI.shapleyRegSpec === "aue" ? "r2_aue" : (UI.shapleyRegSpec === "sdg" ? "r2_sdg" : "r2_un");
    const regName = UI.shapleyRegSpec === "aue" ? "8 AUE World Regions" : (UI.shapleyRegSpec === "sdg" ? "8 GHSL UN SDG Regions" : "10 UN M49 Regions");

    barsEl.innerHTML = ATLAS.shapley_sem.map(row => {
      const regVal = row[regField] ?? row.reg;
      const tot = row.phys + row.scale + row.era + regVal + row.gawc;
      const norm = (v) => (v / Math.max(1, tot)) * 100;
      const isSel = row.outcome === UI.shapleySelected;
      const sigBadge = row.sem_p != null && row.sem_p < 0.05
        ? `<span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono text-[9px] font-bold">GaWC sig. (p=${row.sem_p < 0.001 ? "<0.001" : row.sem_p.toFixed(3)})</span>`
        : `<span class="px-1.5 py-0.5 rounded bg-slate-500/20 text-[var(--muted-foreground)] font-mono text-[9px]">GaWC null (p=${fmt(row.sem_p, 2)})</span>`;

      const segs = [
        ["Physical Terrain", row.phys, SHAPLEY_COLORS.phys],
        ["Scale & Wealth", row.scale, SHAPLEY_COLORS.scale],
        ["Growth Era", row.era, SHAPLEY_COLORS.era],
        [regName, regVal, SHAPLEY_COLORS.reg],
        ["GaWC Rank", row.gawc, SHAPLEY_COLORS.gawc]
      ].map(([nm, pct, col]) =>
        `<div style="width:${norm(pct).toFixed(1)}%;background:${col}" class="h-full flex items-center justify-center text-[9px] font-mono font-bold text-white/95 overflow-hidden"
          data-tip-title="${esc(row.label)}" data-tip-body="${esc(nm)}: <strong>${pct.toFixed(1)}%</strong> of explained variance (Total R² = ${fmt(row[r2Field], 1)}%)">${pct >= 11 ? pct.toFixed(0) + "%" : ""}</div>`
      ).join("");

      return `<div onclick="window.selectShapleyOutcome('${esc(row.outcome)}')" class="p-2.5 rounded-xl border transition cursor-pointer ${isSel ? "border-blue-500 bg-blue-500/10" : "border-[var(--border)] bg-[var(--muted-bg)] hover:border-blue-500/40"}">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <span class="text-xs font-bold text-[var(--foreground)]">${esc(row.label)}</span>
          <div class="flex items-center gap-1.5">
            ${sigBadge}
            <span class="font-mono text-[10px] text-[var(--muted-foreground)]">R²=${fmt(row[r2Field], 1)}%</span>
          </div>
        </div>
        <div class="w-full h-5 rounded-lg overflow-hidden flex bg-slate-900/50">${segs}</div>
      </div>`;
    }).join("");
    bindSvgTooltips(barsEl);

    // Detail readout card
    const sel = ATLAS.shapley_sem.find(x => x.outcome === UI.shapleySelected) || ATLAS.shapley_sem[0];
    if (detailEl && sel) {
      const regVal = sel[regField] ?? sel.reg;
      const isCbd = sel.outcome.includes("core_0_5km");
      detailEl.innerHTML = `
        <div class="space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div class="text-sm font-black text-[var(--foreground)]">${esc(sel.label)}</div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">Total R² = ${fmt(sel[r2Field], 1)}%</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]">
              <div class="text-[10px] text-[var(--muted-foreground)]">Country-Clustered OLS β (GaWC)</div>
              <div class="font-mono font-black text-sm ${sel.ols_p < 0.05 ? "text-rose-400" : "text-[var(--muted-foreground)]"}">${sel.ols_b >= 0 ? "+" : ""}${fmt(sel.ols_b, 3)}</div>
              <div class="text-[10px] font-mono text-[var(--muted-foreground)]">p = ${sel.ols_p < 0.001 ? "<0.001" : fmt(sel.ols_p, 3)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]">
              <div class="text-[10px] text-[var(--muted-foreground)]">Spatial Error Model β (GaWC)</div>
              <div class="font-mono font-black text-sm ${sel.sem_p < 0.05 ? "text-rose-400" : "text-[var(--muted-foreground)]"}">${sel.sem_b >= 0 ? "+" : ""}${fmt(sel.sem_b, 3)}</div>
              <div class="text-[10px] font-mono text-[var(--muted-foreground)]">p = ${sel.sem_p < 0.001 ? "<0.001" : fmt(sel.sem_p, 3)} • λ=${fmt(sel.sem_lam, 2)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]">
              <div class="text-[10px] text-[var(--muted-foreground)]">${esc(regName)} Share</div>
              <div class="font-mono font-black text-sm text-blue-400">${fmt(regVal, 1)}%</div>
              <div class="text-[10px] text-[var(--muted-foreground)]">of explained variance</div>
            </div>
            <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]">
              <div class="text-[10px] text-[var(--muted-foreground)]">GaWC Rank Share</div>
              <div class="font-mono font-black text-sm text-rose-400">${fmt(sel.gawc, 1)}%</div>
              <div class="text-[10px] text-[var(--muted-foreground)]">of explained variance</div>
            </div>
          </div>
          <p class="text-xs text-[var(--muted-foreground)] leading-relaxed">
            ${isCbd
              ? `<strong class="text-rose-400">Downtown convergence switch-on:</strong> Inside the 0–5 km business core, GaWC connectivity exerts a strong, statistically significant effect even after controlling for region, size, wealth, terrain, and spatial autocorrelation (λ=${fmt(sel.sem_lam, 2)}).`
              : `<strong class="text-blue-400">Citywide regional divergence:</strong> Across the full city-region, regional planning history, physical terrain, and metropolitan size dominate—GaWC world-city rank shrinks to near zero once controls are held constant.`}
          </p>
        </div>`;
    }

    // Whole-city PERMANOVA summary cards
    if (permEl) {
      permEl.innerHTML = ATLAS.permanova.map(p => {
        const highlight = p.matrix.includes("AUE") || p.matrix.includes("CBD Core");
        return `<div class="p-2.5 rounded-xl border ${highlight ? "border-blue-500/40 bg-blue-500/10" : "border-[var(--border)] bg-[var(--muted-bg)]"} space-y-1">
          <div class="text-[11px] font-bold text-[var(--foreground)] leading-tight">${esc(p.matrix)}</div>
          <div class="flex items-center justify-between text-[10px] font-mono">
            <span class="text-blue-400 font-bold">Region unique: ${fmt(p.reg_uniq, 1)}%</span>
            <span class="text-rose-400 font-bold">GaWC unique: ${fmt(p.gawc_uniq, 2)}%</span>
          </div>
          <div class="text-[10px] text-[var(--muted-foreground)]">Full model R² = ${fmt(p.full_r2, 1)}% • Physical unique = ${fmt(p.phys_uniq, 1)}%</div>
        </div>`;
      }).join("");
    }
  }

  window.setDispMetric = function (m) {
    UI.dispMetric = m;
    document.querySelectorAll(".disp-metric-btn").forEach(b => {
      const act = b.dataset.metric === m;
      b.classList.toggle("bg-rose-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh6DispersionChart();
  };

  function renderCh6DispersionChart() {
    const slot = document.getElementById("ch6DispSvgSlot");
    const note = document.getElementById("ch6DispTakeaway");
    if (!slot || !ATLAS) return;
    const d = ATLAS.dispersion[UI.dispMetric];
    if (!d) return;

    const W = 680, H = 295, mL = 64, mR = 26, mT = 28, mB = 52;
    const pw = W - mL - mR, ph = H - mT - mB;
    const isLight = document.documentElement.classList.contains("light");
    const gridCol = isLight ? "#e2e8f0" : "#1e293b";
    const textCol = isLight ? "#334155" : "#cbd5e1";

    const vals = [...d.tiers.map(t => t.lo), ...d.tiers.map(t => t.hi), d.same_reg, d.same_tier].filter(v => v != null);
    const minY = Math.max(0, Math.min(...vals) * 0.85);
    const maxY = Math.max(...vals) * 1.12;
    const xOf = (i) => mL + (i / (d.tiers.length - 1)) * pw;
    const yOf = (v) => mT + ph - ((v - minY) / Math.max(1e-6, maxY - minY)) * ph;

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">`;
    for (let i = 0; i <= 4; i++) {
      const v = minY + (i / 4) * (maxY - minY);
      const y = yOf(v);
      svg += `<line x1="${mL}" y1="${y}" x2="${W - mR}" y2="${y}" stroke="${gridCol}" stroke-width="1"/>`;
      svg += `<text x="${mL - 8}" y="${y + 4}" text-anchor="end" fill="${textCol}" font-size="10" font-family="monospace">${v.toFixed(2)}</text>`;
    }

    // Reference horizontal baselines: Same-Region (blue) & Same-Tier Cross-Region (amber)
    const ySR = yOf(d.same_reg);
    svg += `<line x1="${mL}" y1="${ySR}" x2="${W - mR}" y2="${ySR}" stroke="#3b82f6" stroke-dasharray="5,4" stroke-width="1.6"/>`;
    svg += `<text x="${W - mR - 4}" y="${ySR - 5}" text-anchor="end" fill="#60a5fa" font-size="9.5" font-weight="bold">Same Region / Diff Tier (${d.same_reg.toFixed(3)})</text>`;

    // Confidence band polygon
    const upperPts = d.tiers.map((t, i) => `${xOf(i).toFixed(1)},${yOf(t.hi).toFixed(1)}`);
    const lowerPts = d.tiers.map((t, i) => `${xOf(i).toFixed(1)},${yOf(t.lo).toFixed(1)}`).reverse();
    svg += `<polygon points="${upperPts.concat(lowerPts).join(" ")}" fill="#ef4444" fill-opacity="0.16"/>`;

    // Main cross-continental dispersion curve
    const linePts = d.tiers.map((t, i) => `${xOf(i).toFixed(1)},${yOf(t.mean).toFixed(1)}`).join(" ");
    svg += `<polyline fill="none" stroke="#ef4444" stroke-width="3" stroke-linecap="round" points="${linePts}"/>`;

    d.tiers.forEach((t, i) => {
      const cx = xOf(i), cy = yOf(t.mean);
      svg += `<line x1="${cx}" y1="${yOf(t.lo)}" x2="${cx}" y2="${yOf(t.hi)}" stroke="#ef4444" stroke-width="1.6" stroke-opacity="0.7"/>`;
      svg += `<circle cx="${cx}" cy="${cy}" r="6" fill="#ef4444" stroke="#0f172a" stroke-width="1.5" class="cursor-pointer"
        data-tip-title="${esc(t.tier)} (Cross-Continental Pairs)"
        data-tip-body="Mean distance: <strong>${t.mean.toFixed(3)}</strong><br/>95% CI: [${t.lo.toFixed(3)}, ${t.hi.toFixed(3)}]<br/>Lower = more physically alike across continents."/>`;
      svg += `<text x="${cx}" y="${cy - 11}" text-anchor="middle" fill="#f87171" font-size="10" font-weight="bold" font-family="monospace">${t.mean.toFixed(3)}</text>`;
      svg += `<text x="${cx}" y="${H - 22}" text-anchor="middle" fill="${textCol}" font-size="10" font-weight="bold">${esc(t.tier)}</text>`;
    });

    svg += `<text transform="translate(15,${mT + ph / 2}) rotate(-90)" text-anchor="middle" fill="${textCol}" font-size="10" font-weight="bold">Cross-Continental Distance (Lower = More Alike)</text>`;
    svg += `</svg>`;
    slot.innerHTML = svg;
    bindSvgTooltips(slot);

    const pctDiff = ((d.tiers[0].mean - d.tiers[4].mean) / Math.max(1e-6, d.tiers[4].mean) * 100);
    const messages = {
      cbd: `<strong>Downtown 0–5 km Core (−55% convergence!):</strong> Alpha++/Alpha+ central business districts on different continents have a mean distance of <strong>${d.tiers[0].mean.toFixed(3)}</strong> vs. <strong>${d.tiers[4].mean.toFixed(3)}</strong> for Sufficiency cities—and they are even <em>more alike</em> than two cities in the same region (${d.same_reg.toFixed(3)})!`,
      whole: `<strong>Whole City-Region (No convergence):</strong> Across the full 150 × 150 km footprint, cross-continental Alpha++/Alpha+ pairs (${d.tiers[0].mean.toFixed(3)}) are <strong>not</strong> closer than Sufficiency pairs (${d.tiers[4].mean.toFixed(3)}) and remain far more distant than same-region neighbours (${d.same_reg.toFixed(3)}).`,
      outer: `<strong>Outer Suburban Ring 15–50 km (Strong regional divergence):</strong> Outside the core, elite world cities do <em>not</em> converge (${d.tiers[0].mean.toFixed(3)} vs. same-region ${d.same_reg.toFixed(3)}). Suburbs stay fiercely regional.`,
      pre75: `<strong>Historic Pre-1975 Fabric:</strong> Older neighbourhoods preserve regional urban morphology across all GaWC tiers; same-region pairs (${d.same_reg.toFixed(3)}) remain much closer than cross-continental peers.`,
      post95: `<strong>Contemporary Post-1995 Fabric:</strong> Even newly built post-1995 districts diverge regionally rather than converging into a single global suburb (Alpha++/Alpha+ ${d.tiers[0].mean.toFixed(3)} vs. same-region ${d.same_reg.toFixed(3)}).`
    };
    if (note) note.innerHTML = messages[UI.dispMetric] + ` <span class="font-mono text-[10px] opacity-80">(Alpha++ vs Sufficiency: ${pctDiff > 0 ? "+" : ""}${pctDiff.toFixed(1)}%)</span>`;
  }

  // ==========================================================================
  // CHAPTER 6.4: 267-CITY MORPHOSPACE (PC1 x PC2) + AUE VALIDATION + TWINS
  // ==========================================================================
  window.setPcaColorBy = function (mode) {
    UI.pcaColorBy = mode;
    document.querySelectorAll(".pca-color-btn").forEach(b => {
      const act = b.dataset.mode === mode;
      b.classList.toggle("bg-blue-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh6PcaScatter();
  };

  function renderCh6PcaScatter() {
    const slot = document.getElementById("ch6PcaSvgSlot");
    const legEl = document.getElementById("ch6PcaLegend");
    const alignEl = document.getElementById("ch6AlignBars");
    if (!slot || !ATLAS) return;

    const pts = ATLAS.cities.filter(c => c.kept && c.pc1 != null && c.pc2 != null);
    const W = 700, H = 370, mL = 56, mR = 24, mT = 22, mB = 46;
    const pw = W - mL - mR, ph = H - mT - mB;
    const isLight = document.documentElement.classList.contains("light");
    const gridCol = isLight ? "#e2e8f0" : "#1e293b";
    const textCol = isLight ? "#334155" : "#cbd5e1";

    const xs = pts.map(p => p.pc1), ys = pts.map(p => p.pc2);
    const minX = Math.min(...xs) - 0.08, maxX = Math.max(...xs) + 0.08;
    const minY = Math.min(...ys) - 0.08, maxY = Math.max(...ys) + 0.08;
    const xOf = (x) => mL + ((x - minX) / (maxX - minX)) * pw;
    const yOf = (y) => mT + ph - ((y - minY) / (maxY - minY)) * ph;

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">`;
    // Axes through 0
    if (minX < 0 && maxX > 0) svg += `<line x1="${xOf(0)}" y1="${mT}" x2="${xOf(0)}" y2="${H - mB}" stroke="${gridCol}" stroke-dasharray="4,3"/>`;
    if (minY < 0 && maxY > 0) svg += `<line x1="${mL}" y1="${yOf(0)}" x2="${W - mR}" y2="${yOf(0)}" stroke="${gridCol}" stroke-dasharray="4,3"/>`;
    svg += `<rect x="${mL}" y="${mT}" width="${pw}" height="${ph}" fill="none" stroke="${gridCol}" stroke-width="1"/>`;

    const calloutCities = new Set(["London", "Tokyo", "New York", "Shanghai", "Hong Kong", "Paris", "Toronto", "Melbourne", "Mumbai", "Lagos", "Vienna", "Sao Paulo", "Houston", "Singapore"]);

    pts.forEach(c => {
      const cx = xOf(c.pc1), cy = yOf(c.pc2);
      const col = getCityColor(c, UI.pcaColorBy);
      const isSel = c.raw === selectedCityRaw;
      const r = isSel ? 8.5 : (c.gawc >= 10 ? 6 : 4.5);
      svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${col}" fill-opacity="${isSel ? 1 : 0.84}"
        stroke="${isSel ? "#ffffff" : "#0f172a"}" stroke-width="${isSel ? 2.6 : 0.9}" class="cursor-pointer"
        onclick="window.selectPcaCity('${esc(c.raw)}')"
        data-tip-title="${esc(c.c)} (${esc(c.iso)}) • ${esc(c.tier)}"
        data-tip-body="<strong>${esc(c.clade_name)}</strong><br/>UN Region: ${esc(c.reg)}<br/>AUE Region: ${esc(c.aue_reg)}<br/>0–5 km CBD FAR: ${fmt(c.cbd_far, 2)} • Post-1980: ${fmt(c.p80, 0)}%<br/><em>Click dot to open dossier</em>"/>`;
      if (calloutCities.has(c.c) || isSel) {
        svg += `<text x="${(cx + 7).toFixed(1)}" y="${(cy + 3).toFixed(1)}" fill="${isSel ? "#facc15" : textCol}" font-size="${isSel ? 10.5 : 9}" font-weight="${isSel ? "900" : "600"}">${esc(c.c)}</text>`;
      }
    });

    svg += `<text x="${mL + pw / 2}" y="${H - 12}" text-anchor="middle" fill="${textCol}" font-size="10.5" font-weight="bold">Morphospace Axis 1 (PC1: ${ATLAS.pca_var[0]}% variance — Compact Fine-Grain vs. Modern Superblock / Verticality)</text>`;
    svg += `<text transform="translate(16,${mT + ph / 2}) rotate(-90)" text-anchor="middle" fill="${textCol}" font-size="10.5" font-weight="bold">Morphospace Axis 2 (PC2: ${ATLAS.pca_var[1]}%)</text>`;
    svg += `</svg>`;
    slot.innerHTML = svg;
    bindSvgTooltips(slot);

    if (legEl) {
      if (UI.pcaColorBy === "clade") {
        legEl.innerHTML = ATLAS.clades.map(cl =>
          `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--muted-bg)] border border-[var(--border)] text-[10px]">` +
          `<span class="w-2.5 h-2.5 rounded-full" style="background:${CLADE_COLORS[cl.id]}"></span>C${cl.id} (${cl.n})</span>`
        ).join("");
      } else if (UI.pcaColorBy === "aue_reg") {
        legEl.innerHTML = Object.entries(AUE_REG_COLORS).map(([k, col]) =>
          `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--muted-bg)] border border-[var(--border)] text-[10px]">` +
          `<span class="w-2.5 h-2.5 rounded-full" style="background:${col}"></span>${esc(k)}</span>`
        ).join("");
      } else if (UI.pcaColorBy === "reg") {
        legEl.innerHTML = Object.entries(UN_REG_COLORS).map(([k, col]) =>
          `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--muted-bg)] border border-[var(--border)] text-[10px]">` +
          `<span class="w-2.5 h-2.5 rounded-full" style="background:${col}"></span>${esc(k)}</span>`
        ).join("");
      } else {
        legEl.innerHTML = `<span class="text-[11px] text-rose-400 font-semibold">Notice how GaWC Tiers scatter randomly like confetti across the morphospace (NMI = 0.044–0.052) — whereas AUE &amp; UN Regions form coherent territories (NMI = 0.565–0.601, ~12× stronger)!</span>`;
      }
    }

    if (alignEl) {
      alignEl.innerHTML = ATLAS.alignment.map(a => {
        const isGawc = a.partition.includes("GaWC");
        const isTop = a.ward_nmi >= 0.50;
        const barCol = isGawc ? "#ef4444" : (isTop ? "#3b82f6" : "#64748b");
        return `<div class="space-y-0.5">
          <div class="flex justify-between text-[11px]">
            <span class="${isTop || isGawc ? "font-bold text-[var(--foreground)]" : "text-[var(--muted-foreground)]"}">${esc(a.partition)}</span>
            <span class="font-mono text-[10px] font-bold" style="color:${barCol}">Ward NMI ${a.ward_nmi.toFixed(3)} • Louvain ${a.louv_nmi.toFixed(3)}</span>
          </div>
          <div class="w-full h-2 rounded-full bg-[var(--muted-bg)] overflow-hidden">
            <div class="h-full rounded-full" style="width:${Math.min(100, (a.louv_nmi / 0.65) * 100)}%;background:${barCol}"></div>
          </div>
        </div>`;
      }).join("");
    }
  }

  window.selectPcaCity = function (cityRaw) {
    selectedCityRaw = cityRaw;
    renderCh6PcaScatter();
    renderCityDossier(cityRaw);
    const c = ATLAS.cities.find(x => x.raw === cityRaw);
    const banner = document.getElementById("ch6SelectedCityPill");
    if (banner && c) {
      banner.innerHTML = `Selected: <strong>${esc(c.c)}</strong> (${esc(c.tier)}, ${esc(c.reg)}) — ${esc(c.clade_name)} • <button onclick="window.inspectCityInTab('${esc(c.raw)}','ch5-sample')" class="underline text-blue-400 cursor-pointer">Open on World Map →</button>`;
    }
  };

  window.setAueBarMetric = function (m) {
    UI.aueBarMetric = m;
    document.querySelectorAll(".aue-bar-btn").forEach(b => {
      const act = b.dataset.metric === m;
      b.classList.toggle("bg-emerald-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh6AueValidation();
  };

  function renderCh6AueValidation() {
    const endEl = document.getElementById("ch6EndogenousCards");
    if (endEl && ATLAS) {
      endEl.innerHTML = ATLAS.clades.map(cl => `
        <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)] space-y-1">
          <div class="flex items-center justify-between gap-1 text-[11px]">
            <span class="font-bold text-[var(--foreground)] truncate">
              <span class="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle" style="background:${CLADE_COLORS[cl.id]}"></span>${esc(cl.name)}
            </span>
            <span class="font-mono text-[10px] text-[var(--muted-foreground)] shrink-0">N=${cl.n}</span>
          </div>
          <div class="text-[10px] font-mono text-[var(--foreground)]/90">
            FAR ${fmt(cl.far, 3)} (${cl.dfar >= 0 ? "+" : ""}${fmt(cl.dfar, 3)}) • H ${fmt(cl.h, 1)}m • BCR ${fmt(cl.bcr, 1)}% • St ${fmt(cl.street_len, 2)} km/km²
          </div>
          <div class="text-[10px] text-[var(--muted-foreground)] truncate">Top Fabrics (M0–M11): ${esc(cl.top_fabrics || "—")}</div>
        </div>`).join("");
    }
    const el = document.getElementById("ch6AueBars");
    if (!el || !ATLAS) return;
    const meta = {
      laid_out: { label: "Laid Out Before Development (%)", max: 100, unit: "%", desc: "Ex post coincidence: share of post-1990 expansion with streets planned prior to construction across held-out AUE (2016) cities." },
      informal: { label: "Informal Land Subdivisions (%)", max: 60, unit: "%", desc: "Ex post coincidence: share of post-1990 residential expansion built through unserviced informal subdivision (held-out AUE 2016)." },
      housing_proj: { label: "Large Planned Housing Projects (%)", max: 45, unit: "%", desc: "Ex post coincidence: held-out AUE housing-project share peaks in C3 Mainland China (35.2%) & C1 E. Asia/Gulf (26.0%)." },
      infill: { label: "Infill vs. Outward Expansion (%)", max: 60, unit: "%", desc: "Ex post coincidence: held-out AUE share of 2000–2014 urban growth occurring inside existing footprints vs. outward sprawl." },
      ucdb_vol: { label: "GHSL Built Volume per Capita (m³/person)", max: 1100, unit: " m³", desc: "Ex post coincidence: held-out European JRC GHS-UCDB R2024A building volume per resident (N=263, zero role in family discovery)." }
    }[UI.aueBarMetric];

    el.innerHTML = `<div class="text-[11px] text-[var(--muted-foreground)] mb-2">${esc(meta.desc)}</div>` +
      ATLAS.clades.map(cl => {
        const val = cl[UI.aueBarMetric];
        const w = val == null ? 0 : Math.min(100, (val / meta.max) * 100);
        return `<div class="space-y-1">
          <div class="flex items-center justify-between text-[11px] gap-2">
            <span class="font-semibold text-[var(--foreground)] truncate">
              <span class="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle" style="background:${CLADE_COLORS[cl.id]}"></span>${esc(cl.name)}
              <span class="text-[10px] text-[var(--muted-foreground)] font-normal">(N=${cl.n}, AUE=${cl.n_aue})</span>
            </span>
            <span class="font-mono font-bold shrink-0" style="color:${CLADE_COLORS[cl.id]}">${val == null ? "—" : val.toFixed(UI.aueBarMetric === "ucdb_vol" ? 0 : 1) + meta.unit}</span>
          </div>
          <div class="w-full h-3.5 rounded-md bg-[var(--muted-bg)] border border-[var(--border)] overflow-hidden">
            <div class="h-full rounded-md transition-all duration-300" style="width:${w.toFixed(1)}%;background:${CLADE_COLORS[cl.id]}"></div>
          </div>
        </div>`;
      }).join("");
  }

  function renderCh6Twins() {
    const el = document.getElementById("ch6TwinsGrid");
    if (!el || !ATLAS) return;
    el.innerHTML = ATLAS.twins.slice(0, 10).map((t, i) => `
      <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)] flex items-center justify-between gap-2 text-xs">
        <div class="min-w-0">
          <div class="font-bold text-[var(--foreground)] truncate">#${i + 1} ${esc(t.a)} ↔ ${esc(t.b)}</div>
          <div class="text-[10px] text-[var(--muted-foreground)] truncate">${esc(t.ra)} ↔ ${esc(t.rb)}</div>
        </div>
        <div class="text-right shrink-0 font-mono text-[10px]">
          <div class="font-bold text-emerald-400">Dist ${t.comb.toFixed(3)}</div>
          <div class="text-[var(--muted-foreground)]">Cos ${t.cos.toFixed(3)}</div>
        </div>
      </div>`).join("");
  }

  // ==========================================================================
  // CHAPTER 7.2: HISTORICAL TIMING SCATTER & NON-LINEAR ALPHA JUMP PDP
  // ==========================================================================
  window.updateCh7EraFilter = function () {
    const sel = document.getElementById("ch7EraFilterReg");
    UI.eraFilterReg = sel ? sel.value : "ALL";
    renderCh7EraScatter();
  };

  function renderCh7EraScatter() {
    const slot = document.getElementById("ch7EraSvgSlot");
    if (!slot || !ATLAS) return;

    const pts = ATLAS.cities.filter(c => c.kept && c.p80 != null && c.redev != null &&
      (UI.eraFilterReg === "ALL" || c.reg === UI.eraFilterReg));

    const W = 680, H = 335, mL = 58, mR = 24, mT = 24, mB = 48;
    const pw = W - mL - mR, ph = H - mT - mB;
    const isLight = document.documentElement.classList.contains("light");
    const gridCol = isLight ? "#e2e8f0" : "#1e293b";
    const textCol = isLight ? "#334155" : "#cbd5e1";

    const minX = 0, maxX = 100, minY = 2, maxY = 44;
    const xOf = (x) => mL + ((x - minX) / (maxX - minX)) * pw;
    const yOf = (y) => mT + ph - ((Math.min(maxY, y) - minY) / (maxY - minY)) * ph;

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">`;
    // Quadrant shading annotations
    svg += `<rect x="${mL}" y="${yOf(16)}" width="${xOf(45) - mL}" height="${yOf(2) - yOf(16)}" fill="#3b82f6" fill-opacity="0.06"/>`;
    svg += `<text x="${mL + 8}" y="${yOf(14.5)}" fill="#60a5fa" font-size="9.5" font-weight="bold">Preserved Mature Historic Cores (Europe)</text>`;
    svg += `<rect x="${xOf(45)}" y="${mT}" width="${W - mR - xOf(45)}" height="${yOf(16) - mT}" fill="#ef4444" fill-opacity="0.06"/>`;
    svg += `<text x="${xOf(47)}" y="${mT + 14}" fill="#f87171" font-size="9.5" font-weight="bold">Vertically Rebuilt Rapid-Growth Cores (East Asia / Gulf)</text>`;

    [10, 20, 30, 40].forEach(yv => {
      const y = yOf(yv);
      svg += `<line x1="${mL}" y1="${y}" x2="${W - mR}" y2="${y}" stroke="${gridCol}"/>`;
      svg += `<text x="${mL - 8}" y="${y + 4}" text-anchor="end" fill="${textCol}" font-size="10" font-family="monospace">${yv}m</text>`;
    });
    [0, 25, 50, 75, 100].forEach(xv => {
      const x = xOf(xv);
      svg += `<line x1="${x}" y1="${mT}" x2="${x}" y2="${H - mB}" stroke="${gridCol}"/>`;
      svg += `<text x="${x}" y="${H - 30}" text-anchor="middle" fill="${textCol}" font-size="10" font-family="monospace">${xv}%</text>`;
    });

    const labels = new Set(["London", "Paris", "Rome", "Vienna", "Hong Kong", "Singapore", "Shanghai", "Seoul", "Tokyo", "Dubai", "New York", "Toronto", "Mumbai", "Lagos", "Shenzhen"]);
    pts.forEach(c => {
      const cx = xOf(c.p80), cy = yOf(c.redev);
      const col = UN_REG_COLORS[c.reg] || "#64748b";
      const isSel = c.raw === selectedCityRaw;
      const r = isSel ? 8.5 : (c.gawc >= 10 ? 6 : 4.2);
      svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${col}" fill-opacity="0.86"
        stroke="${isSel ? "#ffffff" : "#0f172a"}" stroke-width="${isSel ? 2.5 : 0.9}" class="cursor-pointer"
        onclick="window.inspectCityInTab('${esc(c.raw)}','ch5-sample')"
        data-tip-title="${esc(c.c)} (${esc(c.tier)}) — ${esc(c.reg)}"
        data-tip-body="Post-1980 Built Share: <strong>${fmt(c.p80, 1)}%</strong><br/>Pre-1975 Core P90 Height: <strong>${fmt(c.redev, 1)} m</strong><br/>0–5 km CBD FAR: ${fmt(c.cbd_far, 2)} • <em>Click to inspect on map</em>"/>`;
      if (labels.has(c.c) || isSel) {
        svg += `<text x="${(cx + 6).toFixed(1)}" y="${(cy + 3).toFixed(1)}" fill="${isSel ? "#facc15" : textCol}" font-size="9" font-weight="700">${esc(c.c)}</text>`;
      }
    });

    svg += `<text x="${mL + pw / 2}" y="${H - 10}" text-anchor="middle" fill="${textCol}" font-size="10.5" font-weight="bold">Share of Built Footprint Constructed Post-1980 (GHSL, %)</text>`;
    svg += `<text transform="translate(16,${mT + ph / 2}) rotate(-90)" text-anchor="middle" fill="${textCol}" font-size="10.5" font-weight="bold">Pre-1975 Historic Core Height (90th Pct, m)</text>`;
    svg += `</svg>`;
    slot.innerHTML = svg;
    bindSvgTooltips(slot);
  }

  window.setPdpMetric = function (m) {
    UI.pdpMetric = m;
    document.querySelectorAll(".pdp-metric-btn").forEach(b => {
      const act = b.dataset.metric === m;
      b.classList.toggle("bg-rose-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh7PdpCurve();
  };

  function renderCh7PdpCurve() {
    const slot = document.getElementById("ch7PdpSvgSlot");
    const note = document.getElementById("ch7PdpTakeaway");
    if (!slot || !ATLAS) return;

    const ys = ATLAS.pdp[UI.pdpMetric] || [];
    const tierShort = ["Suff", "HSuff", "G-", "G", "G+", "B-", "B", "B+", "A-", "A", "A+", "A++"];
    const W = 680, H = 265, mL = 62, mR = 24, mT = 26, mB = 48;
    const pw = W - mL - mR, ph = H - mT - mB;
    const isLight = document.documentElement.classList.contains("light");
    const gridCol = isLight ? "#e2e8f0" : "#1e293b";
    const textCol = isLight ? "#334155" : "#cbd5e1";

    const minY = Math.min(-0.02, ...ys) * 1.15;
    const maxY = Math.max(0.05, ...ys) * 1.18;
    const xOf = (i) => mL + (i / (ys.length - 1)) * pw;
    const yOf = (v) => mT + ph - ((v - minY) / Math.max(1e-6, maxY - minY)) * ph;

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">`;
    // Shade Alpha+ / Alpha++ jump zone
    svg += `<rect x="${xOf(9.5)}" y="${mT}" width="${W - mR - xOf(9.5)}" height="${ph}" fill="#ef4444" fill-opacity="0.10"/>`;
    svg += `<text x="${(xOf(9.5) + W - mR) / 2}" y="${mT + 14}" text-anchor="middle" fill="#f87171" font-size="9.5" font-weight="bold">Alpha Threshold Jump</text>`;

    for (let i = 0; i <= 4; i++) {
      const v = minY + (i / 4) * (maxY - minY);
      const y = yOf(v);
      svg += `<line x1="${mL}" y1="${y}" x2="${W - mR}" y2="${y}" stroke="${gridCol}"/>`;
      svg += `<text x="${mL - 8}" y="${y + 4}" text-anchor="end" fill="${textCol}" font-size="10" font-family="monospace">${v >= 0 ? "+" : ""}${v.toFixed(2)}</text>`;
    }
    const y0 = yOf(0);
    svg += `<line x1="${mL}" y1="${y0}" x2="${W - mR}" y2="${y0}" stroke="${textCol}" stroke-dasharray="4,3" stroke-opacity="0.5"/>`;

    const col = UI.pdpMetric === "delta_far_built_mean" ? "#3b82f6" : "#ef4444";
    const pts = ys.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
    svg += `<polyline fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" points="${pts}"/>`;

    ys.forEach((v, i) => {
      const cx = xOf(i), cy = yOf(v);
      svg += `<circle cx="${cx}" cy="${cy}" r="5" fill="${col}" stroke="#0f172a" stroke-width="1.4" class="cursor-pointer"
        data-tip-title="GaWC Rank ${i + 1}: ${tierShort[i]}"
        data-tip-body="Partial Dependence effect (holding Region, Size, Wealth, Era &amp; Terrain fixed): <strong>${v >= 0 ? "+" : ""}${v.toFixed(3)}</strong>"/>`;
      svg += `<text x="${cx}" y="${H - 22}" text-anchor="middle" fill="${i >= 9 ? "#f87171" : textCol}" font-size="9.5" font-weight="${i >= 9 ? "900" : "600"}">${tierShort[i]}</text>`;
    });

    svg += `<text transform="translate(16,${mT + ph / 2}) rotate(-90)" text-anchor="middle" fill="${textCol}" font-size="10" font-weight="bold">Isolated GaWC Effect vs. Sufficiency</text>`;
    svg += `</svg>`;
    slot.innerHTML = svg;
    bindSvgTooltips(slot);

    const msgs = {
      far_core_0_5km: `<strong>Downtown 0–5 km FAR:</strong> Almost completely flat from Sufficiency (Rank 1) through Beta+ (Rank 8), then jumps sharply by <strong>+${ys[11]?.toFixed(2)} FAR</strong> strictly at the Alpha / Alpha+ / Alpha++ summit (Ch. 7 §7.2).`,
      height_core_0_5km: `<strong>Downtown 0–5 km Height:</strong> Flat across minor and regional cities before stepping up by <strong>+${ys[11]?.toFixed(2)} m</strong> exclusively at the top global command tiers.`,
      delta_far_built_mean: `<strong>Citywide Terrain-Adjusted ΔFAR (Flat Null!):</strong> Across the entire metropolitan footprint, the 5-fold OOF Random Forest curve rises only modestly (+${ys[11]?.toFixed(2)} SD at the apex vs. Sufficiency) while staying near flat through Beta+.`
    };
    if (note) note.innerHTML = msgs[UI.pdpMetric];
  }

  // ==========================================================================
  // CHAPTER 7.3: 5.25M NEIGHBOURHOODS MULTILEVEL & CHICAGO vs LA SCHOOL
  // ==========================================================================
  window.setMlGroup = function (grp) {
    UI.mlGroup = grp;
    document.querySelectorAll(".ml-grp-btn").forEach(b => {
      const act = b.dataset.grp === grp;
      b.classList.toggle("bg-indigo-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh7MultilevelChart();
  };

  function renderCh7MultilevelChart() {
    const el = document.getElementById("ch7MultilevelBars");
    if (!el || !ATLAS) return;

    const filterFn = {
      rings: (r) => r.subset.startsWith("Ring") || r.subset === "All Built Hexagons",
      epochs: (r) => r.subset.startsWith("Epoch"),
      smod: (r) => r.subset.startsWith("GHSL SMOD"),
      all: () => true
    }[UI.mlGroup] || (() => true);

    const rows = ATLAS.multilevel.filter(filterFn);
    el.innerHTML = rows.map(r => {
      const isSig = r.p != null && r.p < 0.05;
      return `<div class="p-3 rounded-xl bg-[var(--muted-bg)] border ${isSig ? "border-rose-500/40" : "border-[var(--border)]"} space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="text-xs font-black text-[var(--foreground)]">${esc(r.subset)}</span>
            <span class="ml-2 text-[10px] font-mono text-[var(--muted-foreground)]">${(r.n_hex / 1e6).toFixed(2)}M hexes • N=${r.n_cities}</span>
          </div>
          <div class="flex items-center gap-2 text-[10px] font-mono">
            <span class="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 font-bold">Region ${fmt(r.reg, 1)}%</span>
            <span class="px-2 py-0.5 rounded ${isSig ? "bg-rose-500/20 text-rose-300" : "bg-slate-600/20 text-[var(--muted-foreground)]"} font-bold">
              GaWC ${fmt(r.gawc, 1)}% (β=${r.beta >= 0 ? "+" : ""}${fmt(r.beta, 2)}, p=${r.p < 0.001 ? "<0.001" : fmt(r.p, 3)})
            </span>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2 text-[10px]">
          <div class="space-y-0.5">
            <div class="flex justify-between text-[var(--muted-foreground)]"><span>Regional Share of Between-City Variance</span><span class="font-mono text-blue-400 font-bold">${fmt(r.reg, 1)}%</span></div>
            <div class="w-full h-2.5 rounded-full bg-slate-900/50 overflow-hidden"><div class="h-full bg-blue-500 rounded-full" style="width:${Math.min(100, r.reg * 2.2)}%"></div></div>
          </div>
          <div class="space-y-0.5">
            <div class="flex justify-between text-[var(--muted-foreground)]"><span>GaWC Connectivity Share</span><span class="font-mono text-rose-400 font-bold">${fmt(r.gawc, 1)}%</span></div>
            <div class="w-full h-2.5 rounded-full bg-slate-900/50 overflow-hidden"><div class="h-full bg-rose-500 rounded-full" style="width:${Math.min(100, r.gawc * 2.2)}%"></div></div>
          </div>
        </div>
      </div>`;
    }).join("");
  }

  window.setOrderStrat = function (strat) {
    UI.orderStrat = strat;
    document.querySelectorAll(".order-strat-btn").forEach(b => {
      const act = b.dataset.strat === strat;
      b.classList.toggle("bg-amber-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCh7SpatialOrder();
  };

  function renderCh7SpatialOrder() {
    const tbody = document.getElementById("ch7OrderTbody");
    if (!tbody || !ATLAS) return;
    const rows = ATLAS.spatial_order[UI.orderStrat] || [];
    tbody.innerHTML = rows.map(r => `
      <tr class="border-t border-[var(--border)] hover:bg-[var(--card-hover)] transition text-[11px]">
        <td class="p-2.5 font-bold text-[var(--foreground)]">${esc(r.cat)}</td>
        <td class="p-2.5 text-right font-mono">${r.n}</td>
        <td class="p-2.5 text-right font-mono font-bold text-rose-400">${fmt(r.cbd, 2)}</td>
        <td class="p-2.5 text-right font-mono text-blue-400">${fmt(r.outer, 3)}</td>
        <td class="p-2.5 text-right font-mono">${fmt(r.ratio, 1)}×</td>
        <td class="p-2.5 text-right font-mono font-bold text-amber-400">${fmt(r.decay, 2)}</td>
        <td class="p-2.5 text-right font-mono font-bold text-emerald-400">${fmt(r.subc, 1)}</td>
        <td class="p-2.5 text-right font-mono">${fmt(r.smod_uc, 1)}%</td>
        <td class="p-2.5 text-right font-mono">${fmt(r.redev, 1)}m</td>
      </tr>`).join("");
  }

  // ==========================================================================
  // CHAPTER 7.4: SEVEN STRESS-TEST RULES INSPECTOR
  // ==========================================================================
  window.selectSensRule = function (idx) {
    UI.sensSelectedIdx = idx;
    renderCh7Sensitivity();
  };

  function renderCh7Sensitivity() {
    const listEl = document.getElementById("ch7SensList");
    const detailEl = document.getElementById("ch7SensDetail");
    const forestEl = document.getElementById("ch7SensForestSvg");
    if (!ATLAS || !listEl) return;

    listEl.innerHTML = ATLAS.sensitivity.map((s, i) => {
      const act = i === UI.sensSelectedIdx;
      return `<button onclick="window.selectSensRule(${i})" class="w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${act ? "border-emerald-500 bg-emerald-500/12" : "border-[var(--border)] bg-[var(--muted-bg)] hover:border-emerald-500/40"}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold text-[var(--foreground)]">${esc(s.spec)}</span>
          <span class="text-[10px] font-mono text-[var(--muted-foreground)] shrink-0">N=${s.n}</span>
        </div>
        <div class="flex items-center gap-3 mt-1 text-[10px] font-mono">
          <span class="text-rose-400 font-bold">Downtown β=${s.cbd_b >= 0 ? "+" : ""}${fmt(s.cbd_b, 2)} (p=${s.cbd_p < 0.001 ? "<0.001" : fmt(s.cbd_p, 3)})</span>
          <span class="text-blue-400">Citywide β=${s.city_b >= 0 ? "+" : ""}${fmt(s.city_b, 2)} (null)</span>
        </div>
      </button>`;
    }).join("");

    const sel = ATLAS.sensitivity[UI.sensSelectedIdx] || ATLAS.sensitivity[0];
    if (detailEl && sel) {
      detailEl.innerHTML = `
        <div class="space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-black text-emerald-400">${esc(sel.spec)}</span>
            <span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">N = ${sel.n} Cities</span>
          </div>
          <p class="text-xs text-[var(--foreground)] leading-relaxed">${esc(sel.rule)}</p>
          <div class="grid grid-cols-2 gap-2 text-xs pt-1">
            <div class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30">
              <div class="text-[10px] text-rose-300 font-bold">0–5 km CBD Core (Convergence Holds ✓)</div>
              <div class="font-mono font-black text-sm text-rose-400">β = +${fmt(sel.cbd_b, 3)} ± ${fmt((sel.cbd_se || 0) * 1.96, 3)}</div>
              <div class="text-[10px] font-mono text-[var(--muted-foreground)]">GaWC share: ${fmt(sel.cbd_gawc, 1)}% • p = ${sel.cbd_p < 0.001 ? "<0.001" : fmt(sel.cbd_p, 4)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30">
              <div class="text-[10px] text-blue-300 font-bold">Full City-Region (Regional Null Holds ✓)</div>
              <div class="font-mono font-black text-sm text-blue-400">β = ${sel.city_b >= 0 ? "+" : ""}${fmt(sel.city_b, 3)}</div>
              <div class="text-[10px] font-mono text-[var(--muted-foreground)]">Region share: ${fmt(sel.city_reg, 1)}% • p = ${fmt(sel.city_p, 3)} (n.s.)</div>
            </div>
          </div>
        </div>`;
    }

    // Forest plot SVG comparing Downtown vs Citywide across all 7 rules
    if (forestEl) {
      const W = 640, rowH = 34, mL = 175, mR = 26, mT = 26, mB = 34;
      const H = mT + mB + ATLAS.sensitivity.length * rowH;
      const pw = W - mL - mR;
      const minB = -0.15, maxB = 0.60;
      const xOf = (b) => mL + ((b - minB) / (maxB - minB)) * pw;
      const isLight = document.documentElement.classList.contains("light");
      const gridCol = isLight ? "#e2e8f0" : "#1e293b";
      const textCol = isLight ? "#334155" : "#cbd5e1";

      let svg = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">`;
      [-0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach(bv => {
        const x = xOf(bv);
        svg += `<line x1="${x}" y1="${mT}" x2="${x}" y2="${H - mB}" stroke="${bv === 0 ? textCol : gridCol}" stroke-dasharray="${bv === 0 ? "4,3" : ""}" stroke-opacity="${bv === 0 ? 0.7 : 1}"/>`;
        svg += `<text x="${x}" y="${H - 12}" text-anchor="middle" fill="${textCol}" font-size="9.5" font-family="monospace">${bv > 0 ? "+" : ""}${bv.toFixed(1)}</text>`;
      });

      ATLAS.sensitivity.forEach((s, i) => {
        const y = mT + i * rowH + rowH / 2;
        const shortName = s.spec.replace(/\s*\(.*?\)/g, "").slice(0, 28);
        if (i === UI.sensSelectedIdx) {
          svg += `<rect x="4" y="${y - 14}" width="${W - 8}" height="28" rx="6" fill="#10b981" fill-opacity="0.12"/>`;
        }
        svg += `<text x="${mL - 10}" y="${y + 3}" text-anchor="end" fill="${textCol}" font-size="10" font-weight="${i === UI.sensSelectedIdx ? "900" : "600"}">${esc(shortName)} (${s.n})</text>`;

        // Citywide blue square
        svg += `<rect x="${(xOf(s.city_b) - 4).toFixed(1)}" y="${(y - 4).toFixed(1)}" width="8" height="8" rx="1.5" fill="#3b82f6" class="cursor-pointer"
          data-tip-title="${esc(s.spec)} — Citywide" data-tip-body="Citywide GaWC β = <strong>${fmt(s.city_b, 3)}</strong> (p=${fmt(s.city_p, 3)}, null)"/>`;

        // Downtown red dot + 95% CI whisker
        const lo = s.cbd_b - 1.96 * (s.cbd_se || 0.08);
        const hi = s.cbd_b + 1.96 * (s.cbd_se || 0.08);
        svg += `<line x1="${xOf(lo).toFixed(1)}" y1="${y}" x2="${xOf(hi).toFixed(1)}" y2="${y}" stroke="#ef4444" stroke-width="2"/>`;
        svg += `<circle cx="${xOf(s.cbd_b).toFixed(1)}" cy="${y}" r="5.5" fill="#ef4444" stroke="#0f172a" stroke-width="1.2" class="cursor-pointer"
          data-tip-title="${esc(s.spec)} — 0–5 km Downtown" data-tip-body="Downtown GaWC β = <strong>+${fmt(s.cbd_b, 3)}</strong> (95% CI [${lo.toFixed(2)}, ${hi.toFixed(2)}], p=${s.cbd_p < 0.001 ? "<0.001" : fmt(s.cbd_p, 3)})"/>`;
      });

      // Legend top
      svg += `<circle cx="${mL + 10}" cy="12" r="4.5" fill="#ef4444"/><text x="${mL + 20}" y="15" fill="${textCol}" font-size="9.5" font-weight="bold">0–5 km Downtown Core (β ± 95% CI)</text>`;
      svg += `<rect x="${mL + 220}" y="8" width="8" height="8" rx="1.5" fill="#3b82f6"/><text x="${mL + 234}" y="15" fill="${textCol}" font-size="9.5" font-weight="bold">Full City-Region (Null)</text>`;
      svg += `</svg>`;
      forestEl.innerHTML = svg;
      bindSvgTooltips(forestEl);
    }
  }

  // ==========================================================================
  // APPENDICES C-E: SEARCHABLE RAW DATA EXPLORER & CSV DOWNLOADS
  // ==========================================================================
  window.setAppDataTab = function (t) {
    UI.appTab = t;
    document.querySelectorAll(".app-data-tab").forEach(b => {
      const act = b.dataset.tab === t;
      b.classList.toggle("bg-blue-600", act);
      b.classList.toggle("text-white", act);
      b.classList.toggle("bg-[var(--muted-bg)]", !act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderAppendicesTable();
  };

  window.updateAppFilters = function () {
    const g = (id) => (document.getElementById(id) ? document.getElementById(id).value : "ALL");
    UI.appSearch = g("appSearchCity");
    UI.appRegion = g("appFilterRegion");
    UI.appTier = g("appFilterTier");
    const chk = document.getElementById("appOnlyKept");
    UI.appOnlyKept = chk ? chk.checked : false;
    renderAppendicesTable();
  };

  window.sortAppTable = function (col) {
    if (UI.appSortCol === col) UI.appSortAsc = !UI.appSortAsc;
    else { UI.appSortCol = col; UI.appSortAsc = col === "c" || col === "reg"; }
    renderAppendicesTable();
  };

  function renderAppendicesTable() {
    const thead = document.getElementById("appTableHead");
    const tbody = document.getElementById("appTableBody");
    const countEl = document.getElementById("appTableCount");
    if (!ATLAS || !thead || !tbody) return;

    const q = UI.appSearch.trim().toLowerCase();
    let rows = ATLAS.cities.filter(c => {
      if (UI.appTab === "aue70" && !(c.aue_m && c.kept)) return false;
      if (UI.appOnlyKept && !c.kept) return false;
      if (q && !(c.c.toLowerCase().includes(q) || (c.iso || "").toLowerCase().includes(q) || (c.reg || "").toLowerCase().includes(q) || (c.aue_reg || "").toLowerCase().includes(q))) return false;
      if (UI.appRegion !== "ALL" && c.reg !== UI.appRegion) return false;
      if (UI.appTier !== "ALL" && c.tier !== UI.appTier) return false;
      return true;
    });

    rows.sort((a, b) => {
      const va = a[UI.appSortCol], vb = b[UI.appSortCol];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      const cmp = typeof va === "string" ? va.localeCompare(vb) : (va - vb);
      return UI.appSortAsc ? cmp : -cmp;
    });

    if (countEl) countEl.textContent = `Showing ${rows.length} cities (click any column header to sort; click a city to inspect on World Map)`;

    if (UI.appTab === "master335") {
      thead.innerHTML = `<tr class="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted-bg)]">
        <th class="p-2.5 text-left cursor-pointer hover:text-[var(--foreground)]" onclick="window.sortAppTable('c')">City ↕</th>
        <th class="p-2.5 text-left cursor-pointer hover:text-[var(--foreground)]" onclick="window.sortAppTable('gawc')">GaWC Tier ↕</th>
        <th class="p-2.5 text-left cursor-pointer hover:text-[var(--foreground)]" onclick="window.sortAppTable('reg')">UN Region ↕</th>
        <th class="p-2.5 text-left">Rule B</th>
        <th class="p-2.5 text-right cursor-pointer hover:text-[var(--foreground)]" onclick="window.sortAppTable('bldgs_m')">Bldgs (M) ↕</th>
        <th class="p-2.5 text-right cursor-pointer hover:text-[var(--foreground)]" onclick="window.sortAppTable('cbd_far')">0–5km FAR ↕</th>
        <th class="p-2.5 text-right cursor-pointer hover:text-[var(--foreground)]" onclick="window.sortAppTable('out_far')">15–50km FAR ↕</th>
        <th class="p-2.5 text-right cursor-pointer hover:text-[var(--foreground)]" onclick="window.sortAppTable('p80')">Post-1980 % ↕</th>
        <th class="p-2.5 text-right cursor-pointer hover:text-[var(--foreground)]" onclick="window.sortAppTable('decay')">Decay R² ↕</th>
        <th class="p-2.5 text-right cursor-pointer hover:text-[var(--foreground)]" onclick="window.sortAppTable('subc')">Sub-Ctr ↕</th>
        <th class="p-2.5 text-left">Family</th>
      </tr>`;
      tbody.innerHTML = rows.map(c => `
        <tr onclick="window.inspectCityInTab('${esc(c.raw)}','ch5-sample')" class="border-t border-[var(--border)] hover:bg-[var(--card-hover)] transition cursor-pointer text-[11px]">
          <td class="p-2 font-bold text-[var(--foreground)]">${esc(c.c)} <span class="font-mono text-[10px] text-[var(--muted-foreground)]">${esc(c.iso)}</span></td>
          <td class="p-2"><span class="px-1.5 py-0.5 rounded text-[10px] font-mono text-white" style="background:${TIER_COLORS[c.tier] || "#475569"}">${esc(c.tier)}</span></td>
          <td class="p-2 text-[var(--muted-foreground)]">${esc(c.reg)}</td>
          <td class="p-2">${c.kept ? '<span class="text-emerald-400 font-bold">Kept</span>' : `<span class="text-amber-400">→ ${esc(c.abs_by)}</span>`}</td>
          <td class="p-2 text-right font-mono">${fmt(c.bldgs_m, 2)}</td>
          <td class="p-2 text-right font-mono font-bold text-rose-400">${fmt(c.cbd_far, 2)}</td>
          <td class="p-2 text-right font-mono text-blue-400">${fmt(c.out_far, 3)}</td>
          <td class="p-2 text-right font-mono">${fmt(c.p80, 1)}%</td>
          <td class="p-2 text-right font-mono">${fmt(c.decay, 2)}</td>
          <td class="p-2 text-right font-mono">${fmt(c.subc, 0)}</td>
          <td class="p-2 font-mono text-[10px]">${c.clade ? `<span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${CLADE_COLORS[c.clade]}"></span>C${c.clade}` : "—"}</td>
        </tr>`).join("");
    } else {
      thead.innerHTML = `<tr class="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--muted-bg)]">
        <th class="p-2.5 text-left cursor-pointer" onclick="window.sortAppTable('c')">City ↕</th>
        <th class="p-2.5 text-left cursor-pointer" onclick="window.sortAppTable('aue_reg')">AUE World Region ↕</th>
        <th class="p-2.5 text-left">Family</th>
        <th class="p-2.5 text-right cursor-pointer" onclick="window.sortAppTable('aue_dens')">AUE Density ↕</th>
        <th class="p-2.5 text-right cursor-pointer" onclick="window.sortAppTable('aue_laid')">Laid Out % ↕</th>
        <th class="p-2.5 text-right cursor-pointer" onclick="window.sortAppTable('aue_inf')">Informal % ↕</th>
        <th class="p-2.5 text-right cursor-pointer" onclick="window.sortAppTable('aue_hp')">Housing Proj % ↕</th>
        <th class="p-2.5 text-right cursor-pointer" onclick="window.sortAppTable('aue_blk')">Block (ha) ↕</th>
        <th class="p-2.5 text-right cursor-pointer" onclick="window.sortAppTable('aue_infill')">Infill % ↕</th>
        <th class="p-2.5 text-right cursor-pointer" onclick="window.sortAppTable('ucdb_vol')">GHSL Vol/Cap ↕</th>
      </tr>`;
      tbody.innerHTML = rows.map(c => `
        <tr onclick="window.inspectCityInTab('${esc(c.raw)}','ch5-sample')" class="border-t border-[var(--border)] hover:bg-[var(--card-hover)] transition cursor-pointer text-[11px]">
          <td class="p-2 font-bold text-[var(--foreground)]">${esc(c.c)} <span class="font-mono text-[10px] text-[var(--muted-foreground)]">${esc(c.iso)}</span></td>
          <td class="p-2 text-[var(--muted-foreground)]">${esc(c.aue_reg)}</td>
          <td class="p-2 font-mono text-[10px]">${c.clade ? `<span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${CLADE_COLORS[c.clade]}"></span>C${c.clade}` : "—"}</td>
          <td class="p-2 text-right font-mono">${fmt(c.aue_dens, 0)}</td>
          <td class="p-2 text-right font-mono font-bold text-emerald-400">${fmt(c.aue_laid, 0)}%</td>
          <td class="p-2 text-right font-mono font-bold text-rose-400">${fmt(c.aue_inf, 0)}%</td>
          <td class="p-2 text-right font-mono text-amber-400">${fmt(c.aue_hp, 0)}%</td>
          <td class="p-2 text-right font-mono">${fmt(c.aue_blk, 1)}</td>
          <td class="p-2 text-right font-mono text-blue-400">${fmt(c.aue_infill, 0)}%</td>
          <td class="p-2 text-right font-mono">${fmt(c.ucdb_vol, 0)}</td>
        </tr>`).join("");
    }
  }

  // Bind mousemove/mouseleave tooltips on SVG & bar elements
  function bindSvgTooltips(root) {
    root.querySelectorAll("[data-tip-title]").forEach(el => {
      el.addEventListener("mousemove", (e) => {
        showTip(e, `<div class="font-bold text-blue-300 mb-0.5">${el.dataset.tipTitle}</div><div>${el.dataset.tipBody}</div>`);
      });
      el.addEventListener("mouseleave", hideTip);
    });
  }

  document.addEventListener("DOMContentLoaded", loadAtlasData);
})();
