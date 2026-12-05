import { cost, optimize, simulate, targets } from "./engine.ts";
import type { Plan } from "./engine.ts";

export function targetGap(plan: Plan) {
  const result = simulate(plan).targets;
  return {
    peakCoolingC: result.peakCoolingC,
    chlorideReductionPercent: result.chlorideReductionPercent,
    coolingShortfallC: Math.max(0, targets.peakCoolingC - result.peakCoolingC),
    chlorideShortfallPercent: Math.max(
      0,
      targets.chlorideReductionPercent - result.chlorideReductionPercent,
    ),
    met: result.peakTargetMet && result.chlorideTargetMet,
  };
}

export function minBudgetForTargets(plan: Plan, step = 100000) {
  if (!Number.isSafeInteger(step) || step < 1) {
    throw Error("Budget step must be a positive whole number");
  }
  const base = { ...plan };
  const start = Math.max(300000, cost(plan));
  let reached = { peakCoolingC: 0, chlorideReductionPercent: 0 };
  for (
    let budgetCAD = start;
    ;
    budgetCAD = Math.min(2500000, budgetCAD + step)
  ) {
    const result = optimize({ ...base, budgetCAD });
    reached = result.result.targets;
    if (reached.peakTargetMet && reached.chlorideTargetMet) {
      return {
        feasible: true as const,
        budgetCAD,
        plan: result.plan,
        reachedAtMax: null,
      };
    }
    if (budgetCAD === 2500000) break;
  }
  return {
    feasible: false as const,
    budgetCAD: null,
    plan: null,
    reachedAtMax: reached,
  };
}
