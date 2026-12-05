import { districts, parcels } from "./data.ts";
import type { District, LandUse, Tool } from "./data.ts";
import type { Plan } from "./engine.ts";

export const SITE_WIDTH_M = 240; // 12 cols * 20 m
export const SITE_DEPTH_M = 160; // 8 rows * 20 m
export const PARCEL_SIZE_M = 20;

export type DistrictTopoMeta = {
  district: District;
  municipality: string;
  corridorName: string;
  watersheds: readonly string[];
  realElevationDatumM: number; // m above sea level (ASL) corresponding to local y = 0
  waterLevelLocalM: number;
  reliefScaleDefault: number;
  contourIntervalM: number;
  centerLatLon: readonly [number, number];
  topographicNote: string;
};

export const DISTRICT_TOPO_META: Record<District, DistrictTopoMeta> = {
  speers: {
    district: "speers",
    municipality: "Oakville, ON",
    corridorName: districts.speers.name,
    watersheds: ["Sixteen Mile Creek"],
    realElevationDatumM: 94.0,
    waterLevelLocalM: 0.9,
    reliefScaleDefault: 1.0,
    contourIntervalM: 1.0,
    centerLatLon: [43.4485, -79.6872],
    topographicNote:
      "Glacial till plain sloping west into the Sixteen Mile Creek ravine with a southern rail corridor embankment and flat industrial warehouse pads.",
  },
  hurontario: {
    district: "hurontario",
    municipality: "Mississauga, ON",
    corridorName: districts.hurontario.name,
    watersheds: ["Cooksville Creek"],
    realElevationDatumM: 155.0,
    waterLevelLocalM: 0.4,
    reliefScaleDefault: 1.0,
    contourIntervalM: 1.0,
    centerLatLon: [43.589, -79.6441],
    topographicNote:
      "Peel Plain urban ridge along the Hurontario LRT spine draining southeast toward the Cooksville Creek headwater swale.",
  },
  lakeshore: {
    district: "lakeshore",
    municipality: "Mississauga, ON",
    corridorName: districts.lakeshore.name,
    watersheds: ["Lake Ontario shoreline", "Credit River"],
    realElevationDatumM: 74.8,
    waterLevelLocalM: 0.35,
    reliefScaleDefault: 1.0,
    contourIntervalM: 1.0,
    centerLatLon: [43.5498, -79.5855],
    topographicNote:
      "Lake Ontario shoreline bluff stepping down to the water table on the south edge, cut along the east flank by the Credit River valley.",
  },
};

export type TopoOptions = {
  cols?: number;
  rows?: number;
  reliefScale?: number;
  contourIntervalM?: number;
  edits?: Readonly<Record<string, Tool>>;
};

export type ContourSegment = {
  elevationM: number;
  realElevationM: number;
  major: boolean;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
};

export type BuildingVolume = {
  parcelId: string;
  use: LandUse;
  min: { x: number; z: number };
  max: { x: number; z: number };
  baseY: number;
  height: number;
  tool?: Tool;
};

export type TreeVolume = {
  parcelId: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  centerHeight: number;
  kind: "existing" | "proposed";
};

export type ParcelTopography = {
  parcelId: string;
  row: number;
  col: number;
  use: LandUse;
  watershed: string;
  centerX: number;
  centerZ: number;
  minElevM: number;
  maxElevM: number;
  meanElevM: number;
  meanRealElevM: number;
  slopePct: number;
  flowDir: { x: number; z: number };
  tool?: Tool;
};

export type TopographicModel = {
  district: District;
  meta: DistrictTopoMeta;
  dimensionsM: { width: number; depth: number; parcelSize: number };
  grid: {
    cols: number;
    rows: number;
    stepX: number;
    stepZ: number;
    elevations: number[];
    minElevM: number;
    maxElevM: number;
    minRealElevM: number;
    maxRealElevM: number;
  };
  mesh: {
    positions: number[];
    normals: number[];
    colors: number[];
    indices: number[];
  };
  contours: ContourSegment[];
  waterBodies: {
    name: string;
    waterLevelLocalM: number;
    waterLevelRealM: number;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  }[];
  buildings: BuildingVolume[];
  trees: TreeVolume[];
  parcels: ParcelTopography[];
};

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes local terrain elevation (metres above local site datum) at world coordinates (x, z),
 * where x in [-120, 120] (+x is east) and z in [-80, 80] (-z is north, +z is south).
 */
