import { tools, validate } from "./engine.ts";
import type { District, Plan, Tool } from "./engine.ts";

const codes = Object.keys(tools) as Tool[];
const letter = (index: number) => String.fromCharCode(97 + index);

export function encodePlan(plan: Plan): string {
  validate(plan);
  const { heatC, stormMmHr, snowCm, thawMmDay } = plan.climate;
  const edits = Object.entries(plan.edits)
    .sort(([a], [b]) => Number(a.slice(1)) - Number(b.slice(1)))
    .map(([id, tool]) => {
      const code = codes.indexOf(tool);
      if (code < 0) throw Error("Unknown intervention");
      return id + ":" + letter(code);
    })
    .join(",");
  return [
    "v" + plan.version,
    plan.district,
    [heatC, stormMmHr, snowCm, thawMmDay].join("."),
    plan.budgetCAD,
    edits,
  ].join("~");
}

export function decodePlan(text: string): Plan {
  const parts = text.split("~");
  if (parts.length !== 5 || !/^v\d+$/.test(parts[0])) {
    throw Error("Bad share link");
  }
  const [version, district, climate, budget, edits] = parts;
  const climateValues = climate.split(".").map(Number);
  if (climateValues.length !== 4 || climateValues.some((value) => !Number.isFinite(value))) {
    throw Error("Bad share link");
  }
  const [heatC, stormMmHr, snowCm, thawMmDay] = climateValues;
  const plan = {
    version: Number(version.slice(1)),
    district: district as District,
    climate: { heatC, stormMmHr, snowCm, thawMmDay },
    budgetCAD: Number(budget),
    edits: {} as Record<string, Tool>,
  };
  for (const pair of edits ? edits.split(",") : []) {
    const match = /^(p\d+):([a-z])$/.exec(pair);
    if (!match || Object.hasOwn(plan.edits, match[1])) {
      throw Error("Bad share link");
    }
    const tool = codes[match[2].charCodeAt(0) - 97];
    if (!tool) throw Error("Bad share link");
    plan.edits[match[1]] = tool;
  }
  return validate(plan);
}
