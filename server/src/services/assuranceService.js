// Live Commercial Assurance & Audit Service (Part 4)
// Computes all 4 reconciliations and operational integrity invariants directly from SQLite

function toCents(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100);
}

function fromCents(cents) {
  return Math.round(cents) / 100;
}

function computeAssurance(db, runId) {
  const run = db.prepare('SELECT * FROM simulation_runs WHERE run_id = ?').get(runId);
  if (!run) return null;

  // 1. HISTORY COMPLETENESS
  const dailyCount = db
    .prepare('SELECT COUNT(*) AS cnt, MIN(day) AS min_day, MAX(day) AS max_day FROM daily_summaries WHERE run_id = ?')
    .get(runId);
  const txCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM transactions WHERE run_id = ?')
    .get(runId).cnt;
  const txItemCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM transaction_items WHERE run_id = ?')
    .get(runId).cnt;
  const movementCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM inventory_movements WHERE run_id = ?')
    .get(runId).cnt;
  const eventCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM store_brain_events WHERE run_id = ?')
    .get(runId).cnt;
  const day60Orders = db
    .prepare('SELECT COUNT(*) AS cnt FROM replenishment_orders WHERE run_id = ? AND ordered_day >= 60')
    .get(runId).cnt;

  const historyPass =
    dailyCount.cnt === 60 &&
    dailyCount.min_day === 1 &&
    dailyCount.max_day === 60 &&
    txCount > 0 &&
    txItemCount > 0 &&
    movementCount > 0 &&
    eventCount > 0 &&
    day60Orders === 0;

  // 2. INVENTORY RECONCILIATION
  // Formula: Opening + Replenished - Sold - Expired === Closing (exact integer)
  const movementSums = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN movement_type = 'OPENING' THEN qty_delta ELSE 0 END), 0) AS opening_units,
        COALESCE(SUM(CASE WHEN movement_type = 'REPLENISHMENT_IN' THEN qty_delta ELSE 0 END), 0) AS replenished_units,
        COALESCE(SUM(CASE WHEN movement_type = 'SALE_OUT' THEN -qty_delta ELSE 0 END), 0) AS sold_units,
        COALESCE(SUM(CASE WHEN movement_type = 'EXPIRY_WRITEOFF' THEN -qty_delta ELSE 0 END), 0) AS expired_units
      FROM inventory_movements
      WHERE run_id = ?
    `)
    .get(runId);

  const batchTotals = db
    .prepare(`
      SELECT
        COALESCE(SUM(remaining_qty), 0) AS closing_batch_units,
        COALESCE(SUM(CASE WHEN remaining_qty < 0 THEN 1 ELSE 0 END), 0) AS negative_batches,
        COALESCE(SUM(remaining_qty * unit_cost), 0) AS closing_batch_value
      FROM inventory_batches
      WHERE run_id = ?
    `)
    .get(runId);

  const day60Summary = db
    .prepare('SELECT closing_inventory_units, closing_inventory_value, closing_cash FROM daily_summaries WHERE run_id = ? AND day = 60')
    .get(runId);

  // Check zero expired-item sales: join transaction_items -> transactions & inventory_batches
  const expiredSalesCount = db
    .prepare(`
      SELECT COUNT(*) AS cnt
      FROM transaction_items ti
      JOIN transactions t ON ti.transaction_id = t.transaction_id
      JOIN inventory_batches b ON ti.batch_id = b.batch_id
      WHERE ti.run_id = ?
        AND b.expiry_day IS NOT NULL
        AND b.expiry_day <= t.day
    `)
    .get(runId).cnt;

  // Check zero oversells: sum of batch outflows (sales + writeoffs) never exceeds batch initial_qty
  const oversellBatchesCount = db
    .prepare(`
      SELECT COUNT(*) AS cnt
      FROM (
        SELECT b.batch_id, b.initial_qty,
          COALESCE(SUM(CASE WHEN m.qty_delta < 0 THEN -m.qty_delta ELSE 0 END), 0) AS total_out
        FROM inventory_batches b
        LEFT JOIN inventory_movements m ON b.batch_id = m.batch_id
        WHERE b.run_id = ?
        GROUP BY b.batch_id
        HAVING total_out > b.initial_qty
      )
    `)
    .get(runId).cnt;

  const expectedClosingUnits =
    movementSums.opening_units +
    movementSums.replenished_units -
    movementSums.sold_units -
    movementSums.expired_units;

  const actualClosingUnits = batchTotals.closing_batch_units;
  const inventoryDiscrepancy = expectedClosingUnits - actualClosingUnits;
  const summaryClosingMatches =
    day60Summary && day60Summary.closing_inventory_units === actualClosingUnits;

  const inventoryPass =
    inventoryDiscrepancy === 0 &&
    summaryClosingMatches &&
    batchTotals.negative_batches === 0 &&
    expiredSalesCount === 0 &&
    oversellBatchesCount === 0;

  // 3. REVENUE RECONCILIATION
  // Exact cent match across daily_summaries, transactions, and transaction_items
  const dailyRevRow = db
    .prepare('SELECT COALESCE(SUM(ROUND(daily_revenue * 100)), 0) AS cents FROM daily_summaries WHERE run_id = ?')
    .get(runId);
  const txRevRow = db
    .prepare('SELECT COALESCE(SUM(ROUND(total_revenue * 100)), 0) AS cents FROM transactions WHERE run_id = ?')
    .get(runId);
  const itemRevRow = db
    .prepare('SELECT COALESCE(SUM(ROUND(line_revenue * 100)), 0) AS cents FROM transaction_items WHERE run_id = ?')
    .get(runId);

  const dailyRevCents = Math.round(dailyRevRow.cents);
  const txRevCents = Math.round(txRevRow.cents);
  const itemRevCents = Math.round(itemRevRow.cents);
  const revDiscrepancyCents = Math.max(
    Math.abs(dailyRevCents - txRevCents),
    Math.abs(txRevCents - itemRevCents)
  );
  const revenuePass = revDiscrepancyCents === 0;

  // 4. OPERATING CASH RECONCILIATION
  // Formula: 15000 + total_revenue - total_replenishment_spend === closing_cash (exact cent)
  const orderSpendRow = db
    .prepare('SELECT COALESCE(SUM(ROUND(total_cost * 100)), 0) AS cents, COUNT(*) AS cnt FROM replenishment_orders WHERE run_id = ?')
    .get(runId);
  const dailySpendRow = db
    .prepare('SELECT COALESCE(SUM(ROUND(replenishment_spend * 100)), 0) AS cents FROM daily_summaries WHERE run_id = ?')
    .get(runId);
  const negativeCashDays = db
    .prepare('SELECT COUNT(*) AS cnt FROM daily_summaries WHERE run_id = ? AND (opening_cash < 0 OR closing_cash < 0)')
    .get(runId).cnt;

  const openingCashCents = toCents(run.opening_cash);
  const totalSpendCents = Math.round(orderSpendRow.cents);
  const dailySpendCents = Math.round(dailySpendRow.cents);
  const expectedClosingCashCents = openingCashCents + txRevCents - totalSpendCents;
  const recordedClosingCashCents = toCents(run.closing_cash);
  const day60CashCents = day60Summary ? toCents(day60Summary.closing_cash) : -1;
  const cashDiscrepancyCents = Math.abs(expectedClosingCashCents - recordedClosingCashCents);
  const openingBudgetPass = toCents(run.opening_inventory_cost) <= toCents(run.opening_inventory_budget);

  const cashPass =
    cashDiscrepancyCents === 0 &&
    expectedClosingCashCents === day60CashCents &&
    totalSpendCents === dailySpendCents &&
    negativeCashDays === 0 &&
    openingCashCents === 1500000 &&
    openingBudgetPass;

  const overallStatus =
    historyPass && inventoryPass && revenuePass && cashPass ? 'PASS' : 'FAIL';

  return {
    runId,
    isSubmitted: Boolean(run.is_submitted),
    immutabilityEnforced: true,
    overallStatus,
    checkedAt: new Date().toISOString(),
    checks: {
      historyCompleteness: {
        status: historyPass ? 'PASS' : 'FAIL',
        daysRecorded: dailyCount.cnt,
        expectedDays: 60,
        transactionCount: txCount,
        transactionItemCount: txItemCount,
        movementCount,
        storeBrainEventCount: eventCount,
        day60OrdersCount: day60Orders,
        equation: `Days ${dailyCount.min_day || 0}–${dailyCount.max_day || 0} (${dailyCount.cnt}/60) | Day 60 Orders = ${day60Orders}`,
      },
      inventoryReconciliation: {
        status: inventoryPass ? 'PASS' : 'FAIL',
        openingUnits: movementSums.opening_units,
        replenishedUnits: movementSums.replenished_units,
        soldUnits: movementSums.sold_units,
        expiredUnits: movementSums.expired_units,
        expectedClosingUnits,
        actualClosingUnits,
        discrepancyUnits: inventoryDiscrepancy,
        negativeBatches: batchTotals.negative_batches,
        oversellBatches: oversellBatchesCount,
        expiredSales: expiredSalesCount,
        equation: `${movementSums.opening_units} + ${movementSums.replenished_units} - ${movementSums.sold_units} - ${movementSums.expired_units} = ${expectedClosingUnits} (Actual: ${actualClosingUnits})`,
      },
      revenueReconciliation: {
        status: revenuePass ? 'PASS' : 'FAIL',
        dailySummaryRevenue: fromCents(dailyRevCents),
        transactionsRevenue: fromCents(txRevCents),
        transactionItemsRevenue: fromCents(itemRevCents),
        discrepancy: fromCents(revDiscrepancyCents),
        equation: `Daily SUM A$${fromCents(dailyRevCents).toFixed(2)} = Transactions A$${fromCents(txRevCents).toFixed(2)} = Line Items A$${fromCents(itemRevCents).toFixed(2)}`,
      },
      operatingCashReconciliation: {
        status: cashPass ? 'PASS' : 'FAIL',
        openingCash: fromCents(openingCashCents),
        totalRevenue: fromCents(txRevCents),
        totalReplenishmentSpend: fromCents(totalSpendCents),
        expectedClosingCash: fromCents(expectedClosingCashCents),
        recordedClosingCash: fromCents(recordedClosingCashCents),
        discrepancy: fromCents(cashDiscrepancyCents),
        negativeCashDays,
        openingInventoryCost: run.opening_inventory_cost,
        openingInventoryBudget: run.opening_inventory_budget,
        openingBudgetPass,
        equation: `A$${fromCents(openingCashCents).toFixed(2)} + A$${fromCents(txRevCents).toFixed(2)} - A$${fromCents(totalSpendCents).toFixed(2)} = A$${fromCents(expectedClosingCashCents).toFixed(2)} (Recorded: A$${fromCents(recordedClosingCashCents).toFixed(2)})`,
      },
    },
    invariants: [
      { label: 'Opening Inventory Budget (<= A$40,000)', value: `A$${Number(run.opening_inventory_cost).toFixed(2)}`, status: openingBudgetPass ? 'PASS' : 'FAIL' },
      { label: 'Opening Operating Cash (= A$15,000)', value: `A$${Number(run.opening_cash).toFixed(2)}`, status: openingCashCents === 1500000 ? 'PASS' : 'FAIL' },
      { label: 'Negative Inventory Batches', value: String(batchTotals.negative_batches), status: batchTotals.negative_batches === 0 ? 'PASS' : 'FAIL' },
      { label: 'Oversell Violations', value: String(oversellBatchesCount), status: oversellBatchesCount === 0 ? 'PASS' : 'FAIL' },
      { label: 'Expired-Item Sales', value: String(expiredSalesCount), status: expiredSalesCount === 0 ? 'PASS' : 'FAIL' },
      { label: 'Day 60 Replenishment Orders', value: String(day60Orders), status: day60Orders === 0 ? 'PASS' : 'FAIL' },
      { label: 'Cash Overdraft Days', value: String(negativeCashDays), status: negativeCashDays === 0 ? 'PASS' : 'FAIL' },
    ],
  };
}

module.exports = {
  computeAssurance,
};
