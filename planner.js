import {
  newPlan,
  paint,
  simulate,
  eligible,
  tools,
  districts,
  parcels,
  createPlanStore,
  comparePlans,
  optimize,
  impact,
  exportBrief,
  validate,
  targets,
  stressGrid,
  encodePlan,
  decodePlan,
  targetGap,
  minBudgetForTargets,
  DISTRICT_TOPO_META,
  buildTopographicModel,
  exportTopographyObj,
  sampleDistrictElevation,
} from "./backend/canopygrid/browser/index.js";

const labels = {
  native_canopy: "Native Ontario Canopy",
  bioswale: "Salt-Tolerant Bioswale",
  permeable_interlock: "Permeable Interlock Lot",
  solar_carport: "Snow-Shedding Solar Carport",
  cool_roof: "High-Albedo Cool Roof",
  transit_shelter: "Four-Season Transit Shelter",
  smart_salting: "Smart Salting & Anti-Icing",
};
const toolHints = {
  native_canopy: "Sugar Maple / Bur Oak & White Pine · illustrative canopy target",
  bioswale: "Salt-tolerant sedges · Captures storm & snowmelt",
  permeable_interlock: "Gravel sub-base · Cuts winter road salt ~60%",
  solar_carport: "Bifacial tilted canopy · Snow-free stalls + solar",
  cool_roof: "High-albedo membrane · Net winter heating accounted",
  transit_shelter: "MiWay / Oakville / GO shade & wind protection",
  smart_salting: "Arterial-road source control · 35% demo salt reduction",
};
const uses = {
  asphalt_lot: ["Asphalt parking lot", "P", "#D6D8D4"],
  dark_roof: ["Industrial / commercial roof", "R", "#C6C9CE"],
  arterial_road: ["Arterial road", "=", "#BFC4C0"],
  housing: ["Housing block", "H", "#E3DDD2"],
  vacant_lot: ["Vacant parcel", "V", "#E6E4D8"],
  park: ["Parkland", "#", "#B9D4BE"],
  school: ["School anchor", "S", "#E6CCB2"],
  transit_hub: ["GO / MiWay Transit hub", "T", "#B5D6D5"],
};

const number = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 0 });
const money = (n) => "$" + integer.format(n) + " CAD";
const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const isHttp = location.protocol === "http:" || location.protocol === "https:";

let plan = newPlan("speers");
let selected = null;
let season = "summer";
let layer = "plan";
let mapMode = "proposal";
let reliefScale = 1.0;
let showContours = false;
let camera = { yaw: 0.62, pitch: 0.56, zoom: 1.0 };

let previous = [];
let savedId = null;
let name = "";
let notice = "Hover or click any parcel on the 3D terrain to inspect summer & winter metrics, or choose an intervention to paint.";
let noticeKind = ""; // "" | "ok" | "error"
let paintTool = null; // tool id | "inspect" | null

let cachedTopo = null;
let cachedTopoKey = "";
let shadeCache = new Map();
let targetEstimateCache = new Map();
let stageResizeObserver = null;
let liveRefs = null;
let plannerMount = null;
let impactFilter = "";
let impactSort = { key: "spentCAD", dir: -1 };
let feasibilityTimer = null;
let feasibilityRequest = 0;
let savedPlansRenderVersion = 0;
let savedPlansSyncController = null;
let demoStep = null;

const demoSteps = [
  {
    title: "Choose a corridor",
    caption: "Start at Speers Road & GO Industrial and identify its watershed.",
    target: "#tour-corridor",
  },
  {
    title: "Compare the seasons",
    caption: "Switch between the same parcels under summer heat and winter snowmelt.",
    target: "#tour-season",
  },
  {
    title: "Paint an intervention",
    caption: "Choose a tool, then click or drag across eligible parcels on the terrain.",
    target: "#tour-tools",
  },
  {
    title: "Stress-test the assumptions",
    caption: "Adjust heat, storm, snow, thaw, or budget and watch the model respond.",
    target: "#tour-stress",
  },
  {
    title: "Optimize the plan",
    caption: "Use the budget-aware optimizer, then compare baseline and proposal on the map.",
    target: "#tour-optimize",
  },
  {
    title: "Open District impact",
    caption: "Review watershed runoff, chloride concentrations, and the 12-month profile.",
    target: "#nav-impact",
  },
];

const store = () => createPlanStore(localStorage);

function clearStageObserver() {
  stageResizeObserver?.disconnect();
  stageResizeObserver = null;
}

function rememberPlan() {
  previous.push(plan);
  if (previous.length > 50) previous.shift();
}

function el(tag, text = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, click, cls = "") {
  const node = el("button", text, cls);
  node.type = "button";
  node.onclick = click;
  return node;
}
function menu(labelText, values, current, callback, cls = "") {
  const wrap = el("label", labelText + " ", cls);
  const select = el("select");
  for (const [value, title] of values) select.add(new Option(title, value));
  select.value = current;
  select.onchange = () => callback(select.value);
  wrap.append(select);
  return wrap;
}
function currentStoreRecord(id) {
  try { return store().load(id); } catch { return null; }
}
export function start(next, title, id = null) {
  plan = next;
  mapMode = "proposal";
  name = title;
  savedId = id;
  previous = [];
  selected = null;
  paintTool = null;
  notice = `Loaded "${title || districts[plan.district].name}".`;
  noticeKind = "ok";
  cachedTopoKey = "";
  shadeCache.clear();
}

export async function copyPlanLink() {
  const hash = `#plan=${encodePlan(plan)}`;
  const link = `${location.origin}${location.pathname}${location.search}${hash}`;
  let copied = false;
  try {
    await navigator.clipboard.writeText(link);
    copied = true;
  } catch {
    copied = false;
  }
  const button = document.querySelector("#copy-plan-link");
  if (button) {
    button.textContent = copied ? "Link copied" : "Link in address bar";
    setTimeout(() => {
      if (document.body.contains(button)) button.textContent = "Copy link";
    }, 1800);
  }
  location.hash !== hash && history.replaceState(null, "", hash);
  notice = copied
    ? "Shareable plan link copied."
    : "Clipboard unavailable; the shareable plan link is in the address bar.";
  noticeKind = copied ? "ok" : "error";
  updateStatusBanner(liveRefs?.statusBanner);
  if (!liveRefs) renderPlanner(plannerMount || document.querySelector("#content"));
}

export function loadSharedPlan(encoded) {
  try {
    const shared = decodePlan(encoded);
    start(shared, `${districts[shared.district].name} Shared Plan`);
    notice = "Loaded this shareable plan from the URL.";
    noticeKind = "ok";
  } catch (error) {
    savedId = null;
    notice = `Could not load shared plan: ${error.message}`;
    noticeKind = "error";
  }
}

export function startDemoTour() {
  demoStep = 0;
  if (location.hash !== "#planner") {
    location.hash = "#planner";
  } else {
    renderPlanner(plannerMount || document.querySelector("#content"));
    renderDemoTour();
  }
}

function moveDemoTour(direction) {
  if (demoStep === null) return;
  const next = demoStep + direction;
  if (next < 0) return;
  if (next >= demoSteps.length) {
    demoStep = null;
    location.hash = "#impact";
    renderDemoTour();
    return;
  }
  demoStep = next;
  renderDemoTour();
}

export function renderDemoTour() {
  document.querySelector(".demo-tour-card")?.remove();
  document.querySelectorAll(".tour-highlight").forEach((node) => {
    node.classList.remove("tour-highlight");
  });
  if (demoStep === null) return;

  const step = demoSteps[demoStep];
  const target = document.querySelector(step.target);
  target?.classList.add("tour-highlight");
  target?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  const card = el("section", "", "demo-tour-card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-labelledby", "demo-tour-title");
  const title = el("h2", `Step ${demoStep + 1} of ${demoSteps.length} · ${step.title}`);
  title.id = "demo-tour-title";
  const controls = el("div", "", "demo-tour-actions");
  const back = button("Back", () => moveDemoTour(-1), "tour-back");
  back.disabled = demoStep === 0;
  controls.append(
    back,
    button(demoStep === demoSteps.length - 1 ? "Open impact" : "Next", () => moveDemoTour(1), "primary"),
    button("Skip", () => {
      demoStep = null;
      renderDemoTour();
    }),
  );
  card.append(el("p", step.caption), title, controls);
  document.body.append(card);
}

window.addEventListener("keydown", (event) => {
  if (demoStep !== null && event.key === "Escape") {
    demoStep = null;
    renderDemoTour();
  }
});

export function openOption(id) {
  const saved = currentStoreRecord(id);
  if (!saved) throw Error("Missing saved plan");
  start(saved.plan, saved.name, id);
  location.hash = "planner";
  renderPlanner(plannerMount || document.querySelector("#content"));
}
function getTopoModel(sourcePlan = plan) {
  const key = JSON.stringify([sourcePlan.district, sourcePlan.edits, reliefScale]);
  if (!cachedTopo || cachedTopoKey !== key) {
    cachedTopo = buildTopographicModel(sourcePlan, {
      cols: 37,
      rows: 25,
      reliefScale,
      contourIntervalM: 1.0,
    });
    cachedTopoKey = key;
  }
  return cachedTopo;
}

/**
 * Dual-coded seasonal color scale matching specification:
 * Summer Thermal/Stress: #0D7A5F -> #D97706 -> #C23B2B
 * Winter Chloride/Stress: #0D7A5F -> #0284C7 -> #6D28D9
 * Watershed Runoff: #0D7A5F -> #0284C7
 */
function parcelColor(parcel, edit, row, seasonName, currentLayer = layer) {
  if (currentLayer === "difference") {
    const delta = interventionDelta(row, seasonName);
    if (seasonName === "summer") {
      if (delta < -0.05) return "#C23B2B";
      if (delta < 0.05) return "#D8DDD9";
      if (delta < 0.5) return "#B5D8C0";
      if (delta < 2) return "#5AA978";
      return "#12654A";
    }
    if (delta < -0.05) return "#C23B2B";
    if (delta < 0.05) return "#D8DDD9";
    if (delta < 10) return "#7BB8CF";
    return "#12654A";
  }
  const metrics = row[mapMode];
  if (currentLayer === "plan") {
    if (mapMode === "proposal" && edit) {
      return edit === "smart_salting" ? "#3E6F78" : "#2447d6";
    }
    return uses[parcel.use][2];
  }
  if (currentLayer === "water") {
    const runoff = seasonName === "summer" ? metrics.summerRunoffL : metrics.winterRunoffL;
    if (runoff >= 11000) return "#0284C7";
    if (runoff >= 5500) return "#7BB8CF";
    return "#0D7A5F";
  }
  if (seasonName === "summer") {
    const temp = metrics.surfaceC;
    if (temp >= 34.5) return "#C23B2B";
    if (temp >= 30.0) return "#D97706";
    return "#0D7A5F";
  }
  // Winter Snowmelt & Road-Salt Chloride
  const conc = metrics.eventChlorideMgL;
  const load = metrics.chlorideKgSeason;
  if ((conc !== null && conc >= 120) || load >= 65) return "#6D28D9";
  if (load >= 20 || (currentLayer === "stress" && metrics.winterRunoffL >= 7500)) return "#0284C7";
  return "#0D7A5F";
}

function interventionDelta(row, seasonName) {
  return seasonName === "summer"
    ? row.baseline.surfaceC - row.proposal.surfaceC
    : (row.baseline.eventChlorideMgL ?? 0) -
        (row.proposal.eventChlorideMgL ?? 0);
}

