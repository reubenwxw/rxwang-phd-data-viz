/* global L, h3 */
/**
 * 335-City Global Urban Morphometrics H3 Atlas — Visual Analytics Engine (v4.5)
 * Operationalises: Cook & Thomas (Analytical Reasoning), Cui (6-Stage Loop),
 * Keim (Pipeline Transparency), Feng (Intuitiveness/Interpretability/Interactivity),
 * Popelka (Asymmetric Anchor, Coordinated Cross-Filtering, Granular Portals),
 * Heer (3-Tier Audience Stratification), and Participatory Epistemic Humility.
 */
(function () {
  "use strict";

  const DATA_DIR = "global_atlas_data";
  const NOTES_KEY = "gua4_field_notes_v1";
  const EASE_META = [
    { id: 0, label: "Converging Global Core", short: "Global Core", color: "#1e3a8a", desc: "High-intensity downtowns & tall superblocks where Alpha hubs converge (−53.4%)." },
    { id: 1, label: "Regional Inner Urban Fabric", short: "Inner Urban", color: "#f97316", desc: "Compact inner residential blocks shaped by macro-regional design (28.65%)." },
    { id: 2, label: "Everyday Suburbs & Edge", short: "Suburbs & Edge", color: "#d6b98c", desc: "Suburban & corridor belts where global GaWC rank fades to zero (p = 0.671)." },
    { id: 3, label: "Hillsides & Rural Fringe", short: "Slope & Rural", color: "#22c55e", desc: "Steep terrain (≥10°) & low-density rural fringe (−94.6% coverage >25°)." }
  ];
  const EPOCH_META = [
    { id: 0, label: "Pre-1975 Historic", color: "#f59e0b" },
    { id: 1, label: "1975–1995 Expansion", color: "#3b82f6" },
    { id: 2, label: "Post-1995 Recent", color: "#10b981" }
  ];
  const SMOD_META = [
    { id: 2, label: "Urban Centre (SMOD 30)", color: "#ef4444" },
    { id: 1, label: "Suburban / Cluster (21–23)", color: "#f59e0b" },
    { id: 0, label: "Rural Fringe (11–13)", color: "#10b981" }
  ];
  // 3x3 Sparseness (100% - BCR) x Mean Height Bivariate Regimes
  const SH_META = [
    { id: 0, h: 0, s: 0, short: "Low & Compact", color: "#eab308", desc: "H < 4.5 m, BCR ≥ 12% (< 88% open)" },
    { id: 1, h: 0, s: 1, short: "Low Suburb", color: "#d6b98c", desc: "H < 4.5 m, BCR 3–12% (88–97% open)" },
    { id: 2, h: 0, s: 2, short: "Low & Sparse", color: "#22c55e", desc: "H < 4.5 m, BCR < 3% (> 97% open)" },
    { id: 3, h: 1, s: 0, short: "Mid Compact", color: "#d9480f", desc: "H 4.5–9 m, BCR ≥ 12% (< 88% open)" },
    { id: 4, h: 1, s: 1, short: "Mid Suburb", color: "#f97316", desc: "H 4.5–9 m, BCR 3–12% (88–97% open)" },
    { id: 5, h: 1, s: 2, short: "Mid & Sparse", color: "#a78bfa", desc: "H 4.5–9 m, BCR < 3% (> 97% open)" },
    { id: 6, h: 2, s: 0, short: "Tall & Compact", color: "#1e3a8a", desc: "H ≥ 9 m, BCR ≥ 12% (< 88% open)" },
    { id: 7, h: 2, s: 1, short: "Tall Superblock", color: "#0284c7", desc: "H ≥ 9 m, BCR 3–12% (88–97% open)" },
    { id: 8, h: 2, s: 2, short: "Tall & Sparse", color: "#7c3aed", desc: "H ≥ 9 m, BCR < 3% (> 97% open)" }
  ];
  function getShClass(cityObj, i) {
    const h = cityObj.height10[i] / 10.0;
    const bcr = cityObj.bcr1000[i] / 10.0; // percentage
    const hBin = h >= 9.0 ? 2 : (h >= 4.5 ? 1 : 0);
    const sBin = bcr < 3.0 ? 2 : (bcr < 12.0 ? 1 : 0);
    return hBin * 3 + sBin;
  }
  const TIER_COLORS = {
    "Alpha++": "#dc2626", "Alpha+": "#ea580c", "Alpha": "#f59e0b", "Alpha-": "#eab308",
    "Beta+": "#84cc16", "Beta": "#10b981", "Beta-": "#14b8a6",
    "Gamma+": "#06b6d4", "Gamma": "#0ea5e9", "Gamma-": "#3b82f6",
    "High Sufficiency": "#6366f1", "Sufficiency": "#94a3b8"
  };

  let INDEX = null;
  let CITY_BY_RAW = {};
  let FWL_COEF = [0.1039828, -0.0090604, 0.0177045, -0.2098181, 0.1855394];

  // Primary Map A + Optional Comparator Map B
  let mapA = null, tileA = null, labelA = null, worldLayerA = null, hexLayerA = null;
  let mapB = null, tileB = null, labelB = null, hexLayerB = null;
  let syncingMaps = false;

  const CITY_CACHE = new Map(); // raw -> decoded + mercator geometry object

  const STATE = {
    tier: "guided",
    basemap: "light",
    viewMode: "world", // "world" | "city"
    activeCity: null,  // decoded city object for Map A
    compareMode: false,
    compareCity: null, // decoded city object for Map B
    layer: "ease",
    showGrid: true,
    extrude3D: false,
    extrudeScale: 1.4,
    extrude3DManualOff: false,
    subCutK: 24,
    morphDendroTab: "m12", // "m12" | "sub60"
    preset: "all",
    opacity: 0.78,
    anomalyMode: "none",
    filters: {
      easeSet: null,  // Set<number> or null
      morphSet: null, // Set<number> or null
      subSet: null,   // Set<number> (0..59) or null
      shSet: null,    // Set<number> (0..8) or null
      epochSet: null, // Set<number> or null
      smodSet: null,  // Set<number> or null
      minDist: 0,
      maxDist: 106,
      minFar: 0,
      maxFar: null,
      minH: 0,
      maxH: null,
      minSlope: 0,
      maxSlope: null,
      minContrast: 0
    },
    filteredMaskA: null,
    anomalyMaskA: null,
    filteredCountA: 0,
    hoverIdxA: -1,
    selectedIdxA: -1,
    distOpen: false,
    cityDendroTab: "clades", // "clades" | "siblings"
    cladeFilter: null,       // 1..8 or null
    notes: loadNotes()
  };

  const LAYER_GUIDES = {
    ease: {
      title: "Easy Start: 4-Zone City Anatomy (Onboarding Layer)",
      badge: "Starter Lens • Chapters 5–7 Synthesis",
      unit: "4 Intuitive Zones",
      source: "Distilled from M0–M11, 0–5 km CBD distance, FABDEM slope & GHS-SMOD",
      formula: "Zone ∈ {0: Global Core, 1: Inner Urban, 2: Suburbs & Edge, 3: Slope/Rural}",
      whatItShows: "Groups all 12 complex neural-network clusters and UN settlement tiers into 4 crystal-clear zones that directly mirror the dissertation's central finding: skyscrapers converge in global cores (Dark Blue), inner neighbourhoods preserve regional form (Orange), suburbs decouple from global status (Beige), and hillsides/rural land follow physical limits (Green).",
      howToRead: "Click any of the 4 Zone cards on the left legend to isolate just Downtown Cores, Suburbs, or Hillsides. Ready for full scientific granularity? Step up to '2. 12 Fabrics (M0–M11)' on the Depth Ladder above.",
      scaleNote: "Computed client-side in O(N) over existing H3 Res 8 attributes (~0.74 km² per hexagon) with zero extra download overhead."
    },
    morph: {
      title: "12 Universal Built Neighbourhood Fabrics (M0–M11)",
      badge: "32-D GNN Latent Typology • Ch. 5 §5.4",
      unit: "Categorical (M0–M11)",
      source: "Frozen 80→335-City Terrain-Controlled MultiScaleUrbanGNN",
      formula: "m = argmin_k || z_ortho(v) − μ_k ||²  (K = 12, Ward-seeded)",
      whatItShows: "Partitions all 6.99M built neighbourhoods worldwide into 12 shared morphological types—ranging from dense fine-grid urban cores (M0, 9.8 km/km² streets, ~5.0 m mean height) and tall open-ground tower superblocks (M2, 8.1 m mean / P99 26.2 m) to ultra-sparse exurban (M8) and lowest-height agricultural fringes (M11, 2.6 m)—after removing bare-earth terrain leakage.",
      howToRead: "Click any leaf or branch dot in the Morphotype Dendrogram below to isolate specific fabrics on the map. Colours follow a Singapore URA Master Plan-inspired cartographic grammar (Blues = urban/vertical cores, Orange–Peach–Beige = residential density gradient, Lilac = aligned corridors, Grey = ultra-sparse utility/transport fringe, Yellow = village reserves, Olive/Green = open-space periphery) as a visual analogue—not a statutory land-use claim.",
      scaleNote: "Each Uber H3 Res 8 hexagon spans ~0.737 km² with 6 uniform 1-ring neighbours, eliminating the 19.8×–78.0× rural Voronoi plot ballooning observed in Chapter 4."
    },
    submorph: {
      title: "Hierarchical Subtypes — Nested Sparseness & Height Texture (K = 12–60)",
      badge: "34-D Joint Ward Sub-Clustering • Exploratory Layer",
      unit: "K = 12 to 60 Subtypes",
      source: "Within-parent Ward clustering on 32-D Z_ortho + weighted log₁ₚ(H) & log₁ₚ(BCR%) (W_HS = 1.50)",
      formula: "s = argmin_{j ∈ children(m)} || [Z_norm, w·H_std, w·B_std] − μ_j ||²",
      whatItShows: "Slices downward inside each frozen canonical M0–M11 morphotype with explicit emphasis on building height and ground sparseness (open unbuilt share = 100% − BCR), recovering ~72% of within-M12 height variance and ~74% of sparseness variance at K = 60 without altering K* = 12.",
      howToRead: "Drag the Dendrogram Cut Slider (K = 12 → 60) on the left legend, click scree bars in '60 Texture', or switch to 'H × Sparse' to see all 60 subtypes plotted directly by height vs. open-ground sparseness. Pair with '3D Height: ON' to read both dimensions simultaneously.",
      scaleNote: "Strictly nested: cutting at K = 12 reproduces the exact canonical M0–M11 map. Darkest shades inside each URA parent hue represent the tallest/densest subtypes."
    },
    sparse_height: {
      title: "Sparseness × Mean Height (3×3 Bivariate Regimes)",
      badge: "Direct Morphological Structure • Auto-3D Lens",
      unit: "9 Regimes (H × Open %)",
      source: "Measured H3 Res 8 mean building height (m) & ground coverage (BCR %)",
      formula: "H ∈ {<4.5, 4.5–9, ≥9 m} × Open ∈ {<88%, 88–97%, >97%}",
      whatItShows: "Directly contrasts vertical massing against horizontal sparseness (unbuilt open ground = 100% − BCR). Separates compact low-rise quarters (Yellow), tall & compact cores (Dark Blue), tower-in-park superblocks (Cerulean/Violet), and ultra-sparse rural fringes (Green).",
      howToRead: "Click any cell in the 3×3 matrix legend on the left to isolate that exact Height × Sparseness regime. Switch to the 'H × Sparse' tab on the right to see where all 60 subtypes and your clicked hexagon sit.",
      scaleNote: "Automatically engages 3D Height prism extrusion so both dimensions read effortlessly at once."
    },
    far: {
      title: "Floor Area Ratio (FAR)",
      badge: "3D Built Intensity • Ch. 4–7",
      unit: "m² floor / m² cell",
      source: "GlobalBuildingAtlas (3D footprints × height / 3.2 m floor height, 134-city 2D ML imputation)",
      formula: "FAR_i = Σ(footprint_area × max(1, height / 3.2)) / H3_area",
      whatItShows: "Measures total three-dimensional building floor space relative to hexagon land area—capturing vertical concentration in business cores, mid-rise perimeter blocks, and low-density sprawl.",
      howToRead: "Bright yellow/orange peaks (>1.5–3.5+) mark vertical business districts and dense superblocks; deep purple (<0.10) marks suburban and rural-fringe landscapes.",
      scaleNote: "Globally, 0–5 km CBD FAR converges −53.4% vs. Sufficiency among Alpha++ hubs, whereas outer 15–50 km FAR remains regionally divergent."
    },
    height: {
      title: "Mean Building Height (m)",
      badge: "Vertical Massing • Ch. 5 §5.3 & Ch. 7 §7.2",
      unit: "Metres (m)",
      source: "OpenBuildingMap building-level height aggregation",
      formula: "H_mean(i) = mean(building_height_m) inside H3 cell i",
      whatItShows: "Average rooftop height of structures within each ~0.74 km² hexagon, separating low-rise historical/informal fabrics (2–5 m) from modernist slab estates and skyscraper cores (15–70+ m).",
      howToRead: "Warm ivory/peach cells denote high-rise clusters. Click '3D Height' above the layer legend to extrude every H3 cell by measured mean building height (and tune height with the 3D Height Scale slider) — it also works over URA fabrics and K = 12–60 subtypes. Switch to Steep Slopes (≥10°) to test whether wealthy cities substitute height on hillsides (+0.11 m/°).",
      scaleNote: "Because H3 cells aggregate ~300–3,000 buildings, single landmark skyscrapers are smoothed relative to plot-level Stage 6 audits (Ch. 4 §4.6)."
    },
    bcr: {
      title: "Building Coverage Ratio (BCR %)",
      badge: "2D Ground Footprint • Ch. 5 §5.3",
      unit: "% of hexagon covered",
      source: "OpenBuildingMap 2D building footprints",
      formula: "BCR_i = 100 × Σ(footprint_area) / H3_area",
      whatItShows: "Share of ground land physically occupied by building roofs. High BCR (>25–45%) reflects tight historic courtyard/rowhouse packing or dense informal settlements, even when heights are modest.",
      howToRead: "Notice how ground coverage collapses universally on steep slopes (−94.6% above 25° globally across 8.06M unique hexagons) regardless of national wealth.",
      scaleNote: "Separates dense fine-grid & low-rise fabrics (M0 13.6% BCR, M3 10.3% BCR) from tall open-ground tower superblocks (M2, 2.9% BCR at 8.1 m mean height)."
    },
    slope: {
      title: "Bare-Earth Terrain Slope (FABDEM v1-2)",
      badge: "Physical Constraint Control • Ch. 4 §4.5 & Ch. 5 §5.3",
      unit: "Degrees (°)",
      source: "FABDEM v1-2 30 m Bare-Earth DTM (buildings & canopy stripped)",
      formula: "slope_median(i) = median bare-earth terrain gradient (°)",
      whatItShows: "True underlying hillside steepness with skyscrapers and tree canopies removed—avoiding the false slope artifacts of radar DSMs like Copernicus GLO-30.",
      howToRead: "Emerald = flat plains (0–2°), amber = rolling hills (5–15°), crimson = steep constrained escarpments (>15°). Compare Hong Kong or Rio de Janeiro against flat plains like Chicago.",
      scaleNote: "One of the 4 orthogonal bare-earth controls (max VIF = 1.08 across 8.06M hexes) feeding the FiLM decoder."
    },
    epoch: {
      title: "GHSL R2023A Construction Epoch",
      badge: "Historical Growth Timing • Ch. 5 §5.4 & Ch. 7 §7.2",
      unit: "Categorical (3 Eras)",
      source: "European JRC GHS-BUILT-S R2023A (1975–2025)",
      formula: "Dominant built-up expansion window of cell i (267 Rule B cities)",
      whatItShows: "Reveals when each neighbourhood was predominantly built: Amber = Pre-1975 Historic Core, Blue = 1975–1995 Expansion Belt, Emerald = Post-1995 Contemporary Growth.",
      howToRead: "European capitals show large amber pre-1975 cores preserved at low height (~8 m), whereas East Asian and Gulf hubs show massive emerald post-1995 rings and rebuilt amber cores.",
      scaleNote: "Available at hex resolution across all 267 independent Rule B city-regions (5.25M built hexes)."
    },
    smod: {
      title: "UN GHS-SMOD E2025 Functional Settlement Tier",
      badge: "External Ground Truth • Ch. 5 §5.4 & Ch. 7 §7.3",
      unit: "Categorical (3 UN Tiers)",
      source: "European JRC GHS-SMOD E2025 Degree of Urbanisation",
      formula: "30 → Urban Centre | 21–23 → Suburban/Cluster | 11–13 → Rural Fringe",
      whatItShows: "Independent UN/JRC functional settlement classification overlaid ex post onto H3 cells—never used to train the GNN.",
      howToRead: "Chapter 7 §7.3 proves GaWC economic rank drives density inside Red Urban Centres (p = 0.023) but drops to statistical zero inside Amber Suburban Clusters (p = 0.671) and Green Rural Fringes (p = 0.642 post-1995).",
      scaleNote: "Matches 99.9% of the 5.25M Rule B built hexagons."
    },
    dfar: {
      title: "Terrain-Adjusted Density Surplus (ΔFAR)",
      badge: "Keim Residual Signal • Ch. 5 §5.3 & Ch. 7 §7.3",
      unit: "Δ FAR (Obs − Expected)",
      source: "Global Frisch–Waugh–Lovell 4-Control Baseline",
      formula: "ΔFAR_i = FAR_obs(i) − E[FAR | Slope, TPI, Water, Coast]",
      whatItShows: "Isolates human urban intensity above or below what local terrain alone predicts. Red cells pack far more floor space than expected for their slope/coastline; blue cells are sparser.",
      howToRead: "Use the Anomaly 'Metal Detector' (Top 5% ΔFAR) to spot vertical hillside marvels (Hong Kong Mid-Levels) or extreme downtown skyscrapers rising above flat-ground baselines.",
      scaleNote: "Forms the primary dependent variable of Chapter 7's 5.25M-hex two-level multilevel models."
    },
    street: {
      title: "Vehicular Street Density (km/km²)",
      badge: "Infrastructural Armature • Ch. 4 §4.2",
      unit: "km / km²",
      source: "GRIP4 + Overture/OSM vehicular street graph (tunnels/footpaths excluded)",
      formula: "street_len_i = total vehicular centreline length / H3_area",
      whatItShows: "Captures fine-grained gridded block permeability versus wide-mesh superblocks or highway-dominated fringes.",
      howToRead: "Bright yellow/green corridors trace dense walkable street grids (e.g., Tokyo, Paris, Barcelona), whereas dark purple cells indicate mega-plots, campuses, or unmapped informal lanes (Ch. 4 §4.4.1).",
      scaleNote: "High street density distinguishes fine-grid M0 (9.81 km/km²) from wide-mesh superblocks M1 (1.52 km/km²) and M2 (1.22 km/km²)."
    },
    orient: {
      title: "Street Orientation Entropy",
      badge: "Grid Order vs. Contour Bending • Ch. 5 §5.3",
      unit: "Shannon Entropy (0–1)",
      source: "Bearing distribution of vehicular street segments",
      formula: "H_orient = −Σ p_b ln(p_b) across angular bearing bins",
      whatItShows: "Measures whether streets align along an orthogonal cardinal grid (low entropy, dark purple) or twist organically along hills, rivers, and historic paths (high entropy, yellow/green).",
      howToRead: "Chapter 5 §5.3 shows street grids bend identically onto 10–15° hillsides (+29.5% entropy) in both wealthy and developing cities.",
      scaleNote: "Directly exposes Jeffersonian/Spanish colonial orthogonal grids versus organic medieval or hilly terrain."
    },
    contrast: {
      title: "1-Ring Latent Boundary Contrast",
      badge: "Morphological Disjunctions • Ch. 5–6",
      unit: "Euclidean ΔZ (32-D)",
      source: "Mean || z_ortho(i) − z_ortho(j) || across 6 H3 1-ring neighbours",
      whatItShows: "Measures how sharply a neighbourhood differs in 32-D GNN morphology from its immediate six neighbours—detecting abrupt urban edges, gated enclaves, waterfront towers, and expressway seams.",
      howToRead: "Bright glowing cells mark sharp morphological frontiers where hyper-dense towers or industrial campuses directly abut low-rise residential fabric or parkland.",
      scaleNote: "Independent of raw scale—derived strictly from terrain-orthogonal 32-D latent distances."
    }
  };

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function loadNotes() {
    try {
      const raw = localStorage.getItem(NOTES_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }
  function saveNotes() {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(STATE.notes)); } catch (_) {}
    renderNotesSummary();
  }

  // ---------------------------------------------------------------------------
  // Tile Basemap Helpers (100% Keyless Esri + OSM Fallback)
  // ---------------------------------------------------------------------------
  function getTileConfig(mode) {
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
    if (mode === "street") {
      return {
        base: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        labels: null,
        attr: "&copy; OpenStreetMap contributors"
      };
    }
    return {
      base: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      attr: "Tiles &copy; Esri"
    };
  }

  function applyBasemapTo(mapObj, tileRef, labelRef, mode) {
    if (!mapObj) return [tileRef, labelRef];
    if (tileRef) { try { mapObj.removeLayer(tileRef); } catch (_) {} }
    if (labelRef) { try { mapObj.removeLayer(labelRef); } catch (_) {} }
    const cfg = getTileConfig(mode);
    const t = L.tileLayer(cfg.base, { attribution: cfg.attr, maxNativeZoom: 16, maxZoom: 19 }).addTo(mapObj);
    let l = null;
    if (cfg.labels) {
      l = L.tileLayer(cfg.labels, { attribution: "", maxNativeZoom: 16, maxZoom: 19, opacity: 0.85 }).addTo(mapObj);
    }
    t.on("tileerror", (() => {
      let errs = 0, loads = 0, fell = false;
      t.on("tileload", () => { loads++; });
      return () => {
        errs++;
        if (!fell && errs >= 4 && loads === 0) {
          fell = true;
          t.setUrl("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
          if (l) { try { mapObj.removeLayer(l); } catch (_) {} }
        }
      };
    })());
    return [t, l];
  }

  // ---------------------------------------------------------------------------
  // Binary GUA4 Decoder & H3 Geometry + Spatial Grid Builder
  // ---------------------------------------------------------------------------
  function mercX(lon) { return (lon + 180.0) / 360.0; }
  function mercY(lat) {
    const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180.0);
    return 0.5 - Math.log((1.0 + s) / (1.0 - s)) / (4.0 * Math.PI);
  }

  async function fetchAndDecodeCity(rawName) {
    if (CITY_CACHE.has(rawName)) return CITY_CACHE.get(rawName);
    const meta = CITY_BY_RAW[rawName];
    if (!meta) throw new Error(`Unknown city: ${rawName}`);

    const resp = await fetch(`${DATA_DIR}/${encodeURIComponent(rawName)}.bin.gz`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${rawName}.bin.gz`);
    let buf = await resp.arrayBuffer();
    const head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
    if (head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b) {
      if (typeof DecompressionStream !== "function") {
        throw new Error("Browser lacks DecompressionStream('gzip')");
      }
      const ds = new DecompressionStream("gzip");
      buf = await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer();
    }

    const dv = new DataView(buf);
    const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magic !== "GUA4") throw new Error(`Invalid binary magic ${magic} for ${rawName}`);

    const version = dv.getUint16(4, true);
    const flags = dv.getUint16(6, true);
    const n = dv.getUint32(8, true);
    const cbdLat = dv.getFloat32(12, true);
    const cbdLon = dv.getFloat32(16, true);

    let off = 32;
    const takeU32 = () => { const a = new Uint32Array(buf.slice(off, off + n * 4)); off += n * 4; return a; };
    const takeU16 = () => { const a = new Uint16Array(buf.slice(off, off + n * 2)); off += n * 2; return a; };
    const takeI16 = () => { const a = new Int16Array(buf.slice(off, off + n * 2)); off += n * 2; return a; };
    const takeU8  = () => { const a = new Uint8Array(buf.slice(off, off + n)); off += n; return a; };

    const h3Hi = takeU32();
    const h3Lo = takeU32();
    const morph = takeU8();
    const epoch = takeU8();
    const smod = takeU8();
    const dist10 = takeU16();
    const far100 = takeU16();
    const bcr1000 = takeU16();
    const height10 = takeU16();
    const dfar100 = takeI16();
    const slope10 = takeU16();
    const street10 = takeU16();
    const orient1000 = takeU16();
    const contrast100 = takeU16();
    const bcount = takeU16();
    const submorph = (version >= 2 && off + n <= buf.byteLength) ? takeU8() : null;

    // Build H3 boundaries -> WebMercator normalized coords + spatial lookup grid
    const polyMX = new Float32Array(n * 6);
    const polyMY = new Float32Array(n * 6);
    const polyLen = new Uint8Array(n);
    const cenLat = new Float32Array(n);
    const cenLon = new Float32Array(n);
    const h3Strings = new Array(n);

    let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
    for (let i = 0; i < n; i++) {
      const hs = (h3Hi[i] >>> 0).toString(16).padStart(7, "0") + (h3Lo[i] >>> 0).toString(16).padStart(8, "0");
      h3Strings[i] = hs;
      const bnd = h3.cellToBoundary(hs);
      const vc = Math.min(6, bnd.length);
      polyLen[i] = vc;
      let sLat = 0, sLon = 0;
      const base = i * 6;
      for (let v = 0; v < vc; v++) {
        const la = bnd[v][0], lo = bnd[v][1];
        sLat += la; sLon += lo;
        polyMX[base + v] = mercX(lo);
        polyMY[base + v] = mercY(la);
      }
      const cLa = sLat / vc, cLo = sLon / vc;
      cenLat[i] = cLa;
      cenLon[i] = cLo;
      if (cLa < minLat) minLat = cLa;
      if (cLa > maxLat) maxLat = cLa;
      if (cLo < minLon) minLon = cLo;
      if (cLo > maxLon) maxLon = cLo;
    }

    // 64 x 64 spatial hash grid for O(1) hover & click hit-testing
    const GS = 64;
    const grid = new Array(GS * GS);
    const latSpan = Math.max(1e-6, maxLat - minLat);
    const lonSpan = Math.max(1e-6, maxLon - minLon);
    for (let i = 0; i < n; i++) {
      const gx = Math.min(GS - 1, Math.max(0, Math.floor(((cenLon[i] - minLon) / lonSpan) * GS)));
      const gy = Math.min(GS - 1, Math.max(0, Math.floor(((cenLat[i] - minLat) / latSpan) * GS)));
      const cell = gy * GS + gx;
      if (!grid[cell]) grid[cell] = [];
      grid[cell].push(i);
    }

    // Precompute P95 thresholds for Anomaly Metal Detector
    const dfarSorted = Float32Array.from(dfar100).sort();
    const conSorted = Float32Array.from(contrast100).sort();
    const p95Dfar = dfarSorted[Math.floor(n * 0.95)] || 0;
    const p95Con = conSorted[Math.floor(n * 0.95)] || 0;
    const p90Con = conSorted[Math.floor(n * 0.90)] || 0;

    // Precompute 4-Zone City Anatomy easing classification in O(N)
    const easeZone = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const m = morph[i];
      const sm = smod[i];
      const d = dist10[i] / 10;
      const f = far100[i] / 100;
      const sl = slope10[i] / 10;
      if (m === 0 || m === 2 || (d <= 5.0 && f >= 0.8)) {
        easeZone[i] = 0; // Converging Global Core
      } else if (m === 1 || m === 3 || m === 4 || m === 5 || (sm === 2 && m < 9)) {
        easeZone[i] = 1; // Regional Inner Urban Fabric
      } else if (sl >= 10.0 || m >= 9 || sm === 0) {
        easeZone[i] = 3; // Hillsides & Rural Fringe
      } else {
        easeZone[i] = 2; // Everyday Suburbs & Edge
      }
    }

    // Precompute static north-to-south draw order (painter's algorithm for 3D prisms)
    const drawOrder = new Int32Array(n);
    for (let i = 0; i < n; i++) drawOrder[i] = i;
    drawOrder.sort((a, b) => cenLat[b] - cenLat[a]);

    const obj = {
      meta, raw: rawName, n, flags, cbdLat, cbdLon,
      hasGhsl: (flags & 1) === 1,
      version,
      h3Strings, morph, submorph, epoch, smod, easeZone,
      dist10, far100, bcr1000, height10, dfar100, slope10, street10, orient1000, contrast100, bcount,
      polyMX, polyMY, polyLen, cenLat, cenLon, drawOrder,
      bounds: [[minLat, minLon], [maxLat, maxLon]],
      gridMeta: { GS, minLat, minLon, latSpan, lonSpan },
      grid,
      p95Dfar, p95Con, p90Con
    };
    CITY_CACHE.set(rawName, obj);
    return obj;
  }

  // ---------------------------------------------------------------------------
  // Colour Scales (Perceptual, Accessible & Consistent with Dissertation Plates)
  // ---------------------------------------------------------------------------
  function lerpColor(stops, t) {
    const x = Math.max(0, Math.min(1, t));
    const idx = x * (stops.length - 1);
    const i0 = Math.floor(idx), i1 = Math.min(stops.length - 1, i0 + 1);
    const f = idx - i0;
    const r = Math.round(stops[i0][0] + (stops[i1][0] - stops[i0][0]) * f);
    const g = Math.round(stops[i0][1] + (stops[i1][1] - stops[i0][1]) * f);
    const b = Math.round(stops[i0][2] + (stops[i1][2] - stops[i0][2]) * f);
    return `rgb(${r},${g},${b})`;
  }

  const RAMPS = {
    plasma: [[13,8,135],[126,3,168],[204,71,120],[248,149,64],[240,249,33]],
    viridis: [[68,1,84],[59,82,139],[33,145,140],[94,201,98],[253,231,37]],
    magma: [[15,12,41],[114,31,129],[214,69,108],[253,158,108],[252,253,191]],
    terrain: [[16,185,129],[245,158,11],[239,68,68],[153,27,27]],
    diverging: [[37,99,235],[148,163,184],[239,68,68]]
  };

  // Prebuild 256-entry colour LUTs for fast continuous rendering without string allocation per hex
  function buildLut(ramp) {
    const lut = new Array(256);
    for (let i = 0; i < 256; i++) lut[i] = lerpColor(ramp, i / 255);
    return lut;
  }
  const LUT_PLASMA = buildLut(RAMPS.plasma);
  const LUT_VIRIDIS = buildLut(RAMPS.viridis);
  const LUT_MAGMA = buildLut(RAMPS.magma);
  const LUT_TERRAIN = buildLut(RAMPS.terrain);
  const LUT_DIV = buildLut(RAMPS.diverging);

  // ---------------------------------------------------------------------------
  // Nested K = 12..60 Hierarchical Subtype Cut Cache (Strictly Inside M0–M11)
  // ---------------------------------------------------------------------------
  const SUB_CUT_CACHE = new Map();
  let SUB_PARENT_COUNTS = null;

  function getSubCutState(kRaw) {
    const sd = INDEX?.meta?.sub_dendrogram;
    const subs = INDEX?.meta?.submorphotypes;
    if (!sd || !subs || !subs.length) return null;
    const k = Math.max(12, Math.min(sd.n_leaves || 60, Math.round(kRaw || 24)));
    if (SUB_CUT_CACHE.has(k)) return SUB_CUT_CACHE.get(k);

    const nLeaves = sd.n_leaves || subs.length;
    if (!SUB_PARENT_COUNTS) {
      SUB_PARENT_COUNTS = new Int32Array(12);
      subs.forEach(s => { SUB_PARENT_COUNTS[s.parent]++; });
    }

    // Start with singleton leaf clusters 0..59; apply the first (60 - k) within-parent merges
    const clusters = new Map();
    const activeIds = new Set();
    for (let i = 0; i < nLeaves; i++) {
      clusters.set(i, [i]);
      activeIds.add(i);
    }
    const nMerges = nLeaves - k;
    for (let step = 0; step < nMerges; step++) {
      const row = sd.linkage[step];
      const a = row[0], b = row[1];
      const merged = (clusters.get(a) || []).concat(clusters.get(b) || []);
      clusters.set(nLeaves + step, merged);
      activeIds.delete(a);
      activeIds.delete(b);
      activeIds.add(nLeaves + step);
    }

    const leafToGroup = new Int16Array(nLeaves);
    const groups = [];
    let gid = 0;
    const sortedClusters = Array.from(activeIds)
      .map(id => clusters.get(id).slice().sort((a, b) => a - b))
      .sort((a, b) => a[0] - b[0]);

    sortedClusters.forEach(leaves => {
      const pId = subs[leaves[0]].parent;
      const pMeta = INDEX.meta.morphotypes[pId];
      const isWholeParent = leaves.length === SUB_PARENT_COUNTS[pId];
      let totShare = 0, wFar = 0, wH = 0, wStr = 0;
      let domLeaf = subs[leaves[0]];
      leaves.forEach(l => {
        const s = subs[l];
        const w = Math.max(0.001, s.share);
        totShare += s.share;
        wFar += s.far * w;
        wH += s.h * w;
        wStr += s.str * w;
        if (s.share > domLeaf.share) domLeaf = s;
        leafToGroup[l] = gid;
      });
      const wSum = Math.max(0.001, leaves.reduce((acc, l) => acc + Math.max(0.001, subs[l].share), 0));
      let code, label, color, note;
      if (isWholeParent) {
        code = pMeta.id;
        label = pMeta.label.split(" ").slice(0, 4).join(" ");
        color = pMeta.color;
        note = pMeta.note;
      } else if (leaves.length === 1) {
        code = subs[leaves[0]].code;
        label = subs[leaves[0]].label;
        color = subs[leaves[0]].color;
        note = subs[leaves[0]].note;
      } else {
        const letters = leaves.map(l => subs[l].code.slice(String(pId).length + 1)).join("");
        code = `M${pId}${letters}`;
        label = `${domLeaf.label} (${leaves.length} merged)`;
        color = domLeaf.color;
        note = `Merged ${leaves.map(l => subs[l].code).join("+")} • Avg FAR ${(wFar / wSum).toFixed(3)} • H ${(wH / wSum).toFixed(1)}m • Streets ${(wStr / wSum).toFixed(2)}`;
      }
      groups.push({
        id: gid, parent: pId, leaves, isWholeParent, code, label, color,
        share: totShare, far: wFar / wSum, h: wH / wSum, str: wStr / wSum, note
      });
      gid++;
    });

    const dLow = nMerges > 0 ? sd.linkage[nMerges - 1][2] : 0;
    const dHigh = nMerges < sd.linkage.length ? sd.linkage[nMerges][2] : sd.within_max_dist;
    const cutDist = 0.5 * (dLow + dHigh);
    const activeBreak = (k > 12 && sd.breaks) ? (sd.breaks.find(b => b.k === k) || null) : null;
    const cumR2 = activeBreak ? activeBreak.cum_r2_pct : 0;
    const out = { k, leafToGroup, groups, cutDist, activeBreak, cumR2 };
    SUB_CUT_CACHE.set(k, out);
    return out;
  }

  function getHexFillColor(cityObj, i, layer) {
    if (layer === "ease") {
      const z = cityObj.easeZone ? cityObj.easeZone[i] : 2;
      return EASE_META[z]?.color || "#64748b";
    }
    if (layer === "morph") {
      const m = cityObj.morph[i];
      return INDEX.meta.morphotypes[m]?.color || "#64748b";
    }
    if (layer === "submorph") {
      const sub = cityObj.submorph ? cityObj.submorph[i] : -1;
      const cut = getSubCutState(STATE.subCutK);
      if (sub >= 0 && cut) {
        const g = cut.groups[cut.leafToGroup[sub]];
        if (g) return g.color;
      }
      return INDEX.meta.morphotypes[cityObj.morph[i]]?.color || "#64748b";
    }
    if (layer === "sparse_height") {
      return SH_META[getShClass(cityObj, i)]?.color || "#64748b";
    }
    if (layer === "epoch") {
      const ep = cityObj.epoch[i];
      if (ep === 0) return "#f59e0b";
      if (ep === 1) return "#3b82f6";
      if (ep === 2) return "#10b981";
      return "#64748b";
    }
    if (layer === "smod") {
      const sm = cityObj.smod[i];
      if (sm === 2) return "#ef4444";
      if (sm === 1) return "#f59e0b";
      if (sm === 0) return "#10b981";
      return "#64748b";
    }
    if (layer === "far") {
      const v = Math.min(1, Math.log1p(cityObj.far100[i] / 100) / Math.log1p(3.5));
      return LUT_PLASMA[Math.floor(v * 255)];
    }
    if (layer === "height") {
      const v = Math.min(1, Math.log1p(cityObj.height10[i] / 10) / Math.log1p(45));
      return LUT_MAGMA[Math.floor(v * 255)];
    }
    if (layer === "bcr") {
      const v = Math.min(1, (cityObj.bcr1000[i] / 1000) / 0.45);
      return LUT_PLASMA[Math.floor(v * 255)];
    }
    if (layer === "slope") {
      const v = Math.min(1, (cityObj.slope10[i] / 10) / 25);
      return LUT_TERRAIN[Math.floor(v * 255)];
    }
    if (layer === "dfar") {
      const d = cityObj.dfar100[i] / 100;
      const v = Math.max(0, Math.min(1, (d + 0.3) / 1.2));
      return LUT_DIV[Math.floor(v * 255)];
    }
    if (layer === "street") {
      const v = Math.min(1, (cityObj.street10[i] / 10) / 22);
      return LUT_VIRIDIS[Math.floor(v * 255)];
    }
    if (layer === "orient") {
      const v = Math.min(1, (cityObj.orient1000[i] / 1000));
      return LUT_VIRIDIS[Math.floor(v * 255)];
    }
    if (layer === "contrast") {
      const v = Math.min(1, (cityObj.contrast100[i] / 100) / 8);
      return LUT_MAGMA[Math.floor(v * 255)];
    }
    return "#3b82f6";
  }

  // ---------------------------------------------------------------------------
  // 3D Hexagonal Prism Shading & Extrusion Helpers (Zero-Alloc Buffers)
  // ---------------------------------------------------------------------------
  const COLOR_SHADE_CACHE = new Map();
  const TMP_VX = new Float32Array(6);
  const TMP_VY = new Float32Array(6);

  function getColorShades(cssColor) {
    const cached = COLOR_SHADE_CACHE.get(cssColor);
    if (cached) return cached;
    let r = 100, g = 116, b = 139;
    if (cssColor && cssColor[0] === "#" && cssColor.length === 7) {
      r = parseInt(cssColor.slice(1, 3), 16);
      g = parseInt(cssColor.slice(3, 5), 16);
      b = parseInt(cssColor.slice(5, 7), 16);
    } else if (cssColor && cssColor.startsWith("rgb(")) {
      const m = cssColor.match(/\d+/g);
      if (m && m.length >= 3) { r = +m[0]; g = +m[1]; b = +m[2]; }
    }
    const mult = f => `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
    const out = { top: cssColor, wallL: mult(0.78), wallM: mult(0.65), wallR: mult(0.52) };
    COLOR_SHADE_CACHE.set(cssColor, out);
    return out;
  }

  function getExtrudePx(cityObj, i, zoom) {
    const h = cityObj.height10[i] / 10.0;
    const zoomFactor = Math.pow(2.0, (zoom - 10) * 0.55);
    return Math.min(180, h * 1.15 * STATE.extrudeScale * zoomFactor);
  }

  // ---------------------------------------------------------------------------
  // Custom Retina HTML5 Canvas Layer for 60 FPS Multi-City H3 Rendering
  // ---------------------------------------------------------------------------
  const H3CanvasLayer = L.Layer.extend({
    initialize: function (opts) {
      this._cityObj = null;
      this._isPrimary = !!(opts && opts.isPrimary);
    },
    onAdd: function (map) {
      this._map = map;
      this._canvas = L.DomUtil.create("canvas", "leaflet-layer leaflet-zoom-animated");
      this._canvas.style.pointerEvents = "none";
      this._ctx = this._canvas.getContext("2d");
      map.getPanes().overlayPane.appendChild(this._canvas);
      map.on("moveend zoomend resize", this._reset, this);
      this._reset();
    },
    onRemove: function (map) {
      map.getPanes().overlayPane.removeChild(this._canvas);
      map.off("moveend zoomend resize", this._reset, this);
    },
    setCity: function (cityObj) {
      this._cityObj = cityObj;
      this.redraw();
    },
    _reset: function () {
      if (!this._map) return;
      const size = this._map.getSize();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this._canvas.width = Math.round(size.x * dpr);
      this._canvas.height = Math.round(size.y * dpr);
      this._canvas.style.width = size.x + "px";
      this._canvas.style.height = size.y + "px";
      const tl = this._map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this._canvas, tl);
      this.redraw();
    },
    redraw: function () {
      if (!this._map || !this._ctx) return;
      const ctx = this._ctx;
      const size = this._map.getSize();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);

      const c = this._cityObj;
      if (!c || !STATE.showGrid) return;

      const zoom = this._map.getZoom();
      const scale = 256.0 * Math.pow(2.0, zoom);
      const tlWorld = this._map.project(this._map.containerPointToLatLng([0, 0]), zoom);
      const ox = tlWorld.x, oy = tlWorld.y;
      const pad = 28;
      const n = c.n;
      const polyMX = c.polyMX, polyMY = c.polyMY, polyLen = c.polyLen;
      const layer = STATE.layer;
      const mask = this._isPrimary ? STATE.filteredMaskA : null;
      const anom = this._isPrimary ? STATE.anomalyMaskA : null;
      const alpha = STATE.opacity;

      // Batch dimmed outlines first (subtle spatial context)
      if (mask) {
        ctx.save();
        ctx.strokeStyle = "rgba(148,163,184,0.14)";
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          if (mask[i]) continue;
          const b = i * 6;
          const x0 = polyMX[b] * scale - ox;
          const y0 = polyMY[b] * scale - oy;
          if (x0 < -pad || x0 > size.x + pad || y0 < -pad || y0 > size.y + pad) continue;
          const vc = polyLen[i];
          ctx.moveTo(x0, y0);
          for (let v = 1; v < vc; v++) {
            ctx.lineTo(polyMX[b + v] * scale - ox, polyMY[b + v] * scale - oy);
          }
          ctx.closePath();
        }
        ctx.stroke();
        ctx.restore();
      }

      // Active visible hexagons (flat 2D OR 3D extruded prisms back-to-front)
      const is3D = !!STATE.extrude3D;
      ctx.save();
      ctx.globalAlpha = is3D ? Math.max(0.84, alpha) : alpha;
      const showStroke = zoom >= 11;
      ctx.lineWidth = zoom >= 13 ? 0.9 : 0.45;
      ctx.strokeStyle = "rgba(15,23,42,0.38)";

      if (is3D) {
        const padBottom = 200;
        const order = c.drawOrder;
        const showRim = zoom >= 10;
        const rimLw = zoom >= 12 ? 0.7 : 0.4;
        for (let k = 0; k < n; k++) {
          const i = order[k];
          if (mask && !mask[i]) continue;
          const b = i * 6;
          const x0 = polyMX[b] * scale - ox;
          const y0 = polyMY[b] * scale - oy;
          if (x0 < -pad || x0 > size.x + pad || y0 < -pad || y0 > size.y + padBottom) continue;
          const vc = polyLen[i];
          let cx = 0, cy = 0;
          for (let v = 0; v < vc; v++) {
            const vx = polyMX[b + v] * scale - ox;
            const vy = polyMY[b + v] * scale - oy;
            TMP_VX[v] = vx;
            TMP_VY[v] = vy;
            cx += vx;
            cy += vy;
          }
          cx /= vc;
          cy /= vc;
          const dz = getExtrudePx(c, i, zoom);
          const sh = getColorShades(getHexFillColor(c, i, layer));

          if (dz >= 0.8) {
            for (let v = 0; v < vc; v++) {
              const vn = (v + 1) % vc;
              const ax = TMP_VX[v], ay = TMP_VY[v];
              const bx = TMP_VX[vn], by = TMP_VY[vn];
              const edx = bx - ax, edy = by - ay;
              let nx = -edy, ny = edx;
              const mx = 0.5 * (ax + bx) - cx, my = 0.5 * (ay + by) - cy;
              if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
              if (ny <= 0) continue; // back-facing north wall culled
              const nxu = nx / (Math.hypot(nx, ny) || 1);
              ctx.fillStyle = nxu < -0.25 ? sh.wallL : (nxu > 0.25 ? sh.wallR : sh.wallM);
              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(bx, by);
              ctx.lineTo(bx, by - dz);
              ctx.lineTo(ax, ay - dz);
              ctx.closePath();
              ctx.fill();
            }
          }

          ctx.beginPath();
          ctx.moveTo(TMP_VX[0], TMP_VY[0] - dz);
          for (let v = 1; v < vc; v++) ctx.lineTo(TMP_VX[v], TMP_VY[v] - dz);
          ctx.closePath();
          ctx.fillStyle = sh.top;
          ctx.fill();
          if (showRim) {
            ctx.strokeStyle = "rgba(255,255,255,0.22)";
            ctx.lineWidth = rimLw;
            ctx.stroke();
          }
        }
      } else {
        for (let i = 0; i < n; i++) {
          if (mask && !mask[i]) continue;
          const b = i * 6;
          const x0 = polyMX[b] * scale - ox;
          const y0 = polyMY[b] * scale - oy;
          if (x0 < -pad || x0 > size.x + pad || y0 < -pad || y0 > size.y + pad) continue;
          const vc = polyLen[i];
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          for (let v = 1; v < vc; v++) {
            ctx.lineTo(polyMX[b + v] * scale - ox, polyMY[b + v] * scale - oy);
          }
          ctx.closePath();
          ctx.fillStyle = getHexFillColor(c, i, layer);
          ctx.fill();
          if (showStroke) ctx.stroke();
        }
      }
      ctx.restore();

      // Anomaly "Metal Detector" highlight rings
      if (anom) {
        const padBotA = is3D ? 200 : pad;
        ctx.save();
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = zoom >= 12 ? 2.0 : 1.4;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          if (!anom[i] || (mask && !mask[i])) continue;
          const b = i * 6;
          const x0 = polyMX[b] * scale - ox;
          const y0 = polyMY[b] * scale - oy;
          if (x0 < -pad || x0 > size.x + pad || y0 < -pad || y0 > size.y + padBotA) continue;
          const dz = is3D ? getExtrudePx(c, i, zoom) : 0;
          const vc = polyLen[i];
          ctx.moveTo(x0, y0 - dz);
          for (let v = 1; v < vc; v++) {
            ctx.lineTo(polyMX[b + v] * scale - ox, polyMY[b + v] * scale - oy - dz);
          }
          ctx.closePath();
        }
        ctx.stroke();
        ctx.restore();
      }

      // Participatory Field Notes pins (white/cyan diamond rings)
      if (this._isPrimary) {
        const padBotN = is3D ? 200 : pad;
        const notes = STATE.notes;
        for (let i = 0; i < n; i++) {
          if (!notes[c.h3Strings[i]]) continue;
          const b = i * 6;
          const x0 = polyMX[b] * scale - ox;
          const y0 = polyMY[b] * scale - oy;
          if (x0 < -pad || x0 > size.x + pad || y0 < -pad || y0 > size.y + padBotN) continue;
          const dz = is3D ? getExtrudePx(c, i, zoom) : 0;
          const vc = polyLen[i];
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(x0, y0 - dz);
          for (let v = 1; v < vc; v++) ctx.lineTo(polyMX[b + v] * scale - ox, polyMY[b + v] * scale - oy - dz);
          ctx.closePath();
          ctx.strokeStyle = "#22d3ee";
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Hover & Selected hexagon highlights (lifted with subtle vertical pillar edges in 3D)
      if (this._isPrimary) {
        const drawHighlight = (idx, col, lw, withPillars) => {
          if (idx < 0 || idx >= n) return;
          const b = idx * 6, vc = polyLen[idx];
          const dz = is3D ? getExtrudePx(c, idx, zoom) : 0;
          ctx.save();
          if (withPillars && dz >= 1.5) {
            ctx.strokeStyle = col;
            ctx.globalAlpha = 0.55;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            for (let v = 0; v < vc; v++) {
              const vx = polyMX[b + v] * scale - ox;
              const vy = polyMY[b + v] * scale - oy;
              ctx.moveTo(vx, vy);
              ctx.lineTo(vx, vy - dz);
            }
            ctx.stroke();
            ctx.globalAlpha = 1.0;
          }
          ctx.beginPath();
          ctx.moveTo(polyMX[b] * scale - ox, polyMY[b] * scale - oy - dz);
          for (let v = 1; v < vc; v++) {
            ctx.lineTo(polyMX[b + v] * scale - ox, polyMY[b + v] * scale - oy - dz);
          }
          ctx.closePath();
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.stroke();
          ctx.restore();
        };
        if (STATE.hoverIdxA >= 0) drawHighlight(STATE.hoverIdxA, "#ffffff", 2.0, false);
        if (STATE.selectedIdxA >= 0) drawHighlight(STATE.selectedIdxA, "#facc15", 3.0, true);
      }
    }
  });

  // ---------------------------------------------------------------------------
  // O(1) Spatial-Grid Hex Hit-Testing
  // ---------------------------------------------------------------------------
  function hitTestHex(cityObj, lat, lon) {
    if (!cityObj) return -1;
    const gm = cityObj.gridMeta;
    const gx0 = Math.floor(((lon - gm.minLon) / gm.lonSpan) * gm.GS);
    const gy0 = Math.floor(((lat - gm.minLat) / gm.latSpan) * gm.GS);
    let best = -1, bestD2 = 1e9;
    for (let dy = -1; dy <= 1; dy++) {
      const gy = gy0 + dy;
      if (gy < 0 || gy >= gm.GS) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const gx = gx0 + dx;
        if (gx < 0 || gx >= gm.GS) continue;
        const bucket = cityObj.grid[gy * gm.GS + gx];
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const i = bucket[k];
          const dLat = cityObj.cenLat[i] - lat;
          const dLon = (cityObj.cenLon[i] - lon) * Math.cos(lat * Math.PI / 180);
          const d2 = dLat * dLat + dLon * dLon;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = i;
          }
        }
      }
    }
    // ~0.7 km H3 Res 8 outer radius threshold (~0.008 deg)
    return bestD2 < 0.00009 ? best : -1;
  }

  function pointInPoly(px, py, vx, vy, vc) {
    let inside = false;
    for (let i = 0, j = vc - 1; i < vc; j = i++) {
      const xi = vx[i], yi = vy[i], xj = vx[j], yj = vy[j];
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function hitTestHex3D(mapObj, cityObj, containerPt, latlng) {
    if (!STATE.extrude3D || !mapObj || !cityObj) return hitTestHex(cityObj, latlng.lat, latlng.lng);
    const gm = cityObj.gridMeta;
    const zoom = mapObj.getZoom();
    const scale = 256.0 * Math.pow(2.0, zoom);
    const tlWorld = mapObj.project(mapObj.containerPointToLatLng([0, 0]), zoom);
    const ox = tlWorld.x, oy = tlWorld.y;
    const px = containerPt.x, py = containerPt.y;
    const southLL = mapObj.containerPointToLatLng([px, py + 190]);
    const gx0 = Math.floor(((latlng.lng - gm.minLon) / gm.lonSpan) * gm.GS);
    const gyTop = Math.floor(((latlng.lat - gm.minLat) / gm.latSpan) * gm.GS);
    const gyBot = Math.floor(((southLL.lat - gm.minLat) / gm.latSpan) * gm.GS);
    const gyMin = Math.max(0, Math.min(gyTop, gyBot) - 1);
    const gyMax = Math.min(gm.GS - 1, Math.max(gyTop, gyBot) + 1);

    const cands = [];
    for (let gy = gyMin; gy <= gyMax; gy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const gx = gx0 + dx;
        if (gx < 0 || gx >= gm.GS) continue;
        const bucket = cityObj.grid[gy * gm.GS + gx];
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) cands.push(bucket[k]);
      }
    }
    // Check front-to-back (south-to-north = ascending cenLat)
    cands.sort((a, b) => cityObj.cenLat[a] - cityObj.cenLat[b]);
    const mask = STATE.filteredMaskA;
    for (let ci = 0; ci < cands.length; ci++) {
      const i = cands[ci];
      if (mask && !mask[i]) continue;
      const b = i * 6, vc = cityObj.polyLen[i];
      const dz = getExtrudePx(cityObj, i, zoom);
      for (let v = 0; v < vc; v++) {
        TMP_VX[v] = cityObj.polyMX[b + v] * scale - ox;
        TMP_VY[v] = cityObj.polyMY[b + v] * scale - oy - dz;
      }
      if (pointInPoly(px, py, TMP_VX, TMP_VY, vc)) return i;
    }
    return hitTestHex(cityObj, latlng.lat, latlng.lng);
  }

  // ---------------------------------------------------------------------------
  // Cross-Filtering (Popelka + Cui Loop)
  // ---------------------------------------------------------------------------
  function recomputeFilters() {
    const c = STATE.activeCity;
    if (!c) {
      STATE.filteredMaskA = null;
      STATE.anomalyMaskA = null;
      STATE.filteredCountA = 0;
      return;
    }
    const n = c.n;
    const mask = new Uint8Array(n);
    const anom = STATE.anomalyMode !== "none" ? new Uint8Array(n) : null;
    const f = STATE.filters;
    let cnt = 0;

    for (let i = 0; i < n; i++) {
      let ok = true;
      if (f.easeSet && (!c.easeZone || !f.easeSet.has(c.easeZone[i]))) ok = false;
      if (ok && f.morphSet && !f.morphSet.has(c.morph[i])) ok = false;
      if (ok && f.subSet && (!c.submorph || !f.subSet.has(c.submorph[i]))) ok = false;
      if (ok && f.shSet && !f.shSet.has(getShClass(c, i))) ok = false;
      if (ok && f.epochSet && !f.epochSet.has(c.epoch[i])) ok = false;
      if (ok && f.smodSet && !f.smodSet.has(c.smod[i])) ok = false;
      if (ok && f.minDist > 0 && (c.dist10[i] / 10) < f.minDist) ok = false;
      if (ok && f.maxDist < 106 && (c.dist10[i] / 10) > f.maxDist) ok = false;
      if (ok && f.minFar > 0 && (c.far100[i] / 100) < f.minFar) ok = false;
      if (ok && f.maxFar != null && (c.far100[i] / 100) > f.maxFar) ok = false;
      if (ok && f.minH > 0 && (c.height10[i] / 10) < f.minH) ok = false;
      if (ok && f.maxH != null && (c.height10[i] / 10) > f.maxH) ok = false;
      if (ok && f.minSlope > 0 && (c.slope10[i] / 10) < f.minSlope) ok = false;
      if (ok && f.maxSlope != null && (c.slope10[i] / 10) > f.maxSlope) ok = false;
      if (ok && f.minContrast > 0 && (c.contrast100[i] / 100) < f.minContrast) ok = false;
      mask[i] = ok ? 1 : 0;
      if (ok) cnt++;

      if (anom) {
        let isAnom = false;
        if (STATE.anomalyMode === "dfar_top5") isAnom = c.dfar100[i] >= c.p95Dfar;
        else if (STATE.anomalyMode === "contrast_top5") isAnom = c.contrast100[i] >= c.p95Con;
        else if (STATE.anomalyMode === "steep_tall") isAnom = (c.slope10[i] / 10) >= 10.0 && (c.height10[i] / 10) >= 12.0;
        anom[i] = isAnom ? 1 : 0;
      }
    }

    const anyFilter = !!(
      f.easeSet || f.morphSet || f.subSet || f.shSet || f.epochSet || f.smodSet || f.minDist > 0 || f.maxDist < 106 ||
      f.minFar > 0 || f.maxFar != null || f.minH > 0 || f.maxH != null ||
      f.minSlope > 0 || f.maxSlope != null || f.minContrast > 0
    );
    STATE.filteredMaskA = anyFilter ? mask : null;
    STATE.anomalyMaskA = anom;
    STATE.filteredCountA = cnt;

    const btnClear = document.getElementById("btnClearBrush");
    if (btnClear) btnClear.classList.toggle("hidden", !anyFilter && STATE.anomalyMode === "none");

    if (hexLayerA) hexLayerA.redraw();
    updateHud();
    renderLayerLegend();
    renderRightStudio();
    if (STATE.distOpen) renderLinkedDistributions();
  }

  // ---------------------------------------------------------------------------
  // World Overview Markers (All 335 GaWC Cities)
  // ---------------------------------------------------------------------------
  function renderWorldMarkers() {
    if (!worldLayerA || !INDEX) return;
    worldLayerA.clearLayers();
    if (STATE.viewMode !== "world") return;

    const filtered = getFilteredCities();
    filtered.forEach(c => {
      const col = c.kept ? (INDEX.meta.clades.find(k => k.id === c.clade)?.color || "#3b82f6") : "#64748b";
      const rad = c.kept ? Math.max(4.5, Math.min(9.5, 4 + Math.sqrt(c.pop_m || 1) * 1.0)) : 3.8;
      const m = L.circleMarker([c.lat, c.lon], {
        radius: rad,
        color: c.kept ? "#0f172a" : "#cbd5e1",
        weight: c.kept ? 1.1 : 1.3,
        dashArray: c.kept ? null : "2,2",
        fillColor: col,
        fillOpacity: c.kept ? 0.9 : 0.6
      });
      m.bindTooltip(
        `<strong>${esc(c.label)}</strong> (${esc(c.iso)})<br/>` +
        `${esc(c.tier)} • ${c.n_hex.toLocaleString()} built H3 hexes<br/>` +
        `${c.kept ? esc(c.clade_name || "Rule B Independent") : "Merged Corridor → " + esc(c.abs_by || "Excluded")}`,
        { direction: "top", opacity: 0.95 }
      );
      m.on("click", () => { window.selectCity(c.raw); });
      m.addTo(worldLayerA);
    });
  }

  // ---------------------------------------------------------------------------
  // City Selection & Loading
  // ---------------------------------------------------------------------------
  function resolveCityKey(name) {
    if (!name) return "";
    if (CITY_BY_RAW[name]) return name;
    const alt = String(name).replace(/ /g, "_");
    return CITY_BY_RAW[alt] ? alt : "";
  }

  window.selectCity = async function (rawName) {
    const key = resolveCityKey(rawName);
    if (!key) return;
    const loading = document.getElementById("hudLoading");
    if (loading) loading.classList.remove("hidden");

    try {
      const cityObj = await fetchAndDecodeCity(key);
      STATE.activeCity = cityObj;
      STATE.viewMode = "city";
      STATE.selectedIdxA = -1;
      STATE.hoverIdxA = -1;
      window.closeHexPortal();
      renderWorldMarkers();
      if (hexLayerA) hexLayerA.setCity(cityObj);
      mapA.fitBounds(cityObj.bounds, { padding: [24, 24], maxZoom: 12 });

      // Update URL parameter cleanly without reload
      const url = new URL(window.location.href);
      url.searchParams.set("view", "atlas");
      url.searchParams.set("city", key);
      window.history.replaceState({}, "", url.toString());

      // Check GHSL availability for Epoch / SMOD layers
      if (!cityObj.hasGhsl && (STATE.layer === "epoch" || STATE.layer === "smod")) {
        STATE.layer = "morph";
        const sel = document.getElementById("layerSelect");
        if (sel) sel.value = "morph";
      }

      recomputeFilters();
      updateReasoningInsight();
      updatePipelineNote();
      filterCityList();
      renderRightStudio();
      window.dispatchEvent(new CustomEvent("atlas:citychange", { detail: { city: key } }));
    } catch (err) {
      alert(`Failed to load ${key}: ${err.message}`);
    } finally {
      if (loading) loading.classList.add("hidden");
    }
  };

  window.showWorldOverview = function () {
    STATE.viewMode = "world";
    STATE.activeCity = null;
    STATE.selectedIdxA = -1;
    window.closeHexPortal();
    if (hexLayerA) hexLayerA.setCity(null);
    renderWorldMarkers();
    if (mapA) mapA.setView([20, 10], 2);
    const url = new URL(window.location.href);
    url.searchParams.set("view", "atlas");
    url.searchParams.delete("city");
    window.history.replaceState({}, "", url.toString());
    updateHud();
    renderLayerLegend();
    updateReasoningInsight();
    filterCityList();
    renderRightStudio();
  };

  function updateHud() {
    const titleEl = document.getElementById("hudTitle");
    const statsEl = document.getElementById("hudStats");
    const gridBtn = document.getElementById("hudBtnToggleGrid");
    const sijoriBtn = document.getElementById("hudLinkSijoriLab");
    if (!titleEl || !statsEl) return;

    if (STATE.viewMode === "world" || !STATE.activeCity) {
      if (gridBtn) gridBtn.classList.add("hidden");
      if (sijoriBtn) sijoriBtn.classList.add("hidden");
      titleEl.textContent = "Global Overview (335 GaWC Cities)";
      statsEl.textContent = `${INDEX ? INDEX.meta.total_hexes.toLocaleString() : "6,987,779"} built H3 Res 8 hexes • Click any dot or pick from sidebar`;
      return;
    }
    if (gridBtn) gridBtn.classList.remove("hidden");
    if (sijoriBtn) {
      const TERRAIN_LAB_REGIONS = new Set([
        "Singapore", "Hong_Kong", "Taipei", "Kuala_Lumpur", "Dubai",
        "Xiamen", "Seoul", "Istanbul", "Chongqing", "Tijuana", "Rio_de_Janeiro"
      ]);
      const rawName = STATE.activeCity.raw || "";
      const hasLab = TERRAIN_LAB_REGIONS.has(rawName);
      sijoriBtn.classList.toggle("hidden", !hasLab);
      if (hasLab) {
        sijoriBtn.href = `sijori_terrain_lab.html?region=${encodeURIComponent(rawName)}`;
        sijoriBtn.textContent = "25 m Terrain Lab →";
      }
    }

    const c = STATE.activeCity;
    const m = c.meta;
    const mask = STATE.filteredMaskA;
    let sumFar = 0, sumH = 0, cnt = 0;
    for (let i = 0; i < c.n; i++) {
      if (mask && !mask[i]) continue;
      sumFar += c.far100[i] / 100;
      sumH += c.height10[i] / 10;
      cnt++;
    }
    const meanFar = cnt ? (sumFar / cnt).toFixed(3) : "—";
    const meanH = cnt ? (sumH / cnt).toFixed(1) : "—";
    const ruleTag = m.kept ? "Rule B" : (m.is_salvador_collision ? "Excluded (Geocoding)" : `Merged → ${m.abs_by}`);
    titleEl.textContent = `${m.label} (${m.iso})`;
    statsEl.textContent = `${cnt.toLocaleString()} / ${c.n.toLocaleString()} hexes • Mean FAR ${meanFar} • Mean H ${meanH}m • ${m.tier} • ${ruleTag}`;
  }

  function updateReasoningInsight() {
    const el = document.getElementById("reasoningInsightBox");
    if (!el) return;
    if (!STATE.activeCity) {
      el.innerHTML = `<strong>Overview First:</strong> 267 independent Rule B city-regions (coloured by 6 built-form families C1–C6) plus 68 corridor/satellite cities. Click any city to inspect its neighbourhood geometry.`;
      return;
    }
    const m = STATE.activeCity.meta;
    const notes = {
      all: `Showing all <strong>${m.n_hex.toLocaleString()}</strong> built H3 Res 8 hexagons in <strong>${esc(m.label)}</strong>. ${m.kept ? `Clustered into <strong>${esc(m.clade_name || "—")}</strong>.` : `Absorbed under Rule B into <strong>${esc(m.abs_by || "—")}</strong> to prevent double-counting.`}`,
      cbd: `<strong>CBD Convergence Lens (0–5 km):</strong> Isolates downtown core hexagons (0–5 km mean FAR = <strong>${m.cbd_far ?? "—"}</strong>, mean height = <strong>${m.cbd_h ?? "—"} m</strong>). Globally, Alpha++–Alpha+ cores converge −53.4% vs. Sufficiency across continents.`,
      suburb: `<strong>Suburban Divergence Lens (15–50 km):</strong> Isolates metropolitan outer rings where global rank attenuates and regional building/street traditions dominate (28.82% AUE regional PERMANOVA share).`,
      steep: `<strong>Hillside Engineering Lens (Slope ≥ 10°):</strong> Examines how steep terrain constrains coverage (−94.6% globally above 25°) and whether vertical height substitutes for ground area (mean city slope ${m.slope ?? "—"}°, ${m.saiz ?? "—"}% Saiz-constrained).`,
      contrast: `<strong>Boundary Contrast Lens (Top 10%):</strong> Highlights abrupt 1-ring morphological transitions in 32-D latent space—high-rise towers or superblocks abutting historic low-rise fabric.`,
      post95: m.has_ghsl
        ? `<strong>Post-1995 Growth Lens:</strong> Colours neighbourhoods by GHSL R2023A construction epoch (Pre-1975 Historic vs. 1975–1995 vs. Post-1995 expansion).`
        : `<strong>Epoch Note:</strong> Hex-level GHSL build epochs are stored for the 267 primary Rule B cities; this merged corridor city renders its full geometric morphotypes instead.`
    };
    el.innerHTML = notes[STATE.preset] || notes.all;
  }

  function updatePipelineNote() {
    const el = document.getElementById("pipelineCityNote");
    if (!el || !STATE.activeCity) return;
    const m = STATE.activeCity.meta;
    el.innerHTML = `Active: <strong>${esc(m.label)}</strong> | ${m.n_hex.toLocaleString()} hexes | GHSL/SMOD: ${m.has_ghsl ? "Included (Rule B)" : "Geometry-only (Merged/Excluded)"} | ${m.is_salvador_collision ? "Note: Excluded upstream for 2.0 km San Salvador geocoding collision" : "Verified"}`;
  }

  // ---------------------------------------------------------------------------
  // City List & Filters
  // ---------------------------------------------------------------------------
  function getFilteredCities() {
    if (!INDEX) return [];
    const q = (document.getElementById("citySearchInput")?.value || "").trim().toLowerCase();
    const reg = document.getElementById("cityRegionFilter")?.value || "ALL";
    const rule = document.getElementById("cityRuleFilter")?.value || "ALL";
    return INDEX.cities.filter(c => {
      if (q && !(c.label.toLowerCase().includes(q) || c.raw.toLowerCase().includes(q) || c.iso.toLowerCase().includes(q) || c.country.toLowerCase().includes(q))) return false;
      if (reg !== "ALL" && c.reg !== reg) return false;
      if (rule === "KEPT" && !c.kept) return false;
      if (rule === "MERGED" && c.kept) return false;
      if (rule === "ALPHA" && !c.tier.startsWith("Alpha")) return false;
      if (STATE.cladeFilter != null && (c.near_clade ?? c.clade) !== STATE.cladeFilter) return false;
      return true;
    });
  }

  window.filterCityList = function () {
    const list = getFilteredCities();
    const badge = document.getElementById("cityMatchCount");
    if (badge) badge.textContent = `${list.length} / ${INDEX ? INDEX.cities.length : 335}`;
    const box = document.getElementById("cityListBox");
    if (!box) return;
    const activeRaw = STATE.activeCity?.raw;
    box.innerHTML = list.map(c => {
      const col = c.kept ? (INDEX.meta.clades.find(k => k.id === c.clade)?.color || "#3b82f6") : "#64748b";
      const isAct = c.raw === activeRaw;
      return `<button onclick="window.selectCity('${esc(c.raw)}')" class="w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-[var(--card-hover)] cursor-pointer ${isAct ? "bg-blue-600/20 border-l-2 border-blue-500" : ""}">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2 h-2 rounded-full shrink-0" style="background:${col}"></span>
          <span class="truncate font-semibold ${isAct ? "text-blue-300" : "text-[var(--foreground)]"}">${esc(c.label)}</span>
        </div>
        <span class="shrink-0 font-mono text-[10px] text-[var(--muted-foreground)]">${c.n_hex.toLocaleString()}</span>
      </button>`;
    }).join("");
    if (STATE.viewMode === "world") renderWorldMarkers();
  };

  // ---------------------------------------------------------------------------
  // Interactive Legend + Cross-Filter Brushing
  // ---------------------------------------------------------------------------
  function renderLayerLegend() {
    const box = document.getElementById("layerLegendBox");
    if (!box || !INDEX) return;
    const c = STATE.activeCity;
    const layer = STATE.layer;

    if (layer === "ease") {
      const counts = new Int32Array(4);
      if (c && c.easeZone) {
        for (let i = 0; i < c.n; i++) counts[c.easeZone[i]]++;
      }
      box.innerHTML = EASE_META.map(z => {
        const active = !STATE.filters.easeSet || STATE.filters.easeSet.has(z.id);
        const cntTxt = c ? `${((counts[z.id] / c.n) * 100).toFixed(1)}%` : "Zone " + (z.id + 1);
        return `<button onclick="window.toggleCatFilter('easeSet', ${z.id})" class="w-full p-2 rounded-xl border text-left space-y-0.5 text-[10px] cursor-pointer transition ${active ? "bg-[var(--muted-bg)] border-[var(--border)] hover:border-blue-500" : "opacity-40 bg-[var(--muted-bg)] border-transparent"}">
          <div class="flex items-center justify-between gap-1.5">
            <span class="flex items-center gap-1.5 font-bold text-[var(--foreground)]"><span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:${z.color}"></span>${esc(z.label)}</span>
            <span class="font-mono text-[var(--muted-foreground)]">${cntTxt}</span>
          </div>
          <div class="text-[9.5px] text-[var(--muted-foreground)] leading-snug">${esc(z.desc)}</div>
        </button>`;
      }).join("");
      return;
    }

    if (layer === "morph") {
      const counts = new Int32Array(12);
      if (c) {
        for (let i = 0; i < c.n; i++) counts[c.morph[i]]++;
      }
      box.innerHTML = INDEX.meta.morphotypes.map(m => {
        const active = !STATE.filters.morphSet || STATE.filters.morphSet.has(m.idx);
        const cntTxt = c ? `${counts[m.idx].toLocaleString()} (${((counts[m.idx] / c.n) * 100).toFixed(1)}%)` : `${m.share}% global`;
        return `<button onclick="window.toggleMorphFilter(${m.idx})" class="w-full px-2 py-1 rounded-lg border text-left flex items-center justify-between gap-1.5 text-[10px] cursor-pointer transition ${active ? "bg-[var(--muted-bg)] border-[var(--border)] hover:border-blue-500" : "opacity-40 bg-[var(--muted-bg)] border-transparent"}">
          <span class="flex items-center gap-1.5 min-w-0">
            <span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:${m.color}"></span>
            <span class="truncate font-semibold">${esc(m.id)}: ${esc(m.label)}</span>
          </span>
          <span class="font-mono shrink-0 text-[var(--muted-foreground)]">${cntTxt}</span>
        </button>`;
      }).join("");
      return;
    }

    if (layer === "submorph") {
      const cut = getSubCutState(STATE.subCutK);
      if (!cut) { box.innerHTML = `<div class="text-[10px] text-[var(--muted-foreground)]">Subtype metadata unavailable.</div>`; return; }
      const gCounts = new Int32Array(cut.groups.length);
      if (c && c.submorph) {
        for (let i = 0; i < c.n; i++) gCounts[cut.leafToGroup[c.submorph[i]]]++;
      }
      const brk = cut.activeBreak;
      const byParent = Array.from({ length: 12 }, () => []);
      cut.groups.forEach(g => byParent[g.parent].push(g));

      const sd = INDEX?.meta?.sub_dendrogram;
      const r2Badge = (sd && sd.r2_logh_pct != null)
        ? `<div class="flex items-center justify-between text-[9px] font-mono text-[var(--muted-foreground)]"><span>Within-M12 Variance (K=60):</span><span><strong class="text-amber-400">H ${sd.r2_logh_pct}%</strong> • <strong class="text-emerald-400">Open ${sd.r2_logbcr_pct}%</strong></span></div>`
        : "";
      const ctrlHtml = `<div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] space-y-1.5">
        <div class="flex items-center justify-between gap-1.5 text-[10px]">
          <label for="rngDendroK" class="font-bold text-[var(--foreground)]">Dendrogram Cut</label>
          <span class="font-mono font-bold text-cyan-400">K = ${cut.k}/60 <span class="text-[var(--muted-foreground)]">(+${cut.cumR2.toFixed(1)}% ΔR²)</span></span>
        </div>
        ${r2Badge}
        <input id="rngDendroK" type="range" min="12" max="60" step="1" value="${cut.k}" aria-valuetext="K equals ${cut.k} subtypes, ${cut.cumR2.toFixed(1)} percent within-M12 variance explained" oninput="window.setSubCutK(Number(this.value))" class="w-full accent-blue-500" />
        <div class="grid grid-cols-4 gap-1 text-[9.5px]">
          ${[[12,"12 Base"],[24,"24 Major"],[36,"36 Mid"],[60,"60 Full"]].map(([kv,lbl]) => `<button type="button" onclick="window.setSubCutK(${kv})" class="px-1 py-0.5 rounded border text-center cursor-pointer ${cut.k===kv ? "bg-blue-600 text-white border-blue-500 font-bold" : "bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:border-blue-500"}">${lbl}</button>`).join("")}
        </div>
        ${brk ? `<div class="p-1.5 rounded bg-[var(--card)] border border-[var(--border)] text-[9.5px] leading-snug">
          <span class="font-bold text-amber-400">K=${brk.k} split:</span> <strong>${esc(brk.parent_code)}</strong> (+${brk.delta_r2_pct.toFixed(2)}% ΔR²) — <span class="font-mono">${esc(brk.contrast)}</span>
        </div>` : `<div class="text-[9.5px] text-[var(--muted-foreground)]">Canonical K*=12 baseline. Slide right to break large blobs into nested texture subtypes.</div>`}
      </div>`;

      const groupsHtml = byParent.map((gs, pId) => {
        const pMeta = INDEX.meta.morphotypes[pId];
        const pCnt = c ? gs.reduce((a, g) => a + gCounts[g.id], 0) : 0;
        if (c && pCnt === 0) return "";
        const isSplit = gs.length > 1;
        return `<div class="space-y-0.5 pt-1">
          <button type="button" onclick="window.toggleMorphFilter(${pId})" class="w-full flex items-center justify-between text-[9.5px] px-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer">
            <span class="font-bold truncate"><span class="inline-block w-2 h-2 rounded-sm mr-1 align-middle" style="background:${pMeta.color}"></span>${esc(pMeta.id)}${isSplit ? ` (${gs.length} subtypes)` : `: ${esc(pMeta.label.split(" ").slice(0,3).join(" "))}`}</span>
            <span class="font-mono shrink-0">${c ? `${((pCnt / c.n) * 100).toFixed(1)}%` : `${pMeta.share}%`}</span>
          </button>
          ${isSplit ? gs.map(g => {
            const active = !STATE.filters.subSet || g.leaves.every(l => STATE.filters.subSet.has(l));
            const pct = c ? `${((gCounts[g.id] / c.n) * 100).toFixed(1)}%` : `${g.share.toFixed(1)}%`;
            return `<button type="button" onclick="window.toggleSubGroupFilter('${g.leaves.join(",")}')" title="${esc(g.note)}" class="w-full pl-3 pr-2 py-0.5 rounded border text-left flex items-center justify-between gap-1 text-[9.5px] cursor-pointer transition ${active ? "bg-[var(--muted-bg)] border-[var(--border)] hover:border-cyan-500" : "opacity-35 bg-[var(--muted-bg)] border-transparent"}">
              <span class="flex items-center gap-1.5 min-w-0">
                <span class="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/20" style="background:${g.color}"></span>
                <span class="truncate"><strong class="font-mono">${esc(g.code)}</strong> ${esc(g.label)}</span>
              </span>
              <span class="font-mono shrink-0 text-[var(--muted-foreground)]">${pct}</span>
            </button>`;
          }).join("") : ""}
        </div>`;
      }).join("");

      box.innerHTML = ctrlHtml + `<div class="max-h-64 overflow-y-auto pr-0.5 space-y-0.5">${groupsHtml}</div>`;
      return;
    }

    if (layer === "sparse_height") {
      const counts = new Int32Array(9);
      if (c) {
        for (let i = 0; i < c.n; i++) counts[getShClass(c, i)]++;
      }
      const rows = [
        { lbl: "Tall ≥9m", ids: [6, 7, 8] },
        { lbl: "Mid 4.5–9", ids: [3, 4, 5] },
        { lbl: "Low <4.5m", ids: [0, 1, 2] }
      ];
      box.innerHTML = `<div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] space-y-1.5">
        <div class="flex items-center justify-between text-[9.5px] font-mono text-[var(--muted-foreground)]">
          <span>↑ Height</span>
          <span>Sparseness (Open %) →</span>
        </div>
        <div class="grid grid-cols-[54px_1fr_1fr_1fr] gap-1 items-center text-[9px]">
          <span></span>
          <span class="text-center font-mono text-[var(--muted-foreground)]">Compact<br/>≥12% BCR</span>
          <span class="text-center font-mono text-[var(--muted-foreground)]">Mod<br/>3–12%</span>
          <span class="text-center font-mono text-[var(--muted-foreground)]">Sparse<br/>&lt;3% BCR</span>
          ${rows.map(r => `<span class="font-mono text-[var(--muted-foreground)] leading-tight">${r.lbl}</span>` +
            r.ids.map(id => {
              const sm = SH_META[id];
              const act = !STATE.filters.shSet || STATE.filters.shSet.has(id);
              const pct = c ? `${((counts[id] / c.n) * 100).toFixed(1)}%` : sm.short.split(" ")[0];
              const darkText = id === 0 || id === 1 || id === 2 || id === 5;
              return `<button type="button" onclick="window.toggleCatFilter('shSet', ${id})" title="${esc(sm.short)}: ${esc(sm.desc)}" class="p-1.5 rounded border text-center cursor-pointer transition ${act ? "border-white/30 hover:scale-[1.03]" : "opacity-25 border-transparent"}" style="background:${sm.color};color:${darkText ? "#0f172a" : "#ffffff"}">
                <div class="font-bold leading-none truncate">${esc(sm.short.split(" ")[0])}</div>
                <div class="font-mono text-[8.5px] mt-0.5 leading-none opacity-90">${pct}</div>
              </button>`;
            }).join("")
          ).join("")}
        </div>
        <div class="text-[9.5px] text-[var(--muted-foreground)] leading-snug">Click any cell to isolate that Height × Sparseness regime on the map.</div>
      </div>`;
      return;
    }

    if (layer === "epoch") {
      box.innerHTML = (!c || c.hasGhsl ? "" : `<div class="p-1.5 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-300">Merged corridor city: epoch data stored for 267 Rule B anchors.</div>`) +
        EPOCH_META.map(e => {
          const active = !STATE.filters.epochSet || STATE.filters.epochSet.has(e.id);
          return `<button onclick="window.toggleCatFilter('epochSet', ${e.id})" class="w-full px-2 py-1 rounded-lg border text-left flex items-center gap-2 text-[10px] cursor-pointer ${active ? "bg-[var(--muted-bg)] border-[var(--border)]" : "opacity-40"}">
            <span class="w-2.5 h-2.5 rounded-sm" style="background:${e.color}"></span><span>${esc(e.label)}</span>
          </button>`;
        }).join("");
      return;
    }

    if (layer === "smod") {
      box.innerHTML = SMOD_META.map(s => {
        const active = !STATE.filters.smodSet || STATE.filters.smodSet.has(s.id);
        return `<button onclick="window.toggleCatFilter('smodSet', ${s.id})" class="w-full px-2 py-1 rounded-lg border text-left flex items-center gap-2 text-[10px] cursor-pointer ${active ? "bg-[var(--muted-bg)] border-[var(--border)]" : "opacity-40"}">
          <span class="w-2.5 h-2.5 rounded-sm" style="background:${s.color}"></span><span>${esc(s.label)}</span>
        </button>`;
      }).join("");
      return;
    }

    const scaleMeta = {
      far: ["0.00", "3.50+ FAR", "linear-gradient(to right, #0d0887, #7e03a8, #cc4778, #f89540, #f0f921)"],
      height: ["0 m", "45+ m Mean Height", "linear-gradient(to right, #0f0c29, #721f81, #d6456c, #fd9e6c, #fcfdbf)"],
      bcr: ["0%", "45%+ Ground Coverage", "linear-gradient(to right, #0d0887, #7e03a8, #cc4778, #f89540, #f0f921)"],
      slope: ["0° Flat", "25°+ Escarpment", "linear-gradient(to right, #10b981, #f59e0b, #ef4444, #991b1b)"],
      dfar: ["−0.30 Deficit", "0.00 Baseline → +0.90+ Surplus", "linear-gradient(to right, #2563eb, #94a3b8, #ef4444)"],
      street: ["0", "22+ km/km² Streets", "linear-gradient(to right, #440154, #3b528b, #21918c, #5ec962, #fde725)"],
      orient: ["0.0 Grid", "1.0 Disordered", "linear-gradient(to right, #440154, #3b528b, #21918c, #5ec962, #fde725)"],
      contrast: ["0.0 Smooth", "8.0+ Sharp Latent Jump", "linear-gradient(to right, #0f0c29, #721f81, #d6456c, #fd9e6c, #fcfdbf)"]
    }[layer];

    if (scaleMeta) {
      box.innerHTML = `<div class="p-2 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] space-y-1">
        <div class="h-2.5 w-full rounded" style="background:${scaleMeta[2]}"></div>
        <div class="flex justify-between text-[10px] font-mono text-[var(--muted-foreground)]"><span>${scaleMeta[0]}</span><span>${scaleMeta[1]}</span></div>
      </div>`;
    }
  }

  window.toggleMorphFilter = function (idx) {
    if (!STATE.filters.morphSet) STATE.filters.morphSet = new Set([idx]);
    else if (STATE.filters.morphSet.has(idx) && STATE.filters.morphSet.size === 1) STATE.filters.morphSet = null;
    else if (STATE.filters.morphSet.has(idx)) STATE.filters.morphSet.delete(idx);
    else STATE.filters.morphSet.add(idx);
    recomputeFilters();
  };

  window.toggleCatFilter = function (key, val) {
    if (!STATE.filters[key]) STATE.filters[key] = new Set([val]);
    else if (STATE.filters[key].has(val) && STATE.filters[key].size === 1) STATE.filters[key] = null;
    else if (STATE.filters[key].has(val)) STATE.filters[key].delete(val);
    else STATE.filters[key].add(val);
    recomputeFilters();
  };

  // ---------------------------------------------------------------------------
  // Presets, Layer Switcher, Cui Sliders & Audience Tiers
  // ---------------------------------------------------------------------------
  window.setAudienceTier = function (tier) {
    STATE.tier = tier;
    const ws = document.getElementById("workspaceAtlas") || document.body;
    ws.setAttribute("data-tier", tier);
    document.querySelectorAll(".tier-btn").forEach(b => {
      const act = b.getAttribute("data-tier-btn") === tier;
      b.classList.toggle("active", act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    const hints = {
      guided: "Guided: plain-English presets, core layers, and click-to-inspect dossiers.",
      analyst: "Analyst: unlocks 11 layers, Cui cross-filters, Anomaly Detector & City Comparator.",
      researcher: "Researcher: full geometry diagnostics + 1-click CSV & GeoJSON hexagon exports."
    };
    const h = document.getElementById("tierHint");
    if (h) h.textContent = hints[tier] || "";
    if (tier === "guided" && STATE.compareMode) window.toggleCompareMode();
    if (mapA) mapA.invalidateSize();
  };

  window.setSubCutK = function (k, switchLayer) {
    const maxK = INDEX?.meta?.sub_dendrogram?.n_leaves || 60;
    const clamped = Math.max(12, Math.min(maxK, Math.round(Number(k) || 24)));
    STATE.subCutK = clamped;
    if (switchLayer && STATE.layer !== "submorph") {
      STATE.layer = "submorph";
      const sel = document.getElementById("layerSelect");
      if (sel) sel.value = "submorph";
      updateDepthLadderButtons();
    }
    const rng = document.getElementById("rngDendroK");
    if (rng && Number(rng.value) !== clamped) rng.value = String(clamped);
    if (rng) {
      const cut = getSubCutState(clamped);
      rng.setAttribute("aria-valuetext", `K equals ${clamped} subtypes, ${cut ? cut.cumR2.toFixed(1) : 0} percent within-M12 variance explained`);
    }
    if (STATE.layer === "submorph") renderLayerLegend();
    renderLayerExplainer();
    renderMorphDendrogram();
    if (hexLayerA) hexLayerA.redraw();
    if (hexLayerB) hexLayerB.redraw();
  };

  window.toggleSubGroupFilter = function (leavesCsv) {
    const ids = leavesCsv.split(",").map(Number);
    const f = STATE.filters.subSet;
    const exactSame = f && f.size === ids.length && ids.every(x => f.has(x));
    STATE.filters.subSet = exactSame ? null : new Set(ids);
    recomputeFilters();
  };

  window.setMorphDendroTab = function (tab) {
    STATE.morphDendroTab = tab;
    document.querySelectorAll(".mdtab-btn").forEach(b => {
      const act = b.getAttribute("data-mdtab") === tab;
      b.classList.toggle("active", act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderMorphDendrogram();
  };

  window.toggleHexGrid = function (forceVal) {
    STATE.showGrid = (typeof forceVal === "boolean") ? forceVal : !STATE.showGrid;
    if (!STATE.showGrid) {
      STATE.hoverIdxA = -1;
      if (mapA) mapA.getContainer().style.cursor = "";
    }
    const btnSide = document.getElementById("btnToggleGrid");
    if (btnSide) {
      btnSide.classList.toggle("active", STATE.showGrid);
      btnSide.setAttribute("aria-pressed", STATE.showGrid ? "true" : "false");
      btnSide.textContent = STATE.showGrid ? "Hex Grid: ON" : "Hex Grid: OFF";
    }
    const btnHud = document.getElementById("hudBtnToggleGrid");
    if (btnHud) {
      btnHud.classList.toggle("active", STATE.showGrid);
      btnHud.setAttribute("aria-pressed", STATE.showGrid ? "true" : "false");
      btnHud.textContent = STATE.showGrid ? "Grid: ON" : "Grid: OFF";
    }
    if (hexLayerA) hexLayerA.redraw();
    if (hexLayerB) hexLayerB.redraw();
  };

  window.toggle3DExtrusion = function (forceVal) {
    if (typeof forceVal === "boolean") {
      STATE.extrude3D = forceVal;
    } else {
      STATE.extrude3D = !STATE.extrude3D;
      STATE.extrude3DManualOff = !STATE.extrude3D;
    }
    if (STATE.extrude3D && !STATE.showGrid) {
      window.toggleHexGrid(true);
    }
    const btn = document.getElementById("btnToggle3D");
    if (btn) {
      btn.classList.toggle("active", STATE.extrude3D);
      btn.setAttribute("aria-pressed", STATE.extrude3D ? "true" : "false");
      btn.textContent = STATE.extrude3D ? "3D Height: ON" : "3D Height: OFF";
    }
    const row = document.getElementById("extrudeScaleRow");
    if (row) row.classList.toggle("hidden", !STATE.extrude3D);
    if (hexLayerA) hexLayerA.redraw();
    if (hexLayerB) hexLayerB.redraw();
  };

  window.onExtrudeScaleChange = function () {
    const rng = document.getElementById("rngExtrudeScale");
    const v = Math.max(0.5, Math.min(3.0, Number(rng?.value || 1.4)));
    STATE.extrudeScale = v;
    const lbl = document.getElementById("lblExtrudeScale");
    if (lbl) lbl.textContent = `${v.toFixed(1)}×`;
    if (rng) rng.setAttribute("aria-valuetext", `${v.toFixed(1)} times height exaggeration`);
    if (hexLayerA) hexLayerA.redraw();
    if (hexLayerB) hexLayerB.redraw();
  };

  window.setHexLayer = function (layer) {
    STATE.layer = layer;
    if (!STATE.showGrid) window.toggleHexGrid(true);
    const sel = document.getElementById("layerSelect");
    if (sel && sel.value !== layer) sel.value = layer;
    if (layer === "height" && !STATE.extrude3D && !STATE.extrude3DManualOff) {
      window.toggle3DExtrusion(true);
    }
    if (layer === "sparse_height") {
      if (!STATE.extrude3D && !STATE.extrude3DManualOff) window.toggle3DExtrusion(true);
      STATE.morphDendroTab = "sh_scatter";
    } else if (layer === "submorph" && STATE.morphDendroTab !== "sub60") {
      STATE.morphDendroTab = "sub60";
    } else if (layer === "morph" && STATE.morphDendroTab !== "m12") {
      STATE.morphDendroTab = "m12";
    }
    document.querySelectorAll(".mdtab-btn").forEach(b => {
      const act = b.getAttribute("data-mdtab") === STATE.morphDendroTab;
      b.classList.toggle("active", act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    updateDepthLadderButtons();
    renderLayerLegend();
    renderLayerExplainer();
    renderMorphDendrogram();
    if (STATE.distOpen) renderLinkedDistributions();
    if (hexLayerA) hexLayerA.redraw();
    if (hexLayerB) hexLayerB.redraw();
  };

  function updateDepthLadderButtons() {
    const activeStage = STATE.layer === "ease" ? 1 : ((STATE.layer === "morph" || STATE.layer === "submorph") ? 2 : 3);
    document.querySelectorAll(".depth-btn").forEach(b => {
      const st = Number(b.getAttribute("data-depth-btn"));
      const on = st === activeStage;
      b.classList.toggle("bg-emerald-600", on);
      b.classList.toggle("text-white", on);
      b.classList.toggle("font-bold", on);
      b.classList.toggle("bg-[var(--card)]", !on);
      b.classList.toggle("text-[var(--muted-foreground)]", !on);
      b.classList.toggle("font-semibold", !on);
    });
  }

  window.setDepthStage = function (stage) {
    if (stage === 1) {
      window.setHexLayer("ease");
    } else if (stage === 2) {
      window.setHexLayer("morph");
    } else {
      if (STATE.tier === "guided") window.setAudienceTier("analyst");
      window.setHexLayer("dfar");
    }
  };

  window.clearActiveFilters = function () {
    STATE.preset = "all";
    STATE.anomalyMode = "none";
    STATE.cladeFilter = null;
    STATE.filters = {
      easeSet: null, morphSet: null, subSet: null, shSet: null, epochSet: null, smodSet: null,
      minDist: 0, maxDist: 106, minFar: 0, maxFar: null,
      minH: 0, maxH: null, minSlope: 0, maxSlope: null, minContrast: 0
    };
    syncSlidersFromState();
    document.querySelectorAll(".preset-btn").forEach(b => b.classList.toggle("active", b.getAttribute("data-preset") === "all"));
    document.querySelectorAll(".anom-btn").forEach(b => b.classList.toggle("active", b.getAttribute("data-anom") === "none"));
    window.filterCityList();
    recomputeFilters();
    updateReasoningInsight();
  };

  function syncSlidersFromState() {
    const f = STATE.filters;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set("rngMaxDist", f.maxDist);
    set("rngMinFar", f.minFar);
    set("rngMinH", f.minH);
    set("rngMinSlope", f.minSlope);
    const lblD = document.getElementById("lblMaxDist");
    if (lblD) lblD.textContent = (f.minDist > 0 || f.maxDist < 106) ? `${f.minDist}–${f.maxDist} km` : "All (≤106 km)";
    const lblF = document.getElementById("lblMinFar");
    if (lblF) lblF.textContent = `≥ ${Number(f.minFar).toFixed(2)}`;
    const lblH = document.getElementById("lblMinH");
    if (lblH) lblH.textContent = `≥ ${f.minH} m`;
    const lblS = document.getElementById("lblMinSlope");
    if (lblS) lblS.textContent = `≥ ${f.minSlope}°`;
  }

  window.onSliderFilterChange = function () {
    STATE.filters.minDist = 0;
    STATE.filters.maxDist = Number(document.getElementById("rngMaxDist")?.value || 106);
    STATE.filters.minFar = Number(document.getElementById("rngMinFar")?.value || 0);
    STATE.filters.minH = Number(document.getElementById("rngMinH")?.value || 0);
    STATE.filters.minSlope = Number(document.getElementById("rngMinSlope")?.value || 0);
    STATE.filters.maxFar = null;
    STATE.filters.maxH = null;
    STATE.filters.maxSlope = null;
    syncSlidersFromState();
    recomputeFilters();
  };

  window.onOpacityChange = function () {
    const v = Number(document.getElementById("rngOpacity")?.value || 78);
    STATE.opacity = v / 100.0;
    const lbl = document.getElementById("lblOpacity");
    if (lbl) lbl.textContent = `${v}%`;
    if (hexLayerA) hexLayerA.redraw();
    if (hexLayerB) hexLayerB.redraw();
  };

  window.setAnomalyMode = function (mode) {
    STATE.anomalyMode = mode;
    document.querySelectorAll(".anom-btn").forEach(b => {
      const act = b.getAttribute("data-anom") === mode;
      b.classList.toggle("active", act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    recomputeFilters();
  };

  window.applyPreset = function (preset) {
    window.clearActiveFilters();
    STATE.preset = preset;
    document.querySelectorAll(".preset-btn").forEach(b => {
      const act = b.getAttribute("data-preset") === preset;
      b.classList.toggle("active", act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    if (preset === "cbd") {
      STATE.filters.maxDist = 5;
      window.setHexLayer("far");
    } else if (preset === "suburb") {
      STATE.filters.minDist = 15;
      STATE.filters.maxDist = 50;
      window.setHexLayer("morph");
    } else if (preset === "steep") {
      STATE.filters.minSlope = 10;
      window.setHexLayer("height");
    } else if (preset === "contrast") {
      if (STATE.activeCity) STATE.filters.minContrast = STATE.activeCity.p90Con / 100.0;
      STATE.anomalyMode = "contrast_top5";
      window.setHexLayer(STATE.tier === "guided" ? "morph" : "contrast");
    } else if (preset === "post95") {
      if (STATE.activeCity?.hasGhsl) {
        STATE.filters.epochSet = new Set([2]);
        window.setHexLayer("epoch");
      }
    }
    syncSlidersFromState();
    recomputeFilters();
    updateReasoningInsight();
  };

  // ---------------------------------------------------------------------------
  // Granular Object-Level Hexagon Query Portal & Participatory Notes
  // ---------------------------------------------------------------------------
  function openHexPortal(cityObj, idx) {
    STATE.selectedIdxA = idx;
    if (STATE.activeCity && idx >= 0) {
      window.dispatchEvent(new CustomEvent("atlas:hexclick", { detail: { h3: STATE.activeCity.hexIds ? STATE.activeCity.hexIds[idx] : null, idx } }));
    }
    const portal = document.getElementById("hexPortal");
    if (!portal) return;
    portal.classList.remove("hidden");
    const rs = document.getElementById("rightStudio");
    if (rs && window.getComputedStyle(rs).display === "none") {
      rs.classList.remove("hidden");
      rs.classList.add("flex");
      if (mapA) mapA.invalidateSize();
    }
    const rsScroll = rs?.querySelector(".overflow-y-auto");
    if (rsScroll) rsScroll.scrollTop = 0;

    const h3Id = cityObj.h3Strings[idx];
    const mId = cityObj.morph[idx];
    const mMeta = INDEX.meta.morphotypes[mId];
    const far = cityObj.far100[idx] / 100;
    const dfar = cityObj.dfar100[idx] / 100;
    const expFar = far - dfar;
    const h = cityObj.height10[idx] / 10;
    const bcr = cityObj.bcr1000[idx] / 10;
    const slope = cityObj.slope10[idx] / 10;
    const st = cityObj.street10[idx] / 10;
    const ent = cityObj.orient1000[idx] / 1000;
    const con = cityObj.contrast100[idx] / 100;
    const dist = cityObj.dist10[idx] / 10;
    const bldgs = cityObj.bcount[idx];
    const lat = cityObj.cenLat[idx];
    const lon = cityObj.cenLon[idx];
    const epLbl = { 0: "Pre-1975", 1: "1975–1995", 2: "Post-1995" }[cityObj.epoch[idx]] || "N/A";
    const smLbl = { 2: "Urban Centre", 1: "Suburban/Cluster", 0: "Rural Fringe" }[cityObj.smod[idx]] || "N/A";
    const existingNote = STATE.notes[h3Id] || { tag: "Local Context", text: "" };

    const ez = cityObj.easeZone ? EASE_META[cityObj.easeZone[idx]] : null;
    const shMeta = SH_META[getShClass(cityObj, idx)];
    const openPct = Math.max(0, 100 - bcr);
    const subId = (cityObj.submorph && INDEX.meta.submorphotypes) ? cityObj.submorph[idx] : -1;
    const subMeta = subId >= 0 ? INDEX.meta.submorphotypes[subId] : null;
    document.getElementById("hpH3Id").textContent = `H3 Res 8: ${h3Id} (${dist.toFixed(1)} km from CBD)`;
    document.getElementById("hpMorphTitle").innerHTML = `<span class="inline-block w-2.5 h-2.5 rounded-sm mr-1.5" style="background:${mMeta.color}"></span>${esc(mMeta.id)}: ${esc(mMeta.label)}`;

    document.getElementById("hpBody").innerHTML = `
      <div class="flex flex-wrap gap-1.5">
        ${shMeta ? `<div class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border border-[var(--border)] bg-[var(--card)]"><span class="w-2 h-2 rounded-sm" style="background:${shMeta.color}"></span>${esc(shMeta.short)}</div>` : ""}
        ${ez ? `<div class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border border-[var(--border)] bg-[var(--card)]"><span class="w-2 h-2 rounded-full" style="background:${ez.color}"></span>${esc(ez.label)}</div>` : ""}
        ${subMeta ? `<div class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border border-cyan-500/40 bg-[var(--card)]"><span class="w-2 h-2 rounded-sm" style="background:${subMeta.color}"></span>${esc(subMeta.code)}: ${esc(subMeta.label)} <span class="font-mono text-[9px] text-[var(--muted-foreground)]">(${subMeta.parent_share}% of ${esc(mMeta.id)})</span></div>` : ""}
      </div>
      <p class="text-[11px] text-[var(--muted-foreground)] leading-snug">${esc(mMeta.note)}</p>
      ${subMeta ? `<div class="p-2 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[9.5px] leading-snug"><span class="font-bold text-cyan-400">Subtype texture (${esc(subMeta.code)}):</span> ${esc(subMeta.note)}</div>` : ""}

      <div class="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)] space-y-1">
        <div class="text-[10px] font-bold uppercase tracking-wider text-cyan-400">Keim Terrain Decomposition (FAR)</div>
        <div class="grid grid-cols-3 gap-1.5 text-center font-mono text-[11px]">
          <div><div class="text-[9px] text-[var(--muted-foreground)]">Observed</div><div class="font-black">${far.toFixed(2)}</div></div>
          <div><div class="text-[9px] text-[var(--muted-foreground)]">Terrain E[FAR]</div><div class="font-bold">${expFar.toFixed(2)}</div></div>
          <div><div class="text-[9px] text-[var(--muted-foreground)]">Surplus ΔFAR</div><div class="font-black ${dfar >= 0 ? "text-emerald-400" : "text-rose-400"}">${dfar >= 0 ? "+" : ""}${dfar.toFixed(2)}</div></div>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
        <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Mean Height</div><div class="font-bold">${h.toFixed(1)} m</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Open / Sparseness</div><div class="font-bold">${openPct.toFixed(1)}% <span class="text-[8.5px] font-normal text-[var(--muted-foreground)]">(${bcr.toFixed(1)}%)</span></div></div>
        <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Buildings</div><div class="font-bold">${bldgs.toLocaleString()}</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Slope</div><div class="font-bold">${slope.toFixed(1)}°</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Streets</div><div class="font-bold">${st.toFixed(1)} km/km²</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Boundary ΔZ</div><div class="font-bold">${con.toFixed(2)}</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Grid Disorder</div><div class="font-bold">${ent.toFixed(2)}</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Epoch</div><div class="font-bold">${epLbl}</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">UN SMOD</div><div class="font-bold truncate">${smLbl}</div></div>
      </div>

      <div class="flex gap-1.5 text-[10px]">
        <a href="https://www.openstreetmap.org/#map=16/${lat.toFixed(5)}/${lon.toFixed(5)}" target="_blank" rel="noopener" class="flex-1 py-1 text-center rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] hover:border-blue-500 font-semibold">OpenStreetMap ↗</a>
        <a href="https://www.google.com/maps/@${lat.toFixed(5)},${lon.toFixed(5)},16z/data=!3m1!1e3" target="_blank" rel="noopener" class="flex-1 py-1 text-center rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] hover:border-emerald-500 font-semibold">Google Satellite ↗</a>
      </div>

      <div class="pt-2 border-t border-[var(--border)] space-y-1.5">
        <div class="text-[10px] font-bold uppercase tracking-wider text-cyan-400">Participatory Field Note</div>
        <select id="hpNoteTag" class="w-full px-2 py-1 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] text-[11px]">
          ${["Local Context", "Vernacular Heritage", "Informal Settlement", "Active Redevelopment", "Algorithmic Edge Case"].map(t => `<option value="${t}" ${existingNote.tag === t ? "selected" : ""}>${t}</option>`).join("")}
        </select>
        <textarea id="hpNoteText" rows="2" placeholder="Record local ground-truth observation…" class="w-full px-2 py-1 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] text-[11px]">${esc(existingNote.text || "")}</textarea>
        <div class="flex gap-1.5 text-[11px]">
          <button onclick="window.saveHexNote('${h3Id}', '${esc(cityObj.raw)}', ${lat.toFixed(5)}, ${lon.toFixed(5)})" class="flex-1 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer">Save Field Note</button>
          ${STATE.notes[h3Id] ? `<button onclick="window.deleteHexNote('${h3Id}')" class="px-2.5 py-1 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 font-bold cursor-pointer">Delete</button>` : ""}
        </div>
      </div>
    `;
    if (hexLayerA) hexLayerA.redraw();
    updateMorphLeafHighlight();
    if (STATE.distOpen) renderLinkedDistributions();
  }

  window.closeHexPortal = function () {
    STATE.selectedIdxA = -1;
    const portal = document.getElementById("hexPortal");
    if (portal) portal.classList.add("hidden");
    if (hexLayerA) hexLayerA.redraw();
    updateMorphLeafHighlight();
    if (STATE.distOpen) renderLinkedDistributions();
  };

  window.saveHexNote = function (h3Id, cityRaw, lat, lon) {
    const tag = document.getElementById("hpNoteTag")?.value || "Local Context";
    const text = (document.getElementById("hpNoteText")?.value || "").trim();
    if (!text) return;
    STATE.notes[h3Id] = { h3Id, city: cityRaw, lat, lon, tag, text, ts: new Date().toISOString() };
    saveNotes();
    if (hexLayerA) hexLayerA.redraw();
  };

  window.deleteHexNote = function (h3Id) {
    delete STATE.notes[h3Id];
    saveNotes();
    if (hexLayerA) hexLayerA.redraw();
    if (STATE.activeCity && STATE.selectedIdxA >= 0) openHexPortal(STATE.activeCity, STATE.selectedIdxA);
  };

  function renderNotesSummary() {
    const keys = Object.keys(STATE.notes);
    const badge = document.getElementById("notesCountBadge");
    if (badge) badge.textContent = String(keys.length);
    const box = document.getElementById("notesListBox");
    if (!box) return;
    if (!keys.length) {
      box.innerHTML = `<div class="text-[var(--muted-foreground)] italic">No local field notes saved yet.</div>`;
      return;
    }
    box.innerHTML = keys.map(k => {
      const n = STATE.notes[k];
      return `<button onclick="window.selectCity('${esc(n.city)}')" class="w-full p-1.5 rounded bg-[var(--card)] border border-[var(--border)] text-left hover:border-cyan-500 cursor-pointer">
        <div class="font-bold text-cyan-400">${esc(n.city.replace(/_/g, " "))} • ${esc(n.tag)}</div>
        <div class="truncate">${esc(n.text)}</div>
      </button>`;
    }).join("");
  }

  // ---------------------------------------------------------------------------
  // Linked Statistical Distribution Drawer (Feng + Popelka Interactive Brushing)
  // ---------------------------------------------------------------------------
  window.toggleDistDrawer = function () {
    STATE.distOpen = !STATE.distOpen;
    const dr = document.getElementById("distDrawer");
    if (dr) dr.classList.toggle("hidden", !STATE.distOpen);
    if (mapA) mapA.invalidateSize();
    if (mapB) mapB.invalidateSize();
    if (STATE.distOpen) renderLinkedDistributions();
  };

  function buildHistogramSvg(title, arr, scaleDiv, maxVal, binsCount, filterKeyMin, filterKeyMax, pinVal) {
    const c = STATE.activeCity;
    if (!c) return "";
    const mask = STATE.filteredMaskA;
    const allBins = new Int32Array(binsCount);
    const subBins = new Int32Array(binsCount);
    for (let i = 0; i < c.n; i++) {
      const val = arr[i] / scaleDiv;
      const b = Math.min(binsCount - 1, Math.max(0, Math.floor((val / maxVal) * binsCount)));
      allBins[b]++;
      if (!mask || mask[i]) subBins[b]++;
    }
    const maxC = Math.max(1, ...allBins);
    const W = 230, H = 128, padL = 6, padR = 6, padT = 18, padB = 18;
    const bw = (W - padL - padR) / binsCount;
    let bars = "";
    for (let b = 0; b < binsCount; b++) {
      const hAll = (allBins[b] / maxC) * (H - padT - padB);
      const hSub = (subBins[b] / maxC) * (H - padT - padB);
      const x = padL + b * bw;
      const lo = ((b / binsCount) * maxVal).toFixed(2);
      const hi = (((b + 1) / binsCount) * maxVal).toFixed(2);
      bars += `<g class="cursor-pointer" onclick="window.brushHistRange('${filterKeyMin}','${filterKeyMax}',${lo},${hi})">`;
      bars += `<title>${title}: ${lo}–${hi} | All: ${allBins[b].toLocaleString()} | Filtered: ${subBins[b].toLocaleString()}</title>`;
      bars += `<rect x="${x.toFixed(1)}" y="${(H - padB - hAll).toFixed(1)}" width="${Math.max(1, bw - 1.5).toFixed(1)}" height="${hAll.toFixed(1)}" fill="rgba(148,163,184,0.28)" rx="1"/>`;
      bars += `<rect x="${x.toFixed(1)}" y="${(H - padB - hSub).toFixed(1)}" width="${Math.max(1, bw - 1.5).toFixed(1)}" height="${hSub.toFixed(1)}" fill="#3b82f6" rx="1"/>`;
      bars += `</g>`;
    }
    let pinLine = "";
    if (pinVal != null) {
      const px = padL + Math.min(1, Math.max(0, pinVal / maxVal)) * (W - padL - padR);
      pinLine = `<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${H - padB}" stroke="#facc15" stroke-width="2"/>`;
    }
    return `<div class="rounded-xl bg-[var(--muted-bg)] border border-[var(--border)] p-1.5 flex flex-col">
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
        <text x="${padL}" y="12" fill="currentColor" font-size="10" font-weight="700">${esc(title)}</text>
        ${bars}${pinLine}
        <text x="${padL}" y="${H - 4}" fill="#94a3b8" font-size="9" font-family="monospace">0</text>
        <text x="${W - padR}" y="${H - 4}" text-anchor="end" fill="#94a3b8" font-size="9" font-family="monospace">${maxVal}+</text>
      </svg>
    </div>`;
  }

  window.brushHistRange = function (kMin, kMax, lo, hi) {
    if (STATE.filters[kMin] === lo && STATE.filters[kMax] === hi) {
      STATE.filters[kMin] = 0;
      STATE.filters[kMax] = (kMax === "maxDist") ? 106 : null;
    } else {
      STATE.filters[kMin] = lo;
      STATE.filters[kMax] = hi;
    }
    syncSlidersFromState();
    recomputeFilters();
  };

  function renderLinkedDistributions() {
    const row = document.getElementById("distChartsRow");
    if (!row || !INDEX) return;
    const c = STATE.activeCity;
    if (!c) {
      row.innerHTML = `<div class="col-span-5 flex items-center justify-center text-xs text-[var(--muted-foreground)]">Select any city to inspect live linked distributions of Morphotypes, FAR, Height, Slope, and Distance to CBD.</div>`;
      return;
    }

    // M0-M11 composition SVG
    const allM = new Int32Array(12), subM = new Int32Array(12);
    const mask = STATE.filteredMaskA;
    for (let i = 0; i < c.n; i++) {
      allM[c.morph[i]]++;
      if (!mask || mask[i]) subM[c.morph[i]]++;
    }
    let catCard = "";
    if (STATE.layer === "ease" && c.easeZone) {
      const allE = new Int32Array(4), subE = new Int32Array(4);
      for (let i = 0; i < c.n; i++) {
        allE[c.easeZone[i]]++;
        if (!mask || mask[i]) subE[c.easeZone[i]]++;
      }
      const maxE = Math.max(1, ...allE);
      const W = 230, H = 128, padL = 8, padR = 8, padT = 18, padB = 20;
      const bw = (W - padL - padR) / 4;
      let eBars = "";
      for (let z = 0; z < 4; z++) {
        const hAll = (allE[z] / maxE) * (H - padT - padB);
        const hSub = (subE[z] / maxE) * (H - padT - padB);
        const x = padL + z * bw;
        const zm = EASE_META[z];
        eBars += `<g class="cursor-pointer" onclick="window.toggleCatFilter('easeSet', ${z})">
          <title>${zm.label}: All ${allE[z].toLocaleString()} | Filtered ${subE[z].toLocaleString()}</title>
          <rect x="${(x + 4).toFixed(1)}" y="${(H - padB - hAll).toFixed(1)}" width="${(bw - 8).toFixed(1)}" height="${hAll.toFixed(1)}" fill="rgba(148,163,184,0.28)" rx="2"/>
          <rect x="${(x + 4).toFixed(1)}" y="${(H - padB - hSub).toFixed(1)}" width="${(bw - 8).toFixed(1)}" height="${hSub.toFixed(1)}" fill="${zm.color}" rx="2"/>
          <text x="${(x + bw / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="#94a3b8" font-size="8" font-family="sans-serif">${esc(zm.short.split(" ")[0])}</text>
        </g>`;
      }
      catCard = `<div class="rounded-xl bg-[var(--muted-bg)] border border-[var(--border)] p-1.5 flex flex-col">
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
          <text x="${padL}" y="12" fill="currentColor" font-size="10" font-weight="700">4-Zone City Anatomy</text>
          ${eBars}
        </svg>
      </div>`;
    } else {
      const maxM = Math.max(1, ...allM);
      const W = 230, H = 128, padL = 6, padR = 6, padT = 18, padB = 18;
      const bw = (W - padL - padR) / 12;
      let mBars = "";
      for (let k = 0; k < 12; k++) {
        const hAll = (allM[k] / maxM) * (H - padT - padB);
        const hSub = (subM[k] / maxM) * (H - padT - padB);
        const x = padL + k * bw;
        const col = INDEX.meta.morphotypes[k].color;
        mBars += `<g class="cursor-pointer" onclick="window.toggleMorphFilter(${k})">
          <title>M${k}: All ${allM[k].toLocaleString()} | Filtered ${subM[k].toLocaleString()}</title>
          <rect x="${x.toFixed(1)}" y="${(H - padB - hAll).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${hAll.toFixed(1)}" fill="rgba(148,163,184,0.28)" rx="1"/>
          <rect x="${x.toFixed(1)}" y="${(H - padB - hSub).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${hSub.toFixed(1)}" fill="${col}" rx="1"/>
          <text x="${(x + bw / 2 - 1).toFixed(1)}" y="${H - 4}" text-anchor="middle" fill="#94a3b8" font-size="8" font-family="monospace">${k}</text>
        </g>`;
      }
      catCard = `<div class="rounded-xl bg-[var(--muted-bg)] border border-[var(--border)] p-1.5 flex flex-col">
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
          <text x="${padL}" y="12" fill="currentColor" font-size="10" font-weight="700">Morphotypes M0–M11</text>
          ${mBars}
        </svg>
      </div>`;
    }

    const sel = STATE.selectedIdxA;
    const pinFar = sel >= 0 ? c.far100[sel] / 100 : null;
    const pinH = sel >= 0 ? c.height10[sel] / 10 : null;
    const pinSl = sel >= 0 ? c.slope10[sel] / 10 : null;
    const pinD = sel >= 0 ? c.dist10[sel] / 10 : null;

    row.innerHTML = catCard +
      buildHistogramSvg("Floor Area Ratio (FAR)", c.far100, 100, 2.5, 12, "minFar", "maxFar", pinFar) +
      buildHistogramSvg("Mean Height (m)", c.height10, 10, 35, 12, "minH", "maxH", pinH) +
      buildHistogramSvg("Bare-Earth Slope (°)", c.slope10, 10, 25, 12, "minSlope", "maxSlope", pinSl) +
      buildHistogramSvg("Distance to CBD (km)", c.dist10, 10, 105, 12, "minDist", "maxDist", pinD);
  }

  // ---------------------------------------------------------------------------
  // Side-by-Side City Comparator (Analyst & Researcher)
  // ---------------------------------------------------------------------------
  window.toggleCompareMode = function () {
    STATE.compareMode = !STATE.compareMode;
    const wrapB = document.getElementById("mapBWrap");
    const btn = document.getElementById("btnCompareMode");
    if (wrapB) wrapB.classList.toggle("hidden", !STATE.compareMode);
    if (btn) btn.classList.toggle("active", STATE.compareMode);

    if (STATE.compareMode && !mapB) {
      mapB = L.map("mapB", { zoomControl: true, preferCanvas: true }).setView([51.5, -0.1], 10);
      [tileB, labelB] = applyBasemapTo(mapB, tileB, labelB, STATE.basemap);
      hexLayerB = new H3CanvasLayer({ isPrimary: false }).addTo(mapB);
      mapB.on("zoomend", () => {
        if (syncingMaps || !document.getElementById("chkLockZoom")?.checked || !mapA) return;
        syncingMaps = true;
        mapA.setZoom(mapB.getZoom());
        syncingMaps = false;
      });
      mapA.on("zoomend", () => {
        if (syncingMaps || !STATE.compareMode || !document.getElementById("chkLockZoom")?.checked || !mapB) return;
        syncingMaps = true;
        mapB.setZoom(mapA.getZoom());
        syncingMaps = false;
      });
      const selB = document.getElementById("compareCitySelect");
      if (selB && INDEX) {
        selB.innerHTML = INDEX.cities.map(c => `<option value="${esc(c.raw)}">${esc(c.label)} (${esc(c.iso)})</option>`).join("");
        const defaultB = STATE.activeCity?.raw === "London" ? "Hong_Kong" : "London";
        selB.value = defaultB;
        window.loadCompareCity(defaultB);
      }
    }
    setTimeout(() => {
      if (mapA) mapA.invalidateSize();
      if (mapB) mapB.invalidateSize();
    }, 60);
  };

  window.loadCompareCity = async function (rawName) {
    const key = resolveCityKey(rawName) || rawName;
    try {
      const cObj = await fetchAndDecodeCity(key);
      STATE.compareCity = cObj;
      if (hexLayerB) hexLayerB.setCity(cObj);
      if (mapB) mapB.fitBounds(cObj.bounds, { padding: [20, 20], maxZoom: 12 });
      const el = document.getElementById("hudStatsB");
      if (el) el.textContent = `${cObj.n.toLocaleString()} hexes • CBD FAR ${cObj.meta.cbd_far ?? "—"}`;
    } catch (err) {
      console.error("Compare load failed:", err);
    }
  };

  // ---------------------------------------------------------------------------
  // Researcher Exports (CSV / GeoJSON / Field Notes JSON)
  // ---------------------------------------------------------------------------
  function triggerDownload(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  window.exportFilteredCsv = function () {
    const c = STATE.activeCity;
    if (!c) { alert("Select a city first."); return; }
    const mask = STATE.filteredMaskA;
    const subs = INDEX?.meta?.submorphotypes || [];
    const rows = ["h3_index,city,morphotype,submorphotype,submorph_label,dist_cbd_km,far,delta_far,bcr,height_m,slope_deg,street_km_km2,orient_entropy,boundary_contrast,buildings,epoch,smod"];
    for (let i = 0; i < c.n; i++) {
      if (mask && !mask[i]) continue;
      const sm = (c.submorph && subs[c.submorph[i]]) ? subs[c.submorph[i]] : null;
      rows.push([
        c.h3Strings[i], c.raw, `M${c.morph[i]}`,
        sm ? sm.code : "",
        sm ? `"${sm.label.replace(/"/g, '""')}"` : "",
        (c.dist10[i] / 10).toFixed(1),
        (c.far100[i] / 100).toFixed(2),
        (c.dfar100[i] / 100).toFixed(2),
        (c.bcr1000[i] / 1000).toFixed(3),
        (c.height10[i] / 10).toFixed(1),
        (c.slope10[i] / 10).toFixed(1),
        (c.street10[i] / 10).toFixed(1),
        (c.orient1000[i] / 1000).toFixed(3),
        (c.contrast100[i] / 100).toFixed(2),
        c.bcount[i],
        c.epoch[i] === 255 ? "" : c.epoch[i],
        c.smod[i] === 255 ? "" : c.smod[i]
      ].join(","));
    }
    triggerDownload(`${c.raw}_h3_res8_filtered.csv`, rows.join("\n"), "text/csv;charset=utf-8");
  };

  window.exportFilteredGeoJson = function () {
    const c = STATE.activeCity;
    if (!c) { alert("Select a city first."); return; }
    const mask = STATE.filteredMaskA;
    const subs = INDEX?.meta?.submorphotypes || [];
    const feats = [];
    for (let i = 0; i < c.n; i++) {
      if (mask && !mask[i]) continue;
      const sm = (c.submorph && subs[c.submorph[i]]) ? subs[c.submorph[i]] : null;
      const bnd = h3.cellToBoundary(c.h3Strings[i], true); // [lon, lat] GeoJSON order
      if (bnd.length) bnd.push(bnd[0]);
      feats.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [bnd] },
        properties: {
          h3: c.h3Strings[i],
          morphotype: `M${c.morph[i]}`,
          submorphotype: sm ? sm.code : null,
          submorph_label: sm ? sm.label : null,
          far: c.far100[i] / 100,
          delta_far: c.dfar100[i] / 100,
          height_m: c.height10[i] / 10,
          slope_deg: c.slope10[i] / 10,
          dist_cbd_km: c.dist10[i] / 10
        }
      });
    }
    triggerDownload(`${c.raw}_h3_res8_filtered.geojson`, JSON.stringify({ type: "FeatureCollection", features: feats }), "application/geo+json");
  };

  window.exportAnnotationsJson = function () {
    triggerDownload("global_atlas_field_notes.json", JSON.stringify(STATE.notes, null, 2), "application/json");
  };

  window.importAnnotationsJson = function (evt) {
    const file = evt.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        STATE.notes = Object.assign({}, STATE.notes, parsed);
        saveNotes();
        if (hexLayerA) hexLayerA.redraw();
      } catch (e) {
        alert("Invalid JSON file.");
      }
    };
    reader.readAsText(file);
  };

  // ---------------------------------------------------------------------------
  // Right-Side Studio: H3 Layer Explainer & Interactive Ward Dendrograms
  // ---------------------------------------------------------------------------
  function buildHorizontalDendrogramLayout(linkageArr, nLeaves) {
    const children = new Map();
    const mergeDist = new Map();
    const leafSet = new Map();
    for (let i = 0; i < nLeaves; i++) {
      leafSet.set(i, [i]);
      mergeDist.set(i, 0);
    }
    linkageArr.forEach((row, step) => {
      const nid = nLeaves + step;
      const a = row[0], b = row[1], d = row[2];
      children.set(nid, [a, b]);
      mergeDist.set(nid, d);
      leafSet.set(nid, (leafSet.get(a) || []).concat(leafSet.get(b) || []));
    });
    const rootId = nLeaves + linkageArr.length - 1;
    const maxDist = Math.max(1e-6, ...linkageArr.map(r => r[2]));
    const orderedLeaves = [];
    const nodeY = new Map();
    function dfs(nid) {
      if (nid < nLeaves) {
        const yIdx = orderedLeaves.length;
        orderedLeaves.push(nid);
        nodeY.set(nid, yIdx);
        return yIdx;
      }
      const [a, b] = children.get(nid);
      const ya = dfs(a);
      const yb = dfs(b);
      const ym = 0.5 * (ya + yb);
      nodeY.set(nid, ym);
      return ym;
    }
    dfs(rootId);
    const internals = [];
    for (let step = 0; step < linkageArr.length; step++) {
      const nid = nLeaves + step;
      const [a, b] = children.get(nid);
      internals.push({
        nid,
        a,
        b,
        dist: mergeDist.get(nid),
        y: nodeY.get(nid),
        ya: nodeY.get(a),
        yb: nodeY.get(b),
        da: mergeDist.get(a),
        db: mergeDist.get(b),
        leaves: leafSet.get(nid)
      });
    }
    return { orderedLeaves, nodeY, internals, maxDist, rootId };
  }

  function computeLayerStats(cityObj, layer, mask) {
    if (!cityObj) return null;
    const n = cityObj.n;
    const accessor = {
      far: i => cityObj.far100[i] / 100,
      height: i => cityObj.height10[i] / 10,
      bcr: i => cityObj.bcr1000[i] / 10,
      slope: i => cityObj.slope10[i] / 10,
      dfar: i => cityObj.dfar100[i] / 100,
      street: i => cityObj.street10[i] / 10,
      orient: i => cityObj.orient1000[i] / 1000,
      contrast: i => cityObj.contrast100[i] / 100
    }[layer];
    if (!accessor) return null;
    const vals = [];
    for (let i = 0; i < n; i++) {
      if (mask && !mask[i]) continue;
      vals.push(accessor(i));
    }
    if (!vals.length) return { count: 0, p10: "—", med: "—", p90: "—", max: "—" };
    vals.sort((a, b) => a - b);
    const q = p => vals[Math.min(vals.length - 1, Math.floor(p * (vals.length - 1)))];
    const fmtD = layer === "far" || layer === "dfar" || layer === "contrast" ? 2 : (layer === "orient" ? 3 : 1);
    return {
      count: vals.length,
      p10: q(0.10).toFixed(fmtD),
      med: q(0.50).toFixed(fmtD),
      p90: q(0.90).toFixed(fmtD),
      max: vals[vals.length - 1].toFixed(fmtD)
    };
  }

  function renderLayerExplainer() {
    const box = document.getElementById("rightLayerExplainer");
    if (!box) return;
    const g = LAYER_GUIDES[STATE.layer] || LAYER_GUIDES.morph;
    const c = STATE.activeCity;
    const mask = STATE.filteredMaskA;

    let telemetryHtml = "";
    if (!c) {
      telemetryHtml = `<div class="p-2 rounded-xl bg-[var(--card)] border border-[var(--border)] text-[10px] text-[var(--muted-foreground)]">
        <strong>World Mode:</strong> Click any of the 335 city markers to stream its H3 Res 8 hexagons and compute live layer percentiles.
      </div>`;
    } else if (STATE.layer === "ease" || STATE.layer === "morph" || STATE.layer === "submorph" || STATE.layer === "sparse_height" || STATE.layer === "epoch" || STATE.layer === "smod") {
      const cut = STATE.layer === "submorph" ? getSubCutState(STATE.subCutK) : null;
      const counts = new Map();
      let total = 0;
      for (let i = 0; i < c.n; i++) {
        if (mask && !mask[i]) continue;
        const k = STATE.layer === "ease" ? (c.easeZone ? c.easeZone[i] : 2)
          : (STATE.layer === "morph" ? c.morph[i]
          : (STATE.layer === "submorph" ? ((c.submorph && cut) ? cut.leafToGroup[c.submorph[i]] : c.morph[i])
          : (STATE.layer === "sparse_height" ? getShClass(c, i)
          : (STATE.layer === "epoch" ? c.epoch[i] : c.smod[i]))));
        counts.set(k, (counts.get(k) || 0) + 1);
        total++;
      }
      const top3 = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const labelOf = k => {
        if (STATE.layer === "ease") return EASE_META[k]?.short || "Zone";
        if (STATE.layer === "morph") return `M${k}: ${INDEX?.meta?.morphotypes?.[k]?.label?.split(" ").slice(0, 3).join(" ") || ""}`;
        if (STATE.layer === "submorph") return cut?.groups?.[k] ? `${cut.groups[k].code}: ${cut.groups[k].label}` : `M${k}`;
        if (STATE.layer === "sparse_height") return SH_META[k]?.short || "Regime";
        if (STATE.layer === "epoch") return EPOCH_META.find(e => e.id === k)?.label || "N/A";
        return SMOD_META.find(s => s.id === k)?.label || "N/A";
      };
      const colorOf = k => {
        if (STATE.layer === "ease") return EASE_META[k]?.color || "#64748b";
        if (STATE.layer === "morph") return INDEX?.meta?.morphotypes?.[k]?.color || "#64748b";
        if (STATE.layer === "submorph") return cut?.groups?.[k]?.color || "#64748b";
        if (STATE.layer === "sparse_height") return SH_META[k]?.color || "#64748b";
        if (STATE.layer === "epoch") return EPOCH_META.find(e => e.id === k)?.color || "#64748b";
        return SMOD_META.find(s => s.id === k)?.color || "#64748b";
      };
      telemetryHtml = `<div class="space-y-1">
        <div class="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">Top 3 Active Fabrics (${total.toLocaleString()} hexes)</div>
        <div class="grid grid-cols-3 gap-1.5 text-[10px]">
          ${top3.map(([k, cnt]) => `<div class="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]">
            <div class="flex items-center gap-1 font-bold truncate"><span class="w-2 h-2 rounded-sm shrink-0" style="background:${colorOf(k)}"></span><span class="truncate">${esc(labelOf(k))}</span></div>
            <div class="font-mono font-black text-[var(--foreground)] mt-0.5">${total ? ((cnt / total) * 100).toFixed(1) : "0.0"}%</div>
          </div>`).join("")}
        </div>
      </div>`;
    } else {
      const qs = computeLayerStats(c, STATE.layer, mask);
      telemetryHtml = `<div class="grid grid-cols-4 gap-1.5 text-center font-mono text-[10px]">
        <div class="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">P10</div><div class="font-bold">${qs.p10}</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Median</div><div class="font-black text-blue-400">${qs.med}</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">P90</div><div class="font-bold">${qs.p90}</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Max</div><div class="font-bold text-amber-400">${qs.max}</div></div>
      </div>`;
    }

    box.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div>
          <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">${esc(g.badge)}</span>
          <h2 class="text-xs sm:text-sm font-black text-[var(--foreground)] leading-snug">${esc(g.title)}</h2>
        </div>
        <span class="px-2 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] font-mono text-[9px] shrink-0">${esc(g.unit)}</span>
      </div>
      <p class="text-[11px] text-[var(--foreground)]/90 leading-relaxed">${esc(g.whatItShows)}</p>
      <p class="text-[10px] text-[var(--muted-foreground)] leading-relaxed"><strong>How to read:</strong> ${esc(g.howToRead)}</p>
      <div class="p-2 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[10px] space-y-0.5">
        <div><span class="text-[var(--muted-foreground)]">Source:</span> <span class="font-semibold">${esc(g.source)}</span></div>
        <div class="font-mono text-[9.5px] text-cyan-400 truncate" title="${esc(g.formula)}">${esc(g.formula)}</div>
        <div class="text-[var(--muted-foreground)]">${esc(g.scaleNote)}</div>
      </div>
      ${telemetryHtml}
    `;
  }

  function renderMorphDendrogram() {
    const box = document.getElementById("rightMorphDendro");
    const noteEl = document.getElementById("morphDendroNote");
    if (!box || !INDEX?.meta?.m12_dendrogram) return;

    document.querySelectorAll(".mdtab-btn").forEach(b => {
      const act = b.getAttribute("data-mdtab") === STATE.morphDendroTab;
      b.classList.toggle("active", act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });

    if (STATE.morphDendroTab === "sh_scatter" && INDEX.meta.submorphotypes) {
      const subs = INDEX.meta.submorphotypes;
      const m12 = INDEX.meta.morphotypes;
      const sd = INDEX.meta.sub_dendrogram;
      const c = STATE.activeCity;
      if (noteEl) {
        const statsStr = (sd && sd.r2_logh_pct != null)
          ? ` (K=60 recovers <strong>${sd.r2_logh_pct}%</strong> of H variance &amp; <strong>${sd.r2_logbcr_pct}%</strong> of sparseness variance)`
          : "";
        noteEl.innerHTML = `<strong>Height × Sparseness</strong> morphospace across all 60 nested subtypes (dots) and 12 canonical parents (rings)${statsStr}. Click any dot to isolate it.`;
      }
      const W = 430, H = 278, pL = 38, pR = 14, pT = 18, pB = 34;
      const bMax = Math.log1p(25), bMin = Math.log1p(0.15);
      const hMin = Math.log1p(0.6), hMax = Math.log1p(24);
      // X inverted: Compact (high BCR) left -> Ultra-Sparse (low BCR) right
      const xOfBcr = bcr => pL + ((bMax - Math.max(bMin, Math.min(bMax, Math.log1p(Math.max(0.05, bcr))))) / (bMax - bMin)) * (W - pL - pR);
      const yOfH = h => (H - pB) - ((Math.max(hMin, Math.min(hMax, Math.log1p(Math.max(0.2, h)))) - hMin) / (hMax - hMin)) * (H - pT - pB);

      const x12 = xOfBcr(12), x3 = xOfBcr(3);
      const y9 = yOfH(9), y45 = yOfH(4.5);

      let bgSvg = `<line x1="${x12.toFixed(1)}" y1="${pT}" x2="${x12.toFixed(1)}" y2="${H - pB}" stroke="#475569" stroke-dasharray="3,2" stroke-width="0.9"/>
        <line x1="${x3.toFixed(1)}" y1="${pT}" x2="${x3.toFixed(1)}" y2="${H - pB}" stroke="#475569" stroke-dasharray="3,2" stroke-width="0.9"/>
        <line x1="${pL}" y1="${y9.toFixed(1)}" x2="${W - pR}" y2="${y9.toFixed(1)}" stroke="#475569" stroke-dasharray="3,2" stroke-width="0.9"/>
        <line x1="${pL}" y1="${y45.toFixed(1)}" x2="${W - pR}" y2="${y45.toFixed(1)}" stroke="#475569" stroke-dasharray="3,2" stroke-width="0.9"/>
        <text x="${pL + 4}" y="${pT + 9}" fill="#64748b" font-size="7.5" font-weight="bold">Tall &amp; Compact</text>
        <text x="${W - pR - 4}" y="${pT + 9}" text-anchor="end" fill="#64748b" font-size="7.5" font-weight="bold">Tall &amp; Sparse</text>
        <text x="${pL + 4}" y="${H - pB - 4}" fill="#64748b" font-size="7.5" font-weight="bold">Low &amp; Compact</text>
        <text x="${W - pR - 4}" y="${H - pB - 4}" text-anchor="end" fill="#64748b" font-size="7.5" font-weight="bold">Low &amp; Sparse</text>`;

      let axesSvg = [2, 5, 10, 20].map(hv => {
        const y = yOfH(hv);
        return `<text x="${pL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="8" font-family="monospace">${hv}m</text>`;
      }).join("") + [[20, "20%"], [12, "12%"], [3, "3%"], [1, "1%"], [0.3, "0.3%"]].map(([bv, lbl]) => {
        const x = xOfBcr(bv);
        return `<text x="${x.toFixed(1)}" y="${H - pB + 11}" text-anchor="middle" fill="#94a3b8" font-size="7.8" font-family="monospace">${lbl}</text>`;
      }).join("") +
      `<text x="${((pL + W - pR) / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="bold">Compact (High BCR)  ←  Ground Sparseness  →  Ultra-Sparse (Open Ground)</text>` +
      `<text x="10" y="${((pT + H - pB) / 2).toFixed(1)}" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="bold" transform="rotate(-90 10 ${((pT + H - pB) / 2).toFixed(1)})">Mean Height (m)</text>`;

      const activeIdx = STATE.selectedIdxA >= 0 ? STATE.selectedIdxA : STATE.hoverIdxA;
      const activeSub = (c && c.submorph && activeIdx >= 0) ? c.submorph[activeIdx] : -1;

      const subDots = subs.map(s => {
        const cx = xOfBcr(s.bcr), cy = yOfH(s.h);
        const r = Math.max(3.2, Math.min(8.2, 2.5 + Math.sqrt(Math.max(0.2, s.share)) * 1.9));
        const inF = !STATE.filters.subSet || STATE.filters.subSet.has(s.idx);
        const isPin = s.idx === activeSub;
        const openP = s.sparseness ?? (100 - s.bcr).toFixed(1);
        return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${s.color}" opacity="${inF ? 0.88 : 0.18}" stroke="${isPin ? "#facc15" : "rgba(15,23,42,0.7)"}" stroke-width="${isPin ? 2.2 : 0.8}" class="cursor-pointer" onclick="window.toggleSubGroupFilter('${s.idx}')">
          <title>${esc(s.code)}: ${esc(s.label)} — H ${s.h}m • Open ${openP}% (BCR ${s.bcr}%) • FAR ${s.far}</title>
        </circle>`;
      }).join("");

      const parRings = m12.map(m => {
        const cx = xOfBcr(m.bcr), cy = yOfH(m.h);
        const inF = !STATE.filters.morphSet || STATE.filters.morphSet.has(m.idx);
        return `<g opacity="${inF ? 1 : 0.25}" class="cursor-pointer" onclick="window.toggleMorphFilter(${m.idx})">
          <title>${esc(m.id)}: ${esc(m.label)} — H ${m.h}m • BCR ${m.bcr}%</title>
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7.5" fill="none" stroke="${m.color}" stroke-width="1.8"/>
          <text x="${(cx + 8.5).toFixed(1)}" y="${(cy + 3).toFixed(1)}" fill="#e2e8f0" font-size="8" font-weight="900" font-family="monospace">${esc(m.id)}</text>
        </g>`;
      }).join("");

      let pinSvg = "";
      if (c && activeIdx >= 0) {
        const hx = xOfBcr(c.bcr1000[activeIdx] / 10.0);
        const hy = yOfH(c.height10[activeIdx] / 10.0);
        pinSvg = `<g pointer-events="none">
          <line x1="${hx.toFixed(1)}" y1="${pT}" x2="${hx.toFixed(1)}" y2="${H - pB}" stroke="#facc15" stroke-width="0.9" stroke-dasharray="2,2" opacity="0.8"/>
          <line x1="${pL}" y1="${hy.toFixed(1)}" x2="${W - pR}" y2="${hy.toFixed(1)}" stroke="#facc15" stroke-width="0.9" stroke-dasharray="2,2" opacity="0.8"/>
          <circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="5.5" fill="#facc15" stroke="#0f172a" stroke-width="1.5"/>
        </g>`;
      }

      box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none rounded bg-[var(--card)] border border-[var(--border)]">
        ${bgSvg}${subDots}${parRings}${pinSvg}${axesSvg}
      </svg>`;
      return;
    }

    if (STATE.morphDendroTab === "sub60" && INDEX.meta.sub_dendrogram && INDEX.meta.submorphotypes) {
      const sd = INDEX.meta.sub_dendrogram;
      const subs = INDEX.meta.submorphotypes;
      const cut = getSubCutState(STATE.subCutK);
      const layout = buildHorizontalDendrogramLayout(sd.linkage, sd.n_leaves);
      const c = STATE.activeCity;
      const mask = STATE.filteredMaskA;

      if (noteEl) {
        noteEl.innerHTML = `Nested <strong>K = ${cut.k}/60</strong> texture tree inside frozen <code>M0–M11</code> (+<strong>${cut.cumR2.toFixed(1)}%</strong> of remaining within-M12 variance). Click any <strong>scree bar</strong> to jump the cut, or any <strong>leaf/branch</strong> to isolate.`;
      }

      // 1. Compact clickable variance-gain scree (K = 13 -> 60)
      const sW = 430, sH = 54, sL = 26, sR = 422, sT = 10, sB = 38;
      const brks = sd.breaks || [];
      const maxDr2 = Math.max(0.5, ...brks.map(b => b.delta_r2_pct));
      const barStep = (sR - sL) / Math.max(1, brks.length);
      let screeBars = "";
      brks.forEach((b, bi) => {
        const bx = sL + bi * barStep;
        const bh = Math.max(1.5, (b.delta_r2_pct / maxDr2) * (sB - sT));
        const isOn = b.k <= cut.k;
        const isCur = b.k === cut.k;
        const pCol = INDEX.meta.morphotypes[b.parent]?.color || "#3b82f6";
        screeBars += `<rect x="${bx.toFixed(1)}" y="${(sB - bh).toFixed(1)}" width="${Math.max(2, barStep - 1.1).toFixed(1)}" height="${bh.toFixed(1)}" rx="1" fill="${isOn ? pCol : "#475569"}" opacity="${isCur ? 1 : (isOn ? 0.85 : 0.35)}" stroke="${isCur ? "#facc15" : "none"}" stroke-width="${isCur ? 1.2 : 0}" class="cursor-pointer" onclick="window.setSubCutK(${b.k}, true)">
          <title>K=${b.k}: ${esc(b.parent_code)} splits (+${b.delta_r2_pct.toFixed(2)}% ΔR², cum ${b.cum_r2_pct.toFixed(1)}%) — ${esc(b.contrast)}</title>
        </rect>`;
      });
      const cutXScree = sL + Math.max(0, cut.k - 12) * barStep;
      const screeSvg = `<svg viewBox="0 0 ${sW} ${sH}" class="w-full h-auto select-none mb-1.5 rounded bg-[var(--card)] border border-[var(--border)]">
        ${screeBars}
        <line x1="${cutXScree.toFixed(1)}" y1="${sT - 4}" x2="${cutXScree.toFixed(1)}" y2="${sB + 1}" stroke="#22d3ee" stroke-width="1.3" stroke-dasharray="2.5,2"/>
        <text x="${sL}" y="${sH - 4}" fill="#94a3b8" font-size="7.8" font-family="monospace">K=13</text>
        <text x="${sR}" y="${sH - 4}" text-anchor="end" fill="#94a3b8" font-size="7.8" font-family="monospace">K=60 (+${sd.cum_r2_k60_pct}% ΔR²)</text>
        <text x="${((sL+sR)/2).toFixed(1)}" y="${sH - 4}" text-anchor="middle" fill="#22d3ee" font-size="7.8" font-family="monospace">ΔR² by dendrogram break (click bar)</text>
      </svg>`;

      // 2. 60-leaf horizontal nested Ward dendrogram with active cut line & M12 boundary line
      const shares = new Float64Array(sd.n_leaves);
      if (c && c.submorph) {
        let tot = 0;
        const cnt = new Int32Array(sd.n_leaves);
        for (let i = 0; i < c.n; i++) {
          if (mask && !mask[i]) continue;
          cnt[c.submorph[i]]++;
          tot++;
        }
        for (let s = 0; s < sd.n_leaves; s++) shares[s] = tot ? (cnt[s] / tot) * 100.0 : 0.0;
      } else {
        for (let s = 0; s < sd.n_leaves; s++) shares[s] = Number(subs[s].share || 0);
      }
      const maxShare = Math.max(4, ...shares);

      const W = 430, rowH = 13.5, padT = 14, padB = 20;
      const H = padT + sd.n_leaves * rowH + padB;
      const treeL = 8, treeR = 136, labelX = 142, barX = 342, barW = 52;
      const xOfD = d => treeR - (d / layout.maxDist) * (treeR - treeL);
      const yOfIdx = yIdx => padT + yIdx * rowH + rowH / 2;
      const cutX = xOfD(cut.cutDist);
      const m12LineD = sd.within_max_dist * 1.06;
      const m12X = xOfD(m12LineD);

      let lines = "";
      let dots = "";
      layout.internals.forEach(node => {
        const x = xOfD(node.dist), xa = xOfD(node.da), xb = xOfD(node.db);
        const ya = yOfIdx(node.ya), yb = yOfIdx(node.yb), ym = yOfIdx(node.y);
        const isWithin = node.dist <= sd.within_max_dist + 0.01;
        const bCsv = node.leaves.join(",");
        const isBranchActive = STATE.filters.subSet &&
          node.leaves.every(l => STATE.filters.subSet.has(l)) &&
          STATE.filters.subSet.size === node.leaves.length;
        const parentCol = isWithin ? (INDEX.meta.morphotypes[subs[node.leaves[0]].parent]?.color || "#64748b") : "#64748b";
        const isSplitAboveCut = node.dist > cut.cutDist;
        lines += `<path d="M${xa.toFixed(1)},${ya.toFixed(1)} H${x.toFixed(1)} V${yb.toFixed(1)} H${xb.toFixed(1)}" fill="none" stroke="${isBranchActive ? "#3b82f6" : (isSplitAboveCut ? parentCol : "#64748b")}" stroke-width="${isBranchActive ? 1.9 : (isSplitAboveCut ? 1.15 : 0.85)}" stroke-opacity="${isBranchActive ? 1 : (isSplitAboveCut ? 0.9 : 0.45)}"/>`;
        if (isWithin) {
          dots += `<circle cx="${x.toFixed(1)}" cy="${ym.toFixed(1)}" r="${isBranchActive ? 3.5 : 2.1}" fill="${isBranchActive ? "#3b82f6" : (isSplitAboveCut ? "#22d3ee" : "#94a3b8")}" class="cursor-pointer" onclick="window.toggleSubGroupFilter('${bCsv}')">
            <title>Branch (${node.leaves.length} leaves): ${node.leaves.slice(0,6).map(l=>subs[l].code).join(", ")}${node.leaves.length>6?"…":""} — click to filter</title>
          </circle>`;
        }
      });

      const activeIdx = STATE.selectedIdxA >= 0 ? STATE.selectedIdxA : STATE.hoverIdxA;
      const activeSub = (c && c.submorph && activeIdx >= 0) ? c.submorph[activeIdx] : -1;

      let leavesSvg = "";
      layout.orderedLeaves.forEach((sIdx, pos) => {
        const s = subs[sIdx];
        const g = cut.groups[cut.leafToGroup[sIdx]];
        const pCol = INDEX.meta.morphotypes[s.parent]?.color || "#64748b";
        const y = yOfIdx(pos);
        const isInFilter = !STATE.filters.subSet || STATE.filters.subSet.has(sIdx);
        const isPin = activeSub === sIdx;
        const sh = shares[sIdx];
        const bw = Math.max(1, (sh / maxShare) * barW);
        leavesSvg += `<g data-sub-leaf="${sIdx}" class="cursor-pointer" opacity="${isInFilter ? 1 : 0.28}" onclick="window.toggleSubGroupFilter('${sIdx}')">
          <title>${esc(s.code)}: ${esc(s.label)} (${sh.toFixed(1)}%) — ${esc(s.note)}</title>
          <rect x="${labelX - 2}" y="${(y - rowH / 2 + 0.5).toFixed(1)}" width="${W - labelX}" height="${rowH - 1}" rx="2.5" fill="${isPin ? "rgba(250,204,21,0.22)" : "transparent"}" stroke="${isPin ? "#facc15" : "none"}" stroke-width="1"/>
          <rect x="${labelX - 1}" y="${(y - 5).toFixed(1)}" width="2.6" height="10" rx="1" fill="${pCol}"/>
          <rect x="${labelX + 3.5}" y="${(y - 4.2).toFixed(1)}" width="8" height="8.4" rx="1.5" fill="${g ? g.color : s.color}"/>
          <text x="${labelX + 14.5}" y="${(y + 3).toFixed(1)}" fill="currentColor" font-size="8.3" font-weight="${isPin ? "900" : "600"}">${esc(s.code)} ${esc(s.label.slice(0, 22))}</text>
          <rect x="${barX}" y="${(y - 3.5).toFixed(1)}" width="${barW}" height="7" rx="1.5" fill="rgba(148,163,184,0.14)"/>
          <rect x="${barX}" y="${(y - 3.5).toFixed(1)}" width="${bw.toFixed(1)}" height="7" rx="1.5" fill="${g ? g.color : s.color}"/>
          <text x="${W - 3}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="currentColor" font-size="7.8" font-family="monospace">${sh.toFixed(1)}%</text>
        </g>`;
      });

      box.innerHTML = `${screeSvg}<div class="max-h-[420px] overflow-y-auto pr-0.5"><svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">
        <line x1="${m12X.toFixed(1)}" y1="${padT - 8}" x2="${m12X.toFixed(1)}" y2="${H - padB + 2}" stroke="#f59e0b" stroke-width="1" stroke-dasharray="2,2" opacity="0.8"/>
        <text x="${m12X.toFixed(1)}" y="${padT - 10}" text-anchor="middle" fill="#f59e0b" font-size="7" font-family="monospace">M12</text>
        <line x1="${cutX.toFixed(1)}" y1="${padT - 8}" x2="${cutX.toFixed(1)}" y2="${H - padB + 2}" stroke="#22d3ee" stroke-width="1.4" stroke-dasharray="3,2"/>
        <text x="${cutX.toFixed(1)}" y="${padT - 10}" text-anchor="middle" fill="#22d3ee" font-size="7.2" font-weight="bold" font-family="monospace">K=${cut.k}</text>
        ${lines}${dots}${leavesSvg}
        <text x="${treeL}" y="${H - 4}" fill="#94a3b8" font-size="7.8" font-family="monospace">Canonical</text>
        <text x="${treeR}" y="${H - 4}" text-anchor="end" fill="#94a3b8" font-size="7.8" font-family="monospace">60 leaves</text>
        <text x="${barX}" y="${H - 4}" fill="#94a3b8" font-size="7.8" font-family="monospace">${c ? "City %" : "Global %"}</text>
      </svg></div>`;
      return;
    }

    if (noteEl) {
      noteEl.innerHTML = `Ward hierarchy across the 12 universal built fabrics (<code>r = 0.616</code>, Fig. 5.7). Click any <strong>leaf</strong> or <strong>internal merge dot</strong> to isolate that morphological branch on the H3 map.`;
    }
    const md = INDEX.meta.m12_dendrogram;
    const layout = buildHorizontalDendrogramLayout(md.linkage, 12);
    const c = STATE.activeCity;
    const mask = STATE.filteredMaskA;

    const shares = new Float64Array(12);
    if (c) {
      let tot = 0;
      const cnt = new Int32Array(12);
      for (let i = 0; i < c.n; i++) {
        if (mask && !mask[i]) continue;
        cnt[c.morph[i]]++;
        tot++;
      }
      for (let k = 0; k < 12; k++) shares[k] = tot ? (cnt[k] / tot) * 100.0 : 0.0;
    } else {
      for (let k = 0; k < 12; k++) shares[k] = Number(INDEX.meta.morphotypes[k].share || 0);
    }
    const maxShare = Math.max(10, ...shares);

    const W = 430, rowH = 22, padT = 14, padB = 22;
    const H = padT + 12 * rowH + padB;
    const treeL = 8, treeR = 128, labelX = 134, barX = 330, barW = 62;
    const xOfD = d => treeR - (d / layout.maxDist) * (treeR - treeL);
    const yOfIdx = yIdx => padT + yIdx * rowH + rowH / 2;

    let lines = "";
    let dots = "";
    layout.internals.forEach(node => {
      const x = xOfD(node.dist);
      const xa = xOfD(node.da);
      const xb = xOfD(node.db);
      const ya = yOfIdx(node.ya);
      const yb = yOfIdx(node.yb);
      const ym = yOfIdx(node.y);
      const branchSet = node.leaves.join(",");
      const isBranchActive = STATE.filters.morphSet &&
        node.leaves.every(l => STATE.filters.morphSet.has(l)) &&
        STATE.filters.morphSet.size === node.leaves.length;
      const col = isBranchActive ? "#3b82f6" : "#64748b";
      lines += `<path d="M${xa.toFixed(1)},${ya.toFixed(1)} H${x.toFixed(1)} V${yb.toFixed(1)} H${xb.toFixed(1)}" fill="none" stroke="${col}" stroke-width="${isBranchActive ? 2.2 : 1.3}" stroke-opacity="${isBranchActive ? 1 : 0.75}"/>`;
      dots += `<circle cx="${x.toFixed(1)}" cy="${ym.toFixed(1)}" r="${isBranchActive ? 4.5 : 3.2}" fill="${isBranchActive ? "#3b82f6" : "#94a3b8"}" stroke="#090d16" stroke-width="1" class="cursor-pointer" onclick="window.toggleMorphBranch('${branchSet}')">
        <title>Branch (d=${node.dist.toFixed(2)}): ${node.leaves.map(l => "M" + l).join(", ")} — click to filter</title>
      </circle>`;
    });

    const activeIdx = STATE.selectedIdxA >= 0 ? STATE.selectedIdxA : STATE.hoverIdxA;
    const activeMorph = (c && activeIdx >= 0) ? c.morph[activeIdx] : -1;

    let leavesSvg = "";
    layout.orderedLeaves.forEach((mIdx, pos) => {
      const m = INDEX.meta.morphotypes[mIdx];
      const y = yOfIdx(pos);
      const isInFilter = !STATE.filters.morphSet || STATE.filters.morphSet.has(mIdx);
      const isPin = activeMorph === mIdx;
      const sh = shares[mIdx];
      const bw = Math.max(1.5, (sh / maxShare) * barW);
      const shortName = m.label.split(" ").slice(0, 4).join(" ");
      leavesSvg += `<g data-morph-leaf="${mIdx}" class="cursor-pointer" opacity="${isInFilter ? 1 : 0.35}" onclick="window.toggleMorphFilter(${mIdx})">
        <title>${esc(m.id)}: ${esc(m.label)} (${sh.toFixed(1)}%) — click to toggle on map</title>
        <rect x="${labelX - 3}" y="${(y - rowH / 2 + 1).toFixed(1)}" width="${W - labelX}" height="${rowH - 2}" rx="4" fill="${isPin ? "rgba(250,204,21,0.18)" : "transparent"}" stroke="${isPin ? "#facc15" : "none"}" stroke-width="1.2"/>
        <rect x="${labelX}" y="${(y - 5).toFixed(1)}" width="10" height="10" rx="2" fill="${m.color}"/>
        <text x="${labelX + 14}" y="${(y + 3.5).toFixed(1)}" fill="currentColor" font-size="10" font-weight="${isPin ? "900" : "600"}">${esc(m.id)} ${esc(shortName)}</text>
        <rect x="${barX}" y="${(y - 4.5).toFixed(1)}" width="${barW}" height="9" rx="2" fill="rgba(148,163,184,0.15)"/>
        <rect x="${barX}" y="${(y - 4.5).toFixed(1)}" width="${bw.toFixed(1)}" height="9" rx="2" fill="${m.color}"/>
        <text x="${W - 4}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="currentColor" font-size="9.5" font-family="monospace">${sh.toFixed(1)}%</text>
      </g>`;
    });

    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">
      ${lines}${dots}${leavesSvg}
      <line x1="${treeL}" y1="${H - 14}" x2="${treeR}" y2="${H - 14}" stroke="#475569" stroke-width="1"/>
      <text x="${treeL}" y="${H - 3}" fill="#94a3b8" font-size="8.5" font-family="monospace">Ward d=${layout.maxDist.toFixed(1)}</text>
      <text x="${treeR}" y="${H - 3}" text-anchor="end" fill="#94a3b8" font-size="8.5" font-family="monospace">0</text>
      <text x="${barX}" y="${H - 3}" fill="#94a3b8" font-size="8.5" font-family="monospace">${c ? "Active City %" : "Global %"}</text>
    </svg>`;
  }

  function updateMorphLeafHighlight() {
    const c = STATE.activeCity;
    const activeIdx = STATE.selectedIdxA >= 0 ? STATE.selectedIdxA : STATE.hoverIdxA;
    const activeMorph = (c && activeIdx >= 0) ? c.morph[activeIdx] : -1;
    const activeSub = (c && c.submorph && activeIdx >= 0) ? c.submorph[activeIdx] : -1;
    document.querySelectorAll("[data-morph-leaf]").forEach(g => {
      const mIdx = Number(g.getAttribute("data-morph-leaf"));
      const rect = g.querySelector("rect");
      if (!rect) return;
      const isPin = mIdx === activeMorph;
      rect.setAttribute("fill", isPin ? "rgba(250,204,21,0.18)" : "transparent");
      rect.setAttribute("stroke", isPin ? "#facc15" : "none");
    });
    document.querySelectorAll("[data-sub-leaf]").forEach(g => {
      const sIdx = Number(g.getAttribute("data-sub-leaf"));
      const rect = g.querySelector("rect");
      if (!rect) return;
      const isPin = sIdx === activeSub;
      rect.setAttribute("fill", isPin ? "rgba(250,204,21,0.22)" : "transparent");
      rect.setAttribute("stroke", isPin ? "#facc15" : "none");
    });
  }

  function renderCityDendrogram() {
    const box = document.getElementById("rightCityDendro");
    if (!box || !INDEX) return;

    if (STATE.cityDendroTab === "clades") {
      const cd = INDEX.meta.clade6_dendrogram || INDEX.meta.clade8_dendrogram;
      if (!cd) return;
      const nClades = cd.clades.length;
      const layout = buildHorizontalDendrogramLayout(cd.linkage, nClades);
      const activeClade = STATE.activeCity ? (STATE.activeCity.meta.clade ?? STATE.activeCity.meta.near_clade) : null;

      const W = 430, rowH = 28, padT = 10, padB = 22;
      const H = padT + nClades * rowH + padB;
      const treeL = 8, treeR = 128, labelX = 134;
      const xOfD = d => treeR - (d / layout.maxDist) * (treeR - treeL);
      const yOfIdx = yIdx => padT + yIdx * rowH + rowH / 2;

      let lines = "";
      layout.internals.forEach(node => {
        const x = xOfD(node.dist), xa = xOfD(node.da), xb = xOfD(node.db);
        const ya = yOfIdx(node.ya), yb = yOfIdx(node.yb);
        const hasActive = activeClade != null && node.leaves.includes(activeClade - 1);
        const col = hasActive ? "#f59e0b" : "#64748b";
        lines += `<path d="M${xa.toFixed(1)},${ya.toFixed(1)} H${x.toFixed(1)} V${yb.toFixed(1)} H${xb.toFixed(1)}" fill="none" stroke="${col}" stroke-width="${hasActive ? 2.0 : 1.3}" stroke-opacity="${hasActive ? 1 : 0.75}"/>`;
      });

      let leavesSvg = "";
      layout.orderedLeaves.forEach((clIdx, pos) => {
        const cl = cd.clades[clIdx];
        const y = yOfIdx(pos);
        const isActive = activeClade === cl.id;
        const isFilt = STATE.cladeFilter === cl.id;
        const shortN = cl.short_name.split(" ").slice(0, 4).join(" ");
        leavesSvg += `<g class="cursor-pointer" opacity="${STATE.cladeFilter && !isFilt ? 0.38 : 1}" onclick="window.filterByClade(${cl.id})">
          <title>${esc(cl.name)} (${cl.n_cities} Rule B cities) — Exemplars: ${esc(cl.exemplars.join(", "))} • Click to filter world map &amp; city list</title>
          <rect x="${labelX - 3}" y="${(y - rowH / 2 + 2).toFixed(1)}" width="${W - labelX}" height="${rowH - 4}" rx="5" fill="${isFilt ? "rgba(59,130,246,0.18)" : (isActive ? "rgba(245,158,11,0.14)" : "transparent")}" stroke="${isFilt ? "#3b82f6" : (isActive ? "#f59e0b" : "none")}" stroke-width="1.2"/>
          <circle cx="${labelX + 5}" cy="${y.toFixed(1)}" r="4.5" fill="${cl.color}"/>
          <text x="${labelX + 14}" y="${(y - 1.5).toFixed(1)}" fill="currentColor" font-size="10" font-weight="${isActive || isFilt ? "900" : "700"}">C${cl.id}: ${esc(shortN)}</text>
          <text x="${labelX + 14}" y="${(y + 9.5).toFixed(1)}" fill="#94a3b8" font-size="8.5" font-family="monospace">${cl.n_cities} cities • CBD FAR ${cl.mean_cbd_far} • ${esc(cl.top_regions[0] || "")}</text>
        </g>`;
      });

      box.innerHTML = `<div class="space-y-1.5">
        <div class="text-[10px] text-[var(--muted-foreground)] flex items-center justify-between">
          <span>Ward tree on 267 cities' 32-D GNN embeddings (Sil = 0.363). Click a family to filter cities.</span>
          ${STATE.cladeFilter ? `<button onclick="window.filterByClade(${STATE.cladeFilter})" class="text-rose-400 font-bold cursor-pointer">↺ Clear</button>` : ""}
        </div>
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">
          ${lines}${leavesSvg}
          <line x1="${treeL}" y1="${H - 14}" x2="${treeR}" y2="${H - 14}" stroke="#475569" stroke-width="1"/>
          <text x="${treeL}" y="${H - 3}" fill="#94a3b8" font-size="8.5" font-family="monospace">Ward d=${layout.maxDist.toFixed(2)}</text>
          <text x="${treeR}" y="${H - 3}" text-anchor="end" fill="#94a3b8" font-size="8.5" font-family="monospace">C1–C6</text>
        </svg>
      </div>`;
      return;
    }

    // Tab 2: Active City's 12-City Morphological Sibling Sub-Dendrogram
    const cMeta = STATE.activeCity?.meta || CITY_BY_RAW["London"] || INDEX.cities[0];
    if (!cMeta) return;
    const layout = buildHorizontalDendrogramLayout(cMeta.local_link, 12);
    const sibList = [cMeta].concat(cMeta.nn_raws.map(r => CITY_BY_RAW[r]).filter(Boolean));

    const W = 430, rowH = 22, padT = 10, padB = 20;
    const H = padT + 12 * rowH + padB;
    const treeL = 8, treeR = 116, labelX = 122;
    const xOfD = d => treeR - (d / layout.maxDist) * (treeR - treeL);
    const yOfIdx = yIdx => padT + yIdx * rowH + rowH / 2;

    let lines = "";
    layout.internals.forEach(node => {
      const x = xOfD(node.dist), xa = xOfD(node.da), xb = xOfD(node.db);
      const ya = yOfIdx(node.ya), yb = yOfIdx(node.yb);
      const hasRoot = node.leaves.includes(0);
      lines += `<path d="M${xa.toFixed(1)},${ya.toFixed(1)} H${x.toFixed(1)} V${yb.toFixed(1)} H${xb.toFixed(1)}" fill="none" stroke="${hasRoot ? "#22d3ee" : "#64748b"}" stroke-width="${hasRoot ? 1.8 : 1.2}"/>`;
    });

    let leavesSvg = "";
    layout.orderedLeaves.forEach((lIdx, pos) => {
      const sc = sibList[lIdx];
      if (!sc) return;
      const y = yOfIdx(pos);
      const isSelf = lIdx === 0;
      const simTxt = isSelf ? "ACTIVE" : `${cMeta.nn_sims[lIdx - 1]}%`;
      const clCol = INDEX.meta.clades.find(k => k.id === (sc.clade ?? sc.near_clade))?.color || "#3b82f6";
      leavesSvg += `<g>
        <rect x="${labelX - 3}" y="${(y - rowH / 2 + 1).toFixed(1)}" width="${W - labelX}" height="${rowH - 2}" rx="4" fill="${isSelf ? "rgba(34,211,238,0.14)" : "transparent"}"/>
        <circle cx="${labelX + 5}" cy="${y.toFixed(1)}" r="3.8" fill="${clCol}"/>
        <text x="${labelX + 13}" y="${(y + 3.5).toFixed(1)}" fill="${isSelf ? "#22d3ee" : "currentColor"}" font-size="9.8" font-weight="${isSelf ? "900" : "600"}" class="cursor-pointer" onclick="window.selectCity('${esc(sc.raw)}')">${esc(sc.label.slice(0, 26))} (${esc(sc.iso)})</text>
        <text x="${W - 28}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="9" font-family="monospace">${simTxt}</text>
        ${!isSelf ? `<text x="${W - 4}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#f59e0b" font-size="10" class="cursor-pointer" onclick="window.compareWithCity('${esc(sc.raw)}')"><title>Side-by-side compare with ${esc(sc.label)}</title>vs</text>` : ""}
      </g>`;
    });

    box.innerHTML = `<div class="space-y-1.5">
      <div class="text-[10px] text-[var(--muted-foreground)]">
        Local Ward tree linking <strong>${esc(cMeta.label)}</strong> to its 11 closest 32-D cosine neighbours. Click city to jump, or Compare icon to compare side-by-side.
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">
        ${lines}${leavesSvg}
        <line x1="${treeL}" y1="${H - 12}" x2="${treeR}" y2="${H - 12}" stroke="#475569" stroke-width="1"/>
        <text x="${treeL}" y="${H - 2}" fill="#94a3b8" font-size="8.5" font-family="monospace">Ward d=${layout.maxDist.toFixed(2)}</text>
        <text x="${W - 4}" y="${H - 2}" text-anchor="end" fill="#94a3b8" font-size="8.5" font-family="monospace">Cosine Sim</text>
      </svg>
    </div>`;
  }

  function renderCityTypologyProfile() {
    const box = document.getElementById("rightCitySummary");
    const sub = document.getElementById("rightStudioSubtitle");
    if (!box || !INDEX) return;
    if (!STATE.activeCity) {
      if (sub) sub.textContent = "335 Global Cities • K=12 Fabrics • K=60 Subtypes • C1–C6 Trees";
      box.innerHTML = `<div class="text-[11px] text-[var(--muted-foreground)] leading-relaxed">
        <strong>Whole-City Typology Overview:</strong> Across 267 independent city-regions, Ward hierarchical clustering isolates <strong>6 endogenous families (C1–C6)</strong> from built form alone—aligning 18× better with world regions than GaWC rank. Select any city to inspect its full-city fingerprint and sibling dendrogram.
      </div>`;
      return;
    }
    const m = STATE.activeCity.meta;
    if (sub) sub.textContent = `${m.label} (${m.iso}) • ${m.n_hex.toLocaleString()} H3 Hexes`;
    const clObj = INDEX.meta.clades.find(k => k.id === (m.clade ?? m.near_clade));
    const top1Sib = m.nn_raws?.[0] ? CITY_BY_RAW[m.nn_raws[0]] : null;
    box.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div>
          <div class="text-[10px] font-mono uppercase tracking-wider text-purple-400">Whole-City Urban Typology</div>
          <div class="text-sm font-black text-[var(--foreground)]">${esc(m.label)} <span class="text-xs font-mono text-[var(--muted-foreground)]">(${esc(m.tier)})</span></div>
        </div>
        ${top1Sib ? `<button onclick="window.compareWithCity('${esc(top1Sib.raw)}')" class="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-300 text-[10px] font-bold cursor-pointer shrink-0">vs ${esc(top1Sib.label.split("–")[0])}</button>` : ""}
      </div>
      <div class="p-2 rounded-xl bg-[var(--card)] border border-[var(--border)] flex items-center gap-2 text-[11px]">
        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${clObj?.color || "#64748b"}"></span>
        <span class="font-bold">${esc(m.clade_name || (clObj ? `Nearest Family → ${clObj.name}` : "—"))}</span>
      </div>
      <div class="grid grid-cols-4 gap-1.5 text-center font-mono text-[10px]">
        <div class="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">CBD FAR</div><div class="font-black text-rose-400">${m.cbd_far ?? "—"}</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">City FAR</div><div class="font-bold">${m.far ?? "—"}</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Core P90H</div><div class="font-bold">${m.redev ?? "—"}m</div></div>
        <div class="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]"><div class="text-[9px] text-[var(--muted-foreground)]">Saiz %</div><div class="font-bold">${m.saiz ?? "—"}%</div></div>
      </div>
    `;
  }

  function renderRightStudio() {
    renderLayerExplainer();
    renderMorphDendrogram();
    renderCityDendrogram();
    renderCityTypologyProfile();
  }

  window.toggleRightStudio = function () {
    const rs = document.getElementById("rightStudio");
    const btn = document.getElementById("btnToggleRightStudio");
    if (!rs) return;
    const isVisible = window.getComputedStyle(rs).display !== "none";
    rs.classList.remove("lg:flex");
    rs.classList.toggle("hidden", isVisible);
    rs.classList.toggle("flex", !isVisible);
    if (btn) btn.classList.toggle("opacity-60", isVisible);
    setTimeout(() => {
      if (mapA) mapA.invalidateSize();
      if (mapB) mapB.invalidateSize();
    }, 60);
  };

  window.setCityDendroTab = function (tab) {
    STATE.cityDendroTab = tab;
    document.querySelectorAll(".dendro-tab").forEach(b => {
      const act = b.getAttribute("data-cdtab") === tab;
      b.classList.toggle("active", act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    renderCityDendrogram();
  };

  window.toggleMorphBranch = function (csvIds) {
    const ids = csvIds.split(",").map(Number);
    const f = STATE.filters.morphSet;
    const exactSame = f && f.size === ids.length && ids.every(x => f.has(x));
    STATE.filters.morphSet = exactSame ? null : new Set(ids);
    recomputeFilters();
  };

  window.filterByClade = function (cladeId) {
    STATE.cladeFilter = (STATE.cladeFilter === cladeId) ? null : cladeId;
    window.filterCityList();
    renderCityDendrogram();
  };

  window.compareWithCity = async function (rawName) {
    const key = resolveCityKey(rawName);
    if (!key) return;
    if (STATE.tier === "guided") window.setAudienceTier("analyst");
    if (!STATE.compareMode) window.toggleCompareMode();
    const selB = document.getElementById("compareCitySelect");
    if (selB) selB.value = key;
    await window.loadCompareCity(key);
  };

  // ---------------------------------------------------------------------------
  // UI Chrome Controls
  // ---------------------------------------------------------------------------
  window.toggleSidebar = function () {
    const sb = document.getElementById("vaSidebar");
    if (!sb) return;
    sb.classList.toggle("hidden");
    setTimeout(() => {
      if (mapA) mapA.invalidateSize();
      if (mapB) mapB.invalidateSize();
    }, 60);
  };

  window.setBasemap = function (mode) {
    STATE.basemap = mode;
    document.querySelectorAll(".base-btn").forEach(b => {
      const act = b.getAttribute("data-base") === mode;
      b.classList.toggle("active", act);
      b.classList.toggle("text-[var(--muted-foreground)]", !act);
    });
    [tileA, labelA] = applyBasemapTo(mapA, tileA, labelA, mode);
    if (mapB) [tileB, labelB] = applyBasemapTo(mapB, tileB, labelB, mode);
  };

  window.onGlobalAtlasThemeChanged = function () {
    if (mapA) mapA.invalidateSize();
    if (mapB) mapB.invalidateSize();
  };

  window.refreshGlobalAtlasLayout = function () {
    requestAnimationFrame(() => {
      if (mapA) mapA.invalidateSize();
      if (mapB) mapB.invalidateSize();
    });
  };

  // ---------------------------------------------------------------------------
  // Lazy Single-Page Initialization & Cross-Workspace Launch API
  // ---------------------------------------------------------------------------
  async function init() {
    mapA = L.map("mapA", { zoomControl: true, preferCanvas: true }).setView([20, 10], 2);
    [tileA, labelA] = applyBasemapTo(mapA, tileA, labelA, STATE.basemap);
    worldLayerA = L.layerGroup().addTo(mapA);
    hexLayerA = new H3CanvasLayer({ isPrimary: true }).addTo(mapA);
    window.__ATLAS_MAP_A = mapA;
    window.__ATLAS_HEX_LAYER_A = hexLayerA;
    window.dispatchEvent(new CustomEvent("atlas:ready", { detail: { city: STATE.activeCity ? STATE.activeCity.key : null } }));

    mapA.on("mousemove", e => {
      if (STATE.viewMode !== "city" || !STATE.activeCity || !STATE.showGrid) return;
      const idx = hitTestHex3D(mapA, STATE.activeCity, e.containerPoint, e.latlng);
      if (idx !== STATE.hoverIdxA) {
        STATE.hoverIdxA = idx;
        mapA.getContainer().style.cursor = idx >= 0 ? "pointer" : "";
        hexLayerA.redraw();
        updateMorphLeafHighlight();
      }
    });
    mapA.on("click", e => {
      if (STATE.viewMode !== "city" || !STATE.activeCity || !STATE.showGrid) return;
      const idx = hitTestHex3D(mapA, STATE.activeCity, e.containerPoint, e.latlng);
      if (idx >= 0) openHexPortal(STATE.activeCity, idx);
    });

    document.addEventListener("keydown", e => {
      const wsAtlas = document.getElementById("workspaceAtlas");
      const atlasActive = !wsAtlas || !wsAtlas.classList.contains("hidden");
      if (atlasActive && e.key === "Escape") window.closeHexPortal();
    });

    const resp = await fetch(`${DATA_DIR}/global_atlas_index.json`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading global_atlas_index.json`);
    INDEX = await resp.json();
    if (Array.isArray(INDEX.meta?.fwl_far_coef)) FWL_COEF = INDEX.meta.fwl_far_coef;
    INDEX.cities.forEach(c => { CITY_BY_RAW[c.raw] = c; });

    const regSel = document.getElementById("cityRegionFilter");
    if (regSel) {
      const regs = Array.from(new Set(INDEX.cities.map(c => c.reg).filter(Boolean))).sort();
      regSel.innerHTML = `<option value="ALL">All Regions</option>` + regs.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join("");
    }

    renderNotesSummary();
    renderLayerLegend();
    updateDepthLadderButtons();
    window.filterCityList();
    renderWorldMarkers();
    updateHud();
    renderRightStudio();
  }

  let initPromise = null;
  window.ensureGlobalAtlasReady = function () {
    if (!initPromise) {
      initPromise = init().catch(err => {
        initPromise = null;
        console.error("[Global Atlas Init Error]", err);
        const statsEl = document.getElementById("hudStats");
        if (statsEl) statsEl.textContent = `Error: ${err.message}`;
        throw err;
      });
    }
    return initPromise;
  };

  window.openGlobalAtlas = async function (opts = {}) {
    if (typeof window.switchWorkspace === "function") {
      window.switchWorkspace("atlas", { skipInit: true });
    }
    await window.ensureGlobalAtlasReady();

    if (opts.mode && ["guided", "analyst", "researcher"].includes(opts.mode)) {
      window.setAudienceTier(opts.mode);
    }
    if (opts.layer) {
      window.setHexLayer(opts.layer);
    }
    if (opts.city) {
      const key = resolveCityKey(opts.city);
      if (key) await window.selectCity(key);
    }
    if (opts.compare) {
      const compKey = resolveCityKey(opts.compare);
      if (compKey) {
        if (STATE.tier === "guided") window.setAudienceTier("analyst");
        if (!STATE.compareMode) window.toggleCompareMode();
        const selB = document.getElementById("compareCitySelect");
        if (selB) selB.value = compKey;
        await window.loadCompareCity(compKey);
      }
    }
    window.refreshGlobalAtlasLayout();
  };
})();
