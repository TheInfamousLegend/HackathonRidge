import { districts, eligible, land, parcels, tools } from "./data.ts";
import type { District, Tool } from "./data.ts";
export * from "./data.ts";

export const modelVersion = 1;
export const targets = {
  peakCoolingC: 0.5,
  chlorideReductionPercent: 20,
} as const;
export const climateLimits = {
  heatC: [28, 42],
  stormMmHr: [0, 75],
  snowCm: [10, 65],
  thawMmDay: [0, 50],
} as const;
type Climate = Record<keyof typeof climateLimits, number>;
export type Plan = {
  version: 1;
  district: District;
  climate: Climate;
  budgetCAD: number;
  edits: Record<string, Tool>;
};
export function newPlan(district: District = "speers"): Plan {
  return {
    version: 1,
    district,
    climate: { heatC: 38, stormMmHr: 30, snowCm: 45, thawMmDay: 20 },
    budgetCAD: 950000,
    edits: {},
  };
}
export function cost(plan: Plan) {
  return Object.values(plan.edits).reduce((sum, id) => sum + tools[id].cost, 0);
}
export function validate(plan: Plan) {
  if (
    plan?.version !== modelVersion ||
    !Object.hasOwn(districts, plan.district)
  )
    throw Error("Unknown model version or district");
  if (
    !Number.isSafeInteger(plan.budgetCAD) ||
    plan.budgetCAD < 300000 ||
    plan.budgetCAD > 2500000
  )
    throw Error("Budget must be CAD 300,000–2,500,000");
  for (const [key, [min, max]] of Object.entries(climateLimits)) {
    const value = plan.climate?.[key as keyof Climate];
    if (!Number.isFinite(value) || value < min || value > max)
      throw Error("Invalid climate setting: " + key);
  }
  if (
    !plan.edits ||
    typeof plan.edits !== "object" ||
    Array.isArray(plan.edits)
  )
    throw Error("Expected parcel edits");
  const grid = parcels(plan.district);
  for (const [id, tool] of Object.entries(plan.edits)) {
    const parcel = grid.find((p) => p.id === id);
    if (!parcel || !Object.hasOwn(tools, tool) || !eligible(tool, parcel.use))
      throw Error("Invalid placement: " + id + " / " + tool);
  }
  if (cost(plan) > plan.budgetCAD) throw Error("Plan exceeds budget");
  return plan;
}
export function paint(plan: Plan, parcelId: string, tool: Tool | null): Plan {
  if (!parcels(plan.district).some((p) => p.id === parcelId))
    throw Error("Unknown parcel: " + parcelId);
  const edits = { ...plan.edits };
  if (tool === null) delete edits[parcelId];
  else edits[parcelId] = tool;
  return validate({ ...plan, edits });
}
type Parcel = ReturnType<typeof parcels>[number];
function metrics(p: Parcel, c: Climate, id: Tool | undefined, spill: number) {
  const base = land[p.use],
    t = id && tools[id];
  const runoff = Math.max(0, base.runoff - (t?.runoffReduction ?? 0));
  const saltKg = base.salt * (1 - (t?.saltReduction ?? 0));
  // One-hour summer storm; one-day winter event. Snow density ratio = 0.20.
  const meltMm = Math.min(c.snowCm * 10 * 0.2, c.thawMmDay);
  const rainMm = c.thawMmDay * 0.25;
  const winterL = (meltMm + rainMm) * p.areaM2 * Math.min(1, runoff + 0.08);
  const chlorideKgSeason = (saltKg * 35.45) / 58.44;
  const eventKg = chlorideKgSeason * 0.1 * (c.thawMmDay / 50);
  // Mixed native canopy retains partial foliage during winter (illustrative evergreen share).
  const newCanopyM2 = t?.canopyM2 ?? 0;
  const summerCanopyM2 = p.areaM2 * base.canopy + newCanopyM2;
  const winterFoliageM2 = summerCanopyM2 * 0.25;
  const coveredFraction =
    id === "solar_carport" ? 0.65 : id === "transit_shelter" ? 0.15 : 0;
  return {
    surfaceC:
      c.heatC +
      12 * (1 - base.albedo) -
      4 * base.canopy -
      (t?.coolingC ?? 0) -
      Math.min(1.5, spill),
    summerRunoffL: c.stormMmHr * p.areaM2 * runoff,
    winterRunoffL: winterL,
    appliedSaltKgSeason: saltKg,
    chlorideKgSeason,
    eventChlorideKg: eventKg,
    eventChlorideMgL: winterL > 0 ? (eventKg * 1e6) / winterL : null,
    canopyM2: summerCanopyM2,
    winterFoliageM2,
    snowWaterEquivalentL: c.snowCm * 10 * 0.2 * p.areaM2,
    snowOnExposedSurfaceL:
      c.snowCm * 10 * 0.2 * p.areaM2 * (1 - coveredFraction),
    winterSunAccessFraction: Math.max(
      0,
      1 - winterFoliageM2 / p.areaM2 - coveredFraction,
    ),
    avoidedCO2eKgYear:
      ((t?.solarKWh ?? 0) + (t?.summerElectricitySavedKWh ?? 0)) * 0.04 -
      (t?.extraWinterHeatKWh ?? 0) * 0.18 +
      (t?.treeCarbonKg ?? 0),
  };
}
function neighbors(p: Parcel, grid: Parcel[]) {
  return grid.filter(
    (q) =>
      q.id !== p.id &&
      Math.abs(q.row - p.row) <= 1 &&
      Math.abs(q.col - p.col) <= 1,
  );
}
function evaluate(p: Parcel, grid: Parcel[], plan: Plan) {
  const spill = neighbors(p, grid).reduce((sum, q) => {
    const id = plan.edits[q.id];
    return sum + (id ? tools[id].neighborCoolingC : 0);
  }, 0);
  return {
    parcel: p,
    baseline: metrics(p, plan.climate, undefined, 0),
    proposal: metrics(p, plan.climate, plan.edits[p.id], spill),
  };
}
type Row = ReturnType<typeof evaluate>;
function totals(rows: Row[], key: "baseline" | "proposal") {
  const sum = (field: Exclude<keyof Row["baseline"], "eventChlorideMgL">) =>
    rows.reduce((n, r) => n + r[key][field], 0);
  return {
    peakSurfaceC: Math.max(...rows.map((r) => r[key].surfaceC)),
    meanSurfaceC: sum("surfaceC") / rows.length,
    summerRunoffL: sum("summerRunoffL"),
    winterRunoffL: sum("winterRunoffL"),
    chlorideKgSeason: sum("chlorideKgSeason"),
    canopyPercent:
      (100 * sum("canopyM2")) / rows.reduce((n, r) => n + r.parcel.areaM2, 0),
    avoidedCO2eKgYear: sum("avoidedCO2eKgYear"),
  };
}
export function simulate(plan: Plan) {
  validate(plan);
  const grid = parcels(plan.district),
    rows = grid.map((p) => evaluate(p, grid, plan));
  const baseline = totals(rows, "baseline"),
    proposal = totals(rows, "proposal");
  const watersheds = Array.from(
    new Set(grid.map((p) => p.watershed)),
    (name) => {
      const subset = rows.filter((r) => r.parcel.watershed === name);
      return {
        name,
        baseline: totals(subset, "baseline"),
        proposal: totals(subset, "proposal"),
      };
    },
  );
  const peakCoolingC = baseline.peakSurfaceC - proposal.peakSurfaceC;
  const chlorideReductionPercent =
    100 * (1 - proposal.chlorideKgSeason / baseline.chlorideKgSeason);
  const summerRunoffReductionPercent =
    baseline.summerRunoffL > 0
      ? 100 * (1 - proposal.summerRunoffL / baseline.summerRunoffL)
      : null;
  const winterRunoffReductionPercent =
    baseline.winterRunoffL > 0
      ? 100 * (1 - proposal.winterRunoffL / baseline.winterRunoffL)
      : null;
  return {
    modelVersion,
    rows,
    baseline,
    proposal,
    watersheds,
    summerRunoffReductionPercent,
    winterRunoffReductionPercent,
    spentCAD: cost(plan),
    remainingCAD: plan.budgetCAD - cost(plan),
    targets: {
      peakCoolingC,
      chlorideReductionPercent,
      peakTargetMet: peakCoolingC >= targets.peakCoolingC,
      chlorideTargetMet:
        chlorideReductionPercent >= targets.chlorideReductionPercent,
    },
  };
}