function interventionDeltaLabel(row, seasonName) {
  const delta = interventionDelta(row, seasonName);
  if (Math.abs(delta) < 0.05) return "No change";
  const amount = number.format(Math.abs(delta));
  if (seasonName === "summer") {
    return `${amount}°C ${delta >= 0 ? "cooler" : "warmer"}`;
  }
  return `${amount} mg/L ${delta >= 0 ? "lower" : "higher"}`;
}

function applyParcel(parcelId, tool) {
  let changed = false;
  try {
    const exists = parcels(plan.district).some((parcel) => parcel.id === parcelId);
    if (exists && (plan.edits[parcelId] ?? null) === tool) {
      notice = tool
        ? `${parcelId} already uses ${labels[tool]}.`
        : `${parcelId} already matches baseline.`;
      noticeKind = "";
      refreshPlannerLive();
      return false;
    }
    const next = paint(plan, parcelId, tool);
    rememberPlan();
    plan = next;
    mapMode = "proposal";
    cachedTopoKey = "";
    shadeCache.clear();
    notice = tool
      ? `Applied ${labels[tool]} to ${parcelId}.`
      : `Reverted ${parcelId} to baseline.`;
    noticeKind = "ok";
    changed = true;
  } catch (error) {
    const p = parcels(plan.district).find((x) => x.id === parcelId);
    const eligibleNames = tool
      ? tools[tool].eligible.map((u) => uses[u][0]).join(", ")
      : "";
    notice = tool && error.message.includes("not eligible") && p
      ? `${labels[tool]} is not eligible on ${uses[p.use][0]}. Eligible sites: ${eligibleNames}.`
      : error.message;
    noticeKind = "error";
  }
  refreshPlannerLive();
  return changed;
}

function changeClimateOrBudget(key, value) {
  const next = key === "budget"
    ? { ...plan, budgetCAD: value }
    : { ...plan, climate: { ...plan.climate, [key]: value } };
  try {
    validate(next);
    if (JSON.stringify(next) !== JSON.stringify(plan)) rememberPlan();
    plan = next;
    notice = "";
    noticeKind = "";
  } catch (error) {
    notice = error.message;
    noticeKind = "error";
  }
  refreshPlannerLive();
}

function refreshPlannerLive() {
  if (!liveRefs || !document.body.contains(liveRefs.root)) {
    renderPlanner(plannerMount || document.querySelector("#content"));
    return;
  }
  const result = simulate(plan);
  updateKpis(liveRefs.kpis, result);
  updateTargetStatus(liveRefs.targets);
  updateStatusBanner(liveRefs.statusBanner);
  updateInspector(liveRefs.inspector, result);
  if (liveRefs.undo) liveRefs.undo.disabled = !previous.length;
  for (const slider of liveRefs.sliders || []) {
    const current = slider.isBudget ? plan.budgetCAD : plan.climate[slider.key];
    slider.input.value = String(current);
    slider.output.textContent = slider.format(current);
  }
  liveRefs.draw3d?.(result);
}

function updateStatusBanner(banner) {
  if (!banner) return;
  banner.className = "status-banner" + (noticeKind ? " " + noticeKind : "");
  banner.firstElementChild.textContent = notice || "Ready · 96 Oakville–Mississauga parcels simulated across 4 seasons.";
}

function updateKpis(container, result) {
  const kpiData = [
    ["Summer Peak Cooling", number.format(result.targets.peakCoolingC) + " °C", result.targets.peakTargetMet ? `Target ≥ ${targets.peakCoolingC} °C met` : `Target: ≥ ${targets.peakCoolingC} °C`, result.targets.peakTargetMet],
    ["Winter Chloride Cut", number.format(result.targets.chlorideReductionPercent) + " %", result.targets.chlorideTargetMet ? `Target ≥ ${targets.chlorideReductionPercent}% met` : `Target: ≥ ${targets.chlorideReductionPercent}% reduction`, result.targets.chlorideTargetMet],
    ["Urban Canopy", number.format(result.proposal.canopyPercent) + " %", "Illustrative 40% canopy target", result.proposal.canopyPercent >= 40],
    ["Municipal Budget", money(result.spentCAD), money(result.remainingCAD) + " remaining", result.remainingCAD >= 0],
    ["Net Annual Carbon", number.format(result.proposal.avoidedCO2eKgYear / 1000) + " t", "Modeled net CO₂e avoided / year", result.proposal.avoidedCO2eKgYear > 0],
  ];
  Array.from(container.children).forEach((card, i) => {
    const [title, value, detail, met] = kpiData[i];
    card.className = "kpi" + (met ? " met" : "");
    card.children[0].textContent = title;
    card.children[1].textContent = value;
    card.children[2].textContent = detail;
  });
}

function updateTargetStatus(container) {
  if (!container) return;
  const request = ++feasibilityRequest;
  clearTimeout(feasibilityTimer);
  const gap = targetGap(plan);
  container.replaceChildren();
  container.append(el("h2", "Demo target status"));
  const current = el(
    "p",
    `Cooling ${number.format(gap.peakCoolingC)} / ${targets.peakCoolingC} °C · Chloride cut ${number.format(gap.chlorideReductionPercent)} / ${targets.chlorideReductionPercent}%`,
  );
  const shortfalls = [];
  if (gap.coolingShortfallC > 0) {
    shortfalls.push(`${number.format(gap.coolingShortfallC)} °C cooling`);
  }
  if (gap.chlorideShortfallPercent > 0) {
    shortfalls.push(`${number.format(gap.chlorideShortfallPercent)} percentage points of chloride reduction`);
  }
  const detail = el(
    "p",
    gap.met
      ? "Both illustrative targets are met by this plan."
      : `Short by ${shortfalls.join(" and ")}.`,
    "plan-guide",
  );
  const estimate = el(
    "p",
    gap.met ? "No additional budget is needed to meet both targets." : "Estimating the minimum budget…",
    "plan-guide target-estimate",
  );
  container.append(current, detail, estimate);
  if (gap.met) return;

  const snapshot = structuredClone(plan);
  const cacheKey = `${snapshot.district}|${JSON.stringify(snapshot.climate)}|${JSON.stringify(snapshot.edits)}`;
  if (targetEstimateCache.has(cacheKey)) {
    const cached = targetEstimateCache.get(cacheKey);
    estimate.textContent = cached.feasible
      ? `Needs about ${money(cached.budgetCAD)} to meet both targets.`
      : "Not reachable within $2.5M under the current model assumptions.";
    return;
  }
  feasibilityTimer = setTimeout(() => {
    if (request !== feasibilityRequest || !document.body.contains(container)) return;
    try {
      const answer = minBudgetForTargets(snapshot);
      targetEstimateCache.set(cacheKey, { feasible: answer.feasible, budgetCAD: answer.budgetCAD });
      if (targetEstimateCache.size > 40) {
        targetEstimateCache.delete(targetEstimateCache.keys().next().value);
      }
      estimate.textContent = answer.feasible
        ? `Needs about ${money(answer.budgetCAD)} to meet both targets.`
        : "Not reachable within $2.5M under the current model assumptions.";
    } catch (error) {
      estimate.textContent = `Could not estimate the target budget: ${error.message}`;
    }
  }, 300);
}

async function fetchShadeForParcel(parcelTopo, topoModel) {
  const cacheKey = `${plan.district}:${season}:${reliefScale}:${parcelTopo.parcelId}:${JSON.stringify(plan.edits)}`;
  if (shadeCache.has(cacheKey)) return shadeCache.get(cacheKey);
  const payload = {
    sun: { azimuthDeg: season === "summer" ? 195 : 175, elevationDeg: season === "summer" ? 62 : 26 },
    buildings: topoModel.buildings
      .filter((b) => b.parcelId !== parcelTopo.parcelId)
      .map((b) => ({
        min: { x: b.min.x, z: b.min.z },
        max: { x: b.max.x, z: b.max.z },
        baseY: b.baseY,
        height: b.height,
      })),
    existingTrees: topoModel.trees
      .filter((t) => t.kind === "existing")
      .map((t) => ({ x: t.x, z: t.z, baseY: t.y, radius: t.radius, centerHeight: t.centerHeight })),
    proposedTrees: topoModel.trees
      .filter((t) => t.kind === "proposed")
      .map((t) => ({ x: t.x, z: t.z, baseY: t.y, radius: t.radius, centerHeight: t.centerHeight })),
    samples: [
      { x: parcelTopo.centerX - 4, z: parcelTopo.centerZ - 4, y: parcelTopo.meanElevM },
      { x: parcelTopo.centerX + 4, z: parcelTopo.centerZ - 4, y: parcelTopo.meanElevM },
      { x: parcelTopo.centerX, z: parcelTopo.centerZ, y: parcelTopo.meanElevM },
      { x: parcelTopo.centerX - 4, z: parcelTopo.centerZ + 4, y: parcelTopo.meanElevM },
      { x: parcelTopo.centerX + 4, z: parcelTopo.centerZ + 4, y: parcelTopo.meanElevM },
    ],
  };
  if (!isHttp) return null;
  const res = await fetch("/api/shade", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`server returned ${res.status}`);
  const data = await res.json();
  if (!data?.baseline || !data?.proposal) {
    throw new Error("server returned an invalid shade estimate");
  }
  shadeCache.set(cacheKey, data);
  return data;
}

function updateInspector(inspector, result) {
  if (!inspector) return;
  inspector.replaceChildren();
  const row = result.rows.find((r) => r.parcel.id === selected);
  if (!row) {
    inspector.append(
      el("h2", "Parcel Inspector"),
      el("p", "Click any parcel on the 3D topographic model (or use Arrow keys) to inspect Summer & Winter performance side by side.", "plan-guide")
    );
    return;
  }
  const { parcel, baseline, proposal } = row;
  const current = plan.edits[selected];
  const topoModel = getTopoModel();
  const pTopo = topoModel.parcels.find((p) => p.parcelId === selected);

  inspector.append(
    el("h2", `${uses[parcel.use][0]} · ${selected.toUpperCase()}`),
    el("p", `Drains to ${parcel.watershed} · Vulnerability ${parcel.vulnerability}/5${pTopo ? ` · Illustrative elevation ${pTopo.meanRealElevM} m ASL · Modeled slope ${pTopo.slopePct}%` : ""}`, "plan-guide")
  );
  const metrics = el("div", "", "metric-grid");
  const shadeSpan = el("strong", "Checking…");
  const concText = proposal.eventChlorideMgL === null
    ? "0 mg/L (no thaw)"
    : `${integer.format(proposal.eventChlorideMgL)} mg/L${proposal.eventChlorideMgL >= 120 ? " ABOVE GUIDELINE" : ""}`;

  metrics.append(
    el("span", "Summer surface °C"), el("strong", `${number.format(baseline.surfaceC)} → ${number.format(proposal.surfaceC)} °C`),
    el("span", "Summer storm runoff"), el("strong", `${integer.format(baseline.summerRunoffL)} → ${integer.format(proposal.summerRunoffL)} L`),
    el("span", "Winter snowmelt runoff"), el("strong", `${integer.format(baseline.winterRunoffL)} → ${integer.format(proposal.winterRunoffL)} L`),
    el("span", "Seasonal road-salt Cl⁻"), el("strong", `${number.format(baseline.chlorideKgSeason)} → ${number.format(proposal.chlorideKgSeason)} kg/season`),
    el("span", "Thaw Cl⁻ concentration"), el("strong", concText),
    el("span", "3D shade estimate (demo)"), shadeSpan
  );
  inspector.append(metrics);

  if (pTopo) {
    fetchShadeForParcel(pTopo, topoModel).then((shade) => {
      if (!document.body.contains(shadeSpan)) return;
      if (shade && shade.baseline && shade.proposal) {
        const total = shade.sampleCount || 1;
        const bPct = Number.isFinite(shade.baseline.shadePercent)
          ? Math.round(shade.baseline.shadePercent)
          : Math.round((shade.baseline.shadedCount / total) * 100);
        const pPct = Number.isFinite(shade.proposal.shadePercent)
          ? Math.round(shade.proposal.shadePercent)
          : Math.round((shade.proposal.shadedCount / total) * 100);
        shadeSpan.textContent = `${bPct}% → ${pPct}%`;
      } else {
        shadeSpan.textContent = "Requires local server";
      }
    }).catch((error) => {
      if (!document.body.contains(shadeSpan)) return;
      shadeSpan.textContent = `Unavailable: ${error.message}`;
    });
  }

  const eligibleTools = Object.entries(tools).filter(([id]) => eligible(id, parcel.use));
  inspector.append(
    el(
      "p",
      current
        ? `Active intervention: ${labels[current]}`
        : eligibleTools.length
          ? `Eligible: ${eligibleTools.map(([id]) => labels[id]).join(", ")}`
          : "Arterial road corridor (select adjacent parcels for LID/canopy).",
      "plan-guide"
    )
  );
  const actions = el("div", "", "sidebar-actions");
  for (const [id] of eligibleTools) {
    actions.append(
      button(labels[id], () => {
        applyParcel(parcel.id, id);
      }, current === id ? "active" : "")
    );
  }
  if (current) {
    actions.append(button("Revert to baseline", () => {
      applyParcel(parcel.id, null);
    }));
  }
  inspector.append(actions);
}