export function sampleDistrictElevation(
  district: District,
  x: number,
  z: number,
  reliefScale = 1.0,
): number {
  const u = x / (SITE_WIDTH_M * 0.5); // [-1, 1]
  const v = z / (SITE_DEPTH_M * 0.5); // [-1, 1]
  let h = 0;

  if (district === "speers") {
    // Oakville Speers Rd & GO Industrial -> Sixteen Mile Creek valley on the west (-x, -z)
    const eastRise = (u + 1) * 2.25;
    const creekChannel =
      -3.8 * Math.exp(-Math.pow((u + 0.72) / 0.34, 2) - Math.pow((v + 0.15) / 0.85, 2));
    const railEmbankment = 1.65 * smoothstep(0.45, 0.92, v);
    const tillUndulation =
      0.75 * Math.sin(u * 2.4 + 0.4) * Math.cos(v * 2.1) +
      0.35 * Math.sin(u * 5.2 - v * 3.7);
    // Flatten industrial roof/lot bench slightly along mid-belt
    const bench = 4.2 + eastRise + creekChannel + railEmbankment + tillUndulation;
    h = Math.max(0.2, bench);
  } else if (district === "hurontario") {
    // Mississauga City Centre & Hurontario -> central transit ridge draining SE to Cooksville Creek
    const hurontarioRidge =
      2.6 * Math.exp(-Math.pow((u - 0.14) / 0.48, 2)) + 0.8 * (1 - v);
    const cooksvilleSwale =
      -3.4 * Math.exp(-Math.pow((u - 0.68) / 0.42, 2) - Math.pow((v - 0.65) / 0.45, 2));
    const urbanTerrace =
      0.55 * Math.sin(u * 2.8) * Math.sin(v * 2.4) +
      0.3 * Math.cos(u * 4.5 + v * 3.1);
    h = Math.max(0.15, 5.4 + hurontarioRidge + cooksvilleSwale + urbanTerrace);
  } else {
    // Clarkson–Port Credit Lakeshore -> Lake Ontario glacial bluff sloping south (+v) + Credit River east (u > 0.35)
    const northBluff = 8.4 * smoothstep(0.88, -0.75, v);
    const creditRiverValley =
      -4.6 *
      smoothstep(0.22, 0.78, u) *
      Math.exp(-Math.pow((u - 0.78) / 0.32, 2));
    const shorelineShelf =
      0.65 * Math.sin(u * 3.1 + 0.9) * Math.cos(v * 2.2) +
      0.28 * Math.sin(u * 6.0 - v * 4.2);
    h = Math.max(-0.4, 0.75 + northBluff + creditRiverValley + shorelineShelf);
  }

  // Apply gentle bioswale / grading modulation scaled around site mean
  return Number((h * reliefScale).toFixed(3));
}

function elevationColor(district: District, elev: number, minE: number, maxE: number): [number, number, number] {
  const t = clamp((elev - minE) / Math.max(0.5, maxE - minE), 0, 1);
  if (district === "lakeshore" && elev <= DISTRICT_TOPO_META.lakeshore.waterLevelLocalM + 0.15) {
    return [0.58, 0.75, 0.75]; // shoreline wetland/gravel
  }
  if (t < 0.35) {
    const k = t / 0.35;
    return [0.46 + k * 0.16, 0.66 + k * 0.11, 0.47 + k * 0.08];
  }
  if (t < 0.72) {
    const k = (t - 0.35) / 0.37;
    return [0.62 + k * 0.18, 0.77 + k * 0.03, 0.55 - k * 0.04];
  }
  const k = (t - 0.72) / 0.28;
  return [0.80 + k * 0.06, 0.80 - k * 0.07, 0.51 + k * 0.05];
}

function buildingHeightForUse(use: LandUse, row: number, col: number, district: District): number {
  if (use === "dark_roof") {
    if (district === "hurontario") return 18 + ((row * 3 + col * 5) % 4) * 6;
    return 8.5 + ((row + col) % 3) * 2.5;
  }
  if (use === "housing") {
    if (district === "hurontario") return 12 + ((row + col * 2) % 3) * 4;
    return 7 + ((row + col) % 2) * 2.5;
  }
  if (use === "school") return 10.5;
  if (use === "transit_hub") return 6.5;
  return 0;
}

