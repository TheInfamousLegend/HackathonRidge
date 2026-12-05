const MAX_COORDINATE = 10000;

function number(value, name, min, max) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new TypeError(`${name} must be a number between ${min} and ${max}`);
  }
  return value;
}

function point(value, name) {
  return {
    x: number(value?.x, `${name}.x`, -MAX_COORDINATE, MAX_COORDINATE),
    z: number(value?.z, `${name}.z`, -MAX_COORDINATE, MAX_COORDINATE)
  };
}

function list(values, name, min, max, parse) {
  if (!Array.isArray(values) || values.length < min || values.length > max) {
    throw new TypeError(`${name} must be an array with ${min} to ${max} entries`);
  }
  return values.map((value, index) => parse(value, `${name}[${index}]`));
}

function building(value, name) {
  return {
    min: point(value?.min, `${name}.min`),
    max: {
      x: number(value?.max?.x, `${name}.max.x`, -MAX_COORDINATE, MAX_COORDINATE),
      z: number(value?.max?.z, `${name}.max.z`, -MAX_COORDINATE, MAX_COORDINATE),
      y: number(value?.height, `${name}.height`, 0.01, MAX_COORDINATE)
    }
  };
}

function canopy(value, name) {
  const radius = number(value?.radius, `${name}.radius`, 0.01, MAX_COORDINATE);
  return {
    ...point(value, name),
    radius,
    y: number(value?.centerHeight, `${name}.centerHeight`, radius, MAX_COORDINATE)
  };
}

function rayHitsBuilding(sample, sun, box) {
  let enter = 0;
  let leave = Infinity;
  for (const axis of ['x', 'y', 'z']) {
    const low = axis === 'y' ? 0 : box.min[axis];
    const high = box.max[axis];
    if (Math.abs(sun[axis]) < 1e-12) {
      if (sample[axis] < low || sample[axis] > high) return false;
      continue;
    }
    const first = (low - sample[axis]) / sun[axis];
    const second = (high - sample[axis]) / sun[axis];
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
    if (enter > leave) return false;
  }
  return leave > 0;
}

function rayHitsCanopy(sample, sun, tree) {
  const dx = tree.x - sample.x;
  const dy = tree.y - sample.y;
  const dz = tree.z - sample.z;
  const distance = Math.max(0, dx * sun.x + dy * sun.y + dz * sun.z);
  return Math.hypot(dx - distance * sun.x, dy - distance * sun.y, dz - distance * sun.z) <= tree.radius;
}

export function compareShade(input) {
  const radians = Math.PI / 180;
  const azimuth = number(input?.sun?.azimuthDeg, 'sun.azimuthDeg', 0, 360) * radians;
  const elevation = number(input?.sun?.elevationDeg, 'sun.elevationDeg', 0.01, 90) * radians;
  const sunDirection = {
    x: Math.sin(azimuth) * Math.cos(elevation),
    y: Math.sin(elevation),
    z: -Math.cos(azimuth) * Math.cos(elevation)
  };
  const buildings = list(input?.buildings ?? [], 'buildings', 0, 100, building);
  for (const { min, max } of buildings) {
    if (min.x >= max.x || min.z >= max.z) throw new TypeError('Building max must exceed min on x and z');
  }
  const existingTrees = list(input?.existingTrees ?? [], 'existingTrees', 0, 100, canopy);
  const proposedTrees = list(input?.proposedTrees ?? [], 'proposedTrees', 0, 100, canopy);
  const samples = list(input?.samples, 'samples', 1, 5000, point);
  let baselineCount = 0;
  let proposalCount = 0;
  const sampleResults = samples.map(point => {
    const sample = { ...point, y: 0 };
    const baselineShaded = buildings.some(box => rayHitsBuilding(sample, sunDirection, box))
      || existingTrees.some(tree => rayHitsCanopy(sample, sunDirection, tree));
    const proposalShaded = baselineShaded || proposedTrees.some(tree => rayHitsCanopy(sample, sunDirection, tree));
    baselineCount += Number(baselineShaded);
    proposalCount += Number(proposalShaded);
    return { ...point, baselineShaded, proposalShaded };
  });
  const coverage = count => Number((100 * count / samples.length).toFixed(2));
  return {
    sunDirection,
    sampleCount: samples.length,
    baseline: { shadedCount: baselineCount, shadePercent: coverage(baselineCount) },
    proposal: { shadedCount: proposalCount, shadePercent: coverage(proposalCount) },
    addedShadePercentagePoints: coverage(proposalCount - baselineCount),
    samples: sampleResults
  };
}