export function optimize(input: Plan) {
  let plan = validate(input);
  const grid = parcels(plan.district);
  const adjacency = grid.map((p) => neighbors(p, grid));
  const steps: {
    parcelId: string;
    tool: Tool;
    scorePerThousandCAD: number;
    weightedCooling: number;
    chlorideAvoidedKg: number;
    runoffAvoidedL: number;
  }[] = [];
  while (true) {
    const remaining = plan.budgetCAD - cost(plan);
    const current = grid.map((p) => evaluate(p, grid, plan).proposal);
    const spill = adjacency.map((adj) =>
      adj.reduce(
        (n, q) =>
          n + (plan.edits[q.id] ? tools[plan.edits[q.id]].neighborCoolingC : 0),
        0,
      ),
    );
    let best: (typeof steps)[number] | undefined;
    grid.forEach((p, i) => {
      if (plan.edits[p.id]) return;
      for (const tool of Object.keys(tools) as Tool[]) {
        const t = tools[tool];
        if (!eligible(tool, p.use) || t.cost > remaining) continue;
        const next = metrics(p, plan.climate, tool, spill[i]);
        let weightedCooling =
          (current[i].surfaceC - next.surfaceC) * p.vulnerability;
        for (const q of adjacency[i]) {
          const previous = spill[q.row * 12 + q.col];
          weightedCooling +=
            (Math.min(1.5, previous + t.neighborCoolingC) -
              Math.min(1.5, previous)) *
            q.vulnerability;
        }
        const chlorideAvoidedKg =
          current[i].chlorideKgSeason - next.chlorideKgSeason;
        const runoffAvoidedL =
          current[i].summerRunoffL -
          next.summerRunoffL +
          current[i].winterRunoffL -
          next.winterRunoffL;
        const score =
          weightedCooling +
          chlorideAvoidedKg / 5 +
          runoffAvoidedL / 2000 +
          next.avoidedCO2eKgYear / 100;
        const scorePerThousandCAD = (score * 1000) / t.cost;
        if (
          scorePerThousandCAD > 0 &&
          (!best || scorePerThousandCAD > best.scorePerThousandCAD)
        ) {
          best = {
            parcelId: p.id,
            tool,
            scorePerThousandCAD,
            weightedCooling,
            chlorideAvoidedKg,
            runoffAvoidedL,
          };
        }
      }
    });
    if (!best) break;
    plan = paint(plan, best.parcelId, best.tool);
    steps.push(best);
  }
  return { plan, steps, result: simulate(plan) };
}

