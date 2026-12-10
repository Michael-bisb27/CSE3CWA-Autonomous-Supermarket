const { computeAssurance } = require('./assuranceService');

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

const ALL_EVENT_TYPES = [
  'LOW_STOCK',
  'SOLD_OUT',
  'NEAR_EXPIRY',
  'EXPIRY_WRITEOFF',
  'SLOW_MOVING',
  'REPLENISHMENT_ORDERED',
  'CASH_CONSTRAINED',
];

function getFullReport(db, runId) {
  const run = db.prepare('SELECT * FROM simulation_runs WHERE run_id = ?').get(runId);
  if (!run) return null;

  const dailySummaries = db
    .prepare('SELECT * FROM daily_summaries WHERE run_id = ? ORDER BY day ASC')
    .all(runId);

  // ======================== PART 1: BUSINESS PERFORMANCE ========================
  const totals = dailySummaries.reduce(
    (acc, d) => {
      acc.customers += d.customer_count;
      acc.transactions += d.transaction_count;
      acc.unitsSold += d.units_sold;
      acc.revenue += d.daily_revenue;
      acc.cogs += d.daily_cogs;
      acc.grossProfit += d.daily_gross_profit;
      acc.replenishmentUnits += d.replenishment_units;
      acc.replenishmentSpend += d.replenishment_spend;
      acc.expiredUnits += d.expired_units;
      acc.expiredWriteoffValue += d.expired_writeoff_value;
      acc.stockoutEncounters += d.stockout_events;
      acc.lowStockEvents += d.low_stock_events;
      return acc;
    },
    {
      customers: 0,
      transactions: 0,
      unitsSold: 0,
      revenue: 0,
      cogs: 0,
      grossProfit: 0,
      replenishmentUnits: 0,
      replenishmentSpend: 0,
      expiredUnits: 0,
      expiredWriteoffValue: 0,
      stockoutEncounters: 0,
      lowStockEvents: 0,
    }
  );

  const revenue = round2(totals.revenue);
  const cogs = round2(totals.cogs);
  const grossProfit = round2(totals.grossProfit);
  const grossMarginPct = revenue > 0 ? round2((grossProfit / revenue) * 100) : 0;
  const expiredWriteoffValue = round2(totals.expiredWriteoffValue);
  const netCommercialProfit = round2(grossProfit - expiredWriteoffValue);
  const avgCustomersPerDay = round2(totals.customers / 60);
  const avgBasketSize = totals.transactions > 0 ? round2(totals.unitsSold / totals.transactions) : 0;
  const avgTransactionValue = totals.transactions > 0 ? round2(revenue / totals.transactions) : 0;

  // Weekday vs Weekend comparison
  const weekdayDays = dailySummaries.filter((d) => d.is_weekend === 0);
  const weekendDays = dailySummaries.filter((d) => d.is_weekend === 1);

  function summarizeSegment(days, label) {
    const count = days.length || 1;
    const cust = days.reduce((s, d) => s + d.customer_count, 0);
    const txs = days.reduce((s, d) => s + d.transaction_count, 0);
    const units = days.reduce((s, d) => s + d.units_sold, 0);
    const rev = round2(days.reduce((s, d) => s + d.daily_revenue, 0));
    const gp = round2(days.reduce((s, d) => s + d.daily_gross_profit, 0));
    return {
      segment: label,
      daysCount: days.length,
      avgCustomersPerDay: round2(cust / count),
      avgTransactionsPerDay: round2(txs / count),
      avgUnitsPerDay: round2(units / count),
      avgDailyRevenue: round2(rev / count),
      avgDailyGrossProfit: round2(gp / count),
      avgBasketSize: txs > 0 ? round2(units / txs) : 0,
      avgTransactionValue: txs > 0 ? round2(rev / txs) : 0,
      totalRevenue: rev,
    };
  }

  const weekdayVsWeekend = [
    summarizeSegment(weekdayDays, 'Weekday (Mon–Fri)'),
    summarizeSegment(weekendDays, 'Weekend (Sat–Sun)'),
  ];

  // Category performance
  const categorySales = db
    .prepare(`
      SELECT
        p.category,
        COUNT(DISTINCT p.product_id) AS sku_count,
        COALESCE(SUM(ti.quantity), 0) AS units_sold,
        COALESCE(SUM(ti.line_revenue), 0) AS revenue,
        COALESCE(SUM(ti.line_cogs), 0) AS cogs
      FROM products p
      LEFT JOIN transaction_items ti ON p.product_id = ti.product_id AND ti.run_id = ?
      GROUP BY p.category
      ORDER BY revenue DESC
    `)
    .all(runId);

  const categoryWriteoffs = db
    .prepare(`
      SELECT
        p.category,
        COALESCE(SUM(-m.qty_delta), 0) AS expired_units,
        COALESCE(SUM(-m.value_impact), 0) AS writeoff_value
      FROM products p
      LEFT JOIN inventory_movements m
        ON p.product_id = m.product_id AND m.run_id = ? AND m.movement_type = 'EXPIRY_WRITEOFF'
      GROUP BY p.category
    `)
    .all(runId);

  const writeoffByCatMap = new Map(categoryWriteoffs.map((r) => [r.category, r]));

  const categoryPerformance = categorySales.map((c) => {
    const wo = writeoffByCatMap.get(c.category) || { expired_units: 0, writeoff_value: 0 };
    const rev = round2(c.revenue);
    const cg = round2(c.cogs);
    const gp = round2(rev - cg);
    return {
      category: c.category,
      skuCount: c.sku_count,
      unitsSold: c.units_sold,
      revenue: rev,
      cogs: cg,
      grossProfit: gp,
      grossMarginPct: rev > 0 ? round2((gp / rev) * 100) : 0,
      expiredUnits: wo.expired_units,
      writeoffValue: round2(wo.writeoff_value),
    };
  });

  // Product-level 60-day performance
  const productPerf = db
    .prepare(`
      SELECT
        p.product_id,
        p.sku,
        p.name,
        p.pack_size,
        p.category,
        p.unit_cost,
        p.unit_price,
        p.initial_qty,
        p.is_perishable,
        p.shelf_life_days,
        p.demand_tier,
        COALESCE((SELECT SUM(quantity) FROM transaction_items WHERE run_id = ? AND product_id = p.product_id), 0) AS units_sold,
        COALESCE((SELECT SUM(line_revenue) FROM transaction_items WHERE run_id = ? AND product_id = p.product_id), 0) AS revenue,
        COALESCE((SELECT SUM(line_cogs) FROM transaction_items WHERE run_id = ? AND product_id = p.product_id), 0) AS cogs,
        COALESCE((SELECT SUM(-qty_delta) FROM inventory_movements WHERE run_id = ? AND product_id = p.product_id AND movement_type = 'EXPIRY_WRITEOFF'), 0) AS expired_units,
        COALESCE((SELECT SUM(-value_impact) FROM inventory_movements WHERE run_id = ? AND product_id = p.product_id AND movement_type = 'EXPIRY_WRITEOFF'), 0) AS writeoff_value,
        COALESCE((SELECT SUM(ordered_qty) FROM replenishment_orders WHERE run_id = ? AND product_id = p.product_id), 0) AS replenished_units,
        COALESCE((SELECT SUM(total_cost) FROM replenishment_orders WHERE run_id = ? AND product_id = p.product_id), 0) AS replenishment_spend,
        COALESCE((SELECT SUM(remaining_qty) FROM inventory_batches WHERE run_id = ? AND product_id = p.product_id), 0) AS closing_qty,
        COALESCE((SELECT COUNT(*) FROM store_brain_events WHERE run_id = ? AND product_id = p.product_id AND condition_type = 'SOLD_OUT'), 0) AS sold_out_days
      FROM products p
    `)
    .all(runId, runId, runId, runId, runId, runId, runId, runId, runId)
    .map((r) => {
      const rev = round2(r.revenue);
      const cg = round2(r.cogs);
      const gp = round2(rev - cg);
      const closingVal = round2(r.closing_qty * r.unit_cost);
      const avgDaily = r.units_sold / 60;
      const daysOfCover = avgDaily > 0 ? round2(r.closing_qty / avgDaily) : r.closing_qty > 0 ? 999 : 0;
      return {
        ...r,
        revenue: rev,
        cogs: cg,
        grossProfit: gp,
        writeoff_value: round2(r.writeoff_value),
        replenishment_spend: round2(r.replenishment_spend),
        closing_value: closingVal,
        days_of_cover: daysOfCover,
      };
    });

  const top10Products = [...productPerf]
    .sort((a, b) => b.revenue - a.revenue || b.units_sold - a.units_sold)
    .slice(0, 10);

  const bottom10Products = [...productPerf]
    .sort((a, b) => a.units_sold - b.units_sold || a.revenue - b.revenue)
    .slice(0, 10);

  // ======================== PART 2: INVENTORY & AUTONOMOUS OPERATIONS ========================
  const rawEventCounts = db
    .prepare(`
      SELECT condition_type, COUNT(*) AS cnt
      FROM store_brain_events
      WHERE run_id = ?
      GROUP BY condition_type
    `)
    .all(runId);
  const eventCountMap = new Map(rawEventCounts.map((e) => [e.condition_type, e.cnt]));

  // Explicit zero reporting for ALL required operational event types
  const eventCounts = ALL_EVENT_TYPES.map((type) => ({
    conditionType: type,
    count: eventCountMap.get(type) || 0,
  }));

  const topWriteoffSkus = [...productPerf]
    .filter((p) => p.expired_units > 0)
    .sort((a, b) => b.writeoff_value - a.writeoff_value)
    .slice(0, 10);

  const slowMovingSkus = db
    .prepare(`
      SELECT
        p.product_id, p.sku, p.name, p.category, p.unit_cost, p.initial_qty,
        COUNT(e.event_id) AS times_flagged,
        MIN(e.day) AS first_flagged_day
      FROM store_brain_events e
      JOIN products p ON e.product_id = p.product_id
      WHERE e.run_id = ? AND e.condition_type = 'SLOW_MOVING'
      GROUP BY p.product_id
      ORDER BY times_flagged DESC, p.unit_cost DESC
    `)
    .all(runId)
    .map((s) => {
      const perf = productPerf.find((x) => x.product_id === s.product_id);
      return {
        ...s,
        unitsSold: perf ? perf.units_sold : 0,
        closingQty: perf ? perf.closing_qty : 0,
        closingValue: perf ? perf.closing_value : 0,
        daysOfCover: perf ? perf.days_of_cover : 0,
      };
    });

  const totalOrderCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM replenishment_orders WHERE run_id = ?')
    .get(runId).cnt;

  const closingUnitsTotal = productPerf.reduce((s, p) => s + p.closing_qty, 0);

  // Material Store Brain Operational Cases (Condition Detected -> Action -> Outcome)
  const materialCases = db
    .prepare(`
      SELECT e.event_id, e.day, e.product_id, p.sku, p.name AS product_name, p.category,
             e.condition_type, e.severity, e.trigger_metric, e.action_taken, e.outcome_summary
      FROM store_brain_events e
      LEFT JOIN products p ON e.product_id = p.product_id
      WHERE e.run_id = ?
        AND e.condition_type IN ('SOLD_OUT', 'EXPIRY_WRITEOFF', 'CASH_CONSTRAINED', 'SLOW_MOVING', 'NEAR_EXPIRY')
      ORDER BY
        CASE e.condition_type
          WHEN 'CASH_CONSTRAINED' THEN 1
          WHEN 'EXPIRY_WRITEOFF' THEN 2
          WHEN 'SOLD_OUT' THEN 3
          WHEN 'SLOW_MOVING' THEN 4
          ELSE 5
        END,
        e.day ASC
      LIMIT 18
    `)
    .all(runId);

  // ======================== PART 3: COMMERCIAL DIAGNOSIS & RECOMMENDATIONS ========================
  const rteCat = categoryPerformance.find((c) => c.category === 'Ready-to-Eat') || {
    revenue: 0,
    grossProfit: 0,
    expiredUnits: 0,
    writeoffValue: 0,
  };
  const freshCat = categoryPerformance.find((c) => c.category === 'Fresh & Bakery') || {
    revenue: 0,
    grossProfit: 0,
    expiredUnits: 0,
    writeoffValue: 0,
  };
  const shortLifeWriteoffVal = round2(rteCat.writeoffValue + freshCat.writeoffValue);
  const shortLifeWriteoffShare =
    expiredWriteoffValue > 0 ? round2((shortLifeWriteoffVal / expiredWriteoffValue) * 100) : 0;
  const topSpoiledSku = topWriteoffSkus[0];

  const slowMovingCapital = round2(slowMovingSkus.reduce((s, x) => s + x.closingValue, 0));
  const slowMovingShareOfClosing =
    run.closing_inventory_value > 0
      ? round2((slowMovingCapital / run.closing_inventory_value) * 100)
      : 0;
  const topSlowSku = slowMovingSkus[0] || bottom10Products[0];

  const cashConstrainedCount = eventCountMap.get('CASH_CONSTRAINED') || 0;
  const soldOutCount = eventCountMap.get('SOLD_OUT') || 0;
  const minCashDay = dailySummaries.reduce(
    (minD, d) => (d.closing_cash < minD.closing_cash ? d : minD),
    dailySummaries[0]
  );
  const topSoldOutSku = [...productPerf].sort((a, b) => b.sold_out_days - a.sold_out_days)[0];

  const commercialFindings = [
    {
      id: 'FINDING-01',
      title: 'Short-Shelf-Life Perishable Spoilage vs. Availability Trade-Off',
      categoryFocus: 'Ready-to-Eat & Fresh Bakery (2–4 Day Shelf Life)',
      severity: 'HIGH',
      observation: `Across the 60-day operating window, total expiry write-offs reached A$${expiredWriteoffValue.toFixed(2)} (${totals.expiredUnits} units), with Ready-to-Eat and Fresh & Bakery accounting for A$${shortLifeWriteoffVal.toFixed(2)} (${shortLifeWriteoffShare}% of total store spoilage).`,
      evidence: `Ready-to-Eat generated A$${rteCat.grossProfit.toFixed(2)} in gross profit while absorbing A$${rteCat.writeoffValue.toFixed(2)} (${rteCat.expiredUnits} units) in expiry write-offs; Fresh & Bakery incurred A$${freshCat.writeoffValue.toFixed(2)} (${freshCat.expiredUnits} units). ${topSpoiledSku ? `The single highest-loss SKU was ${topSpoiledSku.name} (${topSpoiledSku.sku}) with ${topSpoiledSku.expired_units} expired units (A$${topSpoiledSku.writeoff_value.toFixed(2)} cost write-off).` : ''}`,
      diagnosis: `Weekend CBD foot traffic drops to ${weekdayVsWeekend[1].avgCustomersPerDay} customers/day vs. ${weekdayVsWeekend[0].avgCustomersPerDay} on weekdays, with Ready-to-Eat demand falling sharply on Saturdays and Sundays. Because the Store Brain uses a uniform trailing 7-day average demand without day-of-week seasonality, Friday evening replenishment orders over-deliver 2-day shelf-life items into slower weekend trading.`,
      businessImplication: `Every expired Ready-to-Eat unit directly erodes store net margin (reducing 60-day gross profit of A$${grossProfit.toFixed(2)} to A$${netCommercialProfit.toFixed(2)} after write-offs) and ties up operating cash that could fund high-velocity weekday staples.`,
      recommendation: `Implement a day-of-week demand multiplier in the Store Brain for 2–3 day perishables (cutting Friday/Saturday EOD order quantities by 30%–35% for Ready-to-Eat) and introduce automated 25%–30% dynamic markdowns on NEAR_EXPIRY batches expiring within 24 hours.`,
      modelLimitation: `The current simulation uses fixed static retail prices with no markdown/clearance elasticity and a flat 1-day supplier lead time without supplier minimum order quantities (MOQs). Projected spoilage reductions must be validated against real price-elasticity data.`,
    },
    {
      id: 'FINDING-02',
      title: 'Capital Lock-Up in Slow-Moving Occasional SKUs',
      categoryFocus: 'Household Essentials, Pantry & Personal Convenience',
      severity: 'MEDIUM',
      observation: `${slowMovingSkus.length} SKUs were flagged as SLOW_MOVING by the Store Brain during the 60-day run, locking up A$${slowMovingCapital.toFixed(2)} in closing inventory value (${slowMovingShareOfClosing}% of total closing inventory of A$${Number(run.closing_inventory_value).toFixed(2)}).`,
      evidence: `${topSlowSku ? `${topSlowSku.name} (${topSlowSku.sku}) closed Day 60 with ${topSlowSku.closingQty ?? topSlowSku.closing_qty} units on hand (A$${(topSlowSku.closingValue ?? topSlowSku.closing_value).toFixed(2)} tied capital) after selling only ${topSlowSku.unitsSold ?? topSlowSku.units_sold} units over 60 days.` : ''} While the Store Brain correctly suppressed new replenishment for flagged slow movers, the initial opening allocation (A$${Number(run.opening_inventory_cost).toFixed(2)} of A$40,000.00 budget) over-weighted high-unit-cost occasional lines.`,
      diagnosis: `An unstaffed CBD convenience store near Swanston Street primarily serves commuter grab-and-go and compact apartment top-ups rather than bulk household shopping. Allocating 190–280 opening units to occasional SKUs (e.g., Laundry Capsules, Folding Umbrellas, Olive Oil) creates multi-month days-of-cover with low inventory turn.`,
      businessImplication: `Excess opening stock in slow movers does not expire, so it avoids write-offs, but it reduces return on invested inventory capital and shrinks shelf space available for faster-turning Cold Drinks and Dairy staples.`,
      recommendation: `Rebalance the opening buy plan for future store rollouts by trimming opening depth on occasional SKUs by 50%–60% (freeing ~A$6,000–A$8,000 in opening budget) and reallocating shelf facings toward top-10 high-velocity staples.`,
      modelLimitation: `The simulation does not model physical shelf-space/chiller cubic capacity constraints, vendor rebates, or weather-driven demand spikes (e.g., sudden Melbourne rain driving umbrella sales).`,
    },
    {
      id: 'FINDING-03',
      title: 'High-Velocity Staple Stockouts & Working-Capital Pacing',
      categoryFocus: 'Cash Liquidity, Service Level & Replenishment Cadence',
      severity: cashConstrainedCount > 0 || soldOutCount > 15 ? 'HIGH' : 'MEDIUM',
      observation: `The store recorded ${totals.stockoutEncounters} daytime customer stockout encounters and ${soldOutCount} end-of-day SOLD_OUT SKU events across 60 days, while operating cash reached a trough of A$${minCashDay.closing_cash.toFixed(2)} on Day ${minCashDay.day} before closing at A$${Number(run.closing_cash).toFixed(2)} (${cashConstrainedCount} CASH_CONSTRAINED replenishment events).`,
      evidence: `${topSoldOutSku && topSoldOutSku.sold_out_days > 0 ? `${topSoldOutSku.name} (${topSoldOutSku.sku}) hit SOLD_OUT at close on ${topSoldOutSku.sold_out_days} separate days despite generating A$${topSoldOutSku.revenue.toFixed(2)} in revenue (${topSoldOutSku.units_sold} units sold).` : ''} Across the 60 days, the Store Brain executed ${totalOrderCount} replenishment orders totalling ${totals.replenishmentUnits} units and A$${round2(totals.replenishmentSpend).toFixed(2)} in spend with zero cash overdrafts.`,
      diagnosis: `High-velocity staples experience daytime demand spikes on peak weekdays that exhaust on-hand stock before the EOD replenishment cycle triggers a next-morning delivery. Because replenishment uses a fixed 1-day lead time and immediate cash deduction, simultaneous multi-SKU restocks create brief liquidity pinches and single-day availability gaps.`,
      businessImplication: `Each unfulfilled customer basket line represents lost high-margin sales and erodes repeat-visit trust in an unstaffed store where customers cannot ask staff for backroom stock.`,
      recommendation: `Raise the Store Brain reorder threshold for top-10 non-perishable and 10–14 day Dairy staples by +0.5 days of cover once operating cash exceeds A$20,000, and evaluate a midday express replenishment wave for top-5 weekday lunch staples.`,
      modelLimitation: `The model assumes lost sales when a SKU is out of stock (no cross-SKU substitution by shoppers) and excludes fixed operating expenses (CBD rent, refrigeration power, cleaning, and payment processing fees), so operating cash reflects merchandise cash flow only.`,
    },
  ];

  const assurance = computeAssurance(db, runId);

  return {
    run: {
      ...run,
      config: JSON.parse(run.config_json),
    },
    part1: {
      kpis: {
        totalCustomers: totals.customers,
        totalTransactions: totals.transactions,
        unitsSold: totals.unitsSold,
        salesRevenue: revenue,
        cogs,
        grossProfit,
        grossMarginPct,
        expiryWriteoffUnits: totals.expiredUnits,
        expiryWriteoffValue: expiredWriteoffValue,
        netCommercialProfit,
        openingCash: run.opening_cash,
        closingCash: run.closing_cash,
        openingInventoryCost: run.opening_inventory_cost,
        closingInventoryValue: run.closing_inventory_value,
        avgCustomersPerDay,
        avgBasketSize,
        avgTransactionValue,
      },
      weekdayVsWeekend,
      dailySeries: dailySummaries,
      categoryPerformance,
      top10Products,
      bottom10Products,
    },
    part2: {
      eventCounts,
      writeoffsByCategory: categoryPerformance.map((c) => ({
        category: c.category,
        expiredUnits: c.expiredUnits,
        writeoffValue: c.writeoffValue,
      })),
      topWriteoffSkus,
      slowMovingSkus,
      replenishmentSummary: {
        totalOrders: totalOrderCount,
        totalUnitsOrdered: totals.replenishmentUnits,
        totalSpend: round2(totals.replenishmentSpend),
        closingInventoryUnits: closingUnitsTotal,
        closingInventoryValue: run.closing_inventory_value,
      },
      materialCases,
    },
    part3: {
      findings: commercialFindings,
    },
    part4: assurance,
  };
}

