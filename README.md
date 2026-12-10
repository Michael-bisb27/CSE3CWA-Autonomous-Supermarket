# Swanston Autonomous Market — Melbourne CBD
**La Trobe University — CSE3CWA Assessment 4: Autonomous Supermarket (Simulation, Intelligent Operations & Commercial Assurance)**

A production-grade full-stack web application simulating 60 consecutive days of an unstaffed, autonomous IGA-style supermarket near Swanston Street and Melbourne Town Hall (Melbourne CBD). Built with **React (Vite)**, **Node.js + Express**, and a normalized **3NF SQLite** primary database (`server/data/supermarket.db`).

---

## 1. Quick Start (Local Installation & Run)

From a clean copy of the repository (Node.js 18+ required):

```bash
npm install
npm run dev
```

- **Frontend (Vite + React):** `http://localhost:5173`
- **Backend API (Express + SQLite):** `http://localhost:4000`
- **Automated QA Verification Suite:** `npm run qa`
- **Production Client Build:** `npm run build`

---

## 2. Database & Locked Submitted Run

- **Primary Persistent Database:** `server/data/supermarket.db` (committed in this repository so the locked Submitted Run is immediately ready for inspection).
- **Official Submitted Run ID:** `RUN-2026-SWANSTON-01` (marked `is_submitted = 1`, deterministic seed `20260419`).
- **Immutability Enforcement:** All completed runs, batches, transactions, inventory movements, Store Brain logs, and daily summaries are strictly **append-only**. Any `PUT`, `PATCH`, or `DELETE` request against `/api/*` returns `HTTP 403 IMMUTABLE_HISTORY`.
- **Inspecting vs. Triggering New Runs:**
  - Use the top-bar **Run Selector** to inspect `RUN-2026-SWANSTON-01` (badged `SUBMITTED RUN (LOCKED)`) or any newly created run.
  - Click **"+ New 60-Day Simulation"** in the top bar to execute an independent new 60-day run (completes in `< 500ms` inside a single SQLite transaction) without modifying the locked Submitted Run.

---

## 3. Architecture & Data-Flow Diagram

```text
+-------------------------------------------------------------------------+
|  React (Vite) Frontend — "Melbourne CBD Retail & Financial Ledger"      |
|  [60-Day Report] [Daily Inspector] [Assurance & Audit] [Model] [Notes]  |
+------------------------------------+------------------------------------+
                                     | REST / JSON (/api/runs, /catalogue)
                                     v
+-------------------------------------------------------------------------+
|  Node.js + Express API (server/src/index.js)                            |
|  - Immutability Guard Middleware (HTTP 403 on PUT/PATCH/DELETE)         |
|  - Simulation Engine (Mulberry32 PRNG + FEFO + Autonomous Store Brain)  |
|  - Report Service (Parts 1-3) & Live Assurance Service (Part 4)         |
+------------------------------------+------------------------------------+
                                     | Single-Transaction better-sqlite3
                                     v
+-------------------------------------------------------------------------+
|  SQLite 3NF Database (server/data/supermarket.db)                       |
|  simulation_runs | products | inventory_batches | transactions          |
|  transaction_items | inventory_movements | replenishment_orders         |
|  store_brain_events | daily_summaries                                   |
+-------------------------------------------------------------------------+
```

---

## 4. Demand Model & Autonomous Store Brain Summary

- **Opening Capital Boundaries:**
  - Opening Inventory Budget Ceiling: **A$40,000.00** (actual 60-SKU opening inventory cost: **A$38,734.35**). Unused inventory budget does not convert into operating cash.
  - Opening Operating Cash: **A$15,000.00** at start of Day 1, dedicated strictly to replenishment.
