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
4. Choose **Optimize Plan** to place interventions within the CAD budget, then open **District impact** to compare the proposal with baseline conditions.
5. Save the scenario or export a brief with Markdown, CSV, and 3D terrain files.

## What it models

- Three local district archetypes: Speers Road & GO Industrial, Mississauga City Centre & Hurontario, and Clarkson–Port Credit Lakeshore.
- Six interventions: native canopy, salt-tolerant bioswales, permeable interlock, solar carports, cool roofs, and four-season transit shelters.
- Summer surface heat and storm runoff, plus winter snowmelt runoff and chloride loads.
- A deterministic budget-aware optimizer, undo, saved scenarios, plan comparison, and parcel-level inspection.

The planner works fully in the browser and stores plans locally. The optional Node server supports terrain models, shade calculations, and a server-side plan copy.

## Model note

The district layouts, terrain, climate inputs, and impact formulas are **illustrative planning scenarios**. They are designed to make trade-offs visible during exploration; they are not parcel surveys, forecasts, engineering designs, or official municipal estimates.
