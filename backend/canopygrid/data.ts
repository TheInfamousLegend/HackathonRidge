// Version 1 scenario assumptions. All parcel layouts and coefficients are illustrative.
export const land = {
  asphalt_lot: { albedo: 0.1, runoff: 0.92, salt: 120, canopy: 0 },
  dark_roof: { albedo: 0.12, runoff: 0.95, salt: 0, canopy: 0 },
  arterial_road: { albedo: 0.12, runoff: 0.94, salt: 160, canopy: 0 },
  housing: { albedo: 0.23, runoff: 0.55, salt: 25, canopy: 0.15 },
  vacant_lot: { albedo: 0.2, runoff: 0.45, salt: 4, canopy: 0.05 },
  park: { albedo: 0.25, runoff: 0.2, salt: 5, canopy: 0.45 },
  school: { albedo: 0.2, runoff: 0.65, salt: 55, canopy: 0.12 },
  transit_hub: { albedo: 0.14, runoff: 0.88, salt: 95, canopy: 0.03 },
} as const;
export type LandUse = keyof typeof land;

type Intervention = {
  cost: number;
  eligible: LandUse[];
  coolingC: number;
  neighborCoolingC: number;
  runoffReduction: number;
  saltReduction: number;
  canopyM2: number;
  summerElectricitySavedKWh: number;
  solarKWh: number;
  extraWinterHeatKWh: number;
  treeCarbonKg: number;
};
export const tools = {
  native_canopy: {
    cost: 12000,
    eligible: ["vacant_lot", "school", "housing", "park", "transit_hub"],
    coolingC: 2.5,
    neighborCoolingC: 0.35,
    runoffReduction: 0.08,
    saltReduction: 0,
    canopyM2: 80,
    summerElectricitySavedKWh: 0,
    solarKWh: 0,
    extraWinterHeatKWh: 0,
    treeCarbonKg: 22,
  },
  bioswale: {
    cost: 26000,
    eligible: ["vacant_lot", "asphalt_lot", "arterial_road", "school"],
    coolingC: 1.4,
    neighborCoolingC: 0.12,
    runoffReduction: 0.4,
    saltReduction: 0,
    canopyM2: 0,
    summerElectricitySavedKWh: 0,
    solarKWh: 0,
    extraWinterHeatKWh: 0,
    treeCarbonKg: 0,
  },
  permeable_interlock: {
    cost: 50000,
    eligible: ["asphalt_lot", "transit_hub"],
    coolingC: 1.8,
    neighborCoolingC: 0,
    runoffReduction: 0.48,
    saltReduction: 0.6,
    canopyM2: 0,
    summerElectricitySavedKWh: 0,
    solarKWh: 0,
    extraWinterHeatKWh: 0,
    treeCarbonKg: 0,
  },
  solar_carport: {
    cost: 90000,
    eligible: ["asphalt_lot", "transit_hub"],
    coolingC: 4,
    neighborCoolingC: 0,
    runoffReduction: 0,
    saltReduction: 0.65,
    canopyM2: 0,
    summerElectricitySavedKWh: 0,
    solarKWh: 16000,
    extraWinterHeatKWh: 0,
    treeCarbonKg: 0,
  },
  cool_roof: {
    cost: 35000,
    eligible: ["dark_roof"],
    coolingC: 5,
    neighborCoolingC: 0,
    runoffReduction: 0,
    saltReduction: 0,
    canopyM2: 0,
    summerElectricitySavedKWh: 2400,
    solarKWh: 0,
    extraWinterHeatKWh: 600,
    treeCarbonKg: 0,
  },
  transit_shelter: {
    cost: 18000,
    eligible: ["transit_hub"],
    coolingC: 2.8,
    neighborCoolingC: 0,
    runoffReduction: 0,
    saltReduction: 0.15,
    canopyM2: 0,
    summerElectricitySavedKWh: 0,
    solarKWh: 0,
    extraWinterHeatKWh: 0,
    treeCarbonKg: 0,
  },
  smart_salting: {
    cost: 10000,
    eligible: ["arterial_road"],
    coolingC: 0,
    neighborCoolingC: 0,
    runoffReduction: 0,
    saltReduction: 0.35,
    canopyM2: 0,
    summerElectricitySavedKWh: 0,
    solarKWh: 0,
    extraWinterHeatKWh: 0,
    treeCarbonKg: 0,
  },
} satisfies Record<string, Intervention>;
export type Tool = keyof typeof tools;
export function eligible(tool: Tool, use: LandUse) {
  return (tools[tool].eligible as readonly LandUse[]).includes(use);
}
const districts = {
  speers: {
    name: "Speers Road & GO Industrial",
    watershed: "Sixteen Mile Creek",
    mix: [
      "dark_roof",
      "asphalt_lot",
      "dark_roof",
      "vacant_lot",
      "housing",
      "park",
    ],
  },
  hurontario: {
    name: "Mississauga City Centre & Hurontario",
    watershed: "Cooksville Creek",
    mix: [
      "housing",
      "asphalt_lot",
      "dark_roof",
      "housing",
      "park",
      "transit_hub",
    ],
  },
  lakeshore: {
    name: "Clarkson–Port Credit Lakeshore",
    watershed: "Lake Ontario shoreline",
    mix: [
      "park",
      "housing",
      "vacant_lot",
      "asphalt_lot",
      "dark_roof",
      "housing",
    ],
  },
} as const;
export type District = keyof typeof districts;
export { districts };
export function parcels(district: District) {
  const preset = districts[district];
  return Array.from({ length: 96 }, (_, i) => {
    const row = Math.floor(i / 12),
      col = i % 12;
    let use: LandUse = preset.mix[(col + row * 2 + Math.floor(col / 4)) % 6];
    if (row === 3 || col === 7) use = "arterial_road";
    if (i === 19 || i === 76) use = "transit_hub";
    if (i === 60) use = "school";
    const watershed =
      district === "lakeshore" && col >= 8 ? "Credit River" : preset.watershed;
    const vulnerability =
      use === "school" ||
      use === "transit_hub" ||
      (i === 89 && use === "housing")
        ? 5
        : use === "housing"
          ? 4
          : 2;
    return {
      id: "p" + i,
      row,
      col,
      use,
      areaM2: 400,
      watershed,
      vulnerability,
    };
  });
}