export function buildTopographicModel(
  districtOrPlan: District | Plan,
  options: TopoOptions = {},
): TopographicModel {
  const district: District =
    typeof districtOrPlan === "string" ? districtOrPlan : districtOrPlan.district;
  const edits: Readonly<Record<string, Tool>> =
    typeof districtOrPlan === "string" ? options.edits ?? {} : options.edits ?? districtOrPlan.edits;

  const meta = DISTRICT_TOPO_META[district];
  const cols = clamp(Math.round(options.cols ?? 49), 13, 97);
  const rows = clamp(Math.round(options.rows ?? 33), 9, 65);
  const reliefScale = clamp(options.reliefScale ?? meta.reliefScaleDefault, 0.25, 3.0);
  const contourIntervalM = clamp(options.contourIntervalM ?? meta.contourIntervalM, 0.25, 5.0);

  const halfW = SITE_WIDTH_M * 0.5;
  const halfD = SITE_DEPTH_M * 0.5;
  const stepX = SITE_WIDTH_M / (cols - 1);
  const stepZ = SITE_DEPTH_M / (rows - 1);

  const parcelList = parcels(district);
  const elevations = new Array<number>(cols * rows);
  let minElevM = Infinity;
  let maxElevM = -Infinity;

  for (let r = 0; r < rows; r++) {
    const z = -halfD + r * stepZ;
    for (let c = 0; c < cols; c++) {
      const x = -halfW + c * stepX;
      let y = sampleDistrictElevation(district, x, z, reliefScale);

      // Local grading depression for bioswale interventions
      const pCol = clamp(Math.floor((x + halfW) / PARCEL_SIZE_M), 0, 11);
      const pRow = clamp(Math.floor((z + halfD) / PARCEL_SIZE_M), 0, 7);
      const parcel = parcelList[pRow * 12 + pCol];
      if (edits[parcel.id] === "bioswale") {
        const cx = -halfW + (pCol + 0.5) * PARCEL_SIZE_M;
        const cz = -halfD + (pRow + 0.5) * PARCEL_SIZE_M;
        const dist = Math.hypot(x - cx, z - cz);
        y -= 0.75 * Math.max(0, 1 - dist / 9.5);
      }

      const idx = r * cols + c;
      elevations[idx] = Number(y.toFixed(3));
      if (y < minElevM) minElevM = y;
      if (y > maxElevM) maxElevM = y;
    }
  }

  // Build vertex positions, normals, colors & triangle indices
  const positions = new Array<number>(cols * rows * 3);
  const normals = new Array<number>(cols * rows * 3);
  const colors = new Array<number>(cols * rows * 3);

  for (let r = 0; r < rows; r++) {
    const z = -halfD + r * stepZ;
    for (let c = 0; c < cols; c++) {
      const x = -halfW + c * stepX;
      const idx = r * cols + c;
      const y = elevations[idx];
      positions[idx * 3] = Number(x.toFixed(2));
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = Number(z.toFixed(2));

      const cl = Math.max(0, c - 1);
      const cr = Math.min(cols - 1, c + 1);
      const ru = Math.max(0, r - 1);
      const rd = Math.min(rows - 1, r + 1);
      const dhdx = (elevations[r * cols + cr] - elevations[r * cols + cl]) / ((cr - cl) * stepX);
      const dhdz = (elevations[rd * cols + c] - elevations[ru * cols + c]) / ((rd - ru) * stepZ);
      let nx = -dhdx;
      let ny = 1;
      let nz = -dhdz;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      normals[idx * 3] = Number(nx.toFixed(4));
      normals[idx * 3 + 1] = Number(ny.toFixed(4));
      normals[idx * 3 + 2] = Number(nz.toFixed(4));

      const [crCol, cgCol, cbCol] = elevationColor(district, y, minElevM, maxElevM);
      colors[idx * 3] = Number(crCol.toFixed(3));
      colors[idx * 3 + 1] = Number(cgCol.toFixed(3));
      colors[idx * 3 + 2] = Number(cbCol.toFixed(3));
    }
  }

  const indices: number[] = [];
  const contours: ContourSegment[] = [];
  const firstContour = Math.ceil(minElevM / contourIntervalM) * contourIntervalM;

  function emitContoursForTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
  ) {
    const tMin = Math.min(ay, by, cy);
    const tMax = Math.max(ay, by, cy);
    if (tMax - tMin < 1e-4) return;
    const verts = [
      [ax, ay, az],
      [bx, by, bz],
      [cx, cy, cz],
    ];
    for (let lv = firstContour; lv <= tMax + 1e-5; lv += contourIntervalM) {
      if (lv < tMin - 1e-5) continue;
      const hits: [number, number, number][] = [];
      for (let e = 0; e < 3; e++) {
        const v1 = verts[e];
        const v2 = verts[(e + 1) % 3];
        const d1 = v1[1] - lv;
        const d2 = v2[1] - lv;
        if ((d1 <= 0 && d2 > 0) || (d2 <= 0 && d1 > 0)) {
          const t = (lv - v1[1]) / (v2[1] - v1[1]);
          hits.push([
            Number((v1[0] + (v2[0] - v1[0]) * t).toFixed(2)),
            Number(lv.toFixed(3)),
            Number((v1[2] + (v2[2] - v1[2]) * t).toFixed(2)),
          ]);
        }
      }
      if (hits.length === 2) {
        const roundedLv = Number(lv.toFixed(2));
        const major = Math.abs(Math.round(roundedLv / (contourIntervalM * 2)) * (contourIntervalM * 2) - roundedLv) < 0.02;
        contours.push({
          elevationM: roundedLv,
          realElevationM: Number((meta.realElevationDatumM + roundedLv).toFixed(2)),
          major,
          ax: hits[0][0],
          ay: hits[0][1],
          az: hits[0][2],
          bx: hits[1][0],
          by: hits[1][1],
          bz: hits[1][2],
        });
      }
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i00 = r * cols + c;
      const i10 = i00 + 1;
      const i01 = i00 + cols;
      const i11 = i01 + 1;
      indices.push(i00, i01, i11, i00, i11, i10);

      emitContoursForTri(
        positions[i00 * 3], positions[i00 * 3 + 1], positions[i00 * 3 + 2],
        positions[i01 * 3], positions[i01 * 3 + 1], positions[i01 * 3 + 2],
        positions[i11 * 3], positions[i11 * 3 + 1], positions[i11 * 3 + 2],
      );
      emitContoursForTri(
        positions[i00 * 3], positions[i00 * 3 + 1], positions[i00 * 3 + 2],
        positions[i11 * 3], positions[i11 * 3 + 1], positions[i11 * 3 + 2],
        positions[i10 * 3], positions[i10 * 3 + 1], positions[i10 * 3 + 2],
      );
    }
  }

  // Derive per-parcel topography, 3D building footprints, and trees seated on terrain
  const buildings: BuildingVolume[] = [];
  const trees: TreeVolume[] = [];
  const parcelTopos: ParcelTopography[] = [];

  for (const p of parcelList) {
    const cx = -halfW + (p.col + 0.5) * PARCEL_SIZE_M;
    const cz = -halfD + (p.row + 0.5) * PARCEL_SIZE_M;
    const tool = edits[p.id];

    // Sample 3x3 points inside parcel
    let pMin = Infinity;
    let pMax = -Infinity;
    let pSum = 0;
    let sCount = 0;
    for (let sz = -6; sz <= 6; sz += 6) {
      for (let sx = -6; sx <= 6; sx += 6) {
        const y = sampleDistrictElevation(district, cx + sx, cz + sz, reliefScale);
        if (y < pMin) pMin = y;
        if (y > pMax) pMax = y;
        pSum += y;
        sCount++;
      }
    }
    const meanElevM = Number((pSum / sCount).toFixed(2));
    const hL = sampleDistrictElevation(district, cx - 5, cz, reliefScale);
    const hR = sampleDistrictElevation(district, cx + 5, cz, reliefScale);
    const hU = sampleDistrictElevation(district, cx, cz - 5, reliefScale);
    const hD = sampleDistrictElevation(district, cx, cz + 5, reliefScale);
    const dhdx = (hR - hL) / 10;
    const dhdz = (hD - hU) / 10;
    const slopePct = Number((Math.hypot(dhdx, dhdz) * 100).toFixed(1));
    const fLen = Math.hypot(dhdx, dhdz) || 1;
    const flowDir = {
      x: Number((-dhdx / fLen).toFixed(3)),
      z: Number((-dhdz / fLen).toFixed(3)),
    };

    parcelTopos.push({
      parcelId: p.id,
      row: p.row,
      col: p.col,
      use: p.use,
      watershed: p.watershed,
      centerX: cx,
      centerZ: cz,
      minElevM: Number(pMin.toFixed(2)),
      maxElevM: Number(pMax.toFixed(2)),
      meanElevM,
      meanRealElevM: Number((meta.realElevationDatumM + meanElevM).toFixed(2)),
      slopePct,
      flowDir,
      ...(tool ? { tool } : {}),
    });

    const bHeight = buildingHeightForUse(p.use, p.row, p.col, district);
    if (bHeight > 0) {
      const margin = p.use === "dark_roof" ? 2.5 : 4.0;
      buildings.push({
        parcelId: p.id,
        use: p.use,
        min: { x: cx - (10 - margin), z: cz - (10 - margin) },
        max: { x: cx + (10 - margin), z: cz + (10 - margin) },
        baseY: meanElevM,
        height: bHeight,
        ...(tool ? { tool } : {}),
      });
    }

    if (p.use === "park") {
      trees.push({
        parcelId: p.id,
        x: cx - 3.5,
        y: sampleDistrictElevation(district, cx - 3.5, cz + 2, reliefScale),
        z: cz + 2,
        radius: 4.2,
        centerHeight: 6.0,
        kind: "existing",
      });
    }
    if (tool === "native_canopy") {
      trees.push({
        parcelId: p.id,
        x: cx + 2.5,
        y: sampleDistrictElevation(district, cx + 2.5, cz - 2.5, reliefScale),
        z: cz - 2.5,
        radius: 4.8,
        centerHeight: 6.5,
        kind: "proposed",
      });
    }
  }

  const waterBodies = [
    {
      name:
        district === "lakeshore"
          ? "Lake Ontario & Credit River Mouth"
          : district === "speers"
            ? "Sixteen Mile Creek Channel"
            : "Cooksville Creek Swale",
      waterLevelLocalM: Number((meta.waterLevelLocalM * reliefScale).toFixed(2)),
      waterLevelRealM: Number((meta.realElevationDatumM + meta.waterLevelLocalM * reliefScale).toFixed(2)),
      bounds: { minX: -halfW, maxX: halfW, minZ: -halfD, maxZ: halfD },
    },
  ];

  return {
    district,
    meta,
    dimensionsM: {
      width: SITE_WIDTH_M,
      depth: SITE_DEPTH_M,
      parcelSize: PARCEL_SIZE_M,
    },
    grid: {
      cols,
      rows,
      stepX: Number(stepX.toFixed(3)),
      stepZ: Number(stepZ.toFixed(3)),
      elevations,
      minElevM: Number(minElevM.toFixed(2)),
      maxElevM: Number(maxElevM.toFixed(2)),
      minRealElevM: Number((meta.realElevationDatumM + minElevM).toFixed(2)),
      maxRealElevM: Number((meta.realElevationDatumM + maxElevM).toFixed(2)),
    },
    mesh: {
      positions,
      normals,
      colors,
      indices,
    },
    contours,
    waterBodies,
    buildings,
    trees,
    parcels: parcelTopos,
  };
}

