# TerraSim — Week 1: Domain & User Research

## 1. Existing GIS & Climate Tool Usability Audit

| Tool | What It Does Well | Usability Barriers for Non-Experts |
| :--- | :--- | :--- |
| **ArcGIS Online (Urban Heat / Flood Layers)** | High scientific accuracy, granular elevation and satellite overlays. | Cockpit-like UI with dense toolbars, unexplained scientific acronyms (LST, NDVI, DEM), and steep learning curve. Zero built-in "what-if" intervention testing. |
| **Google Environmental Insights Explorer** | Clean visual polish and accessible city-level summaries. | Macro-level data only—lacks block-by-block 3D spatial exploration and does not let planners simulate physical upgrades or ROI. |
| **Flood Factor / Risk Factor** | Plain-English risk scores (1–10) that residents immediately grasp. | Static 2D view; shows *what* will happen but offers no interactive sandbox to test *how* municipal interventions reduce the risk. |

**Core Audit Takeaway:** Existing tools force a trade-off between **scientific depth (unusable)** and **consumer simplicity (unactionable)**. TerraSim bridges this by pairing a readable 3D spatial viewport with interactive, budget-aware scenario modeling.

---

## 2. User Personas & Core Decision Metrics

### Persona A: Primary User — Municipal Urban Planner
* **Goal:** Prioritize limited municipal budgets to protect high-risk neighborhoods from 2035–2050 heatwaves and monsoon flooding.
* **Pain Points:** Relies on slow GIS specialist handoffs; struggles to visually prove ROI to city councilors and stakeholders.
* **Core Decision Metrics:**
  * Projected temperature reduction (°C) per block
  * Floodwater diversion / depth reduction (cm or % area protected)
  * Implementation cost vs. 10-year Municipal ROI

### Persona B: Secondary User — Neighborhood Resident
* **Goal:** Understand whether their street or home is at risk in the coming decade and how proposed city upgrades will help.
* **Pain Points:** Intimidated by technical legends, colorblind-unfriendly red/green heatmaps, and disorienting 3D map controls.
* **Core Decision Metrics:**
  * Plain-language risk level (Low / Moderate / High / Severe)
  * Street-level impact summary (e.g., *"Saves 140 homes from monsoon waterlogging"*)
  * Clear "Before vs. After" visual comparison

---

## 3. Target Pilot Area
* **Location:** Coastal urban grid modeled on a dense sector in **Navi Mumbai (e.g., Vashi / Nerul)**.
* **Why This Area:** Experiences both extreme summer Urban Heat Island (UHI) spikes and heavy monsoon waterlogging, making it ideal for demonstrating TerraSim's dual-axis temporal scrubber (Heatwave vs. Monsoon, 2026 → 2050).

---

## 4. UX Guardrails for Week 1 HUD Design
1. **10-Second Legibility:** A first-time user must identify the highest-risk city block within 10 seconds using high-contrast, colorblind-safe overlays.
2. **Zero Disorientation:** Lock camera pitch limits so users cannot flip under the map, and keep a persistent **Reset North / Reset View** control in the HUD.
3. **Progressive Disclosure:** Default to clean, plain-English impact cards; reveal granular budget and ROI breakdowns when an intervention is active. 