function getDailyReport(db, runId, day) {
  const summary = db
    .prepare('SELECT * FROM daily_summaries WHERE run_id = ? AND day = ?')
    .get(runId, day);
  if (!summary) return null;

  const deliveries = db
    .prepare(`
      SELECT o.*, p.sku, p.name AS product_name, p.category, b.batch_id, b.expiry_day
      FROM replenishment_orders o
      JOIN products p ON o.product_id = p.product_id
      LEFT JOIN inventory_batches b ON b.order_id = o.order_id AND b.run_id = o.run_id
      WHERE o.run_id = ? AND o.expected_delivery_day = ?
      ORDER BY o.order_id ASC
    `)
    .all(runId, day);

  const writeoffs = db
    .prepare(`
      SELECT m.*, p.sku, p.name AS product_name, p.category, b.received_day, b.expiry_day
      FROM inventory_movements m
      JOIN products p ON m.product_id = p.product_id
      JOIN inventory_batches b ON m.batch_id = b.batch_id
      WHERE m.run_id = ? AND m.day = ? AND m.movement_type = 'EXPIRY_WRITEOFF'
      ORDER BY m.movement_id ASC
    `)
    .all(runId, day);

  const timeSlotBreakdown = db
    .prepare(`
      SELECT time_slot, mission_type,
             COUNT(*) AS transaction_count,
             COALESCE(SUM(total_units), 0) AS units_sold,
             COALESCE(SUM(total_revenue), 0) AS revenue
      FROM transactions
      WHERE run_id = ? AND day = ?
      GROUP BY time_slot, mission_type
      ORDER BY CASE time_slot
        WHEN 'MORNING_COMMUTE' THEN 1
        WHEN 'LUNCH_RUSH' THEN 2
        WHEN 'EVENING_TOPUP' THEN 3
        ELSE 4 END
    `)
    .all(runId, day);

  const transactions = db
    .prepare(`
      SELECT * FROM transactions
      WHERE run_id = ? AND day = ?
      ORDER BY transaction_id ASC
    `)
    .all(runId, day);

  const ordersPlaced = db
    .prepare(`
      SELECT o.*, p.sku, p.name AS product_name, p.category
      FROM replenishment_orders o
      JOIN products p ON o.product_id = p.product_id
      WHERE o.run_id = ? AND o.ordered_day = ?
      ORDER BY o.order_id ASC
    `)
    .all(runId, day);

  const brainEvents = db
    .prepare(`
      SELECT e.*, p.sku, p.name AS product_name, p.category
      FROM store_brain_events e
      LEFT JOIN products p ON e.product_id = p.product_id
      WHERE e.run_id = ? AND e.day = ?
      ORDER BY e.event_id ASC
    `)
    .all(runId, day);

  return {
    summary,
    morning: {
      deliveries,
      writeoffs,
    },
    daytime: {
      timeSlotBreakdown,
      transactions,
    },
    endOfDay: {
      ordersPlaced,
      brainEvents,
      day60CutoffApplied: day === 60,
    },
  };
}