/**
 * Exports the terrain mesh and extruded building volumes in standard Wavefront .OBJ format
 * so the Oakville–Mississauga 3D model can be opened in Blender, Three.js OBJLoader, or CAD tools.
 */
export function exportTopographyObj(model: TopographicModel): string {
  const lines: string[] = [
    `# Groveform CanopyGrid 3D Topographic Model`,
    `# District: ${model.meta.corridorName} (${model.meta.municipality})`,
    `# Datum: ${model.meta.realElevationDatumM} m ASL`,
    `o terrain_${model.district}`,
  ];

  const { positions, normals, indices } = model.mesh;
  for (let i = 0; i < positions.length; i += 3) {
    lines.push(`v ${positions[i]} ${positions[i + 1]} ${positions[i + 2]}`);
  }
  for (let i = 0; i < normals.length; i += 3) {
    lines.push(`vn ${normals[i]} ${normals[i + 1]} ${normals[i + 2]}`);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] + 1;
    const b = indices[i + 1] + 1;
    const c = indices[i + 2] + 1;
    lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
  }

  let vOffset = positions.length / 3;
  for (const b of model.buildings) {
    lines.push(`o building_${b.parcelId}_${b.use}`);
    const y0 = b.baseY;
    const y1 = Number((b.baseY + b.height).toFixed(3));
    const verts = [
      [b.min.x, y0, b.min.z],
      [b.max.x, y0, b.min.z],
      [b.max.x, y0, b.max.z],
      [b.min.x, y0, b.max.z],
      [b.min.x, y1, b.min.z],
      [b.max.x, y1, b.min.z],
      [b.max.x, y1, b.max.z],
      [b.min.x, y1, b.max.z],
    ];
    for (const [vx, vy, vz] of verts) lines.push(`v ${vx} ${vy} ${vz}`);
    const faces = [
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 4, 8, 7],
      [4, 1, 5, 8],
      [5, 6, 7, 8],
    ];
    for (const [f1, f2, f3, f4] of faces) {
      lines.push(`f ${vOffset + f1} ${vOffset + f2} ${vOffset + f3} ${vOffset + f4}`);
    }
    vOffset += 8;
  }

  return lines.join("\n") + "\n";
}
