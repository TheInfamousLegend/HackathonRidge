# CanopyGrid

CanopyGrid is a browser-based, four-season climate resilience planner for Oakville and Mississauga. It provides a 96-parcel planning grid, editable climate assumptions, parcel-level interventions, budget-aware optimization, baseline-versus-proposal comparisons, and shareable or exported scenarios.

The app is framework-free and runs entirely with local HTML, CSS, JavaScript, and TypeScript-generated browser modules. No sign-in, API key, or external runtime service is required.

## What you can explore

- **Three district presets:** Speers Road & GO Industrial, Mississauga City Centre & Hurontario, and Clarkson-Port Credit Lakeshore.
- **A 12 x 8 parcel grid:** 96 cells representing parcel types such as asphalt, housing, parks, transit hubs, roofs, schools, and arterial roads.
- **Seven interventions:** native canopy, bioswales, permeable interlock, solar carports, cool roofs, transit shelters, and smart salting.
- **Summer and winter scenarios:** heat exposure, storms, snowmelt, runoff, chloride export, canopy cover, sun access, and modeled avoided CO2e.
- **Interactive 3D topography:** district elevation, buildings, existing trees, parcel editing, contours, map layers, and baseline/proposal views.
- **Budget planning:** immutable plan edits, undo/reset history, plan validation, target gaps, minimum-budget estimates, and an optimizer.
- **Saved-plan tools:** browser-local storage, optional Node.js server storage, side-by-side comparison, URL sharing, and Markdown/CSV brief export.
- **A guided demo:** an in-app tour walks through parcel painting, optimization, and district impact reporting.

## Quick start

Requires Node.js 20 or newer.

```bash
npm start
```

Open <http://localhost:3000>.

The start command serves the planner and local API from `backend/server.mjs`. Set `PORT` to use a different port:

```bash
PORT=4173 npm start
```

To run the UI as a static site:

```bash
python -m http.server 3000
```

Static mode supports the planner, browser-local saved plans, share links, and exported briefs. Node.js server mode additionally enables `/api/plans` and `/api/shade`.

## Using the planner

1. Open the **Site survey** page and select one of the three district presets.
2. Open **Planner** and adjust heat, storm, snow, thaw, district, or budget assumptions.
3. Select an intervention and paint eligible parcels. Invalid or over-budget placements are rejected.
4. Review target status and the estimated minimum budget.
5. Use **Optimize Plan** for the built-in budget-aware recommendation.
6. Switch between **Map: Baseline / Proposal** and Summer/Winter views.
7. Open **District impact** for stress grids, watershed totals, monthly profiles, and treated-parcel details.
8. Save the plan, copy a share link, or export a municipal-style brief.

The demo tour is available from the header.

## API

With `npm start`, the server exposes:

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Health check |
| `GET /api/districts` | District catalog and topography metadata |
| `GET /api/topography?district=speers&cols=49&rows=33` | JSON topography model |
| `POST /api/topography` | Generate topography with custom dimensions or edits |
| `GET /api/topography?district=speers&format=obj` | OBJ topography export |
| `GET /api/plans` | List server-saved plans |
| `POST /api/plans` | Create or update a server-saved plan |
| `DELETE /api/plans/:id` | Delete a server-saved plan |
| `POST /api/shade` | Compare simplified building and tree shade geometry |

Server-saved plans are stored in `backend/data/plans.json`. Missing or unreadable plan storage does not affect the browser-only planner.

## Engine and project structure

| Path | Role |
|---|---|
| `backend/canopygrid/*.ts` | Scenario engine, optimization, topography, sharing, storage, and brief exports |
| `backend/canopygrid/build.mjs` | Builds committed browser modules from TypeScript |
| `backend/canopygrid/browser/*.js` | Generated browser entry points and modules |
| `backend/canopygrid/tests.mjs` | Engine behavior tests |
| `backend/canopygrid/topo-tests.mjs` | Topography tests |
| `backend/server.mjs` | Local static server and API |
| `backend/shade.mjs` | Simplified shade-comparison geometry |
| `planner.js` | Planner, impact, saved-plan, and export UI |
| `planner-shell.js` | Navigation and page routing |
| `atlas/` | 3D survey workspace and topographic rendering |
| `index.html`, `planner.css` | App shell and styling |

The engine entry points expose immutable operations such as `paint`, `validate`, `simulate`, `impact`, `optimize`, `stressGrid`, and `comparePlans`. Add or change engine modules in TypeScript, then rebuild the browser modules.

## Development

Run the engine tests and topography tests:

```bash
npm test
```

Rebuild browser modules:

```bash
npm run build
```

The build is required after TypeScript engine changes. Add focused behavior coverage to `backend/canopygrid/tests.mjs` or `backend/canopygrid/topo-tests.mjs`.

## Illustrative-model disclaimer

District layouts, parcel areas, topography, watershed names, climate inputs, intervention prices and coefficients, targets, runoff assumptions, chloride values, and impact formulas are **illustrative planning scenarios**. They are not parcel surveys, engineering designs, regulatory findings, local measurements, or official forecasts.

The model does not account for real construction constraints, measured soil conditions, drainage networks, vegetation growth, property ownership, maintenance, construction emissions, or detailed microclimate conditions. The 0.5 °C peak-cooling and 20% chloride-reduction targets are calibrated demo thresholds, not verified municipal performance targets.

Treat every result as a screening-tool aid for comparing alternatives—not as a basis for real-world design or investment decisions.
