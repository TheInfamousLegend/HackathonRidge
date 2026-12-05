# CanopyGrid simulation engine

The browser module runs locally after loading. Import it from the same static site as the editor. All calculations are synchronous. Browser and TypeScript entry points expose the same functions.

```js
import {
  newPlan, paint, impact, optimize, createPlanStore, exportBrief
} from './backend/canopygrid/browser/index.js';

const baseline = newPlan('speers');
const proposal = paint(baseline, 'p1', 'permeable_interlock');
const report = impact(proposal);
const selected = report.rows.find(row => row.parcel.id === 'p1');
console.log(selected.baseline, selected.proposal, report.watersheds);
const recommended = optimize(proposal); // plan, steps, result
const store = createPlanStore(localStorage);
const saved = store.save('Speers thaw', proposal);
const {markdown, csv} = exportBrief(store.load(saved.id).plan);
```

TypeScript bundlers can import `./backend/canopygrid/index.ts`. The existing 3D geometric shade API remains available for scenes with building and canopy geometry. Grid-level temperatures use the independent scenario model described below.

## UI handoff

- A plan contains version, district, climate, budgetCAD, and edits keyed by stable parcel ID. `parcels(district)` supplies the grid geometry and metadata. IDs run from p0 to p95 in row-major order. All cells are 400 m². Row and column start at zero.
- District IDs are `speers`, `hurontario`, and `lakeshore`. The catalog exposes seven tool IDs, prices, eligibility and coefficients. `smart_salting` reduces modeled salt application by 35% on arterial roads; this is an illustrative source-control assumption. `paint(plan, id, null)` reverts one parcel. Edits are immutable. Errors explain invalid edits or budgets. Use `history(plan)` with apply, undo, current and reset for a local edit session.
- Build a new plan value when a slider changes. Validate it before updating editor state. Reducing the budget below current spend rejects the edit and lets the user decide which placements to remove. Season and map layer selection are display state. Both seasons are always present in the response.
- Use `simulate` for interactive updates and `impact` for the monthly profile and treated-parcel metrics. `comparePlans(a,b)` supports side-by-side results. Direct deltas require matching district and climate. Storage keys begin with `canopygrid:v1:`. Storage is local to the browser and site origin.
- `encodePlan` and `decodePlan` serialize validated scenarios into compact `#plan=` links; the plan is in the URL and requires no account, API, or server.
- `stressGrid(plan)` returns heat/thaw combinations, including mean surface temperature, district event chloride concentration (null at zero flow), and runoff. The selected storm intensity changes summer runoff; thaw changes winter runoff and recalculates event concentration from the modeled mass and flow.
- Climate sliders retain storm limits of 0–75 mm/h and thaw limits of 0–50 mm/day so zero-flow edge cases remain testable and transparent.
- The Groveform data adapter in `groveform.ts` saves records in `grove-files` with `id, name, time, items`. Pass one record to `importGroveFile(file, newPlan('speers'))` to receive a **new scenario** plus a list of skipped item indexes and reasons. The adapter leaves the original design available. Its grid mapping scales the modeler's 12 × 10 drawing coordinates to the scenario's 12 × 8 grid. This is an illustrative placement, not a geographic match. Trees map to native canopy. Planting beds map to bioswales only when the caller explicitly supplies `true` as the third argument. Benches, ponds, collisions, ineligible sites and over-budget items are reported as skipped.
- For future Gemini data, map its district, tool and parcel IDs at the import boundary. Preserve the row/column orientation and physical cell area when mapping a real layout. Adding arbitrary external parcel geometry requires extending the current preset interface.

## Methodology and units

The presets are synthetic local archetypes. Watershed routing, costs, land-use mix, targets and all effect sizes are demo assumptions. No live GIS or monitoring data are used.

| Quantity | Version 1 assumption |
|---|---|
| Summer surface temperature | Heatwave air temperature + 12 × (1 − albedo) − 4 × existing canopy fraction − tool cooling − adjacent cooling, in °C. A tree or bioswale affects adjacent cells in its 3 × 3 neighborhood. Overlapping neighbor cooling is capped at 1.5 °C. |
| Summer runoff | One-hour summer storm. Rainfall in mm × area in m² × the parcel runoff coefficient gives litres discharged. Permeable interlock reduces the coefficient by 0.48. |
| Winter runoff | One simulated day. Convert snow depth to water using a 0.20 density ratio. Melt is limited by available snow water and the thaw setting. Added rain equals 25% of thaw intensity. Frozen ground raises the event runoff coefficient by 0.08, capped at one. Water shed by carports stays within the parcel water balance. |
| Winter foliage & snow | The illustrative mixed canopy retains 25% of its summer foliage area. The winter sun-access fraction describes open overhead area. Exposed-surface snow water excludes the covered share of a carport or shelter. Neither quantity predicts measured windchill or ice safety. |
| Chloride | Seasonal baseline NaCl application is specified per 400 m² parcel. Apply the tool's source-reduction factor, then multiply by 35.45/58.44 to convert salt mass into chloride mass. For this screening model all applied chloride is potentially exported over the season. The thaw event mobilizes up to 10% of that load. Event concentration is event chloride kg × 1,000,000 / event runoff L and is null at zero flow. The stress view compares this result with the 120 mg/L chronic chloride guideline. Bioswale retention receives no permanent chloride-removal credit. |
| Annual carbon | Modeled grid electricity displaced or saved × 0.04 kg CO₂e/kWh, minus extra winter heating × 0.18 kg CO₂e/kWh, plus the tree sequestration assumption. The illustrative cool roof can carry a net annual penalty. Lifecycles and embodied emissions are outside this estimate. |
| Monthly profile | Explicit monthly heat-exposure weights scale the modeled heat excess above 26 °C. Monthly chloride fractions allocate the seasonal mass and sum to one. The result is a scenario profile, not a weather forecast. |
| Targets & optimizer | The calibrated illustrative demo targets are 0.5 °C peak cooling and 20% seasonal chloride reduction. Earlier thresholds of 2.4 °C and 35% were not reachable under the original tool catalog and default budget. The optimizer greedily ranks feasible additions by weighted parcel and neighbor cooling, seasonal chloride avoided / 5, combined event runoff avoided / 2,000, and annual avoided CO₂e / 100, per CAD 1,000. Vulnerability weights favor schools, transit and housing. Larger baseline salt loads yield larger source-reduction benefits. Ties follow grid and catalog order. No global optimality guarantee. |

## Verification

From the repository root, with Node 24, run:

```sh
node backend/canopygrid/tests.mjs
node backend/canopygrid/build.mjs
```

The second command rebuilds the committed browser modules from the TypeScript sources. The one-cell Speers example costs CAD 50,000, saves 5,760 L in the default summer storm, and avoids approximately 43.67 kg of potential seasonal chloride export. Reverting p1 restores the entire baseline.