async function savePlan(copy) {
  let synced = false;
  try {
    const cleanTitle = name.trim() || `${districts[plan.district].name} Plan`;
    const record = copy
      ? store().save(cleanTitle, plan)
      : savedId
        ? store().update(savedId, cleanTitle, plan)
        : store().save(cleanTitle, plan);
    savedId = record.id;
    name = record.name;

    if (isHttp) {
      try {
        const response = await fetch("/api/plans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: record.id, name: record.name, plan: record.plan }),
        });
        synced = response.ok;
      } catch {}
    }

    notice = synced
      ? `Saved "${name}" to this browser and synced it to the server.`
      : `Saved "${name}" to this browser. Server sync is unavailable.`;
    noticeKind = "ok";
  } catch (error) {
    notice = error.message;
    noticeKind = "error";
  }
  const mount = plannerMount || document.querySelector("#content");
  if (location.hash === "#saved") renderSavedPlans(mount);
  else if (location.hash === "#planner" || !location.hash) renderPlanner(mount);
}

/* ---------- Primary 3D Topographic Interactive Stage (Replaces 2D Grid) ---------- */
function build3DStage(result, readoutEl) {
  clearStageObserver();
  const wrap = el("div", "", "topo-stage" + (season === "winter" ? " winter" : "") + (paintTool && paintTool !== "inspect" ? " paint-mode" : ""));
  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    "Interactive 3D topographic terrain of the selected Oakville–Mississauga corridor. Use arrow keys to step across parcels or click and drag to paint or orbit."
  );
  wrap.append(canvas);

  let hoverParcelId = null;
  let pickTriangles = [];
  let pointerMode = null; // "orbit" | "paint"
  let paintedThisStroke = new Set();
  let lastResult = result;
  let lastReadoutKey = "";
  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;

  function project(x, y, z, w, h) {
    const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
    const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
    const rx = x * cy - z * sy;
    const rz0 = x * sy + z * cy;
    const ry = y * cp - rz0 * sp;
    const rz = y * sp + rz0 * cp;
    const depth = (305 / camera.zoom) - rz;
    if (depth < 12) return null;
    const scale = (Math.min(w, h) * 1.15) / depth;
    return { sx: w * 0.5 + rx * scale, sy: h * 0.55 - ry * scale, depth, scale };
  }

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }

  function updateReadout(pid, currentResult = lastResult) {
    if (!readoutEl) return;
    const activePid = pid || selected;
    const nextKey = `${plan.district}|${season}|${layer}|${mapMode}|${activePid || ""}|${JSON.stringify(plan.edits)}`;
    if (nextKey === lastReadoutKey && readoutEl.childElementCount) return;
    lastReadoutKey = nextKey;

    if (!activePid) {
      const s1 = el("span", "Terrain: ");
      s1.append(el("strong", DISTRICT_TOPO_META[plan.district].municipality), document.createTextNode(" · 96 parcels (240 m × 160 m)"));
      const s2 = el("span", "Drag to orbit · Scroll to zoom · Click or Arrow keys to inspect");
      readoutEl.replaceChildren(s1, s2);
      return;
    }
    const model = getTopoModel(
      mapMode === "baseline" ? { ...plan, edits: {} } : plan,
    );
    const pTopo = model.parcels.find((p) => p.parcelId === activePid);
    const r = currentResult.rows.find((x) => x.parcel.id === activePid);
    if (!pTopo || !r) return;
    const metrics = r[mapMode];
    const saltConc = metrics.eventChlorideMgL !== null ? `${integer.format(metrics.eventChlorideMgL)} mg/L` : "0 mg/L";
    const highSalt = metrics.eventChlorideMgL !== null && metrics.eventChlorideMgL >= 120 ? " ABOVE GUIDELINE" : "";
    const s1 = el("span");
    s1.append(el("strong", activePid.toUpperCase()), document.createTextNode(` · ${uses[pTopo.use][0]} · ${pTopo.watershed} (Tier ${r.parcel.vulnerability})`));

    const s2 = el("span");
    const modeLabel = mapMode === "baseline" ? "Baseline" : "Proposal";
    if (season === "summer") {
      s2.append(
        document.createTextNode(`Illustrative elev `), el("strong", `${pTopo.meanRealElevM} m ASL`),
        document.createTextNode(` · Modeled slope `), el("strong", `${pTopo.slopePct}%`),
        document.createTextNode(` · ${modeLabel} surface `), el("strong", `${number.format(metrics.surfaceC)} °C`),
        document.createTextNode(` · Storm `), el("strong", `${integer.format(metrics.summerRunoffL)} L`),
      );
    } else {
      s2.append(
        document.createTextNode(`Illustrative elev `), el("strong", `${pTopo.meanRealElevM} m ASL`),
        document.createTextNode(` · Modeled slope `), el("strong", `${pTopo.slopePct}%`),
        document.createTextNode(` · ${modeLabel} salt `), el("strong", `${number.format(metrics.chlorideKgSeason)} kg`),
        document.createTextNode(` (${saltConc}${highSalt}) · Thaw `), el("strong", `${integer.format(metrics.winterRunoffL)} L`),
      );
    }

    const parts = [s1, s2];
    if (layer === "difference") {
      const s3 = el("span", "Change from baseline: ");
      s3.append(el("strong", interventionDeltaLabel(r, season)));
      parts.push(s3);
    }
    readoutEl.replaceChildren(...parts);
  }

  function draw(currentResult = lastResult) {
    lastResult = currentResult;
    const model = getTopoModel(
      mapMode === "baseline" ? { ...plan, edits: {} } : plan,
    );
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = wrap.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(260, Math.round(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const rowMap = new Map(currentResult.rows.map((r) => [r.parcel.id, r]));
    const { cols, rows } = model.grid;
    const { positions, normals } = model.mesh;
    const proj = new Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) {
      proj[i] = project(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2], w, h);
    }

    const sunVec = season === "summer"
      ? { x: 0.45, y: 0.82, z: 0.35 }
      : { x: 0.35, y: 0.56, z: 0.75 };
    const sLen = Math.hypot(sunVec.x, sunVec.y, sunVec.z);
    sunVec.x /= sLen; sunVec.y /= sLen; sunVec.z /= sLen;

    const drawList = [];
    const nextPick = [];
    const baseDatum = model.grid.minElevM - 4.0;

    // Architectural cutaway base block
    function addSkirt(i0, i1, shade) {
      const p0 = proj[i0], p1 = proj[i1];
      const b0 = project(positions[i0 * 3], baseDatum, positions[i0 * 3 + 2], w, h);
      const b1 = project(positions[i1 * 3], baseDatum, positions[i1 * 3 + 2], w, h);
      if (!p0 || !p1 || !b0 || !b1) return;
      const c = Math.round(166 * shade);
      drawList.push({
        kind: "poly",
        depth: (p0.depth + p1.depth + b0.depth + b1.depth) * 0.25 + 0.35,
        pts: [p0, p1, b1, b0],
        fill: `rgb(${c},${Math.round(c * 0.96)},${Math.round(c * 0.9)})`,
        stroke: "rgba(20,29,24,0.16)",
      });
    }
    for (let c = 0; c < cols - 1; c++) {
      addSkirt(c, c + 1, 0.84);
      addSkirt((rows - 1) * cols + c, (rows - 1) * cols + c + 1, 0.72);
    }
    for (let r = 0; r < rows - 1; r++) {
      addSkirt(r * cols, (r + 1) * cols, 0.78);
      addSkirt(r * cols + (cols - 1), (r + 1) * cols + (cols - 1), 0.9);
    }

    function addTri(ia, ib, ic) {
      const pa = proj[ia], pb = proj[ib], pc = proj[ic];
      if (!pa || !pb || !pc) return;
      const cx = (positions[ia * 3] + positions[ib * 3] + positions[ic * 3]) / 3;
      const cz = (positions[ia * 3 + 2] + positions[ib * 3 + 2] + positions[ic * 3 + 2]) / 3;
      const pCol = Math.max(0, Math.min(11, Math.floor((cx + 120) / 20)));
      const pRow = Math.max(0, Math.min(7, Math.floor((cz + 80) / 20)));
      const parcelId = "p" + (pRow * 12 + pCol);
      const pRowObj = rowMap.get(parcelId);

      const nx = (normals[ia * 3] + normals[ib * 3] + normals[ic * 3]) / 3;
      const ny = (normals[ia * 3 + 1] + normals[ib * 3 + 1] + normals[ic * 3 + 1]) / 3;
      const nz = (normals[ia * 3 + 2] + normals[ib * 3 + 2] + normals[ic * 3 + 2]) / 3;
      const dot = Math.max(0, nx * sunVec.x + ny * sunVec.y + nz * sunVec.z);
      const light = 0.64 + dot * 0.36;

      let rgb = [165, 196, 154];
      if (pRowObj) {
        const edit = plan.edits[parcelId];
        let hex = parcelColor(pRowObj.parcel, edit, pRowObj, season, layer);
        // Subtle snow blanket in Winter Plan view on unpaved/un-carported parcels
        if (season === "winter" && layer === "plan" && pRowObj.parcel.use !== "arterial_road" && edit !== "solar_carport" && edit !== "permeable_interlock") {
          hex = edit ? "#2D7A5E" : "#E3EAF0";
        }
        rgb = hexToRgb(hex);
      }

      if (parcelId === selected || parcelId === hoverParcelId) {
        rgb = [Math.min(255, rgb[0] + 26), Math.min(255, rgb[1] + 26), Math.min(255, rgb[2] + 22)];
      }

      const r = Math.min(255, Math.round(rgb[0] * light));
      const g = Math.min(255, Math.round(rgb[1] * light));
      const b = Math.min(255, Math.round(rgb[2] * light));
      const fill = `rgb(${r},${g},${b})`;
      const depth = (pa.depth + pb.depth + pc.depth) / 3;
      drawList.push({ kind: "poly", depth, pts: [pa, pb, pc], fill, stroke: fill });
      nextPick.push({ pa, pb, pc, depth, parcelId });
    }

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i00 = r * cols + c;
        const i10 = i00 + 1;
        const i01 = i00 + cols;
        const i11 = i01 + 1;
        addTri(i00, i01, i11);
        addTri(i00, i11, i10);
      }
    }

    // Arterial road ribbons draped across terrain (row 3: z = -10, col 7: x = +30), clamped inside site bounds
    for (let k = 0; k < 24; k++) {
      const rx1 = -120 + k * 10;
      const rx2 = -120 + (k + 1) * 10;
      const pA = project(rx1, sampleDistrictElevation(plan.district, rx1, -10, reliefScale) + 0.14, -10, w, h);
      const pB = project(rx2, sampleDistrictElevation(plan.district, rx2, -10, reliefScale) + 0.14, -10, w, h);
      if (pA && pB) drawList.push({ kind: "road", depth: (pA.depth + pB.depth) * 0.5 - 0.3, pa: pA, pb: pB });
    }
    for (let k = 0; k < 16; k++) {
      const rz1 = -80 + k * 10;
      const rz2 = -80 + (k + 1) * 10;
      const pA = project(30, sampleDistrictElevation(plan.district, 30, rz1, reliefScale) + 0.14, rz1, w, h);
      const pB = project(30, sampleDistrictElevation(plan.district, 30, rz2, reliefScale) + 0.14, rz2, w, h);
      if (pA && pB) drawList.push({ kind: "road", depth: (pA.depth + pB.depth) * 0.5 - 0.3, pa: pA, pb: pB });
    }

    // Marching-triangle elevation contours
    if (showContours) {
      for (const seg of model.contours) {
        const pa = project(seg.ax, seg.ay + 0.14, seg.az, w, h);
        const pb = project(seg.bx, seg.by + 0.14, seg.bz, w, h);
        if (!pa || !pb) continue;
        drawList.push({ kind: "line", depth: (pa.depth + pb.depth) * 0.5 - 0.5, pa, pb, major: seg.major });
      }
    }

    // Receiving watershed water level
    const wl = model.waterBodies[0]?.waterLevelLocalM ?? 0;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i00 = r * cols + c, i10 = i00 + 1, i01 = i00 + cols, i11 = i01 + 1;
        if (positions[i00 * 3 + 1] < wl || positions[i10 * 3 + 1] < wl || positions[i01 * 3 + 1] < wl || positions[i11 * 3 + 1] < wl) {
          const w00 = project(positions[i00 * 3], wl, positions[i00 * 3 + 2], w, h);
          const w10 = project(positions[i10 * 3], wl, positions[i10 * 3 + 2], w, h);
          const w01 = project(positions[i01 * 3], wl, positions[i01 * 3 + 2], w, h);
          const w11 = project(positions[i11 * 3], wl, positions[i11 * 3 + 2], w, h);
          if (w00 && w10 && w01 && w11) {
            drawList.push({ kind: "water", depth: (w00.depth + w10.depth + w01.depth + w11.depth) * 0.25 - 0.15, pts: [w00, w10, w11, w01] });
          }
        }
      }
    }

    // Selected / Hover Parcel 3D Focus Ring
    for (const pid of [hoverParcelId, selected]) {
      if (!pid) continue;
      const pTopo = model.parcels.find((p) => p.parcelId === pid);
      if (!pTopo) continue;
      const y = pTopo.meanElevM + 0.28;
      const q0 = project(pTopo.centerX - 9.6, y, pTopo.centerZ - 9.6, w, h);
      const q1 = project(pTopo.centerX + 9.6, y, pTopo.centerZ - 9.6, w, h);
      const q2 = project(pTopo.centerX + 9.6, y, pTopo.centerZ + 9.6, w, h);
      const q3 = project(pTopo.centerX - 9.6, y, pTopo.centerZ + 9.6, w, h);
      if (q0 && q1 && q2 && q3) {
        drawList.push({
          kind: "outline",
          depth: Math.min(q0.depth, q1.depth, q2.depth, q3.depth) - 1.3,
          pts: [q0, q1, q2, q3],
          color: pid === selected ? "#141D18" : "#2447d6",
        });
      }
    }

    if (paintTool && paintTool !== "inspect") {
      for (const pTopo of model.parcels) {
        if (!eligible(paintTool, pTopo.use)) continue;
        const y = pTopo.meanElevM + 0.36;
        const points = [
          project(pTopo.centerX - 9.6, y, pTopo.centerZ - 9.6, w, h),
          project(pTopo.centerX + 9.6, y, pTopo.centerZ - 9.6, w, h),
          project(pTopo.centerX + 9.6, y, pTopo.centerZ + 9.6, w, h),
          project(pTopo.centerX - 9.6, y, pTopo.centerZ + 9.6, w, h),
        ];
        if (points.every(Boolean)) {
          drawList.push({
            kind: "eligible-outline",
            depth: Math.min(...points.map((point) => point.depth)) - 1.4,
            pts: points,
          });
        }
      }
    }

    // 3D Buildings
    for (const b of model.buildings) {
      const y0 = b.baseY;
      const y1 = b.baseY + b.height;
      const p0 = project(b.min.x, y0, b.min.z, w, h);
      const p1 = project(b.max.x, y0, b.min.z, w, h);
      const p2 = project(b.max.x, y0, b.max.z, w, h);
      const p3 = project(b.min.x, y0, b.max.z, w, h);
      const t0 = project(b.min.x, y1, b.min.z, w, h);
      const t1 = project(b.max.x, y1, b.min.z, w, h);
      const t2 = project(b.max.x, y1, b.max.z, w, h);
      const t3 = project(b.min.x, y1, b.max.z, w, h);
      if (!p0 || !p1 || !p2 || !p3 || !t0 || !t1 || !t2 || !t3) continue;
      const roofCol = b.tool === "cool_roof"
        ? "#FFFFFF"
        : season === "winter"
          ? "#E4ECF2"
          : b.use === "dark_roof"
            ? "#3F4743"
            : "#858E88";
      const wallCol = b.use === "school" ? "#D97706" : b.use === "transit_hub" ? "#0284C7" : "#C2BEB6";
      for (const s of [[p0, p1, t1, t0], [p1, p2, t2, t1], [p2, p3, t3, t2], [p3, p0, t0, t3]]) {
        drawList.push({ kind: "poly", depth: (s[0].depth + s[1].depth + s[2].depth + s[3].depth) * 0.25, pts: s, fill: wallCol, stroke: "rgba(20,29,24,0.22)" });
      }
      drawList.push({ kind: "poly", depth: (t0.depth + t1.depth + t2.depth + t3.depth) * 0.25 - 0.12, pts: [t0, t1, t2, t3], fill: roofCol, stroke: "rgba(20,29,24,0.3)" });
    }

    // 3D LID Interventions & Dual-Coded Labels (Civic Anchors + Numeric / HIGH SALT markers)
    for (const pTopo of model.parcels) {
      const rObj = rowMap.get(pTopo.parcelId);
      const displayedMetrics = rObj?.[mapMode];
      if (pTopo.tool === "solar_carport") {
        const y0 = pTopo.meanElevM + 3.4;
        const y1 = pTopo.meanElevM + 4.9;
        const c0 = project(pTopo.centerX - 7.5, y0, pTopo.centerZ - 6, w, h);
        const c1 = project(pTopo.centerX + 7.5, y0, pTopo.centerZ - 6, w, h);
        const c2 = project(pTopo.centerX + 7.5, y1, pTopo.centerZ + 6, w, h);
        const c3 = project(pTopo.centerX - 7.5, y1, pTopo.centerZ + 6, w, h);
        if (c0 && c1 && c2 && c3) {
          drawList.push({ kind: "poly", depth: (c0.depth + c1.depth + c2.depth + c3.depth) * 0.25 - 0.4, pts: [c0, c1, c2, c3], fill: "#1E3A5F", stroke: "#93C5FD" });
        }
      } else if (pTopo.tool === "bioswale") {
        const pt = project(pTopo.centerX, pTopo.meanElevM - 0.15, pTopo.centerZ, w, h);
        if (pt) drawList.push({ kind: "bioswale", depth: pt.depth - 0.35, pt });
      } else if (pTopo.tool === "permeable_interlock") {
        const pt = project(pTopo.centerX, pTopo.meanElevM + 0.18, pTopo.centerZ, w, h);
        if (pt) drawList.push({ kind: "interlock", depth: pt.depth - 0.35, pt });
      } else if (pTopo.tool === "transit_shelter") {
        const pt = project(pTopo.centerX + 4, pTopo.meanElevM + 3.6, pTopo.centerZ + 4, w, h);
        if (pt) drawList.push({ kind: "shelter", depth: pt.depth - 0.45, pt });
      } else if (pTopo.tool === "smart_salting") {
        const pt = project(pTopo.centerX, pTopo.meanElevM + 0.25, pTopo.centerZ, w, h);
        if (pt) drawList.push({ kind: "salting", depth: pt.depth - 0.38, pt });
      }

      // Dual-coded markers for civic anchors & high-stress hotspots / selected parcel
      const isAnchor = pTopo.use === "school" || pTopo.use === "transit_hub";
      const isHighSalt = season === "winter" && displayedMetrics && displayedMetrics.eventChlorideMgL !== null && displayedMetrics.eventChlorideMgL >= 120;
      const isFocus = pTopo.parcelId === selected || pTopo.parcelId === hoverParcelId;
      if (rObj && (isAnchor || isFocus || (isHighSalt && pTopo.col % 3 === 0 && pTopo.row % 2 === 0))) {
        const topY = pTopo.meanElevM + (pTopo.use === "school" ? 13 : pTopo.use === "transit_hub" ? 9 : 3.2);
        const lblPt = project(pTopo.centerX, topY, pTopo.centerZ, w, h);
        if (lblPt) {
          const text = isFocus && layer === "difference"
            ? interventionDeltaLabel(rObj, season)
            : isFocus
              ? (season === "summer"
              ? `${number.format(displayedMetrics.surfaceC)}°C`
              : `${integer.format(displayedMetrics.chlorideKgSeason)}kg${isHighSalt ? " ABOVE GUIDELINE" : ""}`)
            : pTopo.use === "school"
              ? "S"
              : pTopo.use === "transit_hub"
                ? "T"
                : "HIGH SALT";
          drawList.push({ kind: "tag", depth: lblPt.depth - 1.6, pt: lblPt, text, alert: isHighSalt });
        }
      }
    }

    // 3D Native Ontario Trees (Summer leaf-on vs Winter dormant + 25% evergreen windbreak)
    for (const tr of model.trees) {
      const pt = project(tr.x, tr.y + tr.centerHeight * 0.68, tr.z, w, h);
      if (!pt) continue;
      drawList.push({ kind: "tree", depth: pt.depth - 0.55, pt, tr });
    }

    drawList.sort((a, b) => b.depth - a.depth);
    pickTriangles = nextPick;

    for (const d of drawList) {
      if (d.kind === "poly") {
        ctx.beginPath();
        ctx.moveTo(d.pts[0].sx, d.pts[0].sy);
        for (let i = 1; i < d.pts.length; i++) ctx.lineTo(d.pts[i].sx, d.pts[i].sy);
        ctx.closePath();
        ctx.fillStyle = d.fill;
        ctx.fill();
        ctx.strokeStyle = d.stroke;
        ctx.lineWidth = 0.65;
        ctx.stroke();
      } else if (d.kind === "road") {
        ctx.beginPath();
        ctx.moveTo(d.pa.sx, d.pa.sy);
        ctx.lineTo(d.pb.sx, d.pb.sy);
        ctx.strokeStyle = "rgba(82, 96, 88, 0.45)";
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else if (d.kind === "water") {
        ctx.beginPath();
        ctx.moveTo(d.pts[0].sx, d.pts[0].sy);
        for (let i = 1; i < d.pts.length; i++) ctx.lineTo(d.pts[i].sx, d.pts[i].sy);
        ctx.closePath();
        ctx.fillStyle = season === "winter" ? "rgba(148, 191, 214, 0.72)" : "rgba(2, 132, 199, 0.48)";
        ctx.fill();
      } else if (d.kind === "line") {
        ctx.beginPath();
        ctx.moveTo(d.pa.sx, d.pa.sy);
        ctx.lineTo(d.pb.sx, d.pb.sy);
        ctx.strokeStyle = d.major ? "rgba(20,29,24,0.48)" : "rgba(20,29,24,0.18)";
        ctx.lineWidth = d.major ? 1.15 : 0.6;
        ctx.stroke();
      } else if (d.kind === "outline") {
        ctx.beginPath();
        ctx.moveTo(d.pts[0].sx, d.pts[0].sy);
        for (let i = 1; i < d.pts.length; i++) ctx.lineTo(d.pts[i].sx, d.pts[i].sy);
        ctx.closePath();
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else if (d.kind === "eligible-outline") {
        ctx.beginPath();
        ctx.moveTo(d.pts[0].sx, d.pts[0].sy);
        for (let i = 1; i < d.pts.length; i++) {
          ctx.lineTo(d.pts[i].sx, d.pts[i].sy);
        }
        ctx.closePath();
        ctx.save();
        ctx.setLineDash([6, 3]);
        ctx.strokeStyle = "rgba(13, 80, 59, .95)";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = "#FFE066";
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      } else if (d.kind === "bioswale") {
        const r = Math.max(5, d.pt.scale * 4.0);
        ctx.beginPath();
        ctx.ellipse(d.pt.sx, d.pt.sy, r, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#0D7A5F";
        ctx.fill();
        ctx.strokeStyle = "#94BFBE";
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else if (d.kind === "interlock") {
        const s = Math.max(4, d.pt.scale * 3.4);
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 1.1;
        ctx.strokeRect(d.pt.sx - s, d.pt.sy - s * 0.55, s * 2, s * 1.1);
      } else if (d.kind === "shelter") {
        const s = Math.max(4, d.pt.scale * 2.1);
        ctx.fillStyle = "#0284C7";
        ctx.fillRect(d.pt.sx - s, d.pt.sy - s * 0.5, s * 2, s);
      } else if (d.kind === "salting") {
        const s = Math.max(4, d.pt.scale * 3.0);
        ctx.strokeStyle = "#E0F2FE";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(d.pt.sx - s, d.pt.sy);
        ctx.lineTo(d.pt.sx + s, d.pt.sy);
        ctx.stroke();
        ctx.fillStyle = "#0284C7";
        ctx.beginPath();
        ctx.arc(d.pt.sx, d.pt.sy, Math.max(2.5, s * 0.28), 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === "tree") {
        const r = Math.max(3.2, d.pt.scale * d.tr.radius * (season === "winter" ? 0.45 : 0.78));
        ctx.beginPath();
        ctx.arc(d.pt.sx, d.pt.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = season === "winter"
          ? (d.tr.kind === "proposed" ? "#5C7D6B" : "#708578")
          : (d.tr.kind === "proposed" ? "#0D7A5F" : "#3A885C");
        ctx.fill();
        ctx.strokeStyle = "rgba(20,29,24,0.32)";
        ctx.lineWidth = 0.7;
        ctx.stroke();
      } else if (d.kind === "tag") {
        ctx.font = "600 10.5px 'IBM Plex Mono', monospace";
        const pad = 4;
        const tw = ctx.measureText(d.text).width;
        ctx.fillStyle = d.alert ? "rgba(109,40,217,0.9)" : "rgba(20,29,24,0.82)";
        ctx.fillRect(d.pt.sx - tw * 0.5 - pad, d.pt.sy - 9, tw + pad * 2, 16);
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(d.text, d.pt.sx, d.pt.sy - 1);
      }
    }
    updateReadout(hoverParcelId, currentResult);
  }

  function pickParcelAt(mx, my) {
    let best = null;
    for (let i = 0; i < pickTriangles.length; i++) {
      const { pa, pb, pc, depth, parcelId } = pickTriangles[i];
      const denom = (pb.sy - pc.sy) * (pa.sx - pc.sx) + (pc.sx - pb.sx) * (pa.sy - pc.sy);
      if (Math.abs(denom) < 1e-4) continue;
      const u = ((pb.sy - pc.sy) * (mx - pc.sx) + (pc.sx - pb.sx) * (my - pc.sy)) / denom;
      const v = ((pc.sy - pa.sy) * (mx - pc.sx) + (pa.sx - pc.sx) * (my - pc.sy)) / denom;
      const w = 1 - u - v;
      if (u >= 0 && v >= 0 && w >= 0 && (!best || depth < best.depth)) {
        best = { depth, parcelId };
      }
    }
    return best ? best.parcelId : null;
  }

  canvas.addEventListener("pointerdown", (e) => {
    lastX = downX = e.clientX;
    lastY = downY = e.clientY;
    paintedThisStroke.clear();
    const shouldPaint = paintTool && paintTool !== "inspect" && e.button === 0 && !e.shiftKey;
    pointerMode = shouldPaint ? "paint" : "orbit";
    canvas.setPointerCapture(e.pointerId);

    if (pointerMode === "paint") {
      const rect = canvas.getBoundingClientRect();
      const pid = pickParcelAt(e.clientX - rect.left, e.clientY - rect.top);
      if (pid) {
        selected = pid;
        paintedThisStroke.add(pid);
        applyParcel(pid, paintTool);
      }
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (pointerMode === "orbit") {
      camera.yaw += (e.clientX - lastX) * 0.008;
      camera.pitch = Math.max(0.18, Math.min(1.48, camera.pitch + (e.clientY - lastY) * 0.007));
      lastX = e.clientX;
      lastY = e.clientY;
      draw(lastResult);
      return;
    }

    const pid = pickParcelAt(mx, my);
    if (pointerMode === "paint" && pid && !paintedThisStroke.has(pid)) {
      selected = pid;
      paintedThisStroke.add(pid);
      applyParcel(pid, paintTool);
      return;
    }

    if (pid !== hoverParcelId) {
      hoverParcelId = pid;
      draw(lastResult);
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!pointerMode) return;
    const wasOrbit = pointerMode === "orbit";
    pointerMode = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
    if (wasOrbit && Math.hypot(e.clientX - downX, e.clientY - downY) < 5) {
      const rect = canvas.getBoundingClientRect();
      const pid = pickParcelAt(e.clientX - rect.left, e.clientY - rect.top);
      if (pid) {
        selected = pid;
        refreshPlannerLive();
      }
    }
  });

  canvas.addEventListener("pointercancel", () => {
    pointerMode = null;
    paintedThisStroke.clear();
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    camera.zoom = Math.max(0.58, Math.min(2.2, camera.zoom * (e.deltaY < 0 ? 1.08 : 0.92)));
    draw(lastResult);
  }, { passive: false });

  // Keyboard arrow navigation across the 96 topographic parcels
  canvas.addEventListener("keydown", (e) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const curIdx = selected ? Number(selected.slice(1)) : 0;
      const r = Math.floor(curIdx / 12);
      const c = curIdx % 12;
      let nr = r, nc = c;
      if (e.key === "ArrowLeft") nc = Math.max(0, c - 1);
      if (e.key === "ArrowRight") nc = Math.min(11, c + 1);
      if (e.key === "ArrowUp") nr = Math.max(0, r - 1);
      if (e.key === "ArrowDown") nr = Math.min(7, r + 1);
      selected = "p" + (nr * 12 + nc);
      hoverParcelId = selected;
      refreshPlannerLive();
    } else if ((e.key === "Enter" || e.key === " ") && selected && paintTool && paintTool !== "inspect") {
      e.preventDefault();
      applyParcel(selected, paintTool);
    }
  });

  const observer = new ResizeObserver(() => {
    if (document.body.contains(canvas)) draw(lastResult);
    else {
      observer.disconnect();
      if (stageResizeObserver === observer) stageResizeObserver = null;
    }
  });
  stageResizeObserver = observer;
  observer.observe(wrap);
  return { wrap, draw };
}

export function renderPlanner(main) {
  clearStageObserver();
  plannerMount = main;
  const result = simulate(plan);
  const meta = DISTRICT_TOPO_META[plan.district];
  const districtParcels = parcels(plan.district);

  const heading = el("section", "", "page-heading");
  const headingCopy = el("div", "", "page-heading-copy");
  headingCopy.append(
    el("p", "Scenario design", "eyebrow"),
    el("h1", "District scenario planner"),
    el("p", "Select a parcel to inspect its baseline or choose a tool to apply an intervention."),
    el("p", "Illustrative planning scenario only—not a parcel survey, forecast, engineering design, or official municipal estimate.", "plan-guide"),
  );
  const headingContext = el("div", "", "heading-context");
  headingContext.append(el("span", meta.municipality), el("strong", "· 96 parcels · 4 seasons"));
  heading.append(headingCopy, headingContext);

  const kpis = el("div", "", "kpi-strip");
  for (let i = 0; i < 5; i++) {
    const card = el("article", "", "kpi");
    card.append(el("small"), el("strong"), el("span"));
    kpis.append(card);
  }
  updateKpis(kpis, result);

  const statusBanner = el("div", "", "status-banner");
  statusBanner.setAttribute("role", "status");
  statusBanner.append(el("span"));
  if (paintTool && paintTool !== "inspect") {
    statusBanner.append(button("Done painting", () => {
      paintTool = null;
      notice = "Exited paint mode.";
      noticeKind = "";
      renderPlanner(main);
    }));
  }
  updateStatusBanner(statusBanner);

  const workspace = el("div", "", "workspace");
  const stagePanel = el("section", "", "panel stage-panel");

  // Top stage controls: District selector, Season toggle, Map Layer switch
  const stageControls = el("div", "", "stage-controls");
  const leftCtrl = el("div", "", "control-cluster");
  leftCtrl.append(
    menu(
      "Corridor",
      Object.entries(districts).map(([id, d]) => [id, `${d.name} (${DISTRICT_TOPO_META[id].municipality})`]),
      plan.district,
      (district) => {
        plan = newPlan(district);
        mapMode = "proposal";
        savedId = null;
        name = "";
        selected = null;
        previous = [];
        cachedTopoKey = "";
        shadeCache.clear();
        notice = `Loaded ${districts[district].name} (${DISTRICT_TOPO_META[district].watersheds.join(" / ")}).`;
        noticeKind = "ok";
        renderPlanner(main);
      }
    ),
    menu(
      "Layer",
      [["stress","Primary Stress"],["plan","Urban Plan"],["water","Watershed Runoff"],["difference","Intervention Difference"]],
      layer,
      (value) => { layer = value; renderPlanner(main); }
    )
  );

  const seasonSeg = el("div", "", "segmented");
  seasonSeg.id = "tour-season";
  seasonSeg.setAttribute("role", "group");
  seasonSeg.setAttribute("aria-label", "Active season");
  seasonSeg.append(
    button("Summer Heatwave", () => { season = "summer"; renderPlanner(main); }, season === "summer" ? "active" : ""),
    button("Winter Snowmelt", () => { season = "winter"; renderPlanner(main); }, season === "winter" ? "active" : "")
  );

  stageControls.append(leftCtrl, seasonSeg);
  leftCtrl.firstElementChild.id = "tour-corridor";
  const mapCompare = button(
    layer === "difference"
      ? "Show Proposal Map"
      : mapMode === "proposal" ? "Map: Proposal" : "Map: Baseline",
    () => {
      if (layer === "difference") {
        layer = "stress";
        mapMode = "proposal";
      } else {
        mapMode = mapMode === "proposal" ? "baseline" : "proposal";
      }
      renderPlanner(main);
    },
  );
  mapCompare.setAttribute("aria-pressed", String(layer === "difference" || mapMode === "baseline"));
  leftCtrl.append(mapCompare);
  stagePanel.append(stageControls);

  // Subbar for 3D camera & topographic controls
  const subbar = el("div", "", "topo-subbar");
  const camCtrl = el("div", "", "control-cluster");
  const reliefLbl = el("label", "Relief ");
  const reliefInput = document.createElement("input");
  reliefInput.type = "range";
  reliefInput.min = "0.5";
  reliefInput.max = "2.2";
  reliefInput.step = "0.1";
  reliefInput.value = String(reliefScale);
  reliefInput.oninput = () => {
    reliefScale = Number(reliefInput.value);
    cachedTopoKey = "";
    stage3d.draw(simulate(plan));
  };
  reliefLbl.append(reliefInput);

  camCtrl.append(
    button("3D Orbit", () => { camera = { yaw: 0.62, pitch: 0.56, zoom: 1.0 }; stage3d.draw(simulate(plan)); }),
    button("Top Contours", () => { camera = { yaw: 0.0, pitch: 1.46, zoom: 1.06 }; stage3d.draw(simulate(plan)); }),
    button(showContours ? "Contours: On" : "Contours: Off", () => { showContours = !showContours; renderPlanner(main); }),
    reliefLbl
  );
  subbar.append(
    el("span", `${meta.watersheds.join(" / ")} · ${meta.topographicNote}`),
    camCtrl
  );
  stagePanel.append(subbar);

  const readout = el("div", "", "topo-readout");
  const stage3d = build3DStage(result, readout);
  stagePanel.append(stage3d.wrap, readout);
  stage3d.draw(result);

  // Dual-coded legend
  const legend = el("div", "", "map-legend");
  const legendItems = layer === "difference"
    ? season === "summer"
      ? [["#C23B2B","Warmer"],["#D8DDD9","No temperature change"],["#B5D8C0","0.05–0.5°C cooler"],["#5AA978","0.5–2°C cooler"],["#12654A",">2°C cooler"]]
      : [["#C23B2B","Higher concentration"],["#D8DDD9","No change"],["#7BB8CF","<10 mg/L lower"],["#12654A","≥10 mg/L lower"]]
    : layer === "water"
    ? [["#0D7A5F","Permeable Absorption"],["#7BB8CF","Moderate Runoff"],["#0284C7","Impervious Surge"]]
    : layer === "plan"
      ? Object.values(uses).map(([, symbol, color]) => [color, symbol])
      : season === "summer"
        ? [["#0D7A5F","Canopy Cool (<30°C)"],["#D97706","Moderate (30–34°C)"],["#C23B2B","Extreme Heat (≥34.5°C)"]]
        : [["#0D7A5F","Protected"],["#0284C7","Moderate Salt Load"],["#6D28D9","Chloride above 120 mg/L guideline"]];
  if (paintTool && paintTool !== "inspect") {
    const count = districtParcels.filter((parcel) =>
      eligible(paintTool, parcel.use),
    ).length;
    legendItems.push([
      "#FFE066",
      `Eligible for ${labels[paintTool]} · ${count} sites (outlined)`,
    ]);
  }
  const lGroup = el("div", "", "legend-group");
  lGroup.append(...legendItems.map(([color, text]) => {
    const item = el("span", "", "legend-item");
    const swatch = el("i");
    swatch.style.background = color;
    item.append(swatch, document.createTextNode(text));
    return item;
  }));
  legend.append(
    lGroup,
    el(
      "span",
      `${layer === "difference" ? "Difference from baseline · cooler/lower is better" : mapMode === "baseline" ? "Baseline metrics shown" : "Proposal metrics shown"} · Shift+drag to orbit while painting · Arrow keys step parcels`,
    ),
  );
  stagePanel.append(legend);

  // Save Bar under stage
  const saveBar = el("div", "", "save-bar");
  const field = el("input");
  field.value = name;
  field.placeholder = "Scenario name (e.g., Speers 4-Season Plan)";
  field.setAttribute("aria-label", "Scenario name");
  field.oninput = () => { name = field.value; };
  const updateBtn = button("Update Saved", () => savePlan(false));
  updateBtn.disabled = !savedId;
  saveBar.append(field, button("Save Plan", () => savePlan(true), "primary"), updateBtn);
  stagePanel.append(saveBar);

  // 35% Sidebar: Intervention Deck + Contextual Climate Sliders + Parcel Inspector
  const sidebar = el("aside", "", "sidebar-stack");

  const deckPanel = el("section", "", "panel");
  deckPanel.id = "tour-tools";
  deckPanel.append(el("h2", "Intervention Deck"));
  const toolGrid = el("div", "", "tool-grid");
  for (const [id, tool] of Object.entries(tools)) {
    const active = paintTool === id;
    const eligibleCount = districtParcels.filter((p) => eligible(id, p.use)).length;
    const t = button("", () => {
      paintTool = active ? null : id;
      notice = paintTool
        ? `Painting ${labels[id]} (${toolHints[id]}) — click or drag across ${eligibleCount} eligible 3D parcels.`
        : "Exited paint mode.";
      noticeKind = "";
      renderPlanner(main);
    }, active ? "tool-button active" : "tool-button");
    t.setAttribute("aria-pressed", String(active));
    t.title = toolHints[id];
    t.append(el("strong", labels[id]), el("span", `${money(tool.cost)} · ${eligibleCount} sites`));
    toolGrid.append(t);
  }
  const inspectBtn = button("Inspect / Revert Tool", () => {
    paintTool = paintTool === "inspect" ? null : "inspect";
    notice = paintTool === "inspect" ? "Inspect mode: click any 3D parcel to inspect or revert." : "Ready.";
    noticeKind = "";
    renderPlanner(main);
  }, paintTool === "inspect" ? "active" : "");
  inspectBtn.style.marginTop = "8px";
  inspectBtn.style.width = "100%";
  deckPanel.append(toolGrid, inspectBtn);

  // Contextual Seasonal Climate Stress & Optimizer Panel
  const climatePanel = el("section", "", "panel");
  climatePanel.id = "tour-stress";
  climatePanel.append(el("h2", season === "summer" ? "Summer Climate Stress" : "Winter Snow & Salt Stress"));
  const sliderStack = el("div", "", "climate-sliders");
  const sliderRefs = [];

  function makeLiveSlider(labelText, key, min, max, step, format, isBudget = false) {
    const wrap = el("label", "", "climate-slider");
    const top = el("div", "", "slider-label");
    const val = isBudget ? plan.budgetCAD : plan.climate[key];
    const out = el("strong", format(val));
    top.append(el("span", labelText), out);
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(val);
    input.oninput = () => {
      const nextVal = Number(input.value);
      out.textContent = format(nextVal);
      changeClimateOrBudget(isBudget ? "budget" : key, nextVal);
    };
    sliderRefs.push({ input, output: out, key, isBudget, format });
    wrap.append(top, input);
    return wrap;
  }

  if (season === "summer") {
    sliderStack.append(
      makeLiveSlider("Peak Heatwave Temp", "heatC", 28, 42, 1, (v) => number.format(v) + " °C"),
      makeLiveSlider("Summer Storm Intensity", "stormMmHr", 0, 75, 1, (v) => number.format(v) + " mm/hr")
    );
  } else {
    sliderStack.append(
      makeLiveSlider("Winter Snowpack Depth", "snowCm", 10, 65, 1, (v) => number.format(v) + " cm"),
      makeLiveSlider("Thaw / Rain-on-Snow", "thawMmDay", 0, 50, 1, (v) => number.format(v) + " mm/day")
    );
  }
  sliderStack.append(
    makeLiveSlider("Municipal Budget Cap", "budget", 300000, 2500000, 50000, (v) => money(v), true)
  );
  climatePanel.append(sliderStack);

  const optActions = el("div", "", "sidebar-actions");
  const undoBtn = button("Undo", () => {
    if (!previous.length) return;
    plan = previous.pop();
    mapMode = "proposal";
    cachedTopoKey = "";
    shadeCache.clear();
    notice = "Undid last edit.";
    noticeKind = "";
    renderPlanner(main);
  });
  undoBtn.disabled = !previous.length;

  const optimizeButton = button("Optimize Plan", () => {
      const optimized = optimize(plan);
      previous.push(plan);
      plan = optimized.plan;
    mapMode = "proposal";
      cachedTopoKey = "";
      shadeCache.clear();
      notice = `Four-season optimizer placed ${optimized.steps.length} interventions within budget.`;
      noticeKind = "ok";
      renderPlanner(main);
    }, "primary");
  optimizeButton.id = "tour-optimize";
  optActions.append(
    optimizeButton,
    undoBtn,
    button("Reset", () => {
      plan = newPlan(plan.district);
      mapMode = "proposal";
      savedId = null;
      name = "";
      previous = [];
      selected = null;
      paintTool = null;
      cachedTopoKey = "";
      shadeCache.clear();
      notice = "Reset district to baseline.";
      noticeKind = "";
      renderPlanner(main);
    })
  );
  climatePanel.append(optActions);

  const inspectorPanel = el("section", "", "panel");
  updateInspector(inspectorPanel, result);

  const targetStatus = el("section", "", "panel target-status");
  updateTargetStatus(targetStatus);

  sidebar.append(deckPanel, climatePanel, inspectorPanel);
  workspace.append(stagePanel, sidebar);
  main.replaceChildren(heading, kpis, targetStatus, statusBanner, workspace);

  liveRefs = {
    root: main,
    kpis,
    targets: targetStatus,
    statusBanner,
    inspector: inspectorPanel,
    draw3d: stage3d.draw,
    undo: undoBtn,
    sliders: sliderRefs,
  };
  renderDemoTour();
}

/* ---------- District Impact View (Custom SVG 12-Month Heat + Chloride + Sortable ROI) ---------- */
export function renderImpact(main) {
  clearStageObserver();
  const r = impact(plan);
  const head = el("div", "", "impact-header");
  head.append(
    el("h1", `District Impact · ${districts[plan.district].name}`),
    el("span", `${DISTRICT_TOPO_META[plan.district].municipality} · ${DISTRICT_TOPO_META[plan.district].watersheds.join(" / ")}`, "plan-guide")
  );

  const strip = el("div", "", "kpi-strip");
  [
    ["Summer Peak Cooling", number.format(r.targets.peakCoolingC) + " °C", r.targets.peakTargetMet ? `Target ≥ ${targets.peakCoolingC} °C met` : `Below ${targets.peakCoolingC} °C target`, r.targets.peakTargetMet],
    ["Winter Chloride Cut", number.format(r.targets.chlorideReductionPercent) + " %", r.targets.chlorideTargetMet ? `Target ≥ ${targets.chlorideReductionPercent}% met` : `Below ${targets.chlorideReductionPercent}% target`, r.targets.chlorideTargetMet],
    ["Summer Runoff Cut", number.format(r.summerRunoffReductionPercent ?? 0) + " %", "1-hr storm retention", (r.summerRunoffReductionPercent ?? 0) > 0],
    ["Winter Runoff Cut", number.format(r.winterRunoffReductionPercent ?? 0) + " %", "Thaw event retention", (r.winterRunoffReductionPercent ?? 0) > 0],
    ["Net Annual Carbon", number.format(r.proposal.avoidedCO2eKgYear / 1000) + " t", "Modeled net CO₂e avoided / year", r.proposal.avoidedCO2eKgYear > 0],
  ].forEach(([title, value, detail, met]) => {
    const card = el("article", "", "kpi" + (met ? " met" : ""));
    card.append(el("small", title), el("strong", value), el("span", detail));
    strip.append(card);
  });

  // Custom SVG 12-Month Seasonal Thermal & Chloride Profile
  const profile = el("section", "", "panel impact-panel");
  profile.append(
    el("h2", "12-Month Climate Profile (Summer Heat Stress & Winter Chloride Runoff)"),
    el("p", "Bars compare Baseline (gray) vs. Current Plan (emerald) for monthly heat stress (>26°C); line overlays show Baseline (dashed) vs. Plan (blue) monthly chloride load (kg).", "plan-guide")
  );

  const W = 900, H = 250, padL = 44, padR = 46, padT = 18, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const maxHeat = Math.max(1, ...r.monthly.map((m) => Math.max(m.baselineHeatStressC, m.proposalHeatStressC)));
  const maxSalt = Math.max(1, ...r.monthly.map((m) => Math.max(m.baselineChlorideKg, m.proposalChlorideKg)));

  const svgNs = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "svg-chart");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "12-month heat stress and winter chloride profile chart");

  const mk = (tag, attrs) => {
    const n = document.createElementNS(svgNs, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  };

  svg.append(mk("line", { x1: padL, y1: padT + plotH, x2: W - padR, y2: padT + plotH, stroke: "#DDE2DD" }));
  const baseLinePts = [];
  const propLinePts = [];

  r.monthly.forEach((m, i) => {
    const slotW = plotW / 12;
    const cx = padL + slotW * (i + 0.5);
    const bH = (m.baselineHeatStressC / maxHeat) * plotH;
    const pH = (m.proposalHeatStressC / maxHeat) * plotH;

    svg.append(mk("rect", { x: cx - 12, y: padT + plotH - bH, width: 11, height: Math.max(1, bH), fill: "#C8CECA", rx: 2 }));
    svg.append(mk("rect", { x: cx + 1, y: padT + plotH - pH, width: 11, height: Math.max(1, pH), fill: "#2447d6", rx: 2 }));

    const syB = padT + plotH - (m.baselineChlorideKg / maxSalt) * plotH;
    const syP = padT + plotH - (m.proposalChlorideKg / maxSalt) * plotH;
    baseLinePts.push(`${cx.toFixed(1)},${syB.toFixed(1)}`);
    propLinePts.push(`${cx.toFixed(1)},${syP.toFixed(1)}`);

    const lbl = mk("text", { x: cx, y: H - 10, "text-anchor": "middle", fill: "#526058", "font-size": 11 });
    lbl.textContent = monthNames[m.month - 1];
    svg.append(lbl);
  });

  svg.append(
    mk("polyline", { fill: "none", stroke: "#6D28D9", "stroke-width": 2, "stroke-dasharray": "4 3", points: baseLinePts.join(" ") }),
    mk("polyline", { fill: "none", stroke: "#0284C7", "stroke-width": 2.4, points: propLinePts.join(" ") })
  );
  profile.append(svg);

  const stress = stressGrid(plan);
  const stressPanel = el("section", "", "panel impact-panel stress-panel");
  stressPanel.append(
    el("h2", "Storm & Thaw Stress Test"),
    el(
      "p",
      `The grid varies heatwave temperature across columns and thaw across rows. The selected storm setting (${number.format(plan.climate.stormMmHr)} mm/hr) changes summer runoff in each scenario. Heat affects temperature; chloride concentration follows modeled salt mobilization and thaw runoff. The 120 mg/L chronic chloride guideline is shown for context.`,
      "plan-guide",
    ),
  );
  const stressWrap = el("div", "", "table-wrap");
  const stressTable = el("table", "", "stress-table");
  const stressHead = document.createElement("thead");
  const stressHeader = document.createElement("tr");
  stressHeader.append(el("th", "Thaw ↓ / Heat →"));
  stress.heats.forEach((heat) => stressHeader.append(el("th", `${heat} °C`)));
  stressHead.append(stressHeader);
  const stressBody = document.createElement("tbody");
  stress.thaws.forEach((thaw) => {
    const row = document.createElement("tr");
    row.append(el("th", `${thaw} mm/day`));
    stress.heats.forEach((heat) => {
      const cell = stress.cells.find(
        (scenario) => scenario.heatC === heat && scenario.thawMmDay === thaw,
      );
      const td = document.createElement("td");
      if (!cell) {
        td.textContent = "Scenario unavailable";
      } else {
        const aboveGuideline =
          cell.eventChlorideMgL !== null && cell.eventChlorideMgL > 120;
        td.className = aboveGuideline ? "stress-high" : "stress-within";
        td.setAttribute(
          "aria-label",
          `Thaw ${thaw} mm per day, heatwave ${heat} degrees Celsius. ${
            cell.eventChlorideMgL === null
              ? "No flow; concentration undefined."
              : `${number.format(cell.eventChlorideMgL)} milligrams per litre chloride, ${
                  aboveGuideline ? "above" : "at or below"
                } the 120 milligram per litre guideline.`
          } Summer runoff ${integer.format(cell.summerRunoffL)} litres; winter runoff ${integer.format(cell.winterRunoffL)} litres.`,
        );
        td.append(
          el(
            "strong",
            cell.eventChlorideMgL === null
              ? "No flow · no concentration"
              : `${integer.format(cell.eventChlorideMgL)} mg/L Cl⁻`,
          ),
          el(
            "span",
            cell.eventChlorideMgL === null
              ? "120 mg/L guideline · not applicable"
              : aboveGuideline
                ? "Above 120 mg/L guideline"
                : "At/below 120 mg/L guideline",
          ),
          el(
            "small",
            `Mean ${number.format(cell.meanSurfaceC)} °C · Storm ${integer.format(cell.summerRunoffL)} L · Thaw ${integer.format(cell.winterRunoffL)} L`,
          ),
        );
      }
      row.append(td);
    });
    stressBody.append(row);
  });
  stressTable.append(stressHead, stressBody);
  stressWrap.append(stressTable);
  stressPanel.append(stressWrap);

  // Watershed Load Breakdown Bar Chart
  const watershed = el("section", "", "panel impact-panel");
  watershed.append(
    el("h2", "Receiving Watershed Runoff & Chloride"),
    el("p", "Bars show the plan’s remaining load relative to baseline; values list baseline → proposal.", "plan-guide")
  );
  const barsWrap = el("div", "", "watershed-bars");
  r.watersheds.forEach((w) => {
    const group = el("section", "", "watershed-group");
    group.append(el("h3", w.name));
    const metrics = [
      ["Seasonal chloride", "chlorideKgSeason", "kg Cl/season"],
      ["Summer storm runoff", "summerRunoffL", "L"],
      ["Winter thaw runoff", "winterRunoffL", "L"],
    ];
    metrics.forEach(([label, key, unit]) => {
      const baseline = w.baseline[key];
      const proposal = w.proposal[key];
      const ratio = baseline > 0 ? proposal / baseline : 0;
      const row = el("div", "", "watershed-row");
      const track = el("div", "", "bar-track");
      const fill = el("div", "", "bar-fill");
      fill.style.width = `${Math.max(proposal > 0 ? 2 : 0, Math.min(100, ratio * 100))}%`;
      track.setAttribute("role", "img");
      track.setAttribute("aria-label", `${label}: ${number.format(baseline)} baseline, ${number.format(proposal)} proposal`);
      track.append(fill);
      row.append(
        el("span", label),
        track,
        el("span", `${number.format(baseline)} → ${number.format(proposal)} ${unit}`, "mono")
      );
      group.append(row);
    });
    barsWrap.append(group);
  });
  watershed.append(barsWrap);

  // Sortable & Filterable Intervention ROI Table
  const roi = el("section", "", "panel");
  const tHead = el("div", "", "table-controls");
  tHead.append(el("h2", "Intervention ROI Table"));
  const filterInput = document.createElement("input");
  filterInput.type = "search";
  filterInput.placeholder = "Filter interventions…";
  filterInput.value = impactFilter;
  filterInput.oninput = () => { impactFilter = filterInput.value; renderTableBody(); };
  tHead.append(filterInput);

  const table = el("table", "", "impact-table");
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  [
    ["tool", "Intervention"],
    ["count", "Units"],
    ["spentCAD", "CAD Spend"],
    ["treatedParcelMeanCoolingC", "Mean °C Drop"],
    ["chlorideAvoidedKg", "Salt Avoided (kg Cl⁻/season)"],
    ["summerRunoffAvoidedL", "Summer Runoff Avoided"],
    ["winterRunoffAvoidedL", "Winter Runoff Avoided"],
    ["annualAvoidedCO2eKg", "Net CO₂e/yr"],
  ].forEach(([key, label]) => {
    const th = document.createElement("th");
    const sortBtn = button(label + (impactSort.key === key ? (impactSort.dir > 0 ? " ↑" : " ↓") : ""), () => {
      if (impactSort.key === key) impactSort.dir *= -1;
      else impactSort = { key, dir: -1 };
      renderImpact(main);
    });
    th.append(sortBtn);
    headerRow.append(th);
  });
  thead.append(headerRow);
  const tbody = document.createElement("tbody");
  table.append(thead, tbody);

  function renderTableBody() {
    const q = impactFilter.trim().toLowerCase();
    const rows = r.interventions
      .filter((i) => i.count > 0 && (!q || labels[i.tool].toLowerCase().includes(q)))
      .sort((a, b) => {
        const av = a[impactSort.key];
        const bv = b[impactSort.key];
        if (typeof av === "string") return av.localeCompare(bv) * impactSort.dir;
        return (av - bv) * impactSort.dir;
      });
    tbody.replaceChildren();
    if (!rows.length) {
      const tr = el("tr");
      const td = el("td", "No matching interventions placed yet — apply tools in Planner.");
      td.colSpan = 8;
      tr.append(td);
      tbody.append(tr);
      return;
    }
    rows.forEach((i) => {
      const tr = el("tr");
      tr.append(
        el("td", labels[i.tool]),
        el("td", String(i.count)),
        el("td", money(i.spentCAD)),
        el("td", number.format(i.treatedParcelMeanCoolingC) + " °C"),
        el("td", number.format(i.chlorideAvoidedKg) + " kg Cl⁻/season"),
        el("td", integer.format(i.summerRunoffAvoidedL) + " L"),
        el("td", integer.format(i.winterRunoffAvoidedL) + " L"),
        el("td", integer.format(i.annualAvoidedCO2eKg) + " kg/yr")
      );
      tbody.append(tr);
    });
  }
  renderTableBody();
  const tableWrap = el("div", "", "table-wrap");
  tableWrap.append(table);
  roi.append(tHead, tableWrap);

  main.replaceChildren(head, strip, profile, stressPanel, watershed, roi);
}

export function renderSavedPlans(main) {
  clearStageObserver();
  savedPlansSyncController?.abort();
  const renderVersion = ++savedPlansRenderVersion;
  const status = el("div", "", "status-banner" + (noticeKind ? " " + noticeKind : ""));
  status.setAttribute("role", "status");
  status.append(el("span", noticeKind ? notice : "Plans stay in this browser and sync with /api/plans when running the local server."));
  main.replaceChildren(el("h1", "Saved Plans"), el("p", "Compare scenarios and return to any previous district design.", "plan-guide page-lead"), status);

  if (isHttp) {
    syncSavedPlans(main, status, renderVersion);
  }

  const records = store().list();
  if (!records.length) {
    const empty = el("section", "", "panel plan-empty");
    empty.append(
      el("span", "No saved plans yet. Save your current scenario from the Planner or click below to store it now."),
      button("Save Current Plan", async () => {
        if (!name.trim()) name = `${districts[plan.district].name} Draft`;
        await savePlan(true);
      }, "primary")
    );
    main.append(empty);
    return;
  }
  const grid = el("div", "", "saved-grid");
  const comparison = el("section", "", "panel compare-panel");
  comparison.append(el("h2", "Side-by-Side Comparison"), el("p", "Select two saved plans from the same district to compare CAD efficiency, summer cooling, and winter chloride protection."));
  let first = null;
  let firstCard = null;

  for (const record of records) {
    const card = el("article", "", "card saved-card");
    const r = simulate(record.plan);
    card.append(
      el("h2", record.name),
      el("p", districts[record.plan.district].name),
      el("small", `Saved ${new Date(record.savedAt).toLocaleDateString()} · ${money(r.spentCAD)}`, "mono")
    );
    const actions = el("div", "", "plan-actions");
    actions.append(
      button("Load", () => openOption(record.id), "primary"),
      button("Delete", async () => {
        savedPlansSyncController?.abort();
        savedPlansRenderVersion++;
        store().remove(record.id);
        notice = `Deleted "${record.name}" from this browser.`;
        noticeKind = "ok";
        if (isHttp) {
          try {
            const response = await fetch(`/api/plans/${encodeURIComponent(record.id)}`, { method: "DELETE" });
            if (!response.ok && response.status !== 404) {
              throw new Error(`server returned ${response.status}`);
            }
            if (response.status === 404) {
              notice = `Deleted "${record.name}" from this browser; no server copy was found.`;
            } else {
              notice = `Deleted "${record.name}" from this browser and server.`;
            }
          } catch (error) {
            notice = `Deleted "${record.name}" from this browser, but server deletion failed: ${error.message}`;
            noticeKind = "error";
          }
        }
        renderSavedPlans(main);
      })
    );
    const compare = button("Compare", () => {
      if (!first) {
        first = record;
        firstCard = card;
        card.classList.add("selected-compare");
        comparison.replaceChildren(el("h2", "Side-by-Side Comparison"), el("p", `Selected Plan A: "${record.name}". Pick Plan B.`));
        return;
      }
      firstCard?.classList.remove("selected-compare");
      const result = comparePlans(first.plan, record.plan);
      const c = el("div", "", "comparison-results");
      if (!result.delta) c.append(el("p", "Choose two plans with matching districts and climate sliders."));
      else c.append(
        el("p", "Spend Δ: " + money(result.delta.spentCAD)),
        el("p", "Surface °C Δ: " + number.format(result.delta.meanSurfaceC) + " °C"),
        el("p", "Chloride Δ: " + number.format(result.delta.chlorideKgSeason) + " kg Cl⁻/season"),
        el("p", "Summer Runoff Δ: " + integer.format(result.delta.summerRunoffL) + " L"),
        el("p", "Winter Runoff Δ: " + integer.format(result.delta.winterRunoffL) + " L")
      );
      comparison.replaceChildren(el("h2", "Side-by-Side Comparison"), el("p", `${first.name} vs. ${record.name}`), c);
      first = null;
      firstCard = null;
    });
    actions.append(compare);
    card.append(actions);
    grid.append(card);
  }
  main.append(grid, comparison);
}

async function syncSavedPlans(main, status, renderVersion) {
  const controller = new AbortController();
  savedPlansSyncController = controller;
  const isCurrent = () =>
    renderVersion === savedPlansRenderVersion && document.body.contains(status);
  const reportFailure = (message) => {
    if (!isCurrent()) return;
    status.className = "status-banner error";
    status.firstElementChild.textContent = `Saved-plan sync issue: ${message}`;
  };
  try {
    const response = await fetch("/api/plans", { signal: controller.signal });
    if (!response.ok) throw new Error(`server returned ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data?.plans)) throw new Error("server returned an invalid plan list");
    if (!isCurrent()) return;

    const localRecords = store().list();
    const localById = new Map(localRecords.map((record) => [record.id, record]));
    const remoteById = new Map();
    let importedAny = false;
    let skipped = 0;
    for (const record of data.plans) {
      if (!record?.id || typeof record.name !== "string" || !record.plan) {
        skipped++;
        continue;
      }
      try {
        validate(record.plan);
        const timestamp = Number.isFinite(record.savedAt)
          ? record.savedAt
          : Date.parse(record.savedAt);
        if (!Number.isFinite(timestamp)) throw new Error("invalid saved date");
        const normalized = {
          id: record.id,
          name: record.name,
          savedAt: new Date(timestamp).toISOString(),
          plan: record.plan,
        };
        remoteById.set(record.id, normalized);
        const local = localById.get(record.id);
        if (!local || timestamp > Date.parse(local.savedAt)) {
          localStorage.setItem("canopygrid:v1:" + record.id, JSON.stringify(normalized));
          importedAny = true;
        }
      } catch {
        skipped++;
      }
    }

    let uploadFailures = 0;
    for (const record of localRecords) {
      if (!isCurrent()) return;
      const remote = remoteById.get(record.id);
      if (remote && Date.parse(record.savedAt) <= Date.parse(remote.savedAt)) continue;
      try {
        const upload = await fetch("/api/plans", {
          signal: controller.signal,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(record),
        });
        if (!upload.ok) {
          uploadFailures++;
          continue;
        }
        const result = await upload.json();
        if (!isCurrent()) return;
        if (result.record?.id === record.id && Number.isFinite(result.record.savedAt)) {
          localStorage.setItem(
            "canopygrid:v1:" + record.id,
            JSON.stringify({ ...record, savedAt: new Date(result.record.savedAt).toISOString() }),
          );
        }
      } catch {
        uploadFailures++;
      }
    }

    if (importedAny && location.hash === "#saved") {
      renderSavedPlans(main);
      return;
    }
    if (skipped || uploadFailures) {
      reportFailure(
        [
          skipped ? `${skipped} server record(s) could not be imported` : "",
          uploadFailures ? `${uploadFailures} local plan(s) could not be uploaded` : "",
        ].filter(Boolean).join("; "),
      );
    }
  } catch (error) {
    reportFailure(error.message);
  } finally {
    if (savedPlansSyncController === controller) savedPlansSyncController = null;
  }
}

export function renderMethodology(main) {
  clearStageObserver();
  main.replaceChildren(el("h1", "Methodology & Ontario Formulas"));
  const sections = [
    ["Illustrative Oakville–Mississauga 3D Terrain", "The Planner uses simplified terrain surfaces and assumed parcel layouts across a 240 m × 160 m site (96 parcels × 400 m²). Elevations, slopes, land-use classifications, and vulnerability scores are demo assumptions—not parcel survey or engineering data. The separate Site Survey provides GIS coverage only for Speers Road / Kerr Street."],
    ["Summer Heatwave Physics", "Surface temperature (°C) = ambient heatwave + 12 × (1 − albedo) − 4 × existing canopy − tool cooling − 3×3 neighbor evapotranspiration spillover (capped at 1.5 °C)."],
    ["Summer Storm Runoff", "1-hour storm event: rainfall (mm) × 400 m² × parcel runoff coefficient gives litres discharged. Permeable Interlock reduces the runoff coefficient by 0.48."],
    ["Winter Snowmelt & Freeze-Thaw", "Snowpack depth (cm) converts to water equivalent via a 0.20 density ratio, plus 25% of thaw rain-on-snow intensity. Frozen ground adds +0.08 runoff coefficient (capped at 1.0)."],
    ["Road-Salt Chloride Export", "Seasonal NaCl mass is scaled by source-reduction factors (35% for Smart Salting & Anti-Icing, 60% for Permeable Interlock, 65% for Snow-Shedding Solar Carports) and converted to Cl⁻ mass via 35.45 / 58.44. Up to 10% mobilizes per thaw event; the impact view compares concentrations with the 120 mg/L chronic guideline."],
    ["Canopy Leaf-Drop & Cool Roof Trade-Off", "Native Ontario deciduous trees drop leaves in winter (retaining 25% evergreen windbreak cover) to preserve winter solar gain. Cool Roofs save summer cooling electricity but carry an honest winter heating penalty (+600 kWh/yr)."],
    ["Multi-Season Optimizer", "Greedily prioritizes high-vulnerability civic anchors (schools, senior housing, GO/MiWay hubs) and high-salt outfalls by weighted benefit per $1,000 CAD."],
    ["Annual Carbon Accounting", "Net modeled CO₂e = displaced or saved grid electricity × 0.04 kg/kWh − extra winter heating × 0.18 kg/kWh + assumed tree sequestration. Positive values represent net avoided emissions; negative values represent a net increase. Embodied carbon and lifecycle emissions are excluded."],
  ];
  sections.forEach(([title, body]) => {
    const panel = el("section", "", "panel methodology-section");
    panel.append(el("h2", title), el("p", body));
    main.append(panel);
  });
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCurrentBrief() {
  const brief = exportBrief(plan);
  const modal = el("dialog", "", "export-dialog");
  const modalStatus = el("p", "", "modal-status");
  const actions = el("div", "", "plan-actions");
  actions.append(
    button("Copy Markdown", async () => {
      try {
        await navigator.clipboard.writeText(brief.markdown);
        modalStatus.textContent = "Markdown brief copied to clipboard.";
      } catch {
        modalStatus.textContent = "Clipboard unavailable — click Download .md instead.";
      }
    }),
    button("Download .md", () => {
      download(`canopygrid-${plan.district}-brief.md`, brief.markdown, "text/markdown");
      modalStatus.textContent = "Downloaded Oakville–Mississauga Municipal Brief (.md).";
    }),
    button("Download CSV", () => {
      download(`canopygrid-${plan.district}-brief.csv`, brief.csv, "text/csv");
      modalStatus.textContent = "Downloaded parcel breakdown CSV.";
    }),
    button("Download 3D .OBJ", () => {
      download(`canopygrid-${plan.district}-3d.obj`, exportTopographyObj(getTopoModel()), "text/plain");
      modalStatus.textContent = "Downloaded 3D Wavefront .OBJ terrain & buildings.";
    })
  );
  modal.append(
    el("h2", "Oakville–Mississauga Municipal Climate Brief"),
    el("p", `Export four-season thermal, road-salt chloride, watershed savings, and 3D topographic model for ${districts[plan.district].name}.`),
    actions,
    modalStatus,
    button("Close", () => modal.close(), "primary")
  );
  modal.lastElementChild.style.marginTop = "14px";
  document.body.append(modal);
  modal.showModal();
  modal.addEventListener("close", () => modal.remove(), { once: true });
}
