import test from "node:test";
import assert from "node:assert/strict";
import {
  newPlan,
  validate,
  paint,
  optimize,
  simulate,
  impact,
  exportBrief,
  createPlanStore,
  comparePlans,
  history,
  importGroveFile,
  districts,
  targets,
  stressGrid,
  encodePlan,
  decodePlan,
  targetGap,
  minBudgetForTargets,
} from "./index.ts";

test("Speers interlock, accounting, undo and reset", () => {
  const plan = newPlan(),
    baseline = simulate(plan);
  const next = paint(plan, "p1", "permeable_interlock");
  assert.deepEqual(paint(next, "p1", "permeable_interlock"), next);
  const result = simulate(next);
  assert.equal(result.spentCAD, 50000);
  assert.equal(
    result.baseline.summerRunoffL - result.proposal.summerRunoffL,
    5760,
  );
  assert.ok(
    result.proposal.chlorideKgSeason < baseline.proposal.chlorideKgSeason,
  );
  assert.equal(simulate(paint(next, "p1", "solar_carport")).spentCAD, 90000);
  assert.deepEqual(simulate(paint(next, "p1", null)), baseline);
  const undo = history(plan);
  undo.apply(next);
  assert.deepEqual(undo.reset(), plan);
  assert.deepEqual(undo.undo(), next);
  assert.throws(() => paint(next, "p1", "cool_roof"));
  assert.throws(() => paint(next, "p100", "native_canopy"));
});

for (const district of Object.keys(districts)) {
  test(district + " optimizer, totals and budget", () => {
    const base = { ...newPlan(district), budgetCAD: 300000 };
    const seed = paint(base, "p19", "transit_shelter");
    const optimized = optimize(seed),
      r = optimized.result;
    assert.deepEqual(optimized.plan, optimize(seed).plan);
    assert.ok(r.spentCAD > 18000 && r.spentCAD <= base.budgetCAD);
    assert.equal(optimized.plan.edits.p19, "transit_shelter");
    assert.equal(new Set(r.rows.map((x) => x.parcel.id)).size, 96);
    const data = impact(optimized.plan);
    assert.ok(
      Math.abs(
        data.monthly.reduce((n, m) => n + m.proposalChlorideKg, 0) -
          r.proposal.chlorideKgSeason,
      ) < 1e-8,
    );
    assert.ok(
      Math.abs(
        r.watersheds.reduce((n, w) => n + w.proposal.winterRunoffL, 0) -
          r.proposal.winterRunoffL,
      ) < 1e-8,
    );
    assert.equal(
      data.interventions.reduce((n, t) => n + t.spentCAD, 0),
      r.spentCAD,
    );
    assert.ok(
      data.interventions.every((t) => {
        const treated = data.rows.filter((row) => optimized.plan.edits[row.parcel.id] === t.tool);
        const expected = treated.reduce(
          (sum, row) => sum + row.baseline.winterRunoffL - row.proposal.winterRunoffL,
          0,
        );
        return Math.abs(t.winterRunoffAvoidedL - expected) < 1e-8;
      }),
    );
  });
}
test("climate bounds and zero-flow concentration", () => {
  const plan = newPlan();
  for (const climate of [
    { heatC: 28, stormMmHr: 0, snowCm: 10, thawMmDay: 0 },
    { heatC: 42, stormMmHr: 75, snowCm: 65, thawMmDay: 50 },
  ]) {
    const r = simulate({ ...plan, climate });
    assert.ok(Number.isFinite(r.proposal.meanSurfaceC));
    if (climate.thawMmDay === 0)
      assert.ok(
        r.rows.every(
          (p) =>
            p.proposal.eventChlorideMgL === null &&
            p.proposal.winterRunoffL === 0,
        ),
      );
  }
  assert.throws(() =>
    validate({ ...plan, climate: { ...plan.climate, stormMmHr: 76 } }),
  );
  assert.throws(() => validate({ ...plan, edits: { p1: "constructor" } }));
  const lots = simulate(plan)
    .rows.filter((p) => p.parcel.use === "asphalt_lot")
    .slice(0, 6);
  let exact = { ...plan, budgetCAD: 300000 };
  for (const r of lots)
    exact = paint(exact, r.parcel.id, "permeable_interlock");
  assert.equal(simulate(exact).remainingCAD, 0);
  assert.throws(() => paint(exact, "p60", "native_canopy"), /exceeds budget/);
});
test("Groveform compatibility, boundaries and duplicate handling", () => {
  const file = {
    name: "Pocket park",
    items: [
      { t: 0, x: 0, y: 6.25 },
      { t: 0, x: 0, y: 6.25 },
      { t: 2, x: 12, y: 10 },
      { t: 3, x: -1, y: 0 },
    ],
  };
  const result = importGroveFile(file);
  assert.deepEqual(result.plan.edits, { p60: "native_canopy" });
  assert.deepEqual(
    result.skipped.map((s) => s.index),
    [1, 2, 3],
  );
});
test("save, load, compare and export derive identical results", () => {
  const map = new Map();
  const storage = {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i],
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
  const saves = createPlanStore(storage);
  const a = newPlan(),
    b = paint(a, "p1", "permeable_interlock");
  const saved = saves.save("Speers thaw", b);
  assert.deepEqual(saves.load(saved.id).plan, b);
  map.set("canopygrid:v1:broken", "{");
  assert.equal(saves.list().length, 1);
  assert.equal(comparePlans(a, b).delta.spentCAD, 50000);
  assert.equal(comparePlans(newPlan("lakeshore"), b).comparable, false);
  const brief = exportBrief(saves.load(saved.id).plan);
  assert.match(brief.markdown, /permeable_interlock/);
  assert.match(brief.markdown, /SDG alignment: 6 · 11 · 13 · 15/);
  assert.equal(brief.csv.split("\r\n").length, 97);
  saves.remove(saved.id);
  assert.deepEqual(saves.list(), []);
});

