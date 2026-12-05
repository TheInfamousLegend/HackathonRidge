// Coordinates are metre offsets from NAD83 / UTM zone 17N, with +z south.
export const WIDTH = 850,
  DEPTH = 560;
export function elevation(grid, x, z) {
  const u = Math.max(
    0,
    Math.min(grid[0].length - 1, (x / WIDTH + 0.5) * (grid[0].length - 1)),
  );
  const v = Math.max(
    0,
    Math.min(grid.length - 1, (z / DEPTH + 0.5) * (grid.length - 1)),
  );
  const i = Math.floor(u),
    j = Math.floor(v),
    i1 = Math.min(i + 1, grid[0].length - 1),
    j1 = Math.min(j + 1, grid.length - 1);
  return (
    (1 - (v - j)) * ((1 - (u - i)) * grid[j][i] + (u - i) * grid[j][i1]) +
    (v - j) * ((1 - (u - i)) * grid[j1][i] + (u - i) * grid[j1][i1])
  );
}
export function inside(rings, x, z) {
  let hit = false;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, az] = ring[i],
        [bx, bz] = ring[j];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax)
        hit = !hit;
    }
  return hit;
}
export function prepare(data) {
  return data.buildings.map((b) => {
    const coords = b.rings.flat(),
      xs = coords.map((p) => p[0]),
      zs = coords.map((p) => p[1]);
    const bounds = [
      Math.min(...xs),
      Math.min(...zs),
      Math.max(...xs),
      Math.max(...zs),
    ];
    const x = (bounds[0] + bounds[2]) / 2,
      z = (bounds[1] + bounds[3]) / 2;
    const base = elevation(data.dem, x, z);
    return { ...b, x, z, bounds, base, roof: base + (b.height ?? 6) };
  });
}
// Parallel rays cast due south at local solar noon on the 15th of each month.
// Each footprint is sampled on a 5 × 5 lattice. Test ray height at wall crossings.
export function rankRoofs(buildings, month) {
  const day = (Date.UTC(2022, month, 15) - Date.UTC(2022, 0, 0)) / 86400000;
  const declination = 23.44 * Math.sin((2 * Math.PI * (284 + day)) / 365);
  const slope = Math.tan(((90 - 43.44 + declination) * Math.PI) / 180);
  return buildings
    .map((b) => {
      const [west, north, east, south] = b.bounds;
      const blockers = buildings.filter(
        (q) =>
          q !== b &&
          q.roof > b.roof &&
          q.bounds[2] >= west &&
          q.bounds[0] <= east &&
          q.bounds[3] > north &&
          q.bounds[1] < south + (q.roof - b.roof) / slope,
      );
      let samples = 0,
        sunny = 0;
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++) {
          const x = west + ((i + 0.5) * (east - west)) / 5,
            z = north + ((j + 0.5) * (south - north)) / 5;
          if (!inside(b.rings, x, z)) continue;
          samples++;
          const blocked = blockers.some((q) =>
            q.rings.some((r) =>
              r.some(([a, c], k) => {
                const [d, e] = r[(k + 1) % r.length];
                if (a > x === d > x) return false;
                const distance = c + ((x - a) * (e - c)) / (d - a) - z;
                return distance > 0 && distance * slope < q.roof - b.roof;
              }),
            ),
          );
          if (!blocked) sunny++;
        }
      return {
        b,
        exposure: samples ? sunny / samples : null,
        area: samples ? (b.area * sunny) / samples : 0,
      };
    })
    .sort((a, b) => b.area - a.area || a.b.id - b.b.id);
}