export function stressGrid(plan: Plan) {
  validate(plan);
  const heats = Array.from(
    new Set([climateLimits.heatC[0], plan.climate.heatC, climateLimits.heatC[1]]),
  ).sort((a, b) => a - b);
  const thaws = Array.from(
    new Set([0, plan.climate.thawMmDay, climateLimits.thawMmDay[1]]),
  ).sort((a, b) => a - b);
  const cells = [];

  for (const thawMmDay of thaws) {
    for (const heatC of heats) {
      const result = simulate({
        ...plan,
        climate: { ...plan.climate, heatC, thawMmDay },
      });
      const eventChlorideKg = result.rows.reduce(
        (sum, row) => sum + row.proposal.eventChlorideKg,
        0,
      );
      const winterRunoffL = result.proposal.winterRunoffL;
      cells.push({
        heatC,
        thawMmDay,
        meanSurfaceC: result.proposal.meanSurfaceC,
        eventChlorideMgL:
          winterRunoffL > 0 ? (eventChlorideKg * 1e6) / winterRunoffL : null,
        summerRunoffL: result.proposal.summerRunoffL,
        winterRunoffL,
      });
    }
  }
  return { heats, thaws, cells };
}

export function impact(plan: Plan) {
  const result = simulate(plan);
  // Illustrative monthly exposure factors and shares of the seasonal salt load.
  const heatWeights = [0, 0, 0, 0.05, 0.25, 0.65, 1, 0.85, 0.4, 0.08, 0, 0];
  const saltShares = [0.26, 0.25, 0.19, 0.04, 0, 0, 0, 0, 0, 0, 0.07, 0.19];
  const monthly = heatWeights.map((weight, i) => ({
    month: i + 1,
    baselineHeatStressC:
      weight * Math.max(0, result.baseline.meanSurfaceC - 26),
    proposalHeatStressC:
      weight * Math.max(0, result.proposal.meanSurfaceC - 26),
    baselineChlorideKg: saltShares[i] * result.baseline.chlorideKgSeason,
    proposalChlorideKg: saltShares[i] * result.proposal.chlorideKgSeason,
  }));
  // Attribute direct parcel effects only; district totals also include neighboring parcels.
  const interventions = (Object.keys(tools) as Tool[]).map((tool) => {
    const rows = result.rows.filter((r) => plan.edits[r.parcel.id] === tool);
    return {
      tool,
      count: rows.length,
      spentCAD: rows.length * tools[tool].cost,
      treatedParcelMeanCoolingC: rows.length
        ? rows.reduce(
            (n, r) => n + r.baseline.surfaceC - r.proposal.surfaceC,
            0,
          ) / rows.length
        : 0,
      chlorideAvoidedKg: rows.reduce(
        (n, r) => n + r.baseline.chlorideKgSeason - r.proposal.chlorideKgSeason,
        0,
      ),
      summerRunoffAvoidedL: rows.reduce(
        (n, r) => n + r.baseline.summerRunoffL - r.proposal.summerRunoffL,
        0,
      ),
      winterRunoffAvoidedL: rows.reduce(
        (n, r) => n + r.baseline.winterRunoffL - r.proposal.winterRunoffL,
        0,
      ),
      annualAvoidedCO2eKg: rows.reduce(
        (n, r) => n + r.proposal.avoidedCO2eKgYear,
        0,
      ),
    };
  });
  return { ...result, monthly, interventions };
}
