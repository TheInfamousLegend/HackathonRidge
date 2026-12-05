import { prepare, rankRoofs } from "./model.js";

const months = Array.from({ length: 12 }, (_, m) =>
  new Date(2022, m, 15).toLocaleString("en-CA", { month: "long" }),
);
const fmt = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 0 });
let dataset;
const readings = (n) => n.toFixed(1) + " °C";

export function openAtlas(main) {
  let disposed = false,
    scene = null;
  main.innerHTML = `
  <section class="atlas-head"><div><small>OAKVILLE / SITE SURVEY</small><h1>Speers Road <span>/</span> Kerr Street</h1></div><a href="#planner">Open scenario planner</a></section>
  <section class="atlas-work">
    <div class="atlas-map"><div class="atlas-tools" aria-label="Map controls">
      <button data-cmd="orbit" aria-pressed="true">Orbit</button><button data-cmd="pan" aria-pressed="false">Pan</button>
      <button data-cmd="top">Top view</button><button data-cmd="reset">Fit site</button><button data-cmd="in" aria-label="Zoom in">+</button><button data-cmd="out" aria-label="Zoom out">−</button>
      <label><input type="checkbox" data-trees checked> Trees</label></div>
      <div class="atlas-canvas"><p role="status">Loading municipal survey…</p></div>
      <div class="atlas-caption"><span>Drag to navigate · Scroll or pinch to zoom · Select a roof to inspect</span><span>850 × 560 m · UTM 17N</span></div>
    </div>
    <aside class="atlas-side">
      <section><div class="atlas-label">Station climate</div><label>Month <select data-month></select></label>
      <div class="atlas-temp"></div><p data-observed></p><div class="atlas-profile" aria-label="Monthly average temperature"></div>
      <small>Oakville TWN · ECCC station 6155750 · historical air temperature</small></section>
      <section><div class="atlas-label">Building inspector</div><label>Footprint <select data-building></select></label>
      <dl class="atlas-facts"></dl><button data-focus>Focus roof</button> <button data-recommend>Find highest sunlit roof area</button>
      <p class="atlas-reason" role="status"></p>
      <details class="atlas-trial"><summary>Test a reflective finish</summary>
      <label>Proposed reflectance <input data-reflect type="range" min="0.2" max="0.85" step="0.05" value="0.65"></label>
      <output data-load></output><p>Instantaneous reduction in absorbed sunlight on the estimated sunlit roof, assuming an existing reflectance of 0.20 and 600 W/m² incident sunlight. This scenario estimates radiant power, not air temperature or energy savings.</p></details>
      <details><summary>How roof screening works</summary><p>The screen ranks footprints by estimated sunlit area. It samples up to 25 points per roof and traces rays toward local solar noon on the 15th of the selected month. Neighboring buildings can block sunlight. Roofs are modeled as flat. Trees, cloud cover and structural suitability are outside this calculation.</p></details></section>
    </aside>
  </section>
  <details class="atlas-sources"><summary>Map sources and accuracy</summary><p>Town of Oakville building outlines, matched 3D extents, road and rail centerlines, contour elevations and existing public tree inventory. Dates and coverage vary by layer. Unmatched roofs use a 6 m display height. Ground elevations are interpolated from contours. This site survey is independent of the scenario planner’s illustrative parcels.</p>
  <p><a href="https://services5.arcgis.com/QJebCdoMf4PF8fJP/arcgis/rest/services/Building_Footprints/FeatureServer">Building footprints</a> · <a href="https://services5.arcgis.com/QJebCdoMf4PF8fJP/arcgis/rest/services/Buildings3D/FeatureServer">3D buildings</a> · <a href="https://services5.arcgis.com/QJebCdoMf4PF8fJP/arcgis/rest/services/Contours/FeatureServer">Contours</a> · <a href="https://maps.oakville.ca/oakgis/rest/services/SBS/Road_Segments/FeatureServer">Roads</a> · <a href="https://services5.arcgis.com/QJebCdoMf4PF8fJP/arcgis/rest/services/Railroads/FeatureServer">Rail</a> · <a href="https://maps.oakville.ca/oakgis/rest/services/PGIS_BULK/Parks_Tree_Forestry/FeatureServer">Trees</a> · <a href="https://api.weather.gc.ca/collections/climate-daily/items?CLIMATE_IDENTIFIER=6155750&amp;datetime=2022-01-01/2022-12-31&amp;f=json">Daily station observations</a></p></details>`;
  const find = (s) => main.querySelector(s);
  const host = find(".atlas-canvas");
  async function load() {
    const response = dataset
      ? null
      : await fetch(new URL("speers.json", import.meta.url));
    if (response && !response.ok) throw Error("Site data unavailable");
    dataset ??= await response.json();
    if (disposed) return;
    const data = dataset,
      buildings = prepare(data);
    const buildingInput = find("[data-building]"),
      monthInput = find("[data-month]");
    for (const m of months) monthInput.add(new Option(m));
    for (const b of buildings.slice().sort((a, b) => a.id - b.id))
      buildingInput.add(new Option("Building " + b.id, b.id));
    let month = 6,
      ranking = rankRoofs(buildings, month),
      chosen = ranking[0].b.id,
      recommendedMode = false;
    function inspect(id, recommended = false) {
      chosen = id;
      recommendedMode = recommended;
      buildingInput.value = String(id);
      scene?.select(id);
      const item = ranking.find((r) => r.b.id === id),
        facts = find(".atlas-facts");
      facts.replaceChildren();
      for (const [k, v] of [
        ["Footprint area", fmt.format(item.b.area) + " m²"],
        [
          "Building height",
          item.b.height ? item.b.height + " m · GIS match" : "6 m · assumed",
        ],
        [
          "Sunlit roof estimate",
          item.exposure === null
            ? "Insufficient samples"
            : fmt.format(item.area) + " m²",
        ],
      ]) {
        const term = document.createElement("dt"),
          value = document.createElement("dd");
        term.textContent = k;
        value.textContent = v;
        facts.append(term, value);
      }
      const trial = () => {
        const value = Number(find("[data-reflect]").value);
        find("[data-load]").textContent =
          item.exposure === null
            ? "Insufficient samples"
            : Math.round(value * 100) +
              "% reflectance · " +
              fmt.format((item.area * 600 * (value - 0.2)) / 1000) +
              " kW less absorbed";
      };
      find("[data-reflect]").oninput = trial;
      trial();
      find("[data-focus]").onclick = () => scene?.focus(id);
      find(".atlas-reason").textContent = recommended
        ? "Ranked first of " +
          buildings.length +
          " mapped footprints for " +
          months[month] +
          " noon conditions."
        : "Selected roof highlighted in amber.";
    }
    const profile = find(".atlas-profile");
    data.weather.forEach((v, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.title = months[i] + " · " + readings(v.reference);
      b.setAttribute("aria-label", b.title);
      b.style.setProperty("--bar", 16 + (v.reference + 8) * 1.4 + "px");
      b.textContent = months[i][0];
      b.onclick = () => change(i);
      profile.append(b);
    });
    function weather() {
      monthInput.selectedIndex = month;
      const r = data.weather[month];
      find(".atlas-temp").textContent = readings(r.reference);
      find("[data-observed]").textContent =
        "2013–2022 average · " +
        r.years +
        " complete " +
        months[month] +
        " records. In 2022: " +
        readings(r.mean) +
        " across " +
        r.days +
        " days.";
      Array.from(profile.children).forEach((b, i) => {
        b.setAttribute("aria-pressed", String(i === month));
      });
      scene?.month(month);
    }
    function change(i) {
      month = i;
      ranking = rankRoofs(buildings, i);
      weather();
      inspect(chosen, recommendedMode && ranking[0].b.id === chosen);
    }
    monthInput.onchange = () => change(monthInput.selectedIndex);
    buildingInput.onchange = () => inspect(Number(buildingInput.value));
    find("[data-recommend]").onclick = () => inspect(ranking[0].b.id, true);
    const { createMap } = await import("./map.js");
    if (disposed) return;
    host.replaceChildren();
    try {
      scene = createMap(host, data, buildings, inspect);
    } catch (err) {
      host.textContent =
        "3D rendering requires WebGL. Building records and station temperatures are available in the inspector.";
      main
        .querySelectorAll(".atlas-tools button,.atlas-tools input")
        .forEach((b) => (b.disabled = true));
    }
    function navigation(pan) {
      scene?.pan(pan);
      for (const mode of ["orbit", "pan"])
        find("[data-cmd=" + mode + "]").setAttribute(
          "aria-pressed",
          String((mode === "pan") === pan),
        );
    }
    const actions = {
      orbit: () => navigation(false),
      pan: () => navigation(true),
      top: () => scene?.reset(true),
      reset: () => {
        navigation(false);
        scene?.reset();
      },
      in: () => scene?.zoom(1.25),
      out: () => scene?.zoom(0.8),
    };
    for (const b of main.querySelectorAll("[data-cmd]"))
      b.onclick = actions[b.dataset.cmd];
    find("[data-trees]").onchange = (e) => scene?.trees(e.target.checked);
    weather();
    inspect(chosen);
  }
  load().catch((err) => {
    if (!disposed)
      host.textContent = "Could not load the site survey. " + err.message;
  });
  return () => {
    disposed = true;
    scene?.dispose();
  };
}