function getTransactionDetail(db, runId, transactionId) {
  const tx = db
    .prepare('SELECT * FROM transactions WHERE run_id = ? AND transaction_id = ?')
    .get(runId, transactionId);
  if (!tx) return null;

  const items = db
    .prepare(`
      SELECT ti.*, p.sku, p.name AS product_name, p.category, b.source_type, b.received_day, b.expiry_day
      FROM transaction_items ti
      JOIN products p ON ti.product_id = p.product_id
      JOIN inventory_batches b ON ti.batch_id = b.batch_id
      WHERE ti.run_id = ? AND ti.transaction_id = ?
      ORDER BY ti.item_id ASC
    `)
    .all(runId, transactionId);

  return { transaction: tx, items };
}

function getAuditLedger(db, runId, filters = {}) {
  const where = ['m.run_id = ?'];
  const params = [runId];

  if (filters.productId) {
    where.push('m.product_id = ?');
    params.push(filters.productId);
  }
  if (filters.day) {
    where.push('m.day = ?');
    params.push(Number(filters.day));
  }
  if (filters.movementType) {
    where.push('m.movement_type = ?');
    params.push(filters.movementType);
  }
  if (filters.referenceId) {
    where.push('m.reference_id LIKE ?');
    params.push(`%${filters.referenceId}%`);
  }

  const limit = Math.min(250, Number(filters.limit) || 120);

  const movements = db
    .prepare(`
      SELECT m.*, p.sku, p.name AS product_name, p.category,
             b.source_type, b.received_day, b.expiry_day, b.remaining_qty AS batch_remaining_qty
      FROM inventory_movements m
      JOIN products p ON m.product_id = p.product_id
      JOIN inventory_batches b ON m.batch_id = b.batch_id
      WHERE ${where.join(' AND ')}
      ORDER BY m.day ASC, m.movement_id ASC
      LIMIT ?
    `)
    .all(...params, limit);

  let batches = [];
  if (filters.productId) {
    batches = db
      .prepare(`
        SELECT b.*, p.sku, p.name AS product_name
        FROM inventory_batches b
        JOIN products p ON b.product_id = p.product_id
        WHERE b.run_id = ? AND b.product_id = ?
        ORDER BY b.received_day ASC, b.batch_id ASC
      `)
      .all(runId, filters.productId);
  }

  return { movements, batches };
}

module.exports = {
  getFullReport,
  getDailyReport,
  getTransactionDetail,
  getAuditLedger,
};