- **Daily Operating Cycle (Days 1–60):**
  1. **Morning (Pre-Opening):** Deliver replenishment orders placed at close of Day `d - 1` (fixed 1-day lead time) and expire/write off any batch where `expiry_day <= d`.
  2. **Daytime Trading:** Customers arrive across 4 Melbourne CBD time slots (`MORNING_COMMUTE`, `LUNCH_RUSH`, `EVENING_TOPUP`, `LATE_CONVENIENCE`) with distinct weekday (Mon–Fri commuter/lunch peaks) vs. weekend (Sat–Sun leisure/top-up baskets) profiles. Sales deduct stock strictly via **FEFO** (`ORDER BY expiry_day ASC, batch_id ASC`) with zero overselling and zero expired sales.
  3. **End of Day (Store Brain):** Detects `SOLD_OUT`, `LOW_STOCK`, `NEAR_EXPIRY` (`d+1` or `d+2`), and `SLOW_MOVING` (after Day 7: trailing 7-day sales `<= 2` and cover `> 18` days). On Days `1–59`, ranks replenishment candidates by `urgencyScore * grossMarginPerUnit`, caps short-shelf-life perishable orders at `max(1, floor(avgDailySales * (shelf_life_days - 1)))`, suppresses slow movers, and deducts cash immediately (with partial fill or deferral under `CASH_CONSTRAINED`). On **Day 60**, replenishment is strictly cut off (`0` orders).

---

## 5. Where to Find the 4 Client Acceptance Areas in the UI

1. **Part 1 — Business Performance:** Tab **1. 60-Day Commercial Report** (Executive KPI strip, Daily Revenue vs. Cash chart, Weekday vs. Weekend comparison, Category Gross Profit vs. Write-Off chart, Category Performance table, Top 10 & Bottom 10 products).
2. **Part 2 — Inventory & Autonomous Operations:** Tab **1. 60-Day Commercial Report** (Explicit zero-reporting Store Brain event counts, Expiry Write-Offs, Slow-Moving SKUs, Replenishment & Closing Position, and the `Condition Detected -> Store Brain Action -> Recorded Outcome` audit table) + Tab **2. Daily Report Inspector (Days 1–60)**.
3. **Part 3 — Commercial Diagnosis & Management Recommendations:** Bottom section of Tab **1. 60-Day Commercial Report** (3 dynamically populated findings strictly structured into `Observation -> Evidence -> Diagnosis -> Business Implication -> Recommendation` plus an explicit `Model Limitation` callout under each).
4. **Part 4 — Commercial Assurance:** Tab **3. Commercial Assurance & Audit** (Live `PASS`/`FAIL` reconciliation cards for History Completeness, Inventory Reconciliation, Revenue Reconciliation, and Operating Cash Reconciliation, operational integrity gates, and an interactive SKU/Day/Batch/Movement drill-down ledger).

---

## 6. Known Modelling & Technical Limitations

- **Merchandise Cash Flow Only:** Operating cash tracks sales inflows minus replenishment outflows and omits fixed CBD store overheads (Swanston Street lease, refrigeration electricity, cleaning, and card-processing fees).
- **Static Pricing & No Substitution:** Retail prices remain fixed across Days 1–60 (no dynamic near-expiry markdowns), and out-of-stock requests result in lost line items rather than cross-SKU customer substitution.
- **Deterministic Supply Chain:** Supplier deliveries assume a flat 1-day lead time with 100% fill rate and no minimum order quantities (MOQs) or physical shelf/chiller cubic capacity constraints.

---

## 7. AI Collaboration & Verification

AI coding assistance was used to accelerate scaffolding of the 60-SKU catalogue, normalized SQLite schema, simulation engine, and React UI. All financial equations, FEFO batch mechanics, and immutability gates were audited and verified programmatically using `npm run qa`.

### Concrete Before-and-After Audit Correction
- **Before (Initial AI-Generated Draft):**
  1. The initial 60-SKU opening catalogue totalled only **A$22,489.60**, leaving 43.8% of the A$40,000 opening inventory budget unused and under-stocking core CBD non-perishables.
  2. On Day 60, the simulator logged an informational cutoff notice under `condition_type = 'REPLENISHMENT_ORDERED'`, causing the Store Brain event count (`967`) to disagree with the actual `replenishment_orders` table count (`966`).
- **After (Audited & Corrected):**
  1. Opening quantities for long-shelf-life and non-perishable categories were calibrated to **A$38,734.35** (96.8% budget utilization, strictly `<= A$40,000.00`) while keeping 2–4 day perishables realistically sized.
  2. All monetary arithmetic was implemented in integer cents internally to guarantee exact `0.00` cent reconciliation across all tables, and the Day 60 cutoff was decoupled from `REPLENISHMENT_ORDERED` so event logs maintain exact `1:1` parity with `replenishment_orders`.
