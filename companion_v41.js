/* Dissertation v4.1 Companion Expansion:
 * - Chapters 1–3: Qualitative Theory Base & Interactive Theory-to-Metric Bridge
 * - Empirical Deep-Dive Insights (China, Singapore SIJORI, Outliers, Corridors, Decline)
 * - Standalone XAI Model Audit (45-ch hierarchy, 29-city fidelity, macro perm importance)
 */
(function () {
  "use strict";

  const THEORY_BRIDGE = [
    {
      tradition: "Locale vs. Sense of Place",
      authors: "Agnew (1987); Tuan (1979)",
      claim: "Physical built setting (locale) shapes everyday life without exhausting lived meaning (sense of place).",
      spatialExpectation: "Global urban form can be audited rigorously at the level of material locale, while explicitly marking where social meaning stops.",
      metrics: "3D footprint/height/street vectors (Chapters 4–5); qualitative caveat & twin register (Chapter 7 §7.4.2).",
      chapter: "Ch. 1, 2, 7",
    },
    {
      tradition: "Generic City & Homogenisation",
      authors: "Sassen (2001); Koolhaas (1995); Augé (1995); Relph (1976)",
      claim: "Transnational capital drives command-and-control centres toward standardised vertical non-places.",
      spatialExpectation: "Cross-continental physical similarity should rise steeply with global-city rank inside corporate business cores.",
      metrics: "32-D cosine distance curves (0–5 km core vs. 15–50 km suburb), GaWC Shapley R², Alpha-tier Random Forest threshold.",
      chapter: "Ch. 2, 6, 7",
    },
    {
      tradition: "Glocalization & Spatial Genes",
      authors: "Robertson (1995); King (2004); Roy & Ong (2011); Duan (1999)",
      claim: "Regional land-delivery institutions, planning codes, and cultural lineages endure and actively rewrite global templates.",
      spatialExpectation: "Wider metropolitan regions and newer suburbs remain strongly clustered by world region and planning regime.",
      metrics: "PERMANOVA unique R² (UN/AUE/SDG regions), Ward K*=8 city families, ex post AUE housing-project/pre-platting/informal checks.",
      chapter: "Ch. 2, 5, 6",
    },
    {
      tradition: "Typo-Morphology & Multi-Scale Form",
      authors: "Conzen (1960); Muratori (1959); Oliveira & Porta (2025)",
      claim: "Urban form nests hierarchically from individual plot and building type up to coherent street-block tissue.",
      spatialExpectation: "Capturing urban form across scales requires preserving parcel-to-block context without distorting rural voids.",
      metrics: "Dual-channel UMM benchmark vs. H3 Res-8 ⊗ Res-9 GraphMAE GNN; abutting footprint boundaries; Voronoi dilation audit.",
      chapter: "Ch. 3, 4",
    },
    {
      tradition: "Chicago vs. Los Angeles School",
      authors: "Park et al. (1925); Dear & Flusty (1998); Dear (2002)",
      claim: "Classic monocentric density decay cones compete with fragmented, multi-centred postmodern edge cities.",
      spatialExpectation: "Higher global rank could either flatten density cones everywhere or produce regionally divergent polycentric forms.",
      metrics: "Monocentric decay R² (0–50 km), secondary sub-centre peak count (5–55 km), core-to-outer ratio ('spiky polycentricity').",
      chapter: "Ch. 2, 7",
    },
    {
      tradition: "Situated Knowledge & Thin Simplifications",
      authors: "Haraway (1988); Scott (1998); Brenner (2018); Ley (2012)",
      claim: "Orbital quantification risks erasing local friction, terrain, and unmapped informal practices ('god trick').",
      spatialExpectation: "Models must control for bare-earth terrain, report negative/failure modes honestly, and invite qualitative follow-up.",
      metrics: "FABDEM topographical penalty, XAI fidelity ceiling (~68.5%), 7 sensitivity rules, 81 outlier cities shortlisted for fieldwork.",
      chapter: "Ch. 2, 3, 4, 7",
    },
  ];

  function renderTheoryTab() {
    const host = document.getElementById("theoryBridgeBody");
    if (!host) return;
    host.innerHTML = THEORY_BRIDGE.map((r) => `
      <tr class="hover:bg-[var(--muted-bg)]/60 border-b border-[var(--border)]/60">
        <td class="p-3 font-bold text-[var(--foreground)] align-top">${r.tradition}<div class="text-[11px] font-normal text-[var(--muted-foreground)] mt-0.5">${r.authors}</div></td>
        <td class="p-3 text-[var(--muted-foreground)] align-top">${r.claim}</td>
        <td class="p-3 align-top">${r.spatialExpectation}</td>
        <td class="p-3 font-mono text-[11px] text-sky-300 align-top">${r.metrics}</td>
        <td class="p-3 whitespace-nowrap font-bold text-emerald-400 align-top">${r.chapter}</td>
      </tr>
    `).join("");
  }

  function renderDeepDive(d) {
    const el = document.getElementById("deepDiveContainer");
    if (!el || !d) return;

    const cnRows = d.china.summary.map((r) => `
      <tr class="border-b border-[var(--border)]/60 ${r.group.includes("Mainland") ? "bg-rose-500/10 font-bold" : ""}">
        <td class="px-2.5 py-1.5">${r.group} (${r.n})</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.far_built_mean.toFixed(3)}</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.delta_far_built_mean >= 0 ? "+" : ""}${r.delta_far_built_mean.toFixed(3)}</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.street_len_built_mean.toFixed(2)}</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.post1980_built_share.toFixed(1)}%</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${(r.share_M1 + r.share_M9).toFixed(1)}%</td>
      </tr>`).join("");

    const sgRows = d.singapore.sectors.map((r) => `
      <tr class="border-b border-[var(--border)]/60">
        <td class="px-2.5 py-1.5 font-semibold">${r.sector}</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.n_hex.toLocaleString()}</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.far_mean.toFixed(3)}</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.height_mean.toFixed(1)} m</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.street_mean.toFixed(2)}</td>
      </tr>`).join("");

    const outRows = d.outliers.top_cities.slice(0, 12).map((r) => `
      <tr class="border-b border-[var(--border)]/60 hover:bg-[var(--muted-bg)]/60">
        <td class="px-2.5 py-1.5 font-semibold">${r.city.replace(/_/g, " ")}</td>
        <td class="px-2.5 py-1.5 text-[var(--muted-foreground)]">${r.own_region}</td>
        <td class="px-2.5 py-1.5 text-amber-300">${r.nearest_other}</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.gap.toFixed(3)}</td>
        <td class="px-2.5 py-1.5">${r.slug ? `<button onclick="window.openGlobalAtlas({city:'${r.slug}'})" class="text-blue-400 hover:underline font-bold cursor-pointer">Open H3 →</button>` : "—"}</td>
      </tr>`).join("");

    const corRows = d.corridors.map((r) => `
      <tr class="border-b border-[var(--border)]/60">
        <td class="px-2.5 py-1.5 font-semibold">${r.region}</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.n_major_hubs_ge10}</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.largest_component_pct.toFixed(1)}%</td>
        <td class="px-2.5 py-1.5 text-right font-mono">${r.spine_far.toFixed(2)} vs ${r.off_far.toFixed(2)} (${r.far_ratio}×)</td>
        <td class="px-2.5 py-1.5"><button onclick="window.openGlobalAtlas({city:'${r.slug}'})" class="text-blue-400 hover:underline font-bold cursor-pointer">Map →</button></td>
      </tr>`).join("");

    const predRows = d.decline_prediction.models.filter((m) => m.roc_auc != null).map((m) => `
      <div class="p-3 rounded-xl bg-[var(--muted-bg)] border border-[var(--border)]">
        <div class="text-[11px] text-[var(--muted-foreground)]">${m.features}</div>
        <div class="text-xl font-black text-sky-400 font-mono mt-0.5">AUC ${m.roc_auc.toFixed(3)} <span class="text-xs text-[var(--muted-foreground)] font-normal">±${m.roc_auc_sd.toFixed(3)}</span></div>
        <div class="text-[11px] font-mono text-[var(--muted-foreground)]">PR-AUC ${m.pr_auc.toFixed(3)} • F1 ${m.f1.toFixed(3)}</div>
      </div>`).join("");

    el.innerHTML = `
      <div class="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-2.5">
          <h3 class="font-bold text-sm text-rose-400">1. How Are Cities in China Distinctive?</h3>
          <p class="text-xs text-[var(--muted-foreground)]">Mainland China (<em>n</em> = 31) separates at the very first dendrogram split (K = 2): <strong>69.4%</strong> of built hexagons belong to M1+M9 superblocks (vs. 13.6% rest of world), with just <strong>0.80 km/km²</strong> mapped street density (a quarter of Japan/Korea).</p>
          <div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-[var(--muted-foreground)] border-b border-[var(--border)]"><th class="text-left px-2.5 py-1">Group</th><th class="text-right px-2.5">FAR</th><th class="text-right px-2.5">ΔFAR</th><th class="text-right px-2.5">Streets</th><th class="text-right px-2.5">Post-80</th><th class="text-right px-2.5">M1+M9</th></tr></thead><tbody>${cnRows}</tbody></table></div>
          <button onclick="window.openGlobalAtlas({city:'Shanghai'})" class="text-xs px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 font-bold cursor-pointer hover:bg-rose-500/25">Explore Shanghai PMTiles &amp; H3 →</button>
        </div>

        <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-2.5">
          <h3 class="font-bold text-sm text-sky-400">2. Singapore’s Urban Gradient in SIJORI</h3>
          <p class="text-xs text-[var(--muted-foreground)]">Inside Singapore’s 150 km window, FAR plateaus at the HDB new-town belt (5–15 km: 0.88→0.80, P90 1.77), then drops sharply across sovereign borders: <strong>4.5×</strong> into Johor Bahru and <strong>13×</strong> into Batam.</p>
          <div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-[var(--muted-foreground)] border-b border-[var(--border)]"><th class="text-left px-2.5 py-1">SIJORI Sector</th><th class="text-right px-2.5">Hexes</th><th class="text-right px-2.5">FAR</th><th class="text-right px-2.5">Height</th><th class="text-right px-2.5">Streets</th></tr></thead><tbody>${sgRows}</tbody></table></div>
          <button onclick="window.openGlobalAtlas({city:'Singapore'})" class="text-xs px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-300 font-bold cursor-pointer hover:bg-sky-500/25">Explore Singapore PMTiles &amp; H3 →</button>
        </div>

        <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-2.5">
          <h3 class="font-bold text-sm text-amber-400">3. Qualitative Outlier Shortlist (${d.outliers.n_city_outliers}/${d.outliers.n_total_cities} = ${d.outliers.pct_city_outliers}%)</h3>
          <p class="text-xs text-[var(--muted-foreground)]">Cities closer to another UN region’s built-form centroid than their own, plus ${d.outliers.hex_total} extreme terrain/vertical hexagons across 42 cities.</p>
          <div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-[var(--muted-foreground)] border-b border-[var(--border)]"><th class="text-left px-2.5 py-1">City</th><th class="text-left px-2.5">Own</th><th class="text-left px-2.5">Nearest Other</th><th class="text-right px-2.5">Gap</th><th class="px-2.5">Atlas</th></tr></thead><tbody>${outRows}</tbody></table></div>
        </div>

        <div class="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-2.5">
          <h3 class="font-bold text-sm text-emerald-400">4. Transport-Corridor &amp; Polycentric Networks</h3>
          <p class="text-xs text-[var(--muted-foreground)]">Morphological dense-fabric spines clearly distinguish dispersed polycentric webs (<strong>Randstad: 10.6%</strong> largest component, 68 hubs) from fused metropolitan corridors (<strong>SIJORI: 46.4%</strong>, 22.9× FAR ratio).</p>
          <div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-[var(--muted-foreground)] border-b border-[var(--border)]"><th class="text-left px-2.5 py-1">Megaregion</th><th class="text-right px-2.5">Hubs ≥10</th><th class="text-right px-2.5">Max Comp.</th><th class="text-right px-2.5">Spine vs Off FAR</th><th class="px-2.5">Map</th></tr></thead><tbody>${corRows}</tbody></table></div>
          <h3 class="font-bold text-sm text-purple-400 pt-2">5. Predicting Declining Old-Stock Cities (${d.decline_prediction.n_decline_old}/267)</h3>
          <p class="text-xs text-[var(--muted-foreground)]">Static morphometrics predict historic, pre-1975 built form strongly — but durable buildings create false positives in growing heritage hubs (Zurich, Munich, Vienna, Seattle). Multi-temporal population data is required to isolate true shrinkage.</p>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">${predRows}</div>
        </div>
      </div>`;
  }

  function renderXaiTab(d) {
    const el = document.getElementById("xaiAuditContainer");
    if (!el || !d) return;
    const catMax = Math.max(...d.categories.map((c) => c.importance_pct));
    const catsHtml = d.categories.map((c) => `
      <div class="text-xs space-y-0.5">
        <div class="flex justify-between"><span>${c.category} (${c.n_features} ch)</span><span class="font-mono font-bold">${c.importance_pct.toFixed(1)}% <span class="text-[var(--muted-foreground)] font-normal">(${c.mean_per_feat.toFixed(2)}%/ch)</span></span></div>
        <div class="h-2 rounded bg-[var(--muted-bg)]"><div class="h-2 rounded bg-emerald-400" style="width:${(c.importance_pct / catMax * 100).toFixed(1)}%"></div></div>
      </div>`).join("");

    const top15 = d.features.slice(0, 15).map((f, i) => `
      <tr class="border-b border-[var(--border)]/50">
        <td class="px-2 py-1 font-mono text-[var(--muted-foreground)]">${i + 1}</td>
        <td class="px-2 py-1 font-semibold">${f.label}</td>
        <td class="px-2 py-1 text-[var(--muted-foreground)]">${f.category}</td>
        <td class="px-2 py-1 text-right font-mono font-bold">${f.cohort_importance_pct.toFixed(2)}%</td>
      </tr>`).join("");

    const top1Freq = d.summary.top1_frequency.slice(0, 8).map((x) =>
      `<span class="px-2 py-1 rounded-lg bg-[var(--muted-bg)] border border-[var(--border)] text-[11px] font-mono">${x.feature}: <strong>${x.count}</strong> cities</span>`
    ).join("");

    el.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
        <div class="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)]"><div class="text-xs text-[var(--muted-foreground)]">29-City Mean Surrogate Fidelity</div><div class="text-2xl font-black font-mono text-sky-400">${d.summary.mean_fidelity_pct}%</div><div class="text-[11px] text-[var(--muted-foreground)]">SD ${d.summary.sd_fidelity_pct}% • Range ${d.summary.min_fidelity_pct}%–${d.summary.max_fidelity_pct}%</div></div>
        <div class="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)]"><div class="text-xs text-[var(--muted-foreground)]">Implied Non-Local Graph Context</div><div class="text-2xl font-black font-mono text-amber-400">~${(100 - d.summary.mean_fidelity_pct).toFixed(1)}%</div><div class="text-[11px] text-[var(--muted-foreground)]">Gap unexplained by single-cell Random Forest</div></div>
        <div class="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)]"><div class="text-xs text-[var(--muted-foreground)]">Highest Per-Channel Salience</div><div class="text-2xl font-black font-mono text-emerald-400">3.51%/ch</div><div class="text-[11px] text-[var(--muted-foreground)]">Grid Vacancy &amp; Rurality (17.57% across 5 ch)</div></div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-5 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
          <h3 class="font-bold text-sm">Domain Balance Across All 45 Channels</h3>
          ${catsHtml}
          <h4 class="font-bold text-xs pt-2 text-[var(--muted-foreground)]">#1 Feature Frequency Across 29 Cities</h4>
          <div class="flex flex-wrap gap-1.5">${top1Freq}</div>
        </div>
        <div class="lg:col-span-7 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-2">
          <h3 class="font-bold text-sm">Top 15 Global GNN Input Channels (Random Forest Surrogate)</h3>
          <div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-[var(--muted-foreground)] border-b border-[var(--border)]"><th class="px-2 py-1 text-left">#</th><th class="px-2 py-1 text-left">Feature</th><th class="px-2 py-1 text-left">Domain</th><th class="px-2 py-1 text-right">Importance</th></tr></thead><tbody>${top15}</tbody></table></div>
          <p class="text-[11px] text-[var(--muted-foreground)] pt-2">Epistemic limit: XAI attribution is associative, splits credit across collinear density terms, and cannot read tenure or lived meaning (Agnew 1987; Scott 1998). Full 5-page technical report archived in <code>Written V4.1/XAI_Model_Interpretation_Report.pdf</code>.</p>
        </div>
      </div>`;
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderTheoryTab();
    fetch("data/deep_dive_insights.json").then((r) => r.json()).then(renderDeepDive).catch(() => {});
    fetch("data/xai_report_data.json").then((r) => r.json()).then(renderXaiTab).catch(() => {});
  });
})();