test('bioswale stores runoff without destroying chloride mass', () => {
  const r = simulate(paint(newPlan(), 'p1', 'bioswale')).rows[1];
  assert.equal(r.proposal.chlorideKgSeason, r.baseline.chlorideKgSeason);
  assert.ok(r.proposal.eventChlorideMgL > r.baseline.eventChlorideMgL);
  assert.ok(r.proposal.winterRunoffL < r.baseline.winterRunoffL);
});

test('canopy cools adjacent parcels but cannot wrap around the grid edge', () => {
  const r = simulate(paint(newPlan(), 'p60', 'native_canopy'));
  assert.ok(r.rows[61].proposal.surfaceC < r.rows[61].baseline.surfaceC);
  assert.equal(r.rows[59].proposal.surfaceC, r.rows[59].baseline.surfaceC);
  assert.ok(r.rows[60].proposal.winterFoliageM2 < r.rows[60].proposal.canopyM2);
});

test("smart salting treats arterial roads and reduces only chloride", () => {
  const base = newPlan();
  const road = paint(base, "p7", "smart_salting");
  const result = simulate(road);
  assert.ok(result.rows[7].proposal.chlorideKgSeason < result.rows[7].baseline.chlorideKgSeason);
  assert.equal(result.rows[7].proposal.surfaceC, result.rows[7].baseline.surfaceC);
  assert.throws(() => paint(base, "p1", "smart_salting"));
});

test("default Speers optimization meets calibrated demo targets", () => {
  const result = optimize(newPlan("speers")).result;
  assert.equal(targets.peakCoolingC, 0.5);
  assert.equal(targets.chlorideReductionPercent, 20);
  assert.equal(result.targets.peakTargetMet, true);
  assert.equal(result.targets.chlorideTargetMet, true);
  assert.equal(targetGap(optimize(newPlan("speers")).plan).met, true);
});

test("minimum target budget is feasible for another district", () => {
  assert.equal(minBudgetForTargets(newPlan("hurontario")).feasible, true);
  assert.equal(minBudgetForTargets(newPlan("hurontario"), 2200000).feasible, true);
  assert.throws(() => minBudgetForTargets(newPlan(), 0), /positive whole number/);
});

test("share links round-trip and reject malformed or altered plans", () => {
  const plan = paint(newPlan("lakeshore"), "p7", "smart_salting");
  const encoded = encodePlan(plan);
  assert.deepEqual(decodePlan(encoded), plan);
  assert.throws(() => decodePlan(encoded.replace("lakeshore", "unknown")));
  assert.throws(() => decodePlan(encoded + "~extra"));
  assert.throws(() => decodePlan(encoded.replace(/p7:[a-z]/, "p7:z")));
});

test("stress grid follows heat, storm, and thaw inputs and leaves zero-flow concentration undefined", () => {
  const plan = newPlan();
  const grid = stressGrid(plan);
  const noFlow = grid.cells.find((cell) => cell.thawMmDay === 0);
  assert.ok(noFlow);
  assert.equal(noFlow.eventChlorideMgL, null);
  assert.equal(noFlow.winterRunoffL, 0);
  const cool = grid.cells.find((cell) => cell.heatC === 28 && cell.thawMmDay === 20);
  const hot = grid.cells.find((cell) => cell.heatC === 42 && cell.thawMmDay === 20);
  assert.ok(cool && hot);
  assert.ok(hot.meanSurfaceC > cool.meanSurfaceC);
  const noStorm = stressGrid({
    ...plan,
    climate: { ...plan.climate, stormMmHr: 0 },
  });
  const heavyStorm = stressGrid({
    ...plan,
    climate: { ...plan.climate, stormMmHr: 75 },
  });
  assert.ok(
    heavyStorm.cells[0].summerRunoffL > noStorm.cells[0].summerRunoffL,
  );
  const highThaw = grid.cells.find((cell) => cell.heatC === 38 && cell.thawMmDay === 50);
  const mildThaw = grid.cells.find((cell) => cell.heatC === 38 && cell.thawMmDay === 20);
  assert.ok(highThaw && mildThaw && highThaw.winterRunoffL > mildThaw.winterRunoffL);
});
