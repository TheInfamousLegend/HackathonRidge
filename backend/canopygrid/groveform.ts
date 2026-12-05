import { eligible, parcels, tools } from "./data.ts";
import type { Tool } from "./data.ts";
import { cost, newPlan, paint, validate } from "./engine.ts";
import type { Plan } from "./engine.ts";

export type GroveFile = {
  name: string;
  items: readonly { t: number; x: number; y: number }[];
};
export function importGroveFile(
  file: GroveFile,
  base: Plan = newPlan(),
  plantingBedsAreBioswales = false,
) {
  let plan = validate(base);
  if (!file || !Array.isArray(file.items))
    throw Error("Expected a Groveform file with an items array");
  const grid = parcels(plan.district);
  const skipped: { index: number; reason: string }[] = [];
  file.items.forEach((item, index) => {
    const skip = (reason: string) => skipped.push({ index, reason });
    if (
      !item ||
      !Number.isFinite(item.x) ||
      !Number.isFinite(item.y) ||
      item.x < 0 ||
      item.x > 12 ||
      item.y < 0 ||
      item.y > 10
    )
      return skip("Outside Groveform site");
    let tool: Tool;
    if (item.t === 0) tool = "native_canopy";
    else if (item.t === 1 && plantingBedsAreBioswales) tool = "bioswale";
    else return skip("No climate intervention assigned to this object");
    const col = Math.min(11, Math.floor(item.x));
    const row = Math.min(7, Math.floor((item.y * 8) / 10));
    const p = grid[row * 12 + col];
    if (plan.edits[p.id]) return skip("Parcel already occupied");
    if (!eligible(tool, p.use)) return skip("Ineligible land use: " + p.use);
    if (cost(plan) + tools[tool].cost > plan.budgetCAD)
      return skip("Budget exceeded");
    plan = paint(plan, p.id, tool);
  });
  return { name: file.name, plan, skipped };
}
