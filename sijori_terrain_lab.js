/* global L, h3 */
/**
 * SIJORI Fine-Scale H3 Anthropogenic Geomorphology Lab (Res 9 / 10 / 11)
 * Purely exploratory open-data visual analytics (zero ML).
 * Decodes compact gzipped `FHA1` binary tiles and renders via viewport-culled
 * H3CanvasLayer with optional 3D building-height prism extrusion and Hex Grid toggle.
 */
(function () {
  "use strict";

  let DATA_DIR = "sijori_fine_data";
  let ZONE_NAMES = ["Singapore", "Johor / Malaysia", "Riau / Indonesia", "Other"];
  const EPOCH_NAMES = { 0: "Pre-1975 Historic", 1: "1975–1995 Expansion", 2: "Post-1995 Recent", 255: "Unbuilt / No Epoch" };
  let REGIONS = [];
  let ACTIVE_REGION = null;
  let LANDMARKS = [];

  function getTileConfig(mode) {
    if (mode === "satellite") {
      return {
        base: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        maxNativeZoom: 18,
        attr: "Imagery &copy; Esri, Maxar, Earthstar Geographics"
      };
    }
    if (mode === "topo") {
      return {
        base: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
        labels: null,
        maxNativeZoom: 18,
        attr: "Tiles &copy; Esri — World Topo Map"
      };
    }
    if (mode === "light") {
      return {
        base: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
        maxNativeZoom: 16,
        attr: "Tiles &copy; Esri"
      };
    }
    if (mode === "street") {
      return {
        base: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        labels: null,
        maxNativeZoom: 19,
        attr: "&copy; OpenStreetMap contributors"
      };
    }
    return {
      base: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      maxNativeZoom: 16,
      attr: "Tiles &copy; Esri"
    };
  }

  const MORPH_V45_META = [
    { id: 0, code: "M0", short: "Dense Fine-Grid Core", color: "#38bdf8", desc: "High BCR (13.6%), dense street mesh (9.8 km/km²), FAR 0.27, H ~5.0 m." },
    { id: 1, code: "M1", short: "Wide-Mesh Superblock", color: "#0284c7", desc: "High FAR (0.26), BCR 9.2%, wide-mesh streets (1.5 km/km²), H ~5.4 m." },
    { id: 2, code: "M2", short: "Tall Open-Ground Tower", color: "#1e3a8a", desc: "Tallest morphotype (8.1 m mean, P99 26.2 m), low BCR (2.9%) tower-in-park." },
    { id: 3, code: "M3", short: "Compact Low-Rise", color: "#d9480f", desc: "Tight fine-grain fabric (10.3% BCR, 3.3 m H, minimal streets 0.54 km/km²)." },
    { id: 4, code: "M4", short: "Inner Street Suburb", color: "#f97316", desc: "Low-rise residential (3.9 m H, FAR 0.08, BCR 4.0%, streets 1.9 km/km²)." },
    { id: 5, code: "M5", short: "Gridded Suburban Belt", color: "#fdba74", desc: "Well-gridded low-rise suburb (3.6 m H, BCR 3.6%, streets 3.0 km/km²)." },
    { id: 6, code: "M6", short: "Outer Dense-Street Suburb", color: "#d6b98c", desc: "Low coverage (1.9% BCR), high streets (3.6 km/km²), H 3.9 m." },
    { id: 7, code: "M7", short: "Aligned Corridor Grid", color: "#a78bfa", desc: "Lowest orientation entropy (0.29), sparse streets (0.33 km/km²), BCR 1.7%." },
    { id: 8, code: "M8", short: "Ultra-Sparse Exurban", color: "#94a3b8", desc: "Lowest BCR globally (0.6%), FAR 0.009, scattered structures (3.7 m H)." },
    { id: 9, code: "M9", short: "Single-Storey Village", color: "#facc15", desc: "Compact rural village fringe (2.8 m H, BCR 1.3%, streets 0.09 km/km²)." },
    { id: 10, code: "M10", short: "Dispersed Exurban", color: "#65a30d", desc: "Low-rise exurban settlement (2.9 m H, BCR 0.9%, streets 0.08 km/km²)." },
    { id: 11, code: "M11", short: "Sparse Rural / Agri", color: "#22c55e", desc: "Lowest-height periphery (2.6 m H, BCR 0.7%, streets 0.06 km/km²)." }
  ].map(m => ({ ...m, rgb: hexToRgb(m.color) }));

  const WAYBACK_2014 = {
    id: "wayback_2014",
    label: "Esri Wayback 2014 Sat (Pre-Fill Baseline)",
    kind: "xyz",
    url: "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/10/{z}/{y}/{x}",
    maxNativeZoom: 18,
    attr: "Imagery 2014-02-20 &copy; Esri World Imagery Wayback"
  };

  const HIST_CATALOG = {
    Singapore: [
      { id: "nus_1945", label: "NUS 1945 Topo (1:63k · SG & South Johor MY)", kind: "xyz", url: "https://libmaps.nus.edu.sg/services/1945/{z}/{y}/{x}", bounds: [[1.153, 103.579], [1.538, 104.084]], minZoom: 9, maxNativeZoom: 18, attr: "Historical 1945 Map &copy; NUS Libraries (1:63,360)" },
      { id: "nus_1953", label: "NUS 1953 Topo (1:25k · SG & Johor Strait)", kind: "xyz", url: "https://libmaps.nus.edu.sg/services/1953/{z}/{y}/{x}", bounds: [[1.105, 103.616], [1.490, 104.112]], minZoom: 9, maxNativeZoom: 18, attr: "Historical 1953 Map &copy; NUS Libraries (1:25,000)" },
      { id: "nus_1958", label: "NUS 1958 Topo (1:63k · SG & Johor Strait)", kind: "xyz", url: "https://libmaps.nus.edu.sg/services/1958/{z}/{y}/{x}", bounds: [[1.181, 103.549], [1.532, 104.073]], minZoom: 9, maxNativeZoom: 18, attr: "Historical 1958 Map &copy; NUS Libraries (1:63,360 · GSGS 4923)" },
      { id: "nus_1966", label: "NUS 1966 Topo (1:25k · SG & Pasir Gudang / JB)", kind: "xyz", url: "https://libmaps.nus.edu.sg/services/1966/{z}/{y}/{x}", bounds: [[1.211, 103.601], [1.513, 104.186]], minZoom: 9, maxNativeZoom: 18, attr: "Historical 1966 Map &copy; NUS Libraries (1:25,000)" },
      { id: "nus_1971", label: "NUS 1971 Topo (1:63k · SG & South Johor)", kind: "xyz", url: "https://libmaps.nus.edu.sg/services/1971/{z}/{y}/{x}", bounds: [[1.126, 103.587], [1.505, 104.112]], minZoom: 9, maxNativeZoom: 18, attr: "Historical 1971 Map &copy; NUS Libraries (1:63,360)" },
      { id: "nus_1983", label: "NUS 1983 Topo (1:25k · Post-Cut/Fill)", kind: "xyz", url: "https://libmaps.nus.edu.sg/services/1983/{z}/{y}/{x}", bounds: [[1.105, 103.616], [1.490, 104.112]], minZoom: 9, maxNativeZoom: 18, attr: "Historical 1983 Map &copy; NUS Libraries (1:25,000)" },
      { id: "allmaps_sijori_1896", label: "Bodleian 1896 SG, Johor & Batam (1:253k · I.D.W.O. 1140)", kind: "allmaps", url: "https://annotations.allmaps.org/maps/3c58fe8a585d487e", attr: "Bodleian Library / Allmaps (1896)" },
      { id: "allmaps_johor_1893", label: "Bodleian 1893 Johore Territory (1:190k · Full Johor MY)", kind: "allmaps", url: "https://annotations.allmaps.org/maps/ac97c9b1e971a59b", attr: "Bodleian Library / Allmaps (1893)" },
      { id: "allmaps_batam_1842", label: "Bodleian 1842 Riau Strait / Bintan Inset (Small-Scale, ID)", kind: "allmaps", url: "https://annotations.allmaps.org/maps/4a3fea0ea354c14e", attr: "Bodleian Library / Allmaps (1842)" },
      { id: "arcgis_tjpinang_1880", label: "Dutch 1880 Tanjung Pinang / Bintan (ID)", kind: "xyz", url: "https://tiles.arcgis.com/tiles/ZPKsb1Y6tx8eKsag/arcgis/rest/services/Dutch_possessions_on_Tanjing_Pinang_1880/MapServer/tile/{z}/{y}/{x}", bounds: [[0.861, 104.405], [0.968, 104.542]], minZoom: 8, maxNativeZoom: 18, attr: "Dutch 1880 Tanjung Pinang Map (ArcGIS Public)" },
      WAYBACK_2014
    ],
    Kuala_Lumpur: [
      { id: "allmaps_malacca_chart", label: "Leiden 1830 Straits of Malacca Chart (Port Klang / Selangor)", kind: "allmaps", url: "https://annotations.allmaps.org/maps/cbeb387412e84593", attr: "Leiden University Libraries / Allmaps (1830)" },
      { id: "allmaps_selangor_1889", label: "Bodleian 1889 Cameron's Map of Pahang & Selangor (1:315k)", kind: "allmaps", url: "https://annotations.allmaps.org/maps/7f14d3b9f5434fd8", attr: "Bodleian Library / Allmaps (1889)" },
      WAYBACK_2014
    ]
  };

  let SUMMARY = null;
  let REGIMES = [];
  const TILE_CACHE = new Map(); // tileKey -> decoded object
  const MORPH_LOADING = new Map(); // tileKey -> Promise
  const SHORE_CACHE = new Map(); // regionId -> GeoJSON FeatureCollection
  let allmapsLoadPromise = null;

  let map = null;
  let baseTile = null;
  let labelTile = null;
  let histTile = null;
  let shorelineLayer = null;
  let hexLayer = null;

  function applyBasemap(mode) {
    if (!map) return;
    if (baseTile) { try { map.removeLayer(baseTile); } catch (_) {} baseTile = null; }
    if (labelTile) { try { map.removeLayer(labelTile); } catch (_) {} labelTile = null; }
    const cfg = getTileConfig(mode);
    const t = L.tileLayer(cfg.base, {
      attribution: cfg.attr,
      maxNativeZoom: cfg.maxNativeZoom,
      maxZoom: 19
    }).addTo(map);
    let l = null;
    if (cfg.labels) {
      l = L.tileLayer(cfg.labels, {
        attribution: "",
        maxNativeZoom: Math.min(cfg.maxNativeZoom, 16),
        maxZoom: 19,
        opacity: 0.85
      }).addTo(map);
      t.bringToBack();
    }
    if (mode !== "street") {
      let errs = 0, loads = 0, fell = false;
      t.on("tileload", () => { loads++; });
      t.on("tileerror", () => {
        errs++;
        if (!fell && errs >= 4 && loads === 0) {
          fell = true;
          t.setUrl("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
          if (l) { try { map.removeLayer(l); } catch (_) {} l = null; labelTile = null; }
        }
      });
    }
    baseTile = t;
    labelTile = l;
  }

  const STATE = {
    res: 9,
    activeTiles: [], // array of decoded tile objects currently rendered
    loadedR11Keys: new Set(),
    layer: "regime",
    showGrid: true,
    extrude3D: false,
    extrudeScale: 1.4,
    opacity: 0.82,
    basemap: "dark",
    histYear: "off",
    histOpacity: 0.75,
    histAbove: false,
    showShoreline: false,
    regimeFilter: null, // Set<number> or null
    morphFilter: null, // Set<number> (0..11) or null
    expandedRegimes: new Set(), // Set<number> of legend rows showing full description
    hover: null, // { tile, idx }
    selected: null
  };

  function mercX(lon) { return (lon + 180.0) / 360.0; }
  function mercY(lat) {
    const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180.0);
    return 0.5 - Math.log((1.0 + s) / (1.0 - s)) / (4.0 * Math.PI);
  }

  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function shadeRgb(rgb, f) {
    return `rgb(${Math.max(0, Math.min(255, Math.round(rgb[0] * f)))},${Math.max(0, Math.min(255, Math.round(rgb[1] * f)))},${Math.max(0, Math.min(255, Math.round(rgb[2] * f)))})`;
  }
  function lerpRamp(t, stops) {
    const u = Math.max(0, Math.min(1, t));
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1];
      if (u >= a[0] && u <= b[0]) {
        const f = (u - a[0]) / Math.max(1e-6, b[0] - a[0]);
        return [
          Math.round(a[1][0] + f * (b[1][0] - a[1][0])),
          Math.round(a[1][1] + f * (b[1][1] - a[1][1])),
          Math.round(a[1][2] + f * (b[1][2] - a[1][2]))
        ];
      }
    }
    return stops[stops.length - 1][1];
  }

  const RAMP_TAI = [[0, [30, 58, 138]], [0.3, [56, 189, 248]], [0.55, [250, 204, 21]], [0.8, [249, 115, 22]], [1, [220, 38, 38]]];
  const RAMP_SLOPE = [[0, [15, 23, 42]], [0.12, [56, 189, 248]], [0.3, [34, 197, 94]], [0.55, [250, 204, 21]], [0.8, [249, 115, 22]], [1, [220, 38, 38]]];
  const RAMP_ELEV = [[0, [6, 182, 212]], [0.15, [34, 197, 94]], [0.4, [250, 204, 21]], [0.7, [217, 119, 6]], [1, [124, 45, 18]]];
  const RAMP_GSW = [[0, [30, 41, 59]], [0.06, [14, 116, 144]], [0.25, [6, 182, 212]], [0.6, [56, 189, 248]], [1, [224, 242, 254]]];
  const RAMP_HEIGHT = [[0, [51, 65, 85]], [0.15, [14, 165, 233]], [0.35, [250, 204, 21]], [0.65, [249, 115, 22]], [1, [255, 247, 237]]];
  const RAMP_STEP = [[0, [30, 41, 59]], [0.2, [56, 189, 248]], [0.45, [250, 204, 21]], [0.75, [239, 68, 68]], [1, [255, 241, 242]]];
  const RAMP_BCR = [[0, [30, 41, 59]], [0.25, [14, 165, 233]], [0.5, [16, 185, 129]], [0.75, [250, 204, 21]], [1, [220, 38, 38]]];
  const RAMP_ORIENT = [[0, [30, 41, 59]], [0.25, [99, 102, 241]], [0.5, [6, 182, 212]], [0.75, [163, 230, 53]], [1, [250, 204, 21]]];
  const RAMP_AREA = [[0, [30, 41, 59]], [0.25, [59, 130, 246]], [0.5, [20, 184, 166]], [0.75, [250, 204, 21]], [1, [239, 68, 68]]];
  const RAMP_NDIST = [[0, [124, 45, 18]], [0.25, [249, 115, 22]], [0.5, [250, 204, 21]], [0.75, [56, 189, 248]], [1, [30, 58, 138]]];
  const RAMP_ELONG = [[0, [30, 58, 138]], [0.25, [6, 182, 212]], [0.5, [163, 230, 53]], [0.75, [245, 158, 11]], [1, [220, 38, 38]]];

  const MORPH_LAYERS = new Set(["area", "ndist", "elong", "morph_v45"]);

  function getCellRgb(t, i) {
    const lyr = STATE.layer;
    if (lyr === "regime") {
      const r = REGIMES[t.regime[i]];
      return r ? r.rgb : [148, 163, 184];
    }
    if (lyr === "tai") return lerpRamp(t.tai[i] / 100.0, RAMP_TAI);
    if (lyr === "slope") return lerpRamp(Math.min(1, (t.slope10[i] / 10.0) / 14.0), RAMP_SLOPE);
    if (lyr === "step90") return lerpRamp(Math.min(1, (t.step90_10[i] / 10.0) / 22.0), RAMP_STEP);
    if (lyr === "elev") return lerpRamp(Math.min(1, Math.max(0, (t.elev10[i] / 10.0) / 65.0)), RAMP_ELEV);
    if (lyr === "gsw") return lerpRamp(Math.min(1, (t.gsw10[i] / 10.0) / 80.0), RAMP_GSW);
    if (lyr === "height") return lerpRamp(Math.min(1, (t.height10[i] / 10.0) / 35.0), RAMP_HEIGHT);
    if (lyr === "bcr") return lerpRamp(Math.min(1, (t.bcr1000[i] / 10.0) / 45.0), RAMP_BCR);
    if (lyr === "orient") return lerpRamp(Math.max(0, Math.min(1, (100 - t.orient100[i]) / 100.0)), RAMP_ORIENT);
    if (lyr === "area") {
      if (!t.morph || t.bcount[i] === 0) return [30, 41, 59];
      const a = t.morph.areaMed[i];
      if (a <= 0) return [51, 65, 85];
      const u = (Math.log(Math.max(20, Math.min(2500, a))) - Math.log(20)) / (Math.log(2500) - Math.log(20));
      return lerpRamp(u, RAMP_AREA);
    }
    if (lyr === "ndist") {
      if (!t.morph || t.bcount[i] === 0) return [30, 41, 59];
      return lerpRamp(Math.min(1, (t.morph.ndist10[i] / 10.0) / 45.0), RAMP_NDIST);
    }
    if (lyr === "elong") {
      if (!t.morph || t.bcount[i] === 0) return [30, 41, 59];
      return lerpRamp(Math.max(0, Math.min(1, (t.morph.elong100[i] / 100.0 - 0.2) / 0.7)), RAMP_ELONG);
    }
    if (lyr === "morph_v45") {
      if (!t.morph) return [71, 85, 105];
      const mv = t.morph.morphV45[i];
      return (mv < 12 && MORPH_V45_META[mv]) ? MORPH_V45_META[mv].rgb : [71, 85, 105];
    }
    if (lyr === "epoch_flat") {
      const ep = t.epoch[i];
      const slp = t.slope10[i] / 10.0;
      const gsw = t.gsw10[i] / 10.0;
      if (gsw >= 5.0 && (t.bcount[i] > 0 || t.elev10[i] > 5)) return [6, 182, 212]; // Reclaimed post-1984
      if (t.bcount[i] === 0) return [22, 163, 74]; // Unbuilt steep ridge
      if (ep === 0) return slp < 1.5 ? [250, 204, 21] : [180, 83, 9]; // Pre-75 flat vs hilly
      if (ep === 1 || ep === 2) return slp < 1.5 ? [168, 85, 247] : [249, 115, 22]; // Post-75 flat vs hilly
      return [100, 116, 139];
    }
    return [148, 163, 184];
  }

  function cellPassesFilter(t, i) {
    if (STATE.layer === "regime" && STATE.regimeFilter && STATE.regimeFilter.size > 0) {
      if (!STATE.regimeFilter.has(t.regime[i])) return false;
    } else if (STATE.layer !== "morph_v45" && STATE.regimeFilter && STATE.regimeFilter.size > 0) {
      if (!STATE.regimeFilter.has(t.regime[i])) return false;
    }
    if (STATE.layer === "morph_v45" && STATE.morphFilter && STATE.morphFilter.size > 0) {
      if (!t.morph || !STATE.morphFilter.has(t.morph.morphV45[i])) return false;
    }
    return true;
  }

  async function ensureMorphSidecar(tileObj) {
    if (!tileObj || tileObj.morph) return tileObj?.morph || null;
    const meta = SUMMARY?.tiles?.[tileObj.key];
    if (!meta || !meta.morph_file) return null;
    if (MORPH_LOADING.has(tileObj.key)) return MORPH_LOADING.get(tileObj.key);
    const p = (async () => {
      try {
        const resp = await fetch(`${DATA_DIR}/${meta.morph_file}`);
        if (!resp.ok) throw new Error(`HTTP ${resp.status} ${meta.morph_file}`);
        let buf = await resp.arrayBuffer();
        const head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
        if (head[0] === 0x1f && head[1] === 0x8b) {
          const ds = new DecompressionStream("gzip");
          buf = await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer();
        }
        const dv = new DataView(buf);
        const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
        const n = dv.getUint32(8, true);
        if (magic !== "FHM1" || n !== tileObj.n) throw new Error(`FHM1 mismatch for ${tileObj.key}`);
        let off = 16;
        const takeU16 = () => { const a = new Uint16Array(buf.slice(off, off + n * 2)); off += n * 2; return a; };
        const takeU8 = () => { const a = new Uint8Array(buf.slice(off, off + n)); off += n; return a; };
        const mObj = {
          areaMed: takeU16(),
          ndist10: takeU16(),
          elong100: takeU8(),
          comp100: takeU8(),
          swr100: takeU8(),
          morphV45: takeU8()
        };
        tileObj.morph = mObj;
        return mObj;
      } catch (err) {
        console.warn("FHM1 sidecar load failed:", err);
        return null;
      } finally {
        MORPH_LOADING.delete(tileObj.key);
      }
    })();
    MORPH_LOADING.set(tileObj.key, p);
    return p;
  }

  async function ensureActiveMorph() {
    const need = STATE.activeTiles.filter(t => !t.morph && SUMMARY?.tiles?.[t.key]?.morph_file);
    if (need.length === 0) return;
    await Promise.all(need.map(t => ensureMorphSidecar(t)));
    if (hexLayer) hexLayer.redraw();
    if (STATE.selected) updateInspector(STATE.selected, true);
  }

  async function fetchTile(tileKey) {
    if (TILE_CACHE.has(tileKey)) return TILE_CACHE.get(tileKey);
    const meta = SUMMARY.tiles[tileKey];
    if (!meta) throw new Error("Unknown tile: " + tileKey);
    const resp = await fetch(`${DATA_DIR}/${meta.file}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${meta.file}`);
    let buf = await resp.arrayBuffer();
    const head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
    if (head[0] === 0x1f && head[1] === 0x8b) {
      const ds = new DecompressionStream("gzip");
      buf = await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer();
    }
    const dv = new DataView(buf);
    const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magic !== "FHA1") throw new Error("Invalid FHA1 magic: " + magic);
    const res = dv.getUint16(6, true);
    const n = dv.getUint32(8, true);

    let off = 32;
    const takeU32 = () => { const a = new Uint32Array(buf.slice(off, off + n * 4)); off += n * 4; return a; };
    const takeU16 = () => { const a = new Uint16Array(buf.slice(off, off + n * 2)); off += n * 2; return a; };
    const takeI16 = () => { const a = new Int16Array(buf.slice(off, off + n * 2)); off += n * 2; return a; };
    const takeU8 = () => { const a = new Uint8Array(buf.slice(off, off + n)); off += n; return a; };

    const h3Hi = takeU32();
    const h3Lo = takeU32();
    const regime = takeU8();
    const tai = takeU8();
    const epoch = takeU8();
    const zone = takeU8();
    const elev10 = takeI16();
    const slope10 = takeU16();
    const step90_10 = takeU16();
    const macroSlope10 = takeU16();
    const gsw10 = takeU16();
    const height10 = takeU16();
    const bcr1000 = takeU16();
    const bcount = takeU16();
    const orient100 = takeU8();
    const post75_100 = takeU8();

    const polyMX = new Float32Array(n * 6);
    const polyMY = new Float32Array(n * 6);
    const cenLat = new Float32Array(n);
    const cenLon = new Float32Array(n);
    const h3Str = new Array(n);

    let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
    for (let i = 0; i < n; i++) {
      const hs = (h3Hi[i] >>> 0).toString(16).padStart(7, "0") + (h3Lo[i] >>> 0).toString(16).padStart(8, "0");
      h3Str[i] = hs;
      const bnd = h3.cellToBoundary(hs);
      let sLa = 0, sLo = 0;
      const base = i * 6;
      for (let v = 0; v < 6; v++) {
        const la = bnd[v][0], lo = bnd[v][1];
        sLa += la; sLo += lo;
        polyMX[base + v] = mercX(lo);
        polyMY[base + v] = mercY(la);
      }
      const cLa = sLa / 6, cLo = sLo / 6;
      cenLat[i] = cLa; cenLon[i] = cLo;
      if (cLa < minLat) minLat = cLa; if (cLa > maxLat) maxLat = cLa;
      if (cLo < minLon) minLon = cLo; if (cLo > maxLon) maxLon = cLo;
    }

    // Painter's-algorithm north-to-south static draw order for 3D extrusion
    const drawOrder = new Int32Array(n);
    for (let i = 0; i < n; i++) drawOrder[i] = i;
    drawOrder.sort((a, b) => cenLat[b] - cenLat[a]);

    // 64x64 spatial hash for fast hover/click hit testing
    const GS = 64;
    const grid = new Array(GS * GS);
    const laSpan = Math.max(1e-6, maxLat - minLat);
    const loSpan = Math.max(1e-6, maxLon - minLon);
    for (let i = 0; i < n; i++) {
      const gx = Math.min(GS - 1, Math.max(0, Math.floor(((cenLon[i] - minLon) / loSpan) * GS)));
      const gy = Math.min(GS - 1, Math.max(0, Math.floor(((cenLat[i] - minLat) / laSpan) * GS)));
      const k = gy * GS + gx;
      if (!grid[k]) grid[k] = [];
      grid[k].push(i);
    }

    const obj = {
      key: tileKey, res, n, h3Str, regime, tai, epoch, zone,
      elev10, slope10, step90_10, macroSlope10, gsw10, height10, bcr1000, bcount, orient100, post75_100,
      polyMX, polyMY, cenLat, cenLon, drawOrder,
      grid, GS, minLat, maxLat, minLon, maxLon, laSpan, loSpan,
      morph: null
    };
    TILE_CACHE.set(tileKey, obj);
    if (meta.morph_file && (MORPH_LAYERS.has(STATE.layer) || tileKey === "res9")) {
      ensureMorphSidecar(obj).then(() => { if (hexLayer) hexLayer.redraw(); });
    }
    return obj;
  }

  // Custom high-FPS Leaflet Canvas Layer supporting multi-tile Res-11 + 3D Height Extrusion
  const FineH3Layer = L.Layer.extend({
    onAdd(m) {
      this._map = m;
      this._canvas = L.DomUtil.create("canvas", "leaflet-layer");
      this._canvas.style.pointerEvents = "none";
      this._canvas.style.zIndex = "5";
      m.getPanes().overlayPane.appendChild(this._canvas);
      m.on("moveend zoomend resize", this._reset, this);
      this._reset();
    },
    onRemove(m) {
      m.getPanes().overlayPane.removeChild(this._canvas);
      m.off("moveend zoomend resize", this._reset, this);
    },
    _reset() {
      const size = this._map.getSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const topLeft = this._map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this._canvas, topLeft);
      this._canvas.width = Math.round(size.x * dpr);
      this._canvas.height = Math.round(size.y * dpr);
      this._canvas.style.width = size.x + "px";
      this._canvas.style.height = size.y + "px";
      this.redraw();
    },
    redraw() {
      if (!this._map || !this._canvas) return;
      const ctx = this._canvas.getContext("2d");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = this._map.getSize();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);
      if (!STATE.showGrid || STATE.activeTiles.length === 0) return;

      const zoom = this._map.getZoom();
      const worldSize = 256 * Math.pow(2, zoom);
      const topLeftPx = this._map.getPixelBounds().min;
      const bnd = this._map.getBounds().pad(0.08);
      const vS = bnd.getSouth(), vN = bnd.getNorth(), vW = bnd.getWest(), vE = bnd.getEast();
      const extrude = STATE.extrude3D;
      const pxPerM = extrude ? Math.max(0.25, Math.min(3.5, Math.pow(2, zoom - 12.2))) * STATE.extrudeScale : 0;
      const strokeAlpha = zoom >= 13 ? 0.35 : (zoom >= 11 ? 0.18 : 0.0);

      ctx.globalAlpha = STATE.opacity;
      const sx = new Float32Array(6);
      const sy = new Float32Array(6);

      for (const t of STATE.activeTiles) {
        const order = t.drawOrder;
        const n = t.n;
        for (let k = 0; k < n; k++) {
          const i = extrude ? order[k] : k;
          const cla = t.cenLat[i], clo = t.cenLon[i];
          if (cla < vS || cla > vN || clo < vW || clo > vE) continue;
          if (!cellPassesFilter(t, i)) continue;

          const base = i * 6;
          for (let v = 0; v < 6; v++) {
            sx[v] = t.polyMX[base + v] * worldSize - topLeftPx.x;
            sy[v] = t.polyMY[base + v] * worldSize - topLeftPx.y;
          }
          const rgb = getCellRgb(t, i);
          const hM = extrude ? (t.height10[i] / 10.0) : 0;
          const lift = extrude && hM > 0.3 ? Math.min(180, hM * pxPerM) : 0;

          if (lift > 1.2) {
            // Draw visible south-facing vertical prism walls
            let ySum = 0;
            for (let v = 0; v < 6; v++) ySum += sy[v];
            const cy = ySum / 6;
            for (let v = 0; v < 6; v++) {
              const nv = (v + 1) % 6;
              if ((sy[v] + sy[nv]) * 0.5 >= cy - 0.5) {
                const dx = sx[nv] - sx[v];
                const shade = dx >= 0 ? 0.62 : 0.78;
                ctx.fillStyle = shadeRgb(rgb, shade);
                ctx.beginPath();
                ctx.moveTo(sx[v], sy[v]);
                ctx.lineTo(sx[nv], sy[nv]);
                ctx.lineTo(sx[nv], sy[nv] - lift);
                ctx.lineTo(sx[v], sy[v] - lift);
                ctx.closePath();
                ctx.fill();
              }
            }
          }

          ctx.fillStyle = lift > 1.2 ? shadeRgb(rgb, 1.08) : `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
          ctx.beginPath();
          ctx.moveTo(sx[0], sy[0] - lift);
          for (let v = 1; v < 6; v++) ctx.lineTo(sx[v], sy[v] - lift);
          ctx.closePath();
          ctx.fill();

          if (strokeAlpha > 0) {
            ctx.strokeStyle = `rgba(15,23,42,${strokeAlpha})`;
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }
      }

      // Highlight selected / hovered hex
      ctx.globalAlpha = 1.0;
      for (const pick of [STATE.hover, STATE.selected]) {
        if (!pick || !pick.tile) continue;
        const t = pick.tile, i = pick.idx;
        const base = i * 6;
        const hM = extrude ? (t.height10[i] / 10.0) : 0;
        const lift = extrude && hM > 0.3 ? Math.min(180, hM * pxPerM) : 0;
        ctx.beginPath();
        for (let v = 0; v < 6; v++) {
          const px = t.polyMX[base + v] * worldSize - topLeftPx.x;
          const py = t.polyMY[base + v] * worldSize - topLeftPx.y - lift;
          if (v === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = pick === STATE.selected ? "#ffffff" : "#38bdf8";
        ctx.lineWidth = pick === STATE.selected ? 2.4 : 1.7;
        ctx.stroke();
      }
    }
  });

  function hitTest(latlng) {
    const la = latlng.lat, lo = latlng.lng;
    let best = null, bestD2 = 1e9;
    // Edge length squared tolerance in degrees^2
    const maxD2 = STATE.res === 11 ? 3.5e-7 : (STATE.res === 10 ? 1.8e-6 : 9e-6);
    for (const t of STATE.activeTiles) {
      if (la < t.minLat - 0.01 || la > t.maxLat + 0.01 || lo < t.minLon - 0.01 || lo > t.maxLon + 0.01) continue;
      const gx = Math.min(t.GS - 1, Math.max(0, Math.floor(((lo - t.minLon) / t.loSpan) * t.GS)));
      const gy = Math.min(t.GS - 1, Math.max(0, Math.floor(((la - t.minLat) / t.laSpan) * t.GS)));
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx, ny = gy + dy;
          if (nx < 0 || ny < 0 || nx >= t.GS || ny >= t.GS) continue;
          const bucket = t.grid[ny * t.GS + nx];
          if (!bucket) continue;
          for (let j = 0; j < bucket.length; j++) {
            const i = bucket[j];
            const d2 = (t.cenLat[i] - la) ** 2 + (t.cenLon[i] - lo) ** 2;
            if (d2 < bestD2 && d2 < maxD2) {
              bestD2 = d2;
              best = { tile: t, idx: i };
            }
          }
        }
      }
    }
    return best;
  }

  const LAYER_PROVENANCE = {
    regime: {
      source: "FABDEM 30 m + JRC GSW 30 m + GBA footprints + GHSL R2023A",
      transform: "Deterministic 6-tier precedence rule (zero ML); see Sources & Symbology for mixed-cause caveats.",
      symbology: "Discrete 6-class palette; click legend items to cross-filter."
    },
    tai: {
      source: "All 4 open datasets (composite index, 0–100 integer)",
      transform: "Recl (0–35) + Flat-in-Hills (0–25) + Vert-on-Flat (0–25) + Grid (0–15).",
      symbology: "Linear ramp: 0 #1e3a8a → 30 #38bdf8 → 55 #facc15 → 80 #f97316 → 100 #dc2626."
    },
    slope: {
      source: "FABDEM v1-2 30 m bare-earth DTM",
      transform: "Central-difference gradient with lat-corrected dx = 30.87·cos(lat) m.",
      symbology: "Clamped 0°–14°: #0f172a → #38bdf8 → #22c55e → #facc15 → #f97316 → #dc2626."
    },
    step90: {
      source: "FABDEM v1-2 30 m bare-earth DTM",
      transform: "3×3 pixel max−min elevation range (~90 m breakline / scarp relief).",
      symbology: "Clamped 0–22 m: #1e293b → #38bdf8 → #facc15 → #ef4444 → #fff1f2."
    },
    elev: {
      source: "FABDEM v1-2 30 m bare-earth DTM",
      transform: "Nearest-pixel centroid elevation quantized to 0.1 m (int16).",
      symbology: "Clamped 0–65 m: #06b6d4 → #22c55e → #facc15 → #d97706 → #7c2d12."
    },
    gsw: {
      source: "JRC Global Surface Water v1.4 (30 m, 1984–2021)",
      transform: "Historical surface-water occurrence% (1984–2021); ≥5% marks post-1984 reclamation as well as riverbanks, tidal zones, and former ponds.",
      symbology: "Clamped 0%–80%: #1e293b → #0e7490 → #06b6d4 → #38bdf8 → #e0f2fe."
    },
    epoch_flat: {
      source: "GHSL R2023A (Res-8 parent) × FABDEM 30 m slope × JRC GSW",
      transform: "Splits Pre-1975 vs. Post-1975 built fabric at 1.5° slope (GSW ≥5% overrides).",
      symbology: "Categorical 6-state matrix: Cyan Recl, Purple/Orange Post, Yellow/Brown Pre."
    },
    height: {
      source: "GlobalBuildingAtlas LoD1 (imputed; 3.2 m fallback)",
      transform: "Unweighted mean building height per H3 cell quantized to 0.1 m.",
      symbology: "Clamped 0–35 m: #334155 → #0ea5e9 → #facc15 → #f97316 → #fff7ed."
    },
    bcr: {
      source: "GlobalBuildingAtlas LoD1 (all 11 regions, FHA1)",
      transform: "Sum of footprint areas ÷ average H3 hex area (Sparseness = 100% − BCR).",
      symbology: "Clamped 0%–45%: #1e293b → #0ea5e9 → #10b981 → #facc15 → #dc2626."
    },
    orient: {
      source: "GlobalBuildingAtlas LoD1 (all 11 regions, FHA1)",
      transform: "4-fold axial orientation rigidity = (1 − entropy) × 100% (100% = rigid grid).",
      symbology: "0%–100%: #1e293b → #6366f1 → #06b6d4 → #a3e635 → #facc15."
    },
    area: {
      source: "momepy_building_local.pq (FHM1 sidecar: SIJORI & KL/Port Klang)",
      transform: "Median building footprint area per H3 cell (m²).",
      symbology: "Log-scaled 20–2,500 m²: #1e293b → #3b82f6 → #14b8a6 → #facc15 → #ef4444."
    },
    ndist: {
      source: "momepy_building_local.pq (FHM1 sidecar: SIJORI & KL/Port Klang)",
      transform: "Median 1st-order neighbour distance between adjacent building footprints (momepy, m).",
      symbology: "0–45 m: tight #7c2d12 → #f97316 → #facc15 → open #38bdf8 → #1e3a8a."
    },
    elong: {
      source: "momepy_building_local.pq (FHM1 sidecar: SIJORI & KL/Port Klang)",
      transform: "Median building elongation (0 = square/circular, 1 = narrow slab).",
      symbology: "0.20–0.90: #1e3a8a → #06b6d4 → #a3e635 → #f59e0b → #dc2626."
    },
    morph_v45: {
      source: "Frozen Release v4.5 GNN (read-only GUA4, parent H3 Res-8)",
      transform: "Global 12-class morphotype assignment joined via parent Res-8 cell.",
      symbology: "Exact Singapore URA-inspired M0–M11 palette; click legend to cross-filter."
    }
  };

  function explainCellClassification(t, i) {
    const regId = t.regime[i];
    const elev = t.elev10[i] / 10.0;
    const slp = t.slope10[i] / 10.0;
    const step = t.step90_10[i] / 10.0;
    const mac = t.macroSlope10[i] / 10.0;
    const fanom = mac - slp;
    const gsw = t.gsw10[i] / 10.0;
    const h = t.height10[i] / 10.0;
    const bcr = t.bcr1000[i] / 1000.0;
    const ent = t.orient100[i] / 100.0;
    const bc = t.bcount[i];
    const isBuilt = bc >= 1;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    const sRecl = isBuilt
      ? clamp(gsw / 40.0, 0, 1) * 35.0
      : (elev > 0.5 && gsw >= 5.0 && gsw < 85.0 ? clamp(gsw / 50.0, 0, 1) * 35.0 : 0);
    const sFlat = clamp((fanom + 0.2) / 3.0, 0, 1) * clamp((2.5 - slp) / 2.5, 0, 1) * 25.0;
    const sVert = clamp((h - 3.5) / 14.0, 0, 1) * clamp((4.0 - slp) / 4.0, 0, 1) * 25.0;
    const sGrid = (isBuilt && bc >= 2)
      ? clamp((0.55 - ent) / 0.35, 0, 1) * clamp((2.5 - slp) / 2.5, 0, 1) * 15.0
      : 0;

    const epname = EPOCH_NAMES[t.epoch[i]] || "N/A";
    const p1Reason = gsw >= 5.0
      ? `P1: JRC Water ${gsw.toFixed(1)}% ≥ 5% (post-1984 reclamation, riverbank, or pond)`
      : `P1: Low Flat Coast (Slope ${slp.toFixed(1)}° < 1.5°, Elev ${elev.toFixed(1)} m ≤ 7.5 m, <2.2 km sea — pre-1984 fill or natural plain)`;
    const reasons = {
      0: p1Reason,
      1: `P2: Post-75 Flat Pad (${slp.toFixed(1)}°, ΔZ90 ${step.toFixed(1)} m, Δ ${fanom >= 0 ? "+" : ""}${fanom.toFixed(1)}°)`,
      2: `P3: Steep Built / Terrace (${slp.toFixed(1)}°, ΔZ90 ${step.toFixed(1)} m, H ${h.toFixed(1)} m)`,
      3: `P4: Sloped Low-Rise (${slp.toFixed(1)}° ≥ 1.6°, H ${h.toFixed(1)} m < 8.5 m)`,
      4: `P5: Lowland / Fallback (${epname}, Slope ${slp.toFixed(1)}°)`,
      5: `P6: Steep Sparse / Unbuilt (${slp.toFixed(1)}°, BCR ${(bcr * 100).toFixed(1)}%)`
    };
    return {
      reason: reasons[regId] || "Classified by deterministic rule",
      parts: { recl: sRecl.toFixed(1), flat: sFlat.toFixed(1), vert: sVert.toFixed(1), grid: sGrid.toFixed(1) }
    };
  }

  function updateInspector(pick, isClick) {
    const box = document.getElementById("inspectorBody");
    const rLbl = document.getElementById("inspRes");
    const tip = document.getElementById("hoverTip");
    if (!pick) {
      tip.classList.add("hidden");
      return;
    }
    const t = pick.tile, i = pick.idx;
    const reg = REGIMES[t.regime[i]] || { short: "Unknown", color: "#94a3b8" };
    const elev = (t.elev10[i] / 10).toFixed(1);
    const slp = (t.slope10[i] / 10).toFixed(2);
    const step = (t.step90_10[i] / 10).toFixed(1);
    const mac = (t.macroSlope10[i] / 10).toFixed(2);
    const fanom = ((t.macroSlope10[i] - t.slope10[i]) / 10).toFixed(2);
    const gsw = (t.gsw10[i] / 10).toFixed(1);
    const h = (t.height10[i] / 10).toFixed(1);
    const bcr = (t.bcr1000[i] / 10).toFixed(1);
    const ent = (t.orient100[i] / 100).toFixed(2);
    const p75 = t.post75_100[i] === 255 ? "N/A" : `${t.post75_100[i]}%`;
    const zname = ZONE_NAMES[t.zone[i]] || "Other";
    const epname = EPOCH_NAMES[t.epoch[i]] || "N/A";

    tip.classList.remove("hidden");
    tip.innerHTML = `<span style="color:${reg.color}">●</span> <b>${reg.short}</b> · ${zname}<br/>Elev ${elev}m · Slope ${slp}° · ΔZ90 ${step}m · GSW ${gsw}% · TAI ${t.tai[i]}`;

    if (isClick || !STATE.selected) {
      const trace = explainCellClassification(t, i);
      const m = t.morph;
      let morphHtml = "";
      if (m) {
        const mv = m.morphV45[i];
        const mm = mv < 12 ? MORPH_V45_META[mv] : null;
        const mBadge = mm
          ? `<div class="mt-1 flex items-center gap-1.5 text-[9.5px] font-semibold text-[var(--fg)]"><span class="inline-block w-2.5 h-2.5 rounded-xs shrink-0" style="background:${mm.color}"></span>${mm.code}: ${mm.short}</div>`
          : "";
        morphHtml = `<div class="mt-1.5 pt-1 border-t border-[var(--border)]/60 grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[9.5px]">
          <div>Area med: <b class="text-[var(--fg)]">${m.areaMed[i] > 0 ? m.areaMed[i].toLocaleString() + " m²" : "—"}</b></div>
          <div>Spacing: <b class="text-[var(--fg)]">${m.ndist10[i] > 0 ? (m.ndist10[i] / 10).toFixed(1) + " m" : "—"}</b></div>
          <div>Elong: <b class="text-[var(--fg)]">${t.bcount[i] > 0 ? (m.elong100[i] / 100).toFixed(2) : "—"}</b></div>
          <div>Compact: <b class="text-[var(--fg)]">${t.bcount[i] > 0 ? (m.comp100[i] / 100).toFixed(2) : "—"}</b></div>
          <div>Shared W: <b class="text-[var(--fg)]">${t.bcount[i] > 0 ? m.swr100[i] + "%" : "—"}</b></div>
          <div>Grid Rig: <b class="text-[var(--fg)]">${(100 - t.orient100[i])}%</b></div>
        </div>${mBadge}`;
      }
      rLbl.textContent = `H3 Res-${t.res} · ${t.h3Str[i].slice(0, 10)}…`;
      box.innerHTML = `
        <div class="flex items-center gap-1.5 font-bold text-[var(--fg)]"><span class="inline-block w-2.5 h-2.5 rounded-sm" style="background:${reg.color}"></span>${reg.short}</div>
        <div class="text-[10px] text-[var(--muted)]">${zname} · ${epname}</div>
        <div class="mt-1 px-1.5 py-1 rounded bg-[var(--card)] border border-[var(--border)] text-[9.5px] font-mono text-cyan-300 leading-snug">${trace.reason}</div>
        <div class="grid grid-cols-2 gap-x-2 gap-y-1 mt-1.5 font-mono text-[10.5px]">
          <div>Elev: <b class="text-[var(--fg)]">${elev} m</b></div>
          <div>TAI: <b class="text-cyan-400">${t.tai[i]}/100</b></div>
          <div>Slope 30m: <b class="text-[var(--fg)]">${slp}°</b></div>
          <div>1km Macro: <b class="text-[var(--fg)]">${mac}°</b></div>
          <div>ΔZ 90m: <b class="text-[var(--fg)]">${step} m</b></div>
          <div>Flat Anom: <b class="${parseFloat(fanom) > 0.5 ? 'text-purple-400' : 'text-[var(--fg)]'}">${parseFloat(fanom) >= 0 ? '+' : ''}${fanom}°</b></div>
          <div>GSW Water: <b class="${parseFloat(gsw) >= 5 ? 'text-cyan-400' : 'text-[var(--fg)]'}">${gsw}%</b></div>
          <div>Post-75%: <b class="text-[var(--fg)]">${p75}</b></div>
          <div>Height: <b class="text-[var(--fg)]">${h} m</b></div>
          <div>BCR: <b class="text-[var(--fg)]">${bcr}%</b></div>
          <div>Bldgs: <b class="text-[var(--fg)]">${t.bcount[i]}</b></div>
          <div>Orient Ent: <b class="text-[var(--fg)]">${ent}</b></div>
        </div>
        ${morphHtml}
        <div class="mt-1.5 pt-1 border-t border-[var(--border)]/60 text-[9px] font-mono text-[var(--muted)]">TAI parts: Recl <b class="text-cyan-300">${trace.parts.recl}</b> + Flat <b class="text-purple-300">${trace.parts.flat}</b> + Vert <b class="text-amber-300">${trace.parts.vert}</b> + Grid <b class="text-emerald-300">${trace.parts.grid}</b></div>`;
    }
  }

  function announce(msg) {
    const el = document.getElementById("liveStatus");
    if (el) el.textContent = msg;
  }

  function updateHud() {
    const hud = document.getElementById("hudStats");
    const total = STATE.activeTiles.reduce((s, t) => s + t.n, 0);
    const edge = STATE.res === 11 ? "~25 m" : (STATE.res === 10 ? "~66 m" : "~174 m");
    hud.textContent = `Res-${STATE.res} (${edge}) · ${total.toLocaleString()} hexes · ${STATE.activeTiles.length} tile${STATE.activeTiles.length === 1 ? "" : "s"}`;
  }

  function renderLegend() {
    const box = document.getElementById("legendBox");
    const title = document.getElementById("legendTitle");
    const reset = document.getElementById("btnResetFilter");
    const hasFilter = (STATE.layer === "morph_v45")
      ? (STATE.morphFilter && STATE.morphFilter.size > 0)
      : (STATE.regimeFilter && STATE.regimeFilter.size > 0);
    reset.classList.toggle("hidden", !hasFilter);

    if (STATE.layer === "regime") {
      title.textContent = `${REGIMES.length} Regimes (click to isolate)`;
      const expandable = REGIMES.filter(r => r.desc.length > 62);
      const allExpanded = expandable.length > 0 && expandable.every(r => STATE.expandedRegimes.has(r.id));
      const toggleAllHtml = expandable.length > 0
        ? `<div class="flex justify-end"><button type="button" id="btnToggleAllRegimeDesc" class="text-[9.5px] font-mono text-sky-400 hover:underline cursor-pointer">${allExpanded ? "Collapse all details ▴" : "Expand all details ▾"}</button></div>`
        : "";
      box.innerHTML = toggleAllHtml + REGIMES.map(r => {
        const active = STATE.regimeFilter && STATE.regimeFilter.has(r.id);
        const dim = STATE.regimeFilter && STATE.regimeFilter.size > 0 && !active;
        const canExpand = r.desc.length > 62;
        const isExp = STATE.expandedRegimes.has(r.id);
        const descText = (isExp || !canExpand) ? r.desc : `${r.desc.slice(0, 62)}…`;
        const descId = `reg-desc-${r.id}`;
        const expBtn = canExpand
          ? `<button type="button" data-reg-expand="${r.id}" aria-expanded="${isExp}" aria-controls="${descId}" aria-label="${isExp ? "Collapse" : "Expand"} ${r.short} description" class="shrink-0 px-1 py-0.5 rounded text-[9px] font-mono text-sky-400 hover:bg-sky-500/15 cursor-pointer whitespace-nowrap">${isExp ? "Less ▴" : "More ▾"}</button>`
          : "";
        return `<div class="leg-item w-full flex items-start gap-1.5 px-2 py-1 rounded border border-[var(--border)] bg-[var(--muted-bg)] ${active ? "active" : ""} ${dim ? "dim" : ""}">
          <button type="button" data-reg="${r.id}" aria-pressed="${Boolean(active)}" title="${r.desc}" class="flex-1 min-w-0 text-left flex items-start gap-2 cursor-pointer">
            <span class="mt-0.5 shrink-0 w-3 h-3 rounded-sm" style="background:${r.color}"></span>
            <span class="text-[10.5px] leading-tight min-w-0 break-words"><b class="text-[var(--fg)]">${r.short}</b><br/><span id="${descId}" class="text-[9.5px] text-[var(--muted)]">${descText}</span></span>
          </button>
          ${expBtn}
        </div>`;
      }).join("");
      const btnAll = document.getElementById("btnToggleAllRegimeDesc");
      if (btnAll) {
        btnAll.addEventListener("click", () => {
          if (allExpanded) STATE.expandedRegimes.clear();
          else expandable.forEach(r => STATE.expandedRegimes.add(r.id));
          renderLegend();
        });
      }
      box.querySelectorAll("button[data-reg]").forEach(b => {
        b.addEventListener("click", () => {
          const id = parseInt(b.dataset.reg, 10);
          if (!STATE.regimeFilter) STATE.regimeFilter = new Set([id]);
          else if (STATE.regimeFilter.has(id)) {
            STATE.regimeFilter.delete(id);
            if (STATE.regimeFilter.size === 0) STATE.regimeFilter = null;
          } else {
            STATE.regimeFilter.add(id);
          }
          renderLegend();
          hexLayer.redraw();
        });
      });
      box.querySelectorAll("button[data-reg-expand]").forEach(b => {
        b.addEventListener("click", () => {
          const id = parseInt(b.dataset.regExpand, 10);
          if (STATE.expandedRegimes.has(id)) STATE.expandedRegimes.delete(id);
          else STATE.expandedRegimes.add(id);
          renderLegend();
        });
      });
    } else if (STATE.layer === "morph_v45") {
      title.textContent = "v4.5 Morphotypes (click to filter)";
      const hasMorph = Boolean(SUMMARY?.tiles?.res9?.morph_file);
      if (!hasMorph) {
        box.innerHTML = `<div class="p-2 rounded border border-amber-500/40 bg-amber-500/10 text-[9.5px] text-amber-200">Detailed FHM1 morphometrics &amp; v4.5 overlay are currently built for <b>Singapore / SIJORI (SG, Johor MY, Batam–Riau ID)</b> and <b>Kuala Lumpur / Port Klang (MY)</b>.</div>`;
      } else {
        box.innerHTML = MORPH_V45_META.map(m => {
          const active = STATE.morphFilter && STATE.morphFilter.has(m.id);
          const dim = STATE.morphFilter && STATE.morphFilter.size > 0 && !active;
          return `<button type="button" data-morph="${m.id}" aria-pressed="${Boolean(active)}" title="${m.desc}" class="leg-item w-full text-left flex items-center gap-2 px-2 py-1 rounded border border-[var(--border)] bg-[var(--muted-bg)] cursor-pointer ${active ? "active" : ""} ${dim ? "dim" : ""}">
            <span class="shrink-0 w-3 h-3 rounded-xs" style="background:${m.color}"></span>
            <span class="text-[10px] leading-tight truncate"><b class="text-[var(--fg)]">${m.code}</b> · ${m.short}</span>
          </button>`;
        }).join("");
        box.querySelectorAll("button[data-morph]").forEach(b => {
          b.addEventListener("click", () => {
            const id = parseInt(b.dataset.morph, 10);
            if (!STATE.morphFilter) STATE.morphFilter = new Set([id]);
            else if (STATE.morphFilter.has(id)) {
              STATE.morphFilter.delete(id);
              if (STATE.morphFilter.size === 0) STATE.morphFilter = null;
            } else {
              STATE.morphFilter.add(id);
            }
            renderLegend();
            hexLayer.redraw();
          });
        });
      }
    } else if (STATE.layer === "epoch_flat") {
      title.textContent = "Epoch × Flatness";
      const items = [
        ["#06b6d4", "GSW Water ≥5% (Recl. / Water-Edge)"],
        ["#a855f7", "Post-1975 Flat (<1.5°) — Graded or Plain"],
        ["#f97316", "Post-1975 Sloping (≥1.5°)"],
        ["#facc15", "Pre-1975 Flat (<1.5°)"],
        ["#b45309", "Pre-1975 Sloping (≥1.5°)"],
        ["#16a34a", "Unbuilt Steep Sparse Context"]
      ];
      box.innerHTML = items.map(([c, l]) => `<div class="flex items-center gap-2 px-2 py-0.5 text-[10.5px]"><span class="w-3 h-3 rounded-sm shrink-0" style="background:${c}"></span><span>${l}</span></div>`).join("");
    } else {
      const meta = {
        tai: ["Topographic Artificiality Proxy (0–100)", "linear-gradient(90deg,#1e3a8a,#38bdf8,#facc15,#f97316,#dc2626)", "0 (Lower Contrast)", "100 (Higher Contrast)"],
        slope: ["Bare-Earth Slope (°)", "linear-gradient(90deg,#0f172a,#38bdf8,#22c55e,#facc15,#f97316,#dc2626)", "0° Flat", "14°+ Steep"],
        step90: ["90 m Elevation Step (ΔZ)", "linear-gradient(90deg,#1e293b,#38bdf8,#facc15,#ef4444,#fff1f2)", "0 m Flat", "22+ m Scarp"],
        elev: ["Bare-Earth Elevation (m)", "linear-gradient(90deg,#06b6d4,#22c55e,#facc15,#d97706,#7c2d12)", "0 m Sea", "65+ m Hill"],
        gsw: ["JRC GSW 1984–2021 (%)", "linear-gradient(90deg,#1e293b,#0e7490,#06b6d4,#38bdf8,#e0f2fe)", "0% Land", "80%+ Sea"],
        height: ["Mean Building Height (m)", "linear-gradient(90deg,#334155,#0ea5e9,#facc15,#f97316,#fff7ed)", "0 m", "35+ m"],
        bcr: ["Building Coverage (BCR %)", "linear-gradient(90deg,#1e293b,#0ea5e9,#10b981,#facc15,#dc2626)", "0% Sparse", "45%+ Dense"],
        orient: ["Grid Alignment (Rigidity %)", "linear-gradient(90deg,#1e293b,#6366f1,#06b6d4,#a3e635,#facc15)", "0% Organic", "100% Grid"],
        area: ["Median Footprint Area (m²)", "linear-gradient(90deg,#1e293b,#3b82f6,#14b8a6,#facc15,#ef4444)", "20 m²", "2,500+ m²"],
        ndist: ["Inter-Building Spacing (m)", "linear-gradient(90deg,#7c2d12,#f97316,#facc15,#38bdf8,#1e3a8a)", "0 m Tight", "45+ m Open"],
        elong: ["Building Elongation (0–1)", "linear-gradient(90deg,#1e3a8a,#06b6d4,#a3e635,#f59e0b,#dc2626)", "0.2 Compact", "0.9 Slab"]
      }[STATE.layer];
      title.textContent = meta[0];
      const noSidecarNote = (MORPH_LAYERS.has(STATE.layer) && !SUMMARY?.tiles?.res9?.morph_file)
        ? `<div class="mt-1.5 p-1.5 rounded border border-amber-500/40 bg-amber-500/10 text-[9.5px] text-amber-200">Built for SIJORI (SG/MY/ID) &amp; KL/Port Klang (MY).</div>`
        : "";
      box.innerHTML = `<div class="h-3 rounded" style="background:${meta[1]}"></div><div class="flex justify-between text-[10px] font-mono text-[var(--muted)]"><span>${meta[2]}</span><span>${meta[3]}</span></div>${noSidecarNote}`;
    }

    const provBox = document.getElementById("layerProvenance");
    const pv = LAYER_PROVENANCE[STATE.layer];
    if (provBox && pv) {
      provBox.innerHTML = `<div><b class="text-[var(--fg)]">Source:</b> ${pv.source}</div><div><b class="text-[var(--fg)]">Derivation:</b> ${pv.transform}</div><div><b class="text-[var(--fg)]">Symbology:</b> ${pv.symbology}</div>`;
    }
  }

  function renderCrossBorderStats() {
    if (!SUMMARY) return;
    const key = `res${STATE.res}`;
    const st = SUMMARY.stats[key] || SUMMARY.stats.res10 || SUMMARY.stats.res9;
    const zoneCandidates = (ACTIVE_REGION && ACTIVE_REGION.zone_names)
      ? ACTIVE_REGION.zone_names.slice(0, 3)
      : ["Singapore", "Johor / Malaysia", "Riau / Indonesia"];
    const zones = zoneCandidates.filter(z => st[z]);
    const box = document.getElementById("crossBorderBox");
    let html = `<div class="text-[10px] text-[var(--muted)]">Active scale: <b class="text-[var(--fg)]">H3 Res-${STATE.res}</b> (built cells)</div>`;
    html += `<div class="space-y-2">`;
    for (const zn of zones) {
      const d = st[zn];
      const segs = d.regime_pct.map((p, idx) => {
        if (p < 0.8) return "";
        return `<rect x="0" y="0" width="0" height="12" fill="${REGIMES[idx].color}" />`;
      });
      // Build stacked SVG cleanly
      let x = 0, rects = "";
      d.regime_pct.forEach((p, idx) => {
        if (p <= 0) return;
        const w = (p / 100) * 260;
        rects += `<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="14" fill="${REGIMES[idx].color}"><title>${REGIMES[idx].short}: ${p.toFixed(1)}%</title></rect>`;
        x += w;
      });
      const pctEng = d.pct_eng_0_1 ?? d.pct_eng_0_1_2;
      const pctNat = d.pct_natural_3 ?? d.pct_natural_4;
      html += `<div>
        <div class="flex justify-between text-[10.5px] font-semibold"><span>${zn}</span><span class="font-mono text-cyan-400" title="TAI mean and combined share of R0 (Water-Edge/Low Coast) + R1 (Post-75 Flat Pad)">TAI ${d.mean_tai} · R0+R1 ${pctEng}%</span></div>
        <svg viewBox="0 0 260 14" class="w-full h-3.5 rounded overflow-hidden mt-0.5">${rects}</svg>
        <div class="flex justify-between text-[9.5px] font-mono text-[var(--muted)] mt-0.5"><span>GSW≥5%: ${d.pct_reclaimed_gsw5}%</span><span>Sloped: ${pctNat}%</span><span>Slp ${d.mean_slope}°</span></div>
      </div>`;
    }
    html += `</div>`;
    // Pre-1975 vs Post-1975 table
    html += `<table class="w-full text-[9.5px] font-mono mt-2 border-t border-[var(--border)] pt-1.5">
      <thead><tr class="text-[var(--muted)]"><th class="text-left py-1">Zone</th><th class="text-right">Pre75 Flat</th><th class="text-right">Post75 Flat</th><th class="text-right">Post75 TAI</th></tr></thead>
      <tbody>${zones.map(zn => {
        const d = st[zn];
        return `<tr class="border-t border-[var(--border)]/50"><td class="py-0.5 font-sans font-semibold">${zn.split(" ")[0]}</td><td class="text-right">${d.pre75_flat_pct ?? "—"}%</td><td class="text-right text-purple-400">${d.post75_flat_pct ?? "—"}%</td><td class="text-right text-cyan-400">${d.post75_tai ?? "—"}</td></tr>`;
      }).join("")}</tbody></table>`;
    box.innerHTML = html;

    // Slope -> Urban Form Response SVG (Mean Height vs Slope Bin)
    const sBox = document.getElementById("slopeChartBox");
    const palette = ["#06b6d4", "#f59e0b", "#22c55e"];
    const zCols = {};
    zoneCandidates.forEach((zn, idx) => { zCols[zn] = palette[idx % palette.length]; });
    const W = 264, H = 128, padL = 28, padB = 20, padT = 10, padR = 8;
    const iw = W - padL - padR, ih = H - padT - padB;
    const maxH = Math.max(10, ...zones.flatMap(zn => st[zn].slope_bins.map(b => b.h_m || 0))) * 1.1;
    let lines = "", axes = "";
    for (let g = 0; g <= 3; g++) {
      const val = (g / 3) * maxH;
      const y = padT + ih - (g / 3) * ih;
      axes += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#334155" stroke-dasharray="2,2" stroke-width="0.7"/>`;
      axes += `<text x="${padL - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="8">${val.toFixed(0)}m</text>`;
    }
    const blbls = ["0–1°", "1–2.5°", "2.5–5°", "5–10°", "10°+"];
    blbls.forEach((bl, idx) => {
      const x = padL + (idx / 4) * iw;
      axes += `<text x="${x.toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="#94a3b8" font-size="7.5">${bl}</text>`;
    });
    for (const zn of zones) {
      const pts = st[zn].slope_bins.map((b, idx) => {
        if (b.h_m === null) return null;
        return [padL + (idx / 4) * iw, padT + ih - (b.h_m / maxH) * ih, b.h_m];
      }).filter(Boolean);
      const dStr = pts.map((p, k) => `${k === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
      lines += `<path d="${dStr}" fill="none" stroke="${zCols[zn]}" stroke-width="2"/>`;
      pts.forEach(p => { lines += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.8" fill="${zCols[zn]}"><title>${zn}: ${p[2]} m</title></circle>`; });
    }
    sBox.innerHTML = `<div class="text-[9.5px] text-[var(--muted)] mb-1">Mean building height (m) by 30 m slope band across sub-zones — compares verticality on flat vs. steep terrain.</div>
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto">${axes}${lines}</svg>
      <div class="flex flex-wrap gap-x-3 gap-y-1 text-[9.5px] mt-1">${zones.map(zn => `<span><span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${zCols[zn]}"></span>${zn}</span>`).join("")}</div>`;

    renderMorphAnalysis();
  }

  function renderMorphAnalysis() {
    const box = document.getElementById("morphAnalysisBox");
    if (!box || !SUMMARY) return;
    const maAll = SUMMARY.morph_analysis;
    if (!maAll) {
      box.innerHTML = `<div class="leading-snug">Full <code>momepy</code> morphometrics + 1984 pre-reclamation shorelines are built for <b>Singapore / SIJORI (SG, Johor MY, Batam–Riau ID)</b> and <b>Kuala Lumpur / Port Klang (MY)</b>. <i>BCR</i> &amp; <i>Grid Alignment</i> layers work across all 11 regions.</div>`;
      return;
    }
    const rKey = STATE.res === 10 ? "res10" : "res9";
    const ma = maAll[rKey] || maAll.res9;
    const zones = Object.keys(ma);
    const sLabels = [
      ["recl_post84", "Water ≥5%", "text-cyan-400"],
      ["coastal_flat", "Low Coast", "text-sky-300"],
      ["inland", "Inland", "text-amber-300"]
    ];

    let html = `<div class="text-[9.5px] text-[var(--muted)]">Cell-level averages at <b class="text-[var(--fg)]">H3 ${rKey.toUpperCase()}</b>: Water ≥5% (post-1984 reclamation, riverbanks, or former ponds), Low Coast (≤7.5 m, &lt;2.2 km — pre-1984 fill or natural plains), and Inland. Gap = median 1st-order edge distance.</div>`;

    // Compact SVG grouped bar chart: Median Inter-Building Spacing (m) across sub-zones
    const maxSp = Math.max(10, ...zones.flatMap(zn => sLabels.map(([k]) => ma[zn]?.[k]?.med_ndist_m || 0))) * 1.15;
    const W = 264, H = 92, pL = 24, pB = 18, pT = 8, pR = 6, iw = W - pL - pR, ih = H - pT - pB;
    const sCols = { recl_post84: "#06b6d4", coastal_flat: "#38bdf8", inland: "#f59e0b" };
    let bars = "", axes = "";
    for (let g = 0; g <= 2; g++) {
      const y = pT + ih - (g / 2) * ih;
      axes += `<line x1="${pL}" y1="${y.toFixed(1)}" x2="${W - pR}" y2="${y.toFixed(1)}" stroke="#334155" stroke-dasharray="2,2" stroke-width="0.6"/>`;
      axes += `<text x="${pL - 3}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="7.5">${Math.round((g / 2) * maxSp)}m</text>`;
    }
    const gw = iw / Math.max(1, zones.length);
    const bw = Math.min(18, (gw - 12) / 3);
    zones.forEach((zn, zi) => {
      const cx = pL + zi * gw + gw / 2;
      axes += `<text x="${cx.toFixed(1)}" y="${H - 4}" text-anchor="middle" fill="#cbd5e1" font-size="7.5">${zn.split(" ")[0].slice(0, 10)}</text>`;
      sLabels.forEach(([sk, sl], si) => {
        const val = ma[zn]?.[sk]?.med_ndist_m;
        if (val == null) return;
        const bh = (val / maxSp) * ih;
        const bx = cx - (1.5 * bw) + si * bw + 1;
        bars += `<rect x="${bx.toFixed(1)}" y="${(pT + ih - bh).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${bh.toFixed(1)}" rx="1" fill="${sCols[sk]}"><title>${zn} · ${sl}: ${val} m spacing</title></rect>`;
      });
    });
    html += `<div class="rounded bg-[var(--card)] border border-[var(--border)] p-1.5">
      <div class="text-[9px] font-semibold text-[var(--fg)] mb-0.5">Median Inter-Building Spacing (m)</div>
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto">${axes}${bars}</svg>
      <div class="flex gap-2.5 text-[8.5px] font-mono mt-0.5"><span style="color:#06b6d4">■ Water ≥5%</span><span style="color:#38bdf8">■ Low Coast</span><span style="color:#f59e0b">■ Inland</span></div>
    </div>`;

    for (const zn of zones) {
      html += `<div class="space-y-0.5">
        <div class="text-[10px] font-bold text-[var(--fg)]">${zn}</div>
        <div class="table-wrapper rounded border border-[var(--border)]">
          <table class="text-[8.8px] font-mono text-right">
            <thead class="bg-[var(--card)] text-[var(--muted)]">
              <tr><th class="text-left px-1.5 py-0.5">Stratum</th><th class="px-1">H(m)</th><th class="px-1">BCR</th><th class="px-1">Area</th><th class="px-1">Gap</th><th class="px-1">Grid</th><th class="px-1 text-left">Top v4.5</th></tr>
            </thead>
            <tbody class="divide-y divide-[var(--border)]/50">
              ${sLabels.map(([sk, sl, cls]) => {
                const d = ma[zn]?.[sk];
                if (!d) return `<tr><td class="text-left px-1.5 py-0.5 ${cls}">${sl}</td><td colspan="6" class="text-center text-[var(--muted)]">—</td></tr>`;
                const tm = d.top_morphotypes?.[0];
                const mCol = tm && MORPH_V45_META[tm.id] ? MORPH_V45_META[tm.id].color : "#94a3b8";
                const mTxt = tm ? `<span style="color:${mCol}">●</span>${tm.code}` : "—";
                return `<tr><td class="text-left px-1.5 py-0.5 font-sans font-semibold ${cls}" title="${d.n_cells} hexes, ${d.n_bldgs.toLocaleString()} bldgs">${sl}</td><td class="px-1">${d.mean_h_m.toFixed(1)}</td><td class="px-1">${d.mean_bcr_pct.toFixed(1)}%</td><td class="px-1">${Math.round(d.med_area_m2)}</td><td class="px-1">${d.med_ndist_m.toFixed(1)}</td><td class="px-1">${Math.round(d.mean_rigidity_pct)}%</td><td class="px-1 text-left whitespace-nowrap">${mTxt}</td></tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
    }
    box.innerHTML = html;
  }

  function renderRes11TileList() {
    const box = document.getElementById("res11TileBox");
    const list = document.getElementById("res11TileList");
    box.classList.toggle("hidden", STATE.res !== 11);
    if (STATE.res !== 11 || !SUMMARY) return;
    const keys = Object.keys(SUMMARY.tiles).filter(k => k.startsWith("res11_"));
    list.innerHTML = keys.map(k => {
      const m = SUMMARY.tiles[k];
      const on = STATE.loadedR11Keys.has(k);
      return `<button type="button" data-tile="${k}" aria-pressed="${on}" class="tb-btn w-full text-left px-2 py-1 rounded border border-[var(--border)] bg-[var(--muted-bg)] text-[10px] cursor-pointer flex items-center justify-between gap-1">
        <span class="truncate">${m.label.split("(")[0].trim()}</span>
        <span class="font-mono shrink-0 opacity-80">${on ? "ON" : m.mb + "MB"}</span>
      </button>`;
    }).join("");
    list.querySelectorAll("button[data-tile]").forEach(b => {
      b.addEventListener("click", () => toggleRes11Tile(b.dataset.tile));
    });
  }

  async function toggleRes11Tile(tileKey) {
    if (STATE.loadedR11Keys.has(tileKey)) {
      STATE.loadedR11Keys.delete(tileKey);
    } else {
      STATE.loadedR11Keys.add(tileKey);
      document.getElementById("hudStats").textContent = `Loading ${SUMMARY.tiles[tileKey].label}…`;
      await fetchTile(tileKey);
    }
    STATE.activeTiles = Array.from(STATE.loadedR11Keys).map(k => TILE_CACHE.get(k)).filter(Boolean);
    if (MORPH_LAYERS.has(STATE.layer)) await ensureActiveMorph();
    renderRes11TileList();
    updateHud();
    hexLayer.redraw();
  }

  async function setResolution(res, preferredR11Tile) {
    STATE.res = res;
    document.querySelectorAll("#resToolbar button[data-res]").forEach(b => {
      b.setAttribute("aria-pressed", String(parseInt(b.dataset.res, 10) === res));
    });
    document.getElementById("hudStats").textContent = `Loading H3 Res-${res}…`;
    if (res === 9 || res === 10) {
      const t = await fetchTile(`res${res}`);
      STATE.activeTiles = [t];
    } else {
      if (preferredR11Tile) STATE.loadedR11Keys = new Set([preferredR11Tile]);
      else if (STATE.loadedR11Keys.size === 0) {
        const firstR11 = Object.keys(SUMMARY.tiles).find(k => k.startsWith("res11_")) || "res11_sg_central_south";
        STATE.loadedR11Keys = new Set([firstR11]);
      }
      const loaded = await Promise.all(Array.from(STATE.loadedR11Keys).map(k => fetchTile(k)));
      STATE.activeTiles = loaded;
    }
    if (MORPH_LAYERS.has(STATE.layer)) await ensureActiveMorph();
    renderRes11TileList();
    renderCrossBorderStats();
    updateHud();
    hexLayer.redraw();
    announce(`Switched to H3 Resolution ${res}`);
  }

  function wireToolbarFocusGroup() {
    const bar = document.getElementById("resToolbar");
    if (!bar || ("focusGroup" in HTMLElement.prototype)) return;
    const items = Array.from(bar.querySelectorAll("button"));
    items.forEach((b, i) => { b.tabIndex = i === 0 ? 0 : -1; });
    bar.addEventListener("focusin", ({ target }) => {
      if (items.includes(target)) items.forEach(b => { b.tabIndex = b === target ? 0 : -1; });
    });
    bar.addEventListener("keydown", e => {
      const idx = items.indexOf(document.activeElement);
      if (idx < 0) return;
      const rtl = getComputedStyle(bar).direction === "rtl";
      const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : (e.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0);
      if (step) {
        e.preventDefault();
        items[(idx + step + items.length) % items.length].focus();
      } else if (e.key === "Home") {
        e.preventDefault(); items[0].focus();
      } else if (e.key === "End") {
        e.preventDefault(); items[items.length - 1].focus();
      }
    });
  }

  function renderLandmarks() {
    const lBox = document.getElementById("landmarkBox");
    if (!lBox) return;
    lBox.innerHTML = LANDMARKS.map((lm, i) => `<button type="button" data-lm="${i}" title="${lm.hint}" class="text-left px-2 py-1 rounded border border-[var(--border)] bg-[var(--muted-bg)] hover:border-sky-400 cursor-pointer leading-tight">
      <div class="text-[10px] font-bold text-[var(--fg)] truncate">${lm.name}</div>
      <div class="text-[8.5px] text-[var(--muted)] truncate">${lm.hint}</div>
    </button>`).join("");
    lBox.querySelectorAll("button[data-lm]").forEach(b => {
      b.addEventListener("click", async () => {
        const lm = LANDMARKS[parseInt(b.dataset.lm, 10)];
        map.setView([lm.lat, lm.lon], lm.zoom);
        await setResolution(11, lm.tile);
      });
    });
  }

  async function switchRegion(regionId) {
    const reg = REGIONS.find(r => r.id === regionId) || REGIONS[0];
    if (!reg) return;
    ACTIVE_REGION = reg;
    DATA_DIR = reg.data_dir;
    ZONE_NAMES = reg.zone_names || ["Zone 0", "Zone 1", "Zone 2", "Other"];
    LANDMARKS = reg.landmarks || [];
    TILE_CACHE.clear();
    STATE.activeTiles = [];
    STATE.loadedR11Keys = new Set();
    STATE.regimeFilter = null;
    STATE.morphFilter = null;
    STATE.hover = null;
    STATE.selected = null;

    const sel = document.getElementById("regionSelect");
    if (sel && sel.value !== reg.id) sel.value = reg.id;

    // Reset historical overlay & populate per-region Malaysia/Indonesia archival catalog
    STATE.histYear = "off";
    applyHistoricalOverlay("off");
    if (shorelineLayer) { try { map.removeLayer(shorelineLayer); } catch (_) {} shorelineLayer = null; }
    STATE.showShoreline = false;

    const hOpts = HIST_CATALOG[reg.id] || [WAYBACK_2014];
    const hSel = document.getElementById("histMapSelect");
    if (hSel) {
      hSel.innerHTML = `<option value="off" selected>Off</option>` +
        hOpts.map(o => `<option value="${o.id}">${o.label}</option>`).join("");
    }
    renderAuditButtons(reg.id);

    const cbTitle = document.getElementById("crossBorderTitle");
    if (cbTitle) cbTitle.textContent = ZONE_NAMES.slice(0, 3).join(" vs. ");
    const ttl = document.getElementById("labTitle");
    if (ttl) ttl.textContent = `${reg.tagline} (${(reg.n_buildings / 1e6).toFixed(2)}M bldgs)`;
    const insp = document.getElementById("inspectorBody");
    if (insp) insp.textContent = `Move across ${reg.name} to inspect reclaimed / coastal flats, steep 20–30 m cut-slopes, levelled post-1975 plateaus, and terrain-following fabric.`;
    document.getElementById("inspRes").textContent = "Hover or click map";
    document.getElementById("hudStats").textContent = `Loading ${reg.name}…`;

    const url = new URL(window.location.href);
    url.searchParams.set("region", reg.id);
    window.history.replaceState({}, "", url.toString());

    const resp = await fetch(`${DATA_DIR}/${reg.summary_file}`);
    SUMMARY = await resp.json();
    REGIMES = SUMMARY.regimes.map(r => ({ ...r, rgb: hexToRgb(r.color) }));

    const btnSh = document.getElementById("btnToggleShoreline");
    if (btnSh) {
      const hasSh = Boolean(SUMMARY.shoreline_1984);
      btnSh.classList.toggle("hidden", !hasSh);
      btnSh.setAttribute("aria-pressed", "false");
      btnSh.textContent = "1984–2021 Max Sea Edge (30 m): OFF";
    }

    renderLegend();
    renderLandmarks();
    const [la, lo, zm] = reg.default_view || [1.33, 103.82, 10];
    map.setView([la, lo], zm);
    await setResolution(9);
  }

  function renderAuditButtons(regionId) {
    const box = document.getElementById("histAuditBtns");
    if (!box) return;
    if (regionId === "Singapore") {
      box.innerHTML = `
        <button type="button" data-audit="east_sg" class="w-full px-2 py-1 rounded border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 text-[9.5px] font-bold cursor-pointer">East SG 1953 Hills (Bedok / Siglap) →</button>
        <button type="button" data-audit="johor_fc" class="w-full px-2 py-1 rounded border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-100 text-[9.5px] font-bold cursor-pointer">Johor MY: Forest City / JB (Sea Edge + 2014) →</button>
        <button type="button" data-audit="batam_id" class="w-full px-2 py-1 rounded border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 text-[9.5px] font-bold cursor-pointer">Batam ID (1984–2021 Sea Edge + 2014 Sat) →</button>`;
    } else if (regionId === "Kuala_Lumpur") {
      box.innerHTML = `
        <button type="button" data-audit="port_klang" class="w-full px-2 py-1 rounded border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-100 text-[9.5px] font-bold cursor-pointer">Port Klang / Pulau Indah MY (1984 + 2014) →</button>`;
    } else {
      box.innerHTML = "";
    }
    box.querySelectorAll("button[data-audit]").forEach(btn => {
      btn.addEventListener("click", () => runAuditPreset(btn.dataset.audit));
    });
  }

  async function toggleShoreline(forceOn) {
    const btn = document.getElementById("btnToggleShoreline");
    const want = typeof forceOn === "boolean" ? forceOn : !STATE.showShoreline;
    if (!SUMMARY?.shoreline_1984) return;
    STATE.showShoreline = want;
    if (btn) {
      btn.setAttribute("aria-pressed", String(want));
      btn.textContent = `1984–2021 Max Sea Edge (30 m): ${want ? "ON" : "OFF"}`;
    }
    if (shorelineLayer) { try { map.removeLayer(shorelineLayer); } catch (_) {} shorelineLayer = null; }
    if (!want) return;
    const regId = ACTIVE_REGION?.id || "Singapore";
    let fc = SHORE_CACHE.get(regId);
    if (!fc) {
      const r = await fetch(`${DATA_DIR}/${SUMMARY.shoreline_1984}`);
      if (!r.ok) { announce("Failed to load 1984 shoreline"); return; }
      fc = await r.json();
      SHORE_CACHE.set(regId, fc);
    }
    shorelineLayer = L.geoJSON(fc, {
      pane: "shorelinePane",
      interactive: false,
      style: { color: "#facc15", weight: 2.2, opacity: 0.92, dashArray: "6 4" }
    }).addTo(map);
  }

  function ensureAllmapsLoaded() {
    if (window.Allmaps && window.Allmaps.WarpedMapLayer) return Promise.resolve(window.Allmaps);
    if (allmapsLoadPromise) return allmapsLoadPromise;
    allmapsLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@allmaps/leaflet/dist/bundled/allmaps-leaflet-1.9.umd.js";
      s.async = true;
      s.onload = () => {
        if (window.Allmaps && window.Allmaps.WarpedMapLayer) resolve(window.Allmaps);
        else reject(new Error("Allmaps UMD loaded without WarpedMapLayer"));
      };
      s.onerror = () => reject(new Error("Failed to load @allmaps/leaflet"));
      document.head.appendChild(s);
    }).catch(err => { allmapsLoadPromise = null; throw err; });
    return allmapsLoadPromise;
  }

  function syncHistPaneStyle() {
    if (!histTile) return;
    if (typeof histTile.setOpacity === "function") histTile.setOpacity(STATE.histOpacity);
    const el = (typeof histTile.getContainer === "function" && histTile.getContainer()) || histTile._canvas || null;
    if (el) {
      el.style.pointerEvents = "none";
      el.style.zIndex = STATE.histAbove ? "450" : "250";
    }
  }

  async function applyHistoricalOverlay(overlayId) {
    if (!map) return;
    if (histTile) { try { map.removeLayer(histTile); } catch (_) {} histTile = null; }
    if (!overlayId || overlayId === "off") return;
    const regId = ACTIVE_REGION?.id || "Singapore";
    const opts = HIST_CATALOG[regId] || [WAYBACK_2014];
    const spec = opts.find(o => o.id === overlayId);
    if (!spec) return;

    if (spec.kind === "allmaps") {
      try {
        announce(`Loading georeferenced archival map: ${spec.label}…`);
        const AllmapsLib = await ensureAllmapsLoaded();
        if (STATE.histYear !== overlayId) return; // user changed selection while loading
        const layer = new AllmapsLib.WarpedMapLayer(spec.url, {
          pane: STATE.histAbove ? "histAbovePane" : "histBelowPane",
          attribution: spec.attr
        }).addTo(map);
        histTile = layer;
        syncHistPaneStyle();
      } catch (err) {
        console.warn("Allmaps overlay error:", err);
        announce("Could not load Allmaps archival overlay.");
      }
      return;
    }

    const tileOpts = {
      minZoom: spec.minZoom || 2,
      maxNativeZoom: spec.maxNativeZoom || 18,
      maxZoom: 19,
      opacity: STATE.histOpacity,
      pane: STATE.histAbove ? "histAbovePane" : "histBelowPane",
      attribution: spec.attr
    };
    if (spec.bounds) tileOpts.bounds = spec.bounds;
    histTile = L.tileLayer(spec.url, tileOpts).addTo(map);
  }

  async function setHistControls(year, above, histOp, hexOp) {
    STATE.histYear = year;
    STATE.histAbove = above;
    STATE.histOpacity = histOp;
    STATE.opacity = hexOp;
    const hSel = document.getElementById("histMapSelect");
    if (hSel) hSel.value = year;
    const rH = document.getElementById("rngHistOpacity");
    if (rH) rH.value = String(histOp);
    const rO = document.getElementById("rngOpacity");
    if (rO) rO.value = String(hexOp);
    const bAb = document.getElementById("btnHistAbove");
    if (bAb) {
      bAb.setAttribute("aria-pressed", String(above));
      bAb.textContent = `Above Hex: ${above ? "ON" : "OFF"}`;
    }
    await applyHistoricalOverlay(year);
  }

  async function runAuditPreset(presetId) {
    const lyrSel = document.getElementById("layerSelect");
    if (presetId === "east_sg") {
      if (ACTIVE_REGION && ACTIVE_REGION.id !== "Singapore") await switchRegion("Singapore");
      await setHistControls("nus_1953", true, 0.72, 0.42);
      map.setView([1.326, 103.932], 14);
      await setResolution(11, "res11_sg_north_east");
      announce("Auditing East Singapore 1953 contours over Res-11 FABDEM pads");
    } else if (presetId === "johor_fc") {
      if (ACTIVE_REGION && ACTIVE_REGION.id !== "Singapore") await switchRegion("Singapore");
      STATE.layer = "ndist";
      if (lyrSel) lyrSel.value = "ndist";
      await setHistControls("wayback_2014", false, 0.85, 0.58);
      await toggleShoreline(true);
      map.setView([1.365, 103.650], 12);
      await setResolution(11, "res11_johor_jb_iskandar");
      renderLegend();
      announce("Auditing Johor MY Forest City / JB against 1984 shoreline and 2014 satellite");
    } else if (presetId === "batam_id") {
      if (ACTIVE_REGION && ACTIVE_REGION.id !== "Singapore") await switchRegion("Singapore");
      STATE.layer = "bcr";
      if (lyrSel) lyrSel.value = "bcr";
      await setHistControls("wayback_2014", false, 0.85, 0.58);
      await toggleShoreline(true);
      map.setView([1.145, 104.025], 12);
      await setResolution(11, "res11_batam_core");
      renderLegend();
      announce("Auditing Batam ID against 1984–2021 max sea edge and 2014 satellite");
    } else if (presetId === "port_klang") {
      if (ACTIVE_REGION && ACTIVE_REGION.id !== "Kuala_Lumpur") await switchRegion("Kuala_Lumpur");
      STATE.layer = "regime";
      if (lyrSel) lyrSel.value = "regime";
      await setHistControls("wayback_2014", false, 0.85, 0.58);
      await toggleShoreline(true);
      map.setView([2.968, 101.320], 12);
      await setResolution(11, "res11_port_klang_coast");
      renderLegend();
      announce("Auditing Port Klang / Pulau Indah MY against 1984 shoreline and 2014 satellite");
    }
  }

  async function init() {
    map = L.map("sijoriMap", { zoomControl: true, preferCanvas: true }).setView([1.33, 103.82], 10);
    const pBelow = map.createPane("histBelowPane");
    pBelow.style.zIndex = "250";
    pBelow.style.pointerEvents = "none";
    const pAbove = map.createPane("histAbovePane");
    pAbove.style.zIndex = "450";
    pAbove.style.pointerEvents = "none";
    const pShore = map.createPane("shorelinePane");
    pShore.style.zIndex = "470";
    pShore.style.pointerEvents = "none";
    applyBasemap(STATE.basemap);
    hexLayer = new FineH3Layer().addTo(map);

    map.on("mousemove", e => {
      const hit = hitTest(e.latlng);
      const changed = (hit?.idx !== STATE.hover?.idx) || (hit?.tile !== STATE.hover?.tile);
      if (changed) {
        STATE.hover = hit;
        updateInspector(hit, false);
        hexLayer.redraw();
      }
    });
    map.on("click", e => {
      const hit = hitTest(e.latlng);
      STATE.selected = hit;
      updateInspector(hit, true);
      hexLayer.redraw();
    });

    // Load multi-region manifest (fallback gracefully to Singapore-only)
    try {
      const mResp = await fetch("terrain_lab_regions.json");
      if (!mResp.ok) throw new Error(`HTTP ${mResp.status}`);
      const mJson = await mResp.json();
      REGIONS = mJson.regions || [];
    } catch (_) {
      REGIONS = [{
        id: "Singapore", name: "Singapore – SIJORI (Full 150 km)",
        tagline: "Cross-border reclamation & cut-and-fill",
        data_dir: "sijori_fine_data", summary_file: "sijori_fine_summary.json",
        zone_names: ["Singapore", "Johor / Malaysia", "Riau / Indonesia", "Other"],
        default_view: [1.33, 103.82, 10], fit_bounds: [[-0.04, 102.47], [2.64, 104.94]],
        n_buildings: 2295627, landmarks: []
      }];
    }

    const rSel = document.getElementById("regionSelect");
    if (rSel) {
      rSel.innerHTML = REGIONS.map(r => `<option value="${r.id}">${r.name}</option>`).join("");
      rSel.addEventListener("change", e => switchRegion(e.target.value));
    }

    // Wire UI controls
    document.querySelectorAll("#resToolbar button[data-res]").forEach(b => {
      b.addEventListener("click", () => setResolution(parseInt(b.dataset.res, 10)));
    });
    document.getElementById("layerSelect").addEventListener("change", async e => {
      STATE.layer = e.target.value;
      if (MORPH_LAYERS.has(STATE.layer)) await ensureActiveMorph();
      renderLegend();
      hexLayer.redraw();
    });
    document.getElementById("btnToggleGrid").addEventListener("click", e => {
      STATE.showGrid = !STATE.showGrid;
      e.currentTarget.setAttribute("aria-pressed", String(STATE.showGrid));
      e.currentTarget.textContent = `Hex Grid: ${STATE.showGrid ? "ON" : "OFF"}`;
      hexLayer.redraw();
    });
    document.getElementById("btnToggle3D").addEventListener("click", e => {
      STATE.extrude3D = !STATE.extrude3D;
      e.currentTarget.setAttribute("aria-pressed", String(STATE.extrude3D));
      e.currentTarget.textContent = `3D Height: ${STATE.extrude3D ? "ON" : "OFF"}`;
      document.getElementById("extrudeScaleWrap").classList.toggle("hidden", !STATE.extrude3D);
      hexLayer.redraw();
    });
    document.getElementById("rngExtrudeScale").addEventListener("input", e => {
      STATE.extrudeScale = parseFloat(e.target.value);
      document.getElementById("lblExtrudeScale").textContent = `${STATE.extrudeScale.toFixed(1)}×`;
      hexLayer.redraw();
    });
    document.getElementById("rngOpacity").addEventListener("input", e => {
      STATE.opacity = parseFloat(e.target.value);
      hexLayer.redraw();
    });
    document.getElementById("basemapSelect").addEventListener("change", e => {
      STATE.basemap = e.target.value;
      document.documentElement.classList.toggle("light", STATE.basemap === "light");
      applyBasemap(STATE.basemap);
    });
    const histSel = document.getElementById("histMapSelect");
    if (histSel) {
      histSel.addEventListener("change", e => {
        STATE.histYear = e.target.value;
        applyHistoricalOverlay(STATE.histYear);
      });
    }
    const rngHist = document.getElementById("rngHistOpacity");
    if (rngHist) {
      rngHist.addEventListener("input", e => {
        STATE.histOpacity = parseFloat(e.target.value);
        syncHistPaneStyle();
      });
    }
    const btnHistAbove = document.getElementById("btnHistAbove");
    if (btnHistAbove) {
      btnHistAbove.addEventListener("click", e => {
        STATE.histAbove = !STATE.histAbove;
        e.currentTarget.setAttribute("aria-pressed", String(STATE.histAbove));
        e.currentTarget.textContent = `Above Hex: ${STATE.histAbove ? "ON" : "OFF"}`;
        if (STATE.histYear !== "off") applyHistoricalOverlay(STATE.histYear);
      });
    }
    const btnShore = document.getElementById("btnToggleShoreline");
    if (btnShore) {
      btnShore.addEventListener("click", () => toggleShoreline());
    }
    document.getElementById("btnResetFilter").addEventListener("click", () => {
      if (STATE.layer === "morph_v45") STATE.morphFilter = null;
      else STATE.regimeFilter = null;
      renderLegend();
      hexLayer.redraw();
    });
    const btnFit = document.getElementById("btnFitRegion");
    if (btnFit) {
      btnFit.addEventListener("click", () => {
        const fb = (ACTIVE_REGION && ACTIVE_REGION.fit_bounds) || [[-0.04, 102.47], [2.64, 104.94]];
        map.fitBounds(fb, { padding: [18, 18] });
      });
    }
    document.getElementById("btnLoadAllR11").addEventListener("click", async () => {
      const vb = map.getBounds();
      for (const [k, m] of Object.entries(SUMMARY.tiles)) {
        if (!k.startsWith("res11_")) continue;
        const [la0, lo0, la1, lo1] = m.bounds;
        if (vb.intersects([[la0, lo0], [la1, lo1]])) {
          STATE.loadedR11Keys.add(k);
          await fetchTile(k);
        }
      }
      STATE.activeTiles = Array.from(STATE.loadedR11Keys).map(k => TILE_CACHE.get(k)).filter(Boolean);
      renderRes11TileList();
      updateHud();
      hexLayer.redraw();
    });
    document.getElementById("btnToggleLeft").addEventListener("click", e => {
      const d = document.getElementById("leftDrawer");
      const open = d.classList.toggle("hidden");
      e.currentTarget.setAttribute("aria-pressed", String(!open));
      setTimeout(() => map.invalidateSize(), 60);
    });
    document.getElementById("btnToggleRight").addEventListener("click", e => {
      const d = document.getElementById("rightDrawer");
      const open = d.classList.toggle("hidden");
      e.currentTarget.setAttribute("aria-pressed", String(!open));
      setTimeout(() => map.invalidateSize(), 60);
    });

    wireToolbarFocusGroup();

    // Progressive enhancement fallbacks for <dialog closedby="any"> and commandfor
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
        let pressedOutside = false;
        const outside = e => {
          const r = dialog.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        dialog.addEventListener("pointerdown", e => { pressedOutside = outside(e); });
        dialog.addEventListener("pointerup", e => { if (pressedOutside && outside(e)) dialog.close(); });
      }
    }
    if (!("commandForElement" in HTMLButtonElement.prototype)) {
      document.querySelectorAll('button[commandfor="provenanceDialog"]').forEach(btn => {
        btn.addEventListener("click", () => {
          const dlg = document.getElementById("provenanceDialog");
          if (!dlg) return;
          if (btn.getAttribute("command") === "show-modal" && !dlg.open) dlg.showModal();
          else if (btn.getAttribute("command") === "close" && dlg.open) dlg.close();
        });
      });
    }

    const urlReg = new URL(window.location.href).searchParams.get("region");
    const initId = (urlReg && REGIONS.some(r => r.id === urlReg)) ? urlReg : (REGIONS[0]?.id || "Singapore");
    await switchRegion(initId);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
