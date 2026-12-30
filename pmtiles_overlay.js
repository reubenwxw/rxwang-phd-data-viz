/* Multi-layer Tippecanoe PMTiles micro-form overlay for the 335-City H3 Atlas.
 * - Auto-selects LOCAL archives (pmtiles_local/cities/<City>.pmtiles) when served
 *   from localhost / 127.0.0.1 (via scripts/serve_local_webapp.py with HTTP 206 Range),
 *   falling back to public CORS GCS URLs when deployed remotely.
 * - Streams buildings (dots z6-11 -> footprints z12-15), Voronoi tessellation
 *   cells (z13-15), and planar street networks (z9-15).
 * - Click-to-Inspect at z >= 12 queries the exact clicked building & enclosing
 *   Voronoi tessellation cell and displays every embedded 3_morph metric + parent H3 ID.
 */
(function () {
  "use strict";

  const IS_LOCAL = (location.hostname === "localhost" || location.hostname === "127.0.0.1");

  const STATE = {
    manifest: null,
    activeCity: null,
    pmLayer: null,
    clickBound: false,
    showDots: true,
    showBuildings: true,
    showTess: false,
    showStreets: true,
    hexOpacity: 0.72,
    panelOpen: true,
    lastHex: null,
  };

  function getMap() {
    return window.__ATLAS_MAP_A || null;
  }

  function resolveUrl(entry) {
    if (!entry) return null;
    if (IS_LOCAL && entry.localUrl) return entry.localUrl;
    return entry.url || entry.localUrl || null;
  }

  function buildPaintRules() {
    const rules = [];
    if (STATE.showTess) {
      rules.push({
        dataLayer: "tessellation",
        symbolizer: new protomapsL.PolygonSymbolizer({
          fill: "rgba(56,189,248,0.06)",
          stroke: "#38bdf8",
          width: 0.7,
        }),
      });
    }
    if (STATE.showStreets) {
      rules.push({
        dataLayer: "streets",
        symbolizer: new protomapsL.LineSymbolizer({
          color: "rgba(248,250,252,0.55)",
          width: (z) => (z >= 14 ? 1.4 : z >= 12 ? 0.9 : 0.55),
        }),
      });
    }
    if (STATE.showDots) {
      rules.push({
        dataLayer: "building_dots",
        symbolizer: new protomapsL.CircleSymbolizer({
          radius: (z, f) => {
            const h = Number((f.props && f.props.h) || 0);
            const base = z >= 10 ? 2.4 : z >= 8 ? 1.6 : 1.1;
            return Math.min(4.2, base + Math.min(1.5, h / 60));
          },
          fill: (z, f) => {
            const h = Number((f.props && f.props.h) || 0);
            if (h >= 30) return "#f43f5e";
            if (h >= 12) return "#f59e0b";
            return "#e2e8f0";
          },
          opacity: 0.85,
        }),
      });
    }
    if (STATE.showBuildings) {
      rules.push({
        dataLayer: "buildings",
        symbolizer: new protomapsL.PolygonSymbolizer({
          fill: (z, f) => {
            const h = Number((f.props && f.props.h) || 0);
            if (h >= 35) return "rgba(244,63,94,0.78)";
            if (h >= 15) return "rgba(245,158,11,0.75)";
            if (h >= 7) return "rgba(250,204,21,0.72)";
            return "rgba(226,232,240,0.68)";
          },
          stroke: "#0f172a",
          width: 0.45,
        }),
      });
    }
    return rules;
  }

  function applyHexOpacity() {
    const hl = window.__ATLAS_HEX_LAYER_A;
    if (hl && hl._canvas) {
      hl._canvas.style.opacity = String(STATE.hexOpacity);
    }
  }

  function fmtNum(v, dec, unit) {
    if (v == null || v === "" || !Number.isFinite(Number(v))) return "—";
    return Number(v).toFixed(dec) + (unit || "");
  }

  function renderFeatureInspector(lng, lat) {
    const card = document.getElementById("pmFeatureInspector");
    if (!card || !STATE.pmLayer || typeof STATE.pmLayer.queryTileFeaturesDebug !== "function") return;
    const map = getMap();
    if (!map || map.getZoom() < 12) {
      card.innerHTML = `<span class="text-slate-400">Zoom to <strong>z12+</strong> and click any building or Voronoi cell to inspect its <code>3_morph</code> attributes.</span>`;
      return;
    }
    let res;
    try {
      res = STATE.pmLayer.queryTileFeaturesDebug(lng, lat, 12);
    } catch (err) {
      return;
    }
    let bldg = null, tess = null;
    if (res && typeof res.forEach === "function") {
      res.forEach((arr) => {
        if (!Array.isArray(arr)) return;
        for (const item of arr) {
          const ln = item.layerName || (item.feature && item.feature.layerName) || "";
          const props = (item.feature && (item.feature.props || item.feature.properties)) || item.props || {};
          if (ln === "buildings" && !bldg) bldg = props;
          if (ln === "tessellation" && !tess) tess = props;
        }
      });
    }
    if (!bldg && !tess) {
      card.innerHTML = `<span class="text-slate-400">No building or Voronoi cell right at (${lat.toFixed(5)}, ${lng.toFixed(5)}). Click directly on a footprint.</span>`;
      return;
    }
    const rows = [];
    if (bldg) {
      rows.push(`<div class="font-bold text-amber-300 mb-0.5">Building ${bldg.id ? "#" + bldg.id : ""} ${bldg.h3 ? `<span class="font-mono text-[9px] text-sky-300">(${bldg.h3})</span>` : ""}</div>`);
      rows.push(`<div class="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[10px]">
        <span>Height: <b>${fmtNum(bldg.h, 1, " m")}</b></span>
        <span>Area: <b>${fmtNum(bldg.a, 0, " m²")}</b></span>
        <span>Floor A.: <b>${fmtNum(bldg.fa, 0, " m²")}</b></span>
        <span>Volume: <b>${fmtNum(bldg.vol, 0, " m³")}</b></span>
        <span>Abutting: <b>${fmtNum(bldg.sw, 3, "")}</b></span>
        <span>Elong.: <b>${fmtNum(bldg.el, 2, "")}</b></span>
        <span>Compact: <b>${fmtNum(bldg.cc, 2, "")}</b></span>
        <span>Orient.: <b>${fmtNum(bldg.or, 1, "°")}</b></span>
        <span>Nbr dist: <b>${fmtNum(bldg.nd, 1, " m")}</b></span>
      </div>`);
    }
    if (tess) {
      rows.push(`<div class="font-bold text-sky-300 mt-1.5 mb-0.5">⬡ Voronoi Cell ${tess.id ? "#" + tess.id : ""}</div>`);
      rows.push(`<div class="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[10px]">
        <span>Plot Area: <b>${fmtNum(tess.ta, 0, " m²")}</b></span>
        <span>CAR: <b>${fmtNum(tess.car, 3, "")}</b></span>
        <span>Convexity: <b>${fmtNum(tess.cx, 2, "")}</b></span>
        <span>Neighbours: <b>${tess.nb != null ? tess.nb : "—"}</b></span>
      </div>`);
    }
    card.innerHTML = rows.join("");
  }

  function bindMapClick() {
    const map = getMap();
    if (!map || STATE.clickBound) return;
    STATE.clickBound = true;
    map.on("click", (e) => {
      if (STATE.pmLayer && e && e.latlng) {
        renderFeatureInspector(e.latlng.lng, e.latlng.lat);
      }
    });
  }

  function refreshLayer() {
    const map = getMap();
    if (!map) return;
    bindMapClick();
    if (STATE.pmLayer) {
      try { map.removeLayer(STATE.pmLayer); } catch (e) {}
      STATE.pmLayer = null;
    }
    if (!STATE.manifest || !STATE.activeCity) return;
    const entry = STATE.manifest.cities && STATE.manifest.cities[STATE.activeCity];
    const targetUrl = resolveUrl(entry);
    if (!entry || !targetUrl || typeof protomapsL === "undefined") {
      updateStatus();
      return;
    }
    if (!STATE.showDots && !STATE.showBuildings && !STATE.showTess && !STATE.showStreets) {
      updateStatus();
      return;
    }
    try {
      const layer = protomapsL.leafletLayer({
        url: targetUrl,
        paintRules: buildPaintRules(),
        labelRules: [],
        maxDataZoom: entry.maxZoom || 15,
        pane: "overlayPane",
      });
      layer.addTo(map);
      STATE.pmLayer = layer;
    } catch (err) {
      console.warn("PMTiles overlay error:", err);
    }
    applyHexOpacity();
    updateStatus();
  }

  function updateStatus() {
    const el = document.getElementById("pmStatusBadge");
    if (!el) return;
    const entry = STATE.manifest && STATE.activeCity && STATE.manifest.cities[STATE.activeCity];
    if (!entry) {
      const nLoc = STATE.manifest ? Object.values(STATE.manifest.cities || {}).filter((x) => x.localUrl).length : 0;
      el.textContent = `H3-only view • ${nLoc} local PMTiles ready (pick a city chip below)`;
      el.className = "text-[10px] text-slate-400";
      return;
    }
    const mode = IS_LOCAL && entry.localUrl ? "LOCAL" : "GCS";
    el.textContent = `[${mode}] ${entry.city.replace(/_/g, " ")} (${entry.sizeMB} MB • ${(entry.buildings || 0).toLocaleString()} bldgs${entry.hasMorphAttrs ? " • 3_morph" : ""})`;
    el.className = "text-[10px] text-emerald-400 font-semibold";
  }

  function ensureUI() {
    const ws = document.getElementById("workspaceAtlas");
    if (!ws || document.getElementById("pmOverlayPanel")) return;

    const panel = document.createElement("div");
    panel.id = "pmOverlayPanel";
    panel.className = "fixed bottom-4 right-4 z-[900] w-80 max-w-[92vw] bg-[var(--card)] border border-[var(--border)] rounded-lg shadow-sm text-xs text-[var(--foreground)] p-3 space-y-2";
    panel.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div class="font-bold text-xs flex items-center gap-1.5"><span>Micro-Form Vector &amp; Cell Inspector</span></div>
        <button id="pmToggleOpen" class="text-[11px] px-1.5 py-0.5 rounded bg-[var(--muted-bg)] border border-[var(--border)] cursor-pointer">−</button>
      </div>
      <div id="pmBody" class="space-y-2">
        <div id="pmStatusBadge" class="text-[10px] text-[var(--muted-foreground)]">Loading PMTiles manifest…</div>
        <div id="pmQuickCities" class="flex flex-wrap gap-1 max-h-16 overflow-y-auto"></div>
        <div class="grid grid-cols-2 gap-1.5 text-[11px]">
          <label class="flex items-center gap-1.5 cursor-pointer"><input id="pmChkDots" type="checkbox" checked> Dots (z6–11)</label>
          <label class="flex items-center gap-1.5 cursor-pointer"><input id="pmChkBld" type="checkbox" checked> Footprints (z12+)</label>
          <label class="flex items-center gap-1.5 cursor-pointer"><input id="pmChkTess" type="checkbox"> Voronoi Plots (z13+)</label>
          <label class="flex items-center gap-1.5 cursor-pointer"><input id="pmChkStr" type="checkbox" checked> Streets (z9+)</label>
        </div>
        <label class="block text-[10px] text-[var(--muted-foreground)]">H3 Hexagon Opacity: <span id="pmOpVal" class="font-mono">72%</span>
          <input id="pmHexOp" type="range" min="0" max="1" step="0.05" value="0.72" class="w-full mt-0.5">
        </label>
        <div id="pmFeatureInspector" class="text-[10px] leading-snug bg-[var(--muted-bg)] border border-[var(--border)] rounded p-2 text-[var(--foreground)]">
          Zoom to <strong>z12+</strong> and click any building or Voronoi cell to inspect its embedded <code>3_morph</code> attributes &amp; parent H3 ID.
        </div>
      </div>
    `;
    ws.appendChild(panel);

    document.getElementById("pmToggleOpen").onclick = () => {
      STATE.panelOpen = !STATE.panelOpen;
      document.getElementById("pmBody").classList.toggle("hidden", !STATE.panelOpen);
      document.getElementById("pmToggleOpen").textContent = STATE.panelOpen ? "−" : "+";
    };
    const bindChk = (id, key) => {
      document.getElementById(id).onchange = (e) => { STATE[key] = e.target.checked; refreshLayer(); };
    };
    bindChk("pmChkDots", "showDots");
    bindChk("pmChkBld", "showBuildings");
    bindChk("pmChkTess", "showTess");
    bindChk("pmChkStr", "showStreets");
    document.getElementById("pmHexOp").oninput = (e) => {
      STATE.hexOpacity = parseFloat(e.target.value);
      document.getElementById("pmOpVal").textContent = Math.round(STATE.hexOpacity * 100) + "%";
      applyHexOpacity();
    };
    populateQuickCities();
  }

  function populateQuickCities() {
    const box = document.getElementById("pmQuickCities");
    if (!box || !STATE.manifest) return;
    box.innerHTML = "";
    const cities = Object.keys(STATE.manifest.cities || {}).sort();
    cities.slice(0, 18).forEach((c) => {
      const b = document.createElement("button");
      b.className = "px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition " +
        (STATE.activeCity === c ? "bg-blue-600/30 border-blue-400 text-blue-200" : "bg-slate-800 border-slate-700 text-slate-300 hover:border-blue-400");
      b.textContent = c.replace(/_/g, " ");
      b.onclick = () => {
        if (typeof window.selectCity === "function") window.selectCity(c);
      };
      box.appendChild(b);
    });
  }

  fetch("data/pmtiles_manifest.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((m) => {
      STATE.manifest = m;
      populateQuickCities();
      refreshLayer();
    })
    .catch(() => {});

  window.addEventListener("atlas:ready", () => {
    ensureUI();
    applyHexOpacity();
    refreshLayer();
  });
  window.addEventListener("atlas:citychange", (ev) => {
    ensureUI();
    STATE.activeCity = (ev.detail && ev.detail.city) || null;
    populateQuickCities();
    refreshLayer();
  });
  window.addEventListener("atlas:hexclick", (ev) => {
    STATE.lastHex = ev.detail || null;
    updateStatus();
  });
})();
