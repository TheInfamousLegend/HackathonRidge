## Run the planner

Run `npm start` with Node.js 20+ and open `http://localhost:3000` for the planner and API-backed 3D terrain viewer. Use **3D terrain** in the top navigation or open `/viewer`. In Codespaces, open the forwarded port 3000. The planner also runs as a static site with `python -m http.server 3000`; the standalone terrain viewer requires the Node API server.

<div align="center">

<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />

  <h1>Built with AI Studio</h2>

  <p>The fastest path from prompt to production with Gemini.</p>

  <a href="https://aistudio.google.com/apps">Start building</a>

  <p>CanopyGrid — Oakville–Mississauga Four-Season Urban Sustainability Planner
CanopyGrid is a self-contained, pure-software four-season urban resilience simulator built for live hackathon demos with zero physical materials required. Tailored specifically to the Oakville–Mississauga corridor (Halton & Peel Regions, Ontario), it lets users redesign real local district archetypes—testing how green infrastructure and Low Impact Development (LID) perform across both intense Ontario summer heatwaves and heavy Canadian winters (snowpack melt, freeze-thaw surges, and road-salt chloride runoff into the Credit River, Sixteen Mile Creek, and Lake Ontario).
User Review & Critical Decisions
Updated per your feedback for Oakville–Mississauga, Canada with full four-season winter snow and road-salt modeling. Everything still runs 100% in the browser with zero hardware, zero external API keys, and zero login friction for a smooth hackathon pitch. Please confirm if this revised direction looks good to build.
Confirmed Constraint (Hackathon / Zero Materials): Pure-software interactive simulator with no IoT hardware, sensors, or physical props needed; immediately playable on a laptop or projector.
Confirmed Regional Focus (Oakville–Mississauga, ON): Uses authentic local corridors (Mississauga City Centre & Hurontario, Oakville Speers Rd & GO Industrial, and Clarkson–Port Credit Lakeshore), Canadian metric units (°C, cm, mm/hr, L, CAD $), and local watersheds (Credit River, Sixteen Mile Creek, Lake Ontario).
Confirmed Four-Season Climate Scope: Adds a live Summer Heatwave ↔ Winter Snowmelt season switcher so every intervention is evaluated honestly year-round—including winter snow storage, road-salt (chloride) reduction, passive solar leaf-drop of native Ontario deciduous trees, snow-shedding solar carports, and winter heating vs. summer cooling trade-offs.
Visual Direction & Persistence (Recommended Defaults): Crisp urban observatory light theme (mineral off-white surfaces, deep canopy emerald accents, dual-coded thermal/chloride/hydrology layers) with browser localStorage scenario saving and downloadable Markdown/CSV municipal briefs.
1. Overview & Core Concept
What It Does: CanopyGrid models three Oakville–Mississauga urban districts on an interactive 96-parcel city grid (12 × 8 blocks). Users paint six climate-adapted Canadian interventions onto asphalt parking lots, dark industrial roofs, arterial roads, vacant lots, and MiWay/Oakville Transit/GO stops. Switching seamlessly between Summer Heatwave and Winter Snowmelt modes reveals how each design cools extreme summer surfaces, intercepts rapid winter snowmelt, cuts commercial road-salt chloride runoff before it hits Sixteen Mile Creek or the Credit River, and stays within a municipal CAD budget.
Target Audience / Persona: Hackathon judges evaluating real-world Canadian civic impact in a 3-minute live demo, plus Halton/Peel urban planners, watershed advocates (Credit Valley Conservation / Conservation Halton context), and residents exploring climate adaptation.
Key Value: Solves the biggest critique of generic "plant trees" sustainability apps in Canada—what happens for five months of snow, ice, and road salt? Judges can toggle between a 38°C July heatwave and a 45 cm February rain-on-snow thaw on the exact same neighborhood layout and watch year-round trade-offs compute live.
2. User Experience & Visual Design
Key User Flows
Instant Live Sandbox (Oakville–Mississauga Default): Opens directly on Oakville Speers Rd & GO Industrial (draining to Sixteen Mile Creek) or Mississauga City Centre & Hurontario (Cooksville Creek / Credit River) with an active year-round district target bar (e.g., Cool summer peak by ≥ 2.4°C, cut winter chloride runoff by ≥ 35%, and stay within $950K CAD).
Dual-Season Switch (Summer Heatwave ↔ Winter Snowmelt): A prominent segmented control above the map toggles the entire simulation between July heatwave stress and February heavy-snow/thaw conditions. The map visuals adapt cleanly (leaf-on canopy and °C surface temperatures in summer; snow-covered roofs, dormant deciduous branches, evergreen windbreaks, and chloride/snowmelt risk in winter).
Interactive Canadian LID & Canopy Painting: Users pick an intervention from the tool deck and click or drag across eligible parcels:
Native Ontario Canopy (Sugar Maple / Bur Oak & White Pine): Dense summer shade + winter deciduous leaf-drop (allowing winter sun onto pavement) + windbreak heating reduction; tracked against Oakville's 40% urban canopy benchmark.
Salt-Tolerant Bioretention & Bioswale: Low Impact Development (LID) cell planted with native salt-tolerant sedges that filters road salt, captures heavy rain and rapid spring snowmelt, and prevents flash erosion in Sixteen Mile Creek and Credit River.
Permeable Interlock Lot: Replaces impervious asphalt parking lots so meltwater drains through gravel sub-bases instead of refreezing into black ice—cutting winter road-salt application by ~60% while reducing summer heat gain.
Snow-Shedding Solar Carport: Tilted bifacial canopies over GO Station and commercial parking lots; shades asphalt in summer, keeps parking lanes snow-free (eliminating commercial plowing & salt spraying on covered stalls), and boosts winter solar output via snow albedo reflection.
High-Albedo Cool Roof (Climate-Balanced): Reflects intense summer heat on flat commercial/warehouse roofs along Speers Rd and Hurontario, with honest net-annual accounting for Ontario's winter heating penalty.
Four-Season Transit Shelter: Shaded, wind-shielded shelter for MiWay, Oakville Transit, and GO hubs protecting commuters from both July heat stress and January Lake Ontario windchill.
Inspect / Revert Tool: Inspect any parcel's summer & winter physics breakdown or revert it to baseline.
Climate Stress Testing & One-Click Four-Season Optimizer: Sliders adapt to the active season (Summer: Peak Heatwave Temp 28°C–42°C, Summer Storm 0–75 mm/hr; Winter: Snowpack Depth 10–65 cm, Thaw / Rain-on-Snow Intensity 0–50 mm/day) plus Municipal Budget Cap ($300K–$2.5M CAD). Clicking Optimize Plan runs a deterministic multi-season solver prioritizing heat-vulnerable anchors (schools, senior housing, transit stops) and high-chloride watershed outfalls.
District Impact, Saved Plans & Brief Export: Top-bar views provide District Impact (12-month seasonal thermal & chloride chart, watershed runoff breakdown, and intervention CAD ROI table), Saved Plans (save, load, delete, and compare two plans side by side in localStorage), and Methodology (transparent Ontario climate, road-salt chloride, and hydrological formulas). Export Brief generates a downloadable Markdown/CSV Oakville–Mississauga Municipal Climate Proposal.
Visual Identity & Theme
Aesthetic Direction: Crisp civic-tech & environmental observatory—clean, analytical, and calm, inspired by Canadian municipal GIS studios and watershed atlases.
Color Palette & Mood (60-30-10 Light Theme):
60% Dominant Neutral Canvas: Mineral paper off-white (--background: #F7F8F6) and crisp white (--surface: #FFFFFF) for the spatial grid and tables.
30% Structural Surfaces & Ink: Cool slate hairline dividers (--border: #DDE2DD), deep forest-charcoal primary text (--foreground: #141D18), and muted slate secondary ink (--muted-foreground: #526058).
10% Accent & Dual-Coded Data Scales: Deep Canopy Emerald (--primary: #156144) for primary controls. Analytical layers always pair color with numeric figures and explicit text labels (never hue-only):
Summer Thermal: Canopy Cool (#0D7A5F) → Moderate (#D97706) → Extreme Heat (#C23B2B).
Winter Chloride & Snowmelt: Protected (#0D7A5F) → Moderate Salt Load (#0284C7) → High Chloride Shock (#6D28D9 / Slate-Indigo with explicit mg/L & HIGH SALT text markers).
Watershed Runoff: Permeable Absorption (#0D7A5F) vs. Impervious Surge (#0284C7).
Typography & Hierarchy:
Display & Headings: Bricolage Grotesque (600/700, tight tracking, balanced wrapping).
Body & Interface Copy: Plus Jakarta Sans (400/500/600, crisp scannability).
Metrics, CAD Costs, °C & Chloride Readouts: IBM Plex Mono with tabular-nums for jitter-free live updates.
Component Styling & Layout:
Strict 3-zone top bar: single-line CanopyGrid wordmark on the left, 4 single-line views (Planner, District Impact, Saved Plans, Methodology) in the center, and 1 primary action (Export Brief) on the right.
Two-zone desktop workspace (1440px baseline): a 65% interactive 96-parcel spatial stage (with compact District selector, Summer/Winter season toggle, and Map Layer switch directly above) paired with a 35% Intervention Deck, Climate Sliders, and Parcel Inspector, anchored by a full-width 4-metric year-round KPI strip. Hairline 1px borders, zero nested cards-within-cards, zero static pill badges on metadata, and zero decorative pulsing dots.
Interactive Feedback & Motion
Switching between Summer Heatwave and Winter Snowmelt transitions grid overlays smoothly (≤ 200ms, opacity/transform only) while recalculating all live parcel readouts and KPI deltas.
Hovering any parcel displays an instant focus ring and inline summary (land use, watershed drainage target, summer °C, winter chloride load in kg/season, and vulnerability tier).
Ineligible placements (e.g., Cool Roof on a parking lot) or over-budget clicks trigger a clear inline notice naming eligible parcel types or remaining CAD budget.
3. Key Product Decisions & Trade-Offs
True Four-Season Canadian Physics Model (Summer + Winter Trade-Offs)
Chosen Approach: Model both July heatwave dynamics (albedo, canopy shade, 3×3 evapotranspiration spillover) AND Ontario winter dynamics (road-salt chloride accumulation on impervious asphalt, snowmelt surge volume from snowpack + rain-on-snow, permeable pavement de-icing reduction, snow-shedding solar carports, and cool-roof winter heating trade-offs).
Why: In Oakville and Mississauga, road-salt chloride pollution in Sixteen Mile Creek and the Credit River and winter freeze-thaw flooding are just as urgent as summer heatwaves. Modeling both makes the hackathon project stand out immediately to local judges.
Alternatives Considered: Summer-only heat-island model (misses 5 months of Canadian climate reality and ignores major Halton/Peel stormwater priorities).
Local Oakville–Mississauga District Archetypes over Generic City Blocks
Chosen Approach: Ground the three presets in recognizable local corridors (Mississauga City Centre & Hurontario, Oakville Speers Rd & GO Industrial, Clarkson–Port Credit Lakeshore) with realistic parcel compositions (GO commuter lots, QEW-adjacent industrial roofs, MiWay/Oakville Transit stops, schools, and local watershed labels).
Why: Immediate local credibility during a pitch—judges recognize the exact parking lots, corridors, and creeks being protected.
Deterministic Client-Side Engine & localStorage Persistence
Chosen Approach: Pure TypeScript simulation with zero external API keys, zero network latency, browser localStorage saved scenarios, and local Markdown/CSV export.
Why: Bulletproof live demo reliability under hackathon Wi-Fi and time constraints, with transparent math inspectable in Methodology.
4. Technical Architecture & Data Strategy (Technical Reference)
Architecture & Component Diagram
Text
┌────────────────────────────────────────────────────────────────────────────┐
│                                 Top Header                                 │
│  [CanopyGrid]    [Planner | District Impact | Saved Plans | Methodology]   │
│                                                           [Export Brief]   │
└────────────────────────────────────────────────────────────────────────────┘
                                      │
          ┌───────────────────────────┴───────────────────────────┐
          ▼                                                       ▼
┌───────────────────────────────────────────┐   ┌────────────────────────────┐
│        Client Application State           │   │   Browser localStorage     │
│  • Active Oakville–Mississauga District   │◄─►│  • Saved Scenarios (CAD)   │
│  • Active Season (Summer | Winter)        │   │  • Baseline Comparisons    │
│  • Active Layer (Thermal/Salt|Plan|Water) │   └────────────────────────────┘
│  • 96 Parcel States & Edit Undo Stack     │
│  • Seasonal Stress Sliders & Budget Cap   │
└─────────────────────┬─────────────────────┘
                      │ (Synchronous Four-Season Recalculation)
                      ▼
┌────────────────────────────────────────────────────────────────────────────┐
│              Four-Season Microclimate & Watershed Engine (TS)              │
│  • Summer Heat Solver (Ambient + UHI Gain - Albedo - Shade - 3×3 Spill)    │
│  • Winter Snowmelt & Chloride Solver (Snowpack SWE + Rain-on-Snow + Salt)  │
│  • Watershed Retention Calculator (Sixteen Mile Creek / Credit / Ontario)  │
│  • Net Annual CO₂e Model (Tree Sequestration + Solar - Winter Heating Pen) │
│  • Multi-Season Equity & Watershed Optimizer (Max Impact per CAD Dollar)   │
└─────────────────────┬──────────────────────────────────────────────────────┘
                      │
      ┌───────────────┼───────────────┬────────────────────┐
      ▼               ▼               ▼                    ▼
┌───────────┐   ┌───────────┐   ┌───────────┐       ┌─────────────┐
│  Planner  │   │  District │   │   Saved   │       │ Methodology │
│ 96-Parcel │   │  Impact   │   │   Plans   │       │  Ontario    │
│ Dual-Szn  │   │ 12-Month  │   │ Side-by-  │       │  Formulas   │
│  Stage    │   │  Charts   │   │ Side Diff │       │  & Sources  │
└───────────┘   └───────────┘   └───────────┘       └─────────────┘
Data Model & State
District Preset: ID, Oakville/Mississauga corridor name, receiving watershed (Sixteen Mile Creek, Credit River / Cooksville Creek, Lake Ontario), area in hectares, resident/commuter count, default CAD budget cap, year-round challenge targets (summer °C drop, winter chloride reduction %, runoff retention %), and a 12 × 8 base parcel layout.
Parcel: Grid coordinates (row, col), base land use (asphalt_lot, dark_roof, arterial_road, housing, vacant_lot, park, school, transit_hub), heat & commuter vulnerability weight (1–5), base summer albedo, base permeability, baseline winter road-salt intensity (kg NaCl / season), optional applied InterventionType, and derived summer + winter metrics.
Intervention Definition: Type ID, plain label, installation cost (CAD $), eligible land uses, summer cooling & 3×3 spillover parameters, winter salt-reduction factor (0–100%), snowmelt retention boost, winter heating energy trade-off (kWh/yr), annual CO₂e net impact (kg/yr), canopy area contribution (m²), and seasonal visual glyph rendering specs (Summer foliage vs. Winter snow-adapted form).
Saved Scenario: Unique ID, name, timestamp, district ID, climate slider snapshot, map of applied interventions, and computed year-round KPI summary.
Interactive Component & State Mapping
District, Season & Layer Controls (Planner): Selecting any of the 3 Oakville–Mississauga corridors loads its 96-parcel grid and watershed metadata; toggling Summer Heatwave vs. Winter Snowmelt updates the map visuals, legend units (°C vs. kg Cl⁻ / parcel), and contextual stress sliders without erasing user edits; switching layers (Primary Stress, Urban Plan, Watershed Runoff) changes map encoding instantaneously.
Interactive 96-Parcel Grid (Planner): Supports click and drag painting with the active Canadian LID/canopy tool plus keyboard arrow navigation. Each cell renders clear dual-coded data (color + numeric °C / chloride / runoff % + civic anchor glyphs for schools, GO/MiWay stops, and housing). Clicking with Inspect opens a detailed parcel card showing both Summer and Winter performance side by side.
Seasonal Stress Sliders & Optimizer Bar (Planner): Adjusting Heatwave Peak, Summer Storm, Winter Snowpack Depth, Winter Thaw Intensity, or CAD Budget Cap recomputes all 96 parcels and the 4 year-round KPIs synchronously. Optimize Plan allocates remaining CAD budget via the multi-season marginal-impact solver; Undo steps back cleanly; Reset restores baseline; Save Plan validates a title and persists to localStorage.
District Impact View: Displays a custom SVG 12-Month Climate Profile comparing Baseline vs. Current Plan across monthly heat stress and winter chloride runoff, a watershed load breakdown bar chart, and a sortable/filterable intervention ROI table (units, CAD spend, summer °C drop, winter salt prevented, runoff captured, net CO₂e/yr).
Saved Plans View: Displays saved scenarios from localStorage with Load, Side-by-Side Compare (highlighting CAD efficiency, summer cooling, and winter chloride protection), and Delete handlers, plus a clear empty state with a direct Save Current Plan action.
Export Brief Modal: Triggered from the top bar Export Brief CTA; builds a formatted Oakville–Mississauga Four-Season Climate Brief containing district stats, watershed chloride savings, summer heat reduction, canopy coverage progress, and parcel breakdown, with working Copy Markdown, Download .md, and Download CSV buttons.
  </p>

</div>
