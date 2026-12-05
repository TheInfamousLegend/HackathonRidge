import {
  cost,
  districts,
  impact,
  simulate,
  tools,
  validate,
} from "./engine.ts";
import type { Plan } from "./engine.ts";

export type SavedPlan = {
  id: string;
  name: string;
  savedAt: string;
  plan: Plan;
};
type StorageLike = Pick<Storage, "getItem" | "setItem">;
const prefix = "canopygrid:v1:";
export function createPlanStore(
  storage: StorageLike & Pick<Storage, "length" | "key" | "removeItem">,
) {
  function load(id: string): SavedPlan {
    const raw = storage.getItem(prefix + id);
    if (raw === null) throw Error("Missing saved plan");
    const record = JSON.parse(raw);
    if (
      record?.id !== id ||
      typeof record.name !== "string" ||
      !record.name.trim() ||
      !Number.isFinite(Date.parse(record.savedAt))
    )
      throw Error("Invalid saved plan");
    validate(record.plan);
    return record;
  }
  return {
    save(name: string, plan: Plan) {
      if (!name.trim()) throw Error("Give the plan a name");
      const record = {
        id: crypto.randomUUID(),
        name: name.trim(),
        savedAt: new Date().toISOString(),
        plan: validate(plan),
      };
      storage.setItem(prefix + record.id, JSON.stringify(record));
      return load(record.id);
    },
    update(id: string, name: string, plan: Plan) {
      const original = load(id);
      if (!name.trim()) throw Error("Give the plan a name");
      const updated = {
        ...original,
        name: name.trim(),
        savedAt: new Date().toISOString(),
        plan: validate(plan),
      };
      storage.setItem(prefix + id, JSON.stringify(updated));
      return load(id);
    },
    load,
    list() {
      const records: SavedPlan[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix)) {
          try {
            records.push(load(key.slice(prefix.length)));
          } catch {
            // One stale or malformed entry should not hide every healthy plan.
          }
        }
      }
      return records.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    },
    remove(id: string) {
      storage.removeItem(prefix + id);
    },
  };
}

export function comparePlans(first: Plan, second: Plan) {
  const a = simulate(first),
    b = simulate(second);
  const comparable =
    first.district === second.district &&
    Object.keys(first.climate).every(
      (key) =>
        first.climate[key as keyof Plan["climate"]] ===
        second.climate[key as keyof Plan["climate"]],
    );
  return {
    first: a,
    second: b,
    comparable,
    delta: comparable
      ? {
          spentCAD: b.spentCAD - a.spentCAD,
          meanSurfaceC: b.proposal.meanSurfaceC - a.proposal.meanSurfaceC,
          chlorideKgSeason:
            b.proposal.chlorideKgSeason - a.proposal.chlorideKgSeason,
          summerRunoffL: b.proposal.summerRunoffL - a.proposal.summerRunoffL,
          winterRunoffL: b.proposal.winterRunoffL - a.proposal.winterRunoffL,
        }
      : null,
  };
}

export function exportBrief(plan: Plan) {
  const r = impact(plan);
  const title = districts[plan.district].name;
  const summary = [
    ["Model version", plan.version],
    ["Budget CAD", plan.budgetCAD],
    ["Spend CAD", cost(plan)],
    ["Heatwave °C", plan.climate.heatC],
    ["Storm mm/h", plan.climate.stormMmHr],
    ["Snowpack cm", plan.climate.snowCm],
    ["Thaw mm/day", plan.climate.thawMmDay],
    ["Peak surface cooling °C", r.targets.peakCoolingC],
    ["Seasonal chloride reduction %", r.targets.chlorideReductionPercent],
    ["SDG alignment", "6 · 11 · 13 · 15"],
  ];
  const metrics = (Object.keys(r.baseline) as (keyof typeof r.baseline)[]).map(
    (k) => [k, r.baseline[k], r.proposal[k]],
  );
  const watershedRows = r.watersheds.map((w) => [
    w.name,
    w.baseline.chlorideKgSeason,
    w.proposal.chlorideKgSeason,
  ]);
  const parcelRows = r.rows.map(({ parcel, baseline: b, proposal: p }) => [
    parcel.id,
    parcel.use,
    parcel.watershed,
    plan.edits[parcel.id] ?? "none",
    plan.edits[parcel.id] ? tools[plan.edits[parcel.id]].cost : 0,
    b.surfaceC,
    p.surfaceC,
    b.summerRunoffL,
    p.summerRunoffL,
    b.winterRunoffL,
    p.winterRunoffL,
    b.chlorideKgSeason,
    p.chlorideKgSeason,
  ]);
  const parcelHeaders = [
    "Parcel",
    "Land use",
    "Watershed",
    "Intervention",
    "CAD",
    "Base °C",
    "Plan °C",
    "Base storm L",
    "Plan storm L",
    "Base thaw L",
    "Plan thaw L",
    "Base kg Cl/season",
    "Plan kg Cl/season",
  ];
  const table = (headers: string[], rows: (string | number)[][]) =>
    [
      headers,
      headers.map(() => "---"),
      ...rows.map((row) =>
        row.map((v) => (typeof v === "number" ? Number(v.toFixed(3)) : v)),
      ),
    ]
      .map((row) => "| " + row.join(" | ") + " |")
      .join("\n");
  const markdown = [
    "# CanopyGrid municipal climate brief",
    title,
    "Illustrative planning scenario only—not a parcel survey, forecast, engineering design, or official municipal estimate.",
    "SDG alignment: 6 · 11 · 13 · 15 (clean water, sustainable cities, climate action, life on land).",
    table(["Setting", "Value"], summary),
    table(["District metric", "Baseline", "Proposal"], metrics),
    table(
      ["Watershed", "Baseline kg Cl/season", "Proposal kg Cl/season"],
      watershedRows,
    ),
    table(parcelHeaders, parcelRows),
  ].join("\n\n");
  // A rectangular CSV can be imported directly into a spreadsheet.
  const headers = [
    "District",
    ...summary.map((s) => s[0]),
    ...metrics.flatMap(([name]) => [
      "District baseline " + name,
      "District proposal " + name,
    ]),
    ...parcelHeaders,
  ];
  const csv = [
    headers,
    ...parcelRows.map((row) => [
      title,
      ...summary.map((s) => s[1]),
      ...metrics.flatMap((m) => m.slice(1)),
      ...row,
    ]),
  ]
    .map((row) =>
      row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(","),
    )
    .join("\r\n");
  return { markdown, csv };
}

// Immutable history for paint, optimizer, climate and budget changes.
export function history(initial: Plan) {
  const stack = [structuredClone(validate(initial))];
  return {
    current: () => structuredClone(stack.at(-1)!),
    apply(next: Plan) {
      stack.push(structuredClone(validate(next)));
    },
    undo() {
      if (stack.length > 1) stack.pop();
      return structuredClone(stack.at(-1)!);
    },
    reset() {
      const current = stack.at(-1)!;
      const next = { ...current, edits: {} };
      stack.push(next);
      return structuredClone(next);
    },
  };
}
