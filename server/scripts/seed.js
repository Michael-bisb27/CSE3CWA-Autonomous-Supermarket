const fs = require('fs');
const { DB_PATH, getDb, closeDb } = require('../src/db/database');
const { runSimulation } = require('../src/engine/simulator');
const { computeAssurance } = require('../src/services/assuranceService');
const { getFullReport } = require('../src/services/reportService');

const SUBMITTED_RUN_ID = 'RUN-2026-SWANSTON-01';
const SUBMITTED_SEED = 20260419;

function seedDatabase() {
  // Remove existing database files so seed produces a clean, deterministic Submitted Run
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${DB_PATH}${suffix}`;
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }

  const db = getDb();
  const { run, durationMs } = runSimulation(db, {
    runId: SUBMITTED_RUN_ID,
    seed: SUBMITTED_SEED,
    isSubmitted: true,
  });

  const assurance = computeAssurance(db, SUBMITTED_RUN_ID);
  const report = getFullReport(db, SUBMITTED_RUN_ID);

  console.log('================================================================');
  console.log(`Seeded Official Submitted Run: ${run.run_id}`);
  console.log(`Execution Time: ${durationMs}ms (limit < 3000ms)`);
  console.log(`Overall Assurance: ${assurance.overallStatus}`);
  console.log('----------------------------------------------------------------');
  console.log(`Opening Inventory Cost : A$${run.opening_inventory_cost.toFixed(2)} / A$40000.00`);
  console.log(`Opening Operating Cash : A$${run.opening_cash.toFixed(2)}`);
  console.log(`60-Day Customers       : ${report.part1.kpis.totalCustomers} (${report.part1.kpis.totalTransactions} transactions)`);
  console.log(`60-Day Units Sold      : ${report.part1.kpis.unitsSold}`);
  console.log(`60-Day Sales Revenue   : A$${report.part1.kpis.salesRevenue.toFixed(2)}`);
  console.log(`60-Day Gross Profit    : A$${report.part1.kpis.grossProfit.toFixed(2)} (${report.part1.kpis.grossMarginPct}%)`);
  console.log(`Expiry Write-Offs      : ${report.part1.kpis.expiryWriteoffUnits} units (A$${report.part1.kpis.expiryWriteoffValue.toFixed(2)})`);
  console.log(`Replenishment Spend    : A$${report.part2.replenishmentSummary.totalSpend.toFixed(2)} (${report.part2.replenishmentSummary.totalOrders} orders)`);
  console.log(`Closing Operating Cash : A$${run.closing_cash.toFixed(2)}`);
  console.log(`Closing Inventory Val  : A$${run.closing_inventory_value.toFixed(2)}`);
  console.log('----------------------------------------------------------------');
  console.log('Store Brain Event Counts:');
  for (const ev of report.part2.eventCounts) {
    console.log(`  - ${ev.conditionType.padEnd(22)}: ${ev.count}`);
  }
  console.log('================================================================');

  // Switch to DELETE journal mode before closing so all pages live inside supermarket.db for Git
  db.pragma('wal_checkpoint(TRUNCATE)');
  db.pragma('journal_mode = DELETE');
  closeDb();
}

seedDatabase();
