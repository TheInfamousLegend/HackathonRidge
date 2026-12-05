# CanopyGrid

**A four-season climate resilience sandbox for Oakville and Mississauga.** CanopyGrid lets a city team redesign a neighborhood, stress-test the choices against heat, rain, snowmelt, and road salt, then turn the strongest plan into a shareable municipal brief.

## Run it

Requires Node.js 20 or newer. No sign-in, package install, API key, or network connection is needed for the planner.

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000). The planner includes the interactive 3D terrain, parcel editing, and seasonal impact views. The server also powers the detailed shade readout and optional server-side plan copy. To run the planner as a static site, use `python -m http.server 3000` instead.

## A quick demo

1. Keep the default **Speers Road & GO Industrial** corridor and point out the Sixteen Mile Creek watershed.
2. Switch between **Summer Heatwave** and **Winter Snowmelt** to show the same parcels under both stresses.
3. Select an intervention and paint eligible parcels. The map, budget, and district metrics update as you work.
4. Read the target-status panel to see any cooling or chloride gap and the estimated minimum budget.
5. Choose **Optimize Plan**, then use **Map: Baseline / Proposal** to compare the result.
6. Open **District impact** for the storm/thaw stress grid, watershed results, and export options. **Demo tour** walks through these six steps in-app.

## What it models

- Three local district archetypes: Speers Road & GO Industrial, Mississauga City Centre & Hurontario, and Clarkson–Port Credit Lakeshore.
- Seven interventions: native canopy, salt-tolerant bioswales, permeable interlock, solar carports, cool roofs, four-season transit shelters, and arterial-road smart salting.
- Summer surface heat and storm runoff, plus winter snowmelt runoff and chloride loads.
- A deterministic budget-aware optimizer, undo, saved scenarios, plan comparison, and parcel-level inspection.

The planner works fully in the browser and stores plans locally. Share links encode the scenario in the URL without a server. The optional `/api/shade` detail readout and `/api/plans` server-side plan copy require `npm start`; these features are unavailable in static mode.

## Model note

The district layouts, terrain, climate inputs, intervention coefficients, and impact formulas are **illustrative planning scenarios**. They are designed to make trade-offs visible during exploration; they are not parcel surveys, forecasts, engineering designs, or official municipal estimates. The demo thresholds (0.5 °C peak cooling and 20% seasonal chloride reduction) are calibrated to the capabilities of this screening model, not to real municipal performance targets. Smart salting's 35% source reduction and the 60% permeable-interlock assumption are also illustrative.
