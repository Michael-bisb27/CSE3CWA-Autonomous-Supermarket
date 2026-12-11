const { SIMULATION_CONFIG } = require('./config');
const { createPRNG, randInt, sampleNormal, weightedPick } = require('./prng');
const { CATALOGUE, seedProducts } = require('../data/catalogue');

function toCents(dollars) {
  return Math.round((dollars + Number.EPSILON) * 100);
}

function fromCents(cents) {
  return Math.round(cents) / 100;
}

function generateRunId(seed) {
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:T.Z]/g, '').slice(2, 12);
  const suffix = String(seed % 10000).padStart(4, '0');
  return `RUN-${stamp}-${suffix}`;
}

/**
 * Executes a complete 60-day autonomous supermarket simulation inside a single SQLite transaction.
 * Guarantees exact cent-level accounting, strict FEFO issuance, zero overselling, zero expired sales,
 * and zero Day-60 replenishment orders.
 */
function runSimulation(db, options = {}) {
  const startTime = Date.now();
  const seed = Number.isInteger(options.seed)
    ? options.seed
    : Math.floor(Math.random() * 900000) + 100000;
  const runId = options.runId || generateRunId(seed);
  const isSubmitted = options.isSubmitted ? 1 : 0;

  seedProducts(db);

  const overrides = options.openingQuantities || null;
  const products = db
    .prepare('SELECT * FROM products ORDER BY product_id ASC')
    .all()
    .map((p) => {
      const effectiveQty =
        overrides && Object.prototype.hasOwnProperty.call(overrides, p.product_id)
          ? overrides[p.product_id]
          : p.initial_qty;

      if (
        typeof effectiveQty !== 'number' ||
        !Number.isFinite(effectiveQty) ||
        !Number.isInteger(effectiveQty) ||
        effectiveQty < 0
      ) {
        const err = new Error(
          `Invalid opening quantity for ${p.sku}: must be a non-negative integer.`
        );
        err.code = 'INVALID_OPENING_QUANTITY';
        throw err;
      }

      return {
        ...p,
        initial_qty: effectiveQty,
        unit_cost_cents: toCents(p.unit_cost),
        unit_price_cents: toCents(p.unit_price),
        margin_cents: toCents(p.unit_price) - toCents(p.unit_cost),
        mission_tags: JSON.parse(p.mission_tags_json),
      };
    });

  const openingInventoryCostCents = products.reduce(
    (sum, p) => sum + p.unit_cost_cents * p.initial_qty,
    0
  );
  const openingBudgetCents = toCents(SIMULATION_CONFIG.openingInventoryBudget);
  if (openingInventoryCostCents > openingBudgetCents) {
    const err = new Error(
      `Opening inventory cost A$${fromCents(openingInventoryCostCents).toFixed(2)} exceeds maximum budget A$${SIMULATION_CONFIG.openingInventoryBudget.toFixed(2)}`
    );
    err.code = 'BUDGET_EXCEEDED';
    throw err;
  }

  const openingCashCents = toCents(SIMULATION_CONFIG.openingCash);
  const rng = createPRNG(seed);

  // Prepared statements for high-throughput single-transaction execution (< 300ms)
  const insertRunStmt = db.prepare(`
    INSERT INTO simulation_runs (
      run_id, created_at, seed, is_submitted, status,
      opening_inventory_budget, opening_inventory_cost,
      opening_cash, closing_cash, closing_inventory_value, config_json
    ) VALUES (
      @run_id, @created_at, @seed, @is_submitted, 'COMPLETED',
      @opening_inventory_budget, @opening_inventory_cost,
      @opening_cash, @closing_cash, @closing_inventory_value, @config_json
    )
  `);

  const updateRunClosingStmt = db.prepare(`
    UPDATE simulation_runs
    SET closing_cash = @closing_cash, closing_inventory_value = @closing_inventory_value
    WHERE run_id = @run_id
  `);

  const insertBatchStmt = db.prepare(`
    INSERT INTO inventory_batches (
      run_id, product_id, source_type, order_id, received_day, expiry_day,
      initial_qty, remaining_qty, unit_cost
    ) VALUES (
      @run_id, @product_id, @source_type, @order_id, @received_day, @expiry_day,
      @initial_qty, @remaining_qty, @unit_cost
    )
  `);

  const updateBatchQtyStmt = db.prepare(`
    UPDATE inventory_batches SET remaining_qty = @remaining_qty WHERE batch_id = @batch_id
  `);

  const insertMovementStmt = db.prepare(`
    INSERT INTO inventory_movements (
      run_id, day, product_id, batch_id, movement_type,
      qty_delta, unit_cost, value_impact, reference_id
    ) VALUES (
      @run_id, @day, @product_id, @batch_id, @movement_type,
      @qty_delta, @unit_cost, @value_impact, @reference_id
    )
  `);

  const insertTxStmt = db.prepare(`
    INSERT INTO transactions (
      run_id, day, day_of_week, is_weekend, time_slot, mission_type,
      total_units, total_revenue, total_cogs
    ) VALUES (
      @run_id, @day, @day_of_week, @is_weekend, @time_slot, @mission_type,
      @total_units, @total_revenue, @total_cogs
    )
  `);

  const insertTxItemStmt = db.prepare(`
    INSERT INTO transaction_items (
      transaction_id, run_id, product_id, batch_id, quantity,
      unit_price, unit_cost, line_revenue, line_cogs
    ) VALUES (
      @transaction_id, @run_id, @product_id, @batch_id, @quantity,
      @unit_price, @unit_cost, @line_revenue, @line_cogs
    )
  `);

  const insertOrderStmt = db.prepare(`
    INSERT INTO replenishment_orders (
      run_id, ordered_day, expected_delivery_day, product_id,
      ordered_qty, unit_cost, total_cost, status, reason
    ) VALUES (
      @run_id, @ordered_day, @expected_delivery_day, @product_id,
      @ordered_qty, @unit_cost, @total_cost, 'DELIVERED', @reason
    )
  `);

  const insertEventStmt = db.prepare(`
    INSERT INTO store_brain_events (
      run_id, day, product_id, condition_type, severity,
      trigger_metric, action_taken, outcome_summary
    ) VALUES (
      @run_id, @day, @product_id, @condition_type, @severity,
      @trigger_metric, @action_taken, @outcome_summary
    )
  `);

  const insertDailyStmt = db.prepare(`
    INSERT INTO daily_summaries (
      run_id, day, day_of_week, is_weekend, opening_cash, closing_cash,
      customer_count, transaction_count, units_sold, daily_revenue,
      daily_cogs, daily_gross_profit, replenishment_units, replenishment_spend,
      expired_units, expired_writeoff_value, stockout_events, low_stock_events,
      closing_inventory_units, closing_inventory_value
    ) VALUES (
      @run_id, @day, @day_of_week, @is_weekend, @opening_cash, @closing_cash,
      @customer_count, @transaction_count, @units_sold, @daily_revenue,
      @daily_cogs, @daily_gross_profit, @replenishment_units, @replenishment_spend,
      @expired_units, @expired_writeoff_value, @stockout_events, @low_stock_events,
      @closing_inventory_units, @closing_inventory_value
    )
  `);

  const executeTx = db.transaction(() => {
    const createdAt = new Date().toISOString();

    // 1. Create initial run row (closing values updated at end of transaction)
    insertRunStmt.run({
      run_id: runId,
      created_at: createdAt,
      seed,
      is_submitted: isSubmitted,
      opening_inventory_budget: SIMULATION_CONFIG.openingInventoryBudget,
      opening_inventory_cost: fromCents(openingInventoryCostCents),
      opening_cash: SIMULATION_CONFIG.openingCash,
      closing_cash: SIMULATION_CONFIG.openingCash,
      closing_inventory_value: fromCents(openingInventoryCostCents),
      config_json: JSON.stringify(SIMULATION_CONFIG),
    });

    // In-memory state mirrors SQLite for speed while every mutation is persisted synchronously
    const batchesByProduct = new Map();
    const dailySalesHistory = new Map(); // product_id -> array[61] of units sold per day
    const pendingDeliveriesByDay = new Map(); // delivery_day -> array of order records

    for (const p of products) {
      batchesByProduct.set(p.product_id, []);
      dailySalesHistory.set(p.product_id, new Array(61).fill(0));

      // Opening inventory batch received on Day 1
      const expiryDay = p.is_perishable ? 1 + p.shelf_life_days : null;
      const batchRes = insertBatchStmt.run({
        run_id: runId,
        product_id: p.product_id,
        source_type: 'OPENING',
        order_id: null,
        received_day: 1,
        expiry_day: expiryDay,
        initial_qty: p.initial_qty,
        remaining_qty: p.initial_qty,
        unit_cost: p.unit_cost,
      });
      const batchId = Number(batchRes.lastInsertRowid);

      batchesByProduct.get(p.product_id).push({
        batch_id: batchId,
        product_id: p.product_id,
        received_day: 1,
        expiry_day: expiryDay,
        remaining_qty: p.initial_qty,
        unit_cost: p.unit_cost,
        unit_cost_cents: p.unit_cost_cents,
      });

      insertMovementStmt.run({
        run_id: runId,
        day: 1,
        product_id: p.product_id,
        batch_id: batchId,
        movement_type: 'OPENING',
        qty_delta: p.initial_qty,
        unit_cost: p.unit_cost,
        value_impact: fromCents(p.unit_cost_cents * p.initial_qty),
        reference_id: `OPENING-${runId}`,
      });
    }

    // Helper: get active (sellable) batches in strict FEFO order
    function getActiveBatchesFEFO(productId, currentDay) {
      const list = batchesByProduct.get(productId);
      return list
        .filter((b) => b.remaining_qty > 0 && (b.expiry_day === null || b.expiry_day > currentDay))
        .sort((a, b) => {
          if (a.expiry_day === null && b.expiry_day === null) return a.batch_id - b.batch_id;
          if (a.expiry_day === null) return 1;
          if (b.expiry_day === null) return -1;
          if (a.expiry_day !== b.expiry_day) return a.expiry_day - b.expiry_day;
          return a.batch_id - b.batch_id;
        });
    }

    function getSellableQty(productId, currentDay) {
      const list = batchesByProduct.get(productId);
      let total = 0;
      for (const b of list) {
        if (b.remaining_qty > 0 && (b.expiry_day === null || b.expiry_day > currentDay)) {
          total += b.remaining_qty;
        }
      }
      return total;
    }

    function getTrailingAvgDailySales(productId, currentDay, windowDays = 7) {
      const hist = dailySalesHistory.get(productId);
      const startDay = Math.max(1, currentDay - windowDays + 1);
      const countDays = currentDay - startDay + 1;
      let sum = 0;
      for (let k = startDay; k <= currentDay; k++) {
        sum += hist[k];
      }
      return { total: sum, avg: sum / countDays };
    }

    let currentCashCents = openingCashCents;

    // ======================== 60-DAY SIMULATION LOOP ========================
    for (let day = 1; day <= SIMULATION_CONFIG.horizonDays; day++) {
      const dowIndex = (day - 1) % 7;
      const dayOfWeek = SIMULATION_CONFIG.dayOfWeekLabels[dowIndex];
      const isWeekend = dowIndex >= 5 ? 1 : 0;
      const dayOpeningCashCents = currentCashCents;

      let dayExpiredUnits = 0;
      let dayExpiredValueCents = 0;

      // ---------- PHASE A: MORNING (PRE-OPENING) ----------
      // A1. Receive scheduled replenishment deliveries ordered at close of day - 1
      const deliveries = pendingDeliveriesByDay.get(day) || [];
      for (const order of deliveries) {
        const prod = order.product;
        const expiryDay = prod.is_perishable ? day + prod.shelf_life_days : null;
        const batchRes = insertBatchStmt.run({
          run_id: runId,
          product_id: prod.product_id,
          source_type: 'REPLENISHMENT',
          order_id: order.order_id,
          received_day: day,
          expiry_day: expiryDay,
          initial_qty: order.ordered_qty,
          remaining_qty: order.ordered_qty,
          unit_cost: prod.unit_cost,
        });
        const batchId = Number(batchRes.lastInsertRowid);
        batchesByProduct.get(prod.product_id).push({
          batch_id: batchId,
          product_id: prod.product_id,
          received_day: day,
          expiry_day: expiryDay,
          remaining_qty: order.ordered_qty,
          unit_cost: prod.unit_cost,
          unit_cost_cents: prod.unit_cost_cents,
        });

        insertMovementStmt.run({
          run_id: runId,
          day,
          product_id: prod.product_id,
          batch_id: batchId,
          movement_type: 'REPLENISHMENT_IN',
          qty_delta: order.ordered_qty,
          unit_cost: prod.unit_cost,
          value_impact: fromCents(prod.unit_cost_cents * order.ordered_qty),
          reference_id: `PO-${order.order_id}`,
        });
      }

      // A2. Scan for expired batches (expiry_day <= day) and write them off before opening
      for (const p of products) {
        if (!p.is_perishable) continue;
        const list = batchesByProduct.get(p.product_id);
        for (const b of list) {
          if (b.remaining_qty > 0 && b.expiry_day !== null && b.expiry_day <= day) {
            const qtyExpired = b.remaining_qty;
            const valueLostCents = qtyExpired * b.unit_cost_cents;
            b.remaining_qty = 0;
            updateBatchQtyStmt.run({ remaining_qty: 0, batch_id: b.batch_id });

            insertMovementStmt.run({
              run_id: runId,
              day,
              product_id: p.product_id,
              batch_id: b.batch_id,
              movement_type: 'EXPIRY_WRITEOFF',
              qty_delta: -qtyExpired,
              unit_cost: b.unit_cost,
              value_impact: -fromCents(valueLostCents),
              reference_id: `EXP-D${day}-B${b.batch_id}`,
            });

            insertEventStmt.run({
              run_id: runId,
              day,
              product_id: p.product_id,
              condition_type: 'EXPIRY_WRITEOFF',
              severity: qtyExpired >= 6 ? 'CRITICAL' : 'WARNING',
              trigger_metric: `Batch #${b.batch_id} reached expiry_day=${b.expiry_day} with ${qtyExpired} unsold units`,
              action_taken: `Quarantined & wrote off ${qtyExpired} units pre-opening (FEFO safety gate)`,
              outcome_summary: `Write-off loss A$${fromCents(valueLostCents).toFixed(2)}; 0 expired units exposed to shoppers`,
            });

            dayExpiredUnits += qtyExpired;
            dayExpiredValueCents += valueLostCents;
          }
        }
      }

      // ---------- PHASE B: DAYTIME TRADING ----------
      const trafficCfg = isWeekend
        ? SIMULATION_CONFIG.trafficProfile.weekend
        : SIMULATION_CONFIG.trafficProfile.weekday;
      // Subtle weekly / mid-month foot traffic wave (realistic CBD office & uni rhythm)
      const seasonalFactor = 1 + 0.08 * Math.sin((day / 60) * Math.PI * 3);
      const customerCount = sampleNormal(
        rng,
        trafficCfg.meanCustomers * seasonalFactor,
        trafficCfg.stdDev,
        trafficCfg.min,
        trafficCfg.max
      );

      const slots = isWeekend
        ? SIMULATION_CONFIG.timeSlots.weekend
        : SIMULATION_CONFIG.timeSlots.weekday;

      let dayTransactions = 0;
      let dayUnitsSold = 0;
      let dayRevenueCents = 0;
      let dayCogsCents = 0;
      let dayStockoutEncounters = 0;

      for (let c = 0; c < customerCount; c++) {
        const slot = weightedPick(rng, slots, (s) => s.weight);
        const desiredLines = randInt(rng, slot.minLines, slot.maxLines);

        // Pick distinct SKUs for this shopping mission
        const chosenProducts = [];
        const chosenIds = new Set();

        for (let l = 0; l < desiredLines; l++) {
          const picked = weightedPick(rng, products, (p) => {
            if (chosenIds.has(p.product_id)) return 0;
            let w = SIMULATION_CONFIG.demandTierWeights[p.demand_tier] || 1;
            if (p.mission_tags.includes(slot.id)) {
              w *= SIMULATION_CONFIG.missionMatchBoost;
            }
            // Weekend boost for Fresh/Bakery & Pantry/Snacks, weekday boost for Ready-to-Eat
            if (isWeekend) {
              if (p.category === 'Ready-to-Eat') w *= 0.62;
              if (p.category === 'Pantry & Grocery' || p.category === 'Snacks & Confectionery') w *= 1.3;
              if (p.category === 'Fresh & Bakery') w *= 1.15;
            } else {
              if (p.category === 'Ready-to-Eat') w *= 1.35;
              if (p.category === 'Cold Drinks') w *= 1.15;
            }
            return w;
          });
          if (!picked || chosenIds.has(picked.product_id)) continue;
          chosenIds.add(picked.product_id);
          chosenProducts.push(picked);
        }

        // Attempt FEFO fulfillment for each chosen product
        const lineAllocations = [];
        let txUnits = 0;
        let txRevenueCents = 0;
        let txCogsCents = 0;

        for (const prod of chosenProducts) {
          // Quantity desired (mostly 1, sometimes 2 for staples/drinks/snacks)
          const qtyDesired =
            prod.demand_tier === 'staple' && rng() < 0.28
              ? 2
              : prod.demand_tier === 'frequent' && rng() < 0.14
              ? 2
              : 1;

          const activeBatches = getActiveBatchesFEFO(prod.product_id, day);
          let remainingToFulfill = qtyDesired;

          for (const batch of activeBatches) {
            if (remainingToFulfill <= 0) break;
            const take = Math.min(batch.remaining_qty, remainingToFulfill);
            if (take <= 0) continue;

            batch.remaining_qty -= take;
            updateBatchQtyStmt.run({
              remaining_qty: batch.remaining_qty,
              batch_id: batch.batch_id,
            });

            const lineRevCents = take * prod.unit_price_cents;
            const lineCogsCents = take * batch.unit_cost_cents;

            lineAllocations.push({
              product: prod,
              batch,
              quantity: take,
              line_revenue_cents: lineRevCents,
              line_cogs_cents: lineCogsCents,
            });

            txUnits += take;
            txRevenueCents += lineRevCents;
            txCogsCents += lineCogsCents;
            remainingToFulfill -= take;
          }

          if (remainingToFulfill > 0) {
            dayStockoutEncounters += 1;
          }
        }

        // Persist transaction if at least 1 unit was purchased
        if (txUnits > 0) {
          const txRes = insertTxStmt.run({
            run_id: runId,
            day,
            day_of_week: dayOfWeek,
            is_weekend: isWeekend,
            time_slot: slot.id,
            mission_type: slot.mission,
            total_units: txUnits,
            total_revenue: fromCents(txRevenueCents),
            total_cogs: fromCents(txCogsCents),
          });
          const txId = Number(txRes.lastInsertRowid);

          for (const alloc of lineAllocations) {
            insertTxItemStmt.run({
              transaction_id: txId,
              run_id: runId,
              product_id: alloc.product.product_id,
              batch_id: alloc.batch.batch_id,
              quantity: alloc.quantity,
              unit_price: alloc.product.unit_price,
              unit_cost: alloc.batch.unit_cost,
              line_revenue: fromCents(alloc.line_revenue_cents),
              line_cogs: fromCents(alloc.line_cogs_cents),
            });

            insertMovementStmt.run({
              run_id: runId,
              day,
              product_id: alloc.product.product_id,
              batch_id: alloc.batch.batch_id,
              movement_type: 'SALE_OUT',
              qty_delta: -alloc.quantity,
              unit_cost: alloc.batch.unit_cost,
              value_impact: -fromCents(alloc.line_cogs_cents),
              reference_id: `TX-${txId}`,
            });

            dailySalesHistory.get(alloc.product.product_id)[day] += alloc.quantity;
          }

          dayTransactions += 1;
          dayUnitsSold += txUnits;
          dayRevenueCents += txRevenueCents;
          dayCogsCents += txCogsCents;
        }
      }

      // Add daily sales revenue to operating cash before EOD replenishment review
      currentCashCents += dayRevenueCents;

      // ---------- PHASE C: END OF DAY (AUTONOMOUS STORE BRAIN) ----------
      let daySoldOutSkus = 0;
      let dayLowStockSkus = 0;
      let dayReplenishmentUnits = 0;
      let dayReplenishmentSpendCents = 0;

      const slowMovingSet = new Set();
      const replenishmentCandidates = [];

      for (const p of products) {
        const sellableQty = getSellableQty(p.product_id, day);
        const { total: trailing7Total, avg: avgDailySales } = getTrailingAvgDailySales(
          p.product_id,
          day,
          SIMULATION_CONFIG.storeBrain.slowMovingTrailingDays
        );
        const effectiveDailyDemand = Math.max(
          avgDailySales,
          p.demand_tier === 'staple' ? 6 : p.demand_tier === 'frequent' ? 3 : 0.8
        );

        // Determine shelf-life bucket for reorder points and target cover
        let reorderDays = SIMULATION_CONFIG.storeBrain.reorderPointDays.longLife;
        let targetDays = SIMULATION_CONFIG.storeBrain.targetCoverDays.longLife;
        if (p.is_perishable && p.shelf_life_days <= 4) {
          reorderDays = SIMULATION_CONFIG.storeBrain.reorderPointDays.shortPerishable;
          targetDays = SIMULATION_CONFIG.storeBrain.targetCoverDays.shortPerishable;
        } else if (p.is_perishable && p.shelf_life_days <= 14) {
          reorderDays = SIMULATION_CONFIG.storeBrain.reorderPointDays.mediumPerishable;
          targetDays = SIMULATION_CONFIG.storeBrain.targetCoverDays.mediumPerishable;
        }

        const reorderPoint = Math.max(2, Math.ceil(effectiveDailyDemand * reorderDays));

        // 1. Slow-moving detection (after Day 7)
        if (day >= SIMULATION_CONFIG.storeBrain.slowMovingMinDay) {
          const daysOfCover =
            avgDailySales > 0 ? sellableQty / avgDailySales : sellableQty > 0 ? 999 : 0;
          if (
            trailing7Total <= SIMULATION_CONFIG.storeBrain.slowMovingMaxTrailingUnits &&
            daysOfCover > SIMULATION_CONFIG.storeBrain.slowMovingMinDaysOfCover &&
            sellableQty > 0
          ) {
            slowMovingSet.add(p.product_id);
            // Log on first detection (Day 8) and weekly review days to keep audit log crisp
            if (day === 8 || day % 7 === 0) {
              insertEventStmt.run({
                run_id: runId,
                day,
                product_id: p.product_id,
                condition_type: 'SLOW_MOVING',
                severity: 'INFO',
                trigger_metric: `7d sales=${trailing7Total} units; on-hand=${sellableQty} (${daysOfCover >= 999 ? '>99' : daysOfCover.toFixed(1)}d cover)`,
                action_taken: 'Suppressed replenishment eligibility to prevent capital lock-up',
                outcome_summary: `A$${fromCents(sellableQty * p.unit_cost_cents).toFixed(2)} inventory capital flagged for range review`,
              });
            }
          }
        }

        // 2. Near-expiry detection (batches expiring on d+1 or d+2)
        if (p.is_perishable) {
          const expiringSoon = batchesByProduct
            .get(p.product_id)
            .filter(
              (b) =>
                b.remaining_qty > 0 &&
                b.expiry_day !== null &&
                (b.expiry_day === day + 1 || b.expiry_day === day + 2)
            );
          if (expiringSoon.length > 0) {
            const soonUnits = expiringSoon.reduce((s, b) => s + b.remaining_qty, 0);
            const earliestExp = Math.min(...expiringSoon.map((b) => b.expiry_day));
            insertEventStmt.run({
              run_id: runId,
              day,
              product_id: p.product_id,
              condition_type: 'NEAR_EXPIRY',
              severity: earliestExp === day + 1 ? 'WARNING' : 'INFO',
              trigger_metric: `${soonUnits} units expiring on Day ${earliestExp} (shelf life ${p.shelf_life_days}d)`,
              action_taken: 'Prioritized batch via FEFO & moderated next replenishment cap',
              outcome_summary: `At-risk cost value A$${fromCents(soonUnits * p.unit_cost_cents).toFixed(2)} monitored`,
            });
          }
        }

        // 3. Sold-out & low-stock detection
        if (sellableQty === 0) {
          daySoldOutSkus += 1;
          insertEventStmt.run({
            run_id: runId,
            day,
            product_id: p.product_id,
            condition_type: 'SOLD_OUT',
            severity: 'CRITICAL',
            trigger_metric: `Closing sellable stock = 0 units (avg demand ${avgDailySales.toFixed(1)}/day)`,
            action_taken:
              day < 60
                ? 'Queued high-urgency replenishment candidate (urgency=3.0)'
                : 'Day 60 cutoff active — no replenishment ordered',
            outcome_summary: 'Zero overselling enforced; queued for priority morning restock',
          });

          if (day < 60 && !slowMovingSet.has(p.product_id)) {
            replenishmentCandidates.push({
              product: p,
              sellableQty,
              reorderPoint,
              avgDailySales: effectiveDailyDemand,
              targetDays,
              urgencyScore: 3.0,
              reason: 'SOLD_OUT emergency restock',
            });
          }
        } else if (sellableQty <= reorderPoint) {
          dayLowStockSkus += 1;
          insertEventStmt.run({
            run_id: runId,
            day,
            product_id: p.product_id,
            condition_type: 'LOW_STOCK',
            severity: 'WARNING',
            trigger_metric: `Closing stock=${sellableQty} <= reorderPoint=${reorderPoint} (avg ${avgDailySales.toFixed(1)}/day)`,
            action_taken:
              day < 60
                ? slowMovingSet.has(p.product_id)
                  ? 'Replenishment suppressed (flagged SLOW_MOVING)'
                  : 'Queued standard replenishment candidate'
                : 'Day 60 cutoff active — no replenishment ordered',
            outcome_summary:
              day < 60
                ? 'Evaluated against cash budget and perishable shelf-life cap'
                : 'Closing inventory preserved for final reconciliation',
          });

          if (day < 60 && !slowMovingSet.has(p.product_id)) {
            const deficitRatio = (reorderPoint - sellableQty) / Math.max(1, reorderPoint);
            replenishmentCandidates.push({
              product: p,
              sellableQty,
              reorderPoint,
              avgDailySales: effectiveDailyDemand,
              targetDays,
              urgencyScore: 1.0 + deficitRatio,
              reason: `LOW_STOCK (${sellableQty} <= ${reorderPoint})`,
            });
          }
        }
      }

      // 4. Replenishment Execution (Days 1..59 ONLY)
      if (day < SIMULATION_CONFIG.horizonDays) {
        // Prioritize by urgencyScore * grossMarginPerUnit descending
        replenishmentCandidates.sort((a, b) => {
          const scoreA = a.urgencyScore * a.product.margin_cents;
          const scoreB = b.urgencyScore * b.product.margin_cents;
          if (scoreB !== scoreA) return scoreB - scoreA;
          return a.product.product_id.localeCompare(b.product.product_id);
        });

        for (const cand of replenishmentCandidates) {
          const p = cand.product;
          const targetStock = Math.max(
            cand.reorderPoint + 2,
            Math.ceil(cand.avgDailySales * cand.targetDays)
          );
          let desiredQty = Math.max(1, targetStock - cand.sellableQty);

          // Perishable order cap to prevent systematic spoilage
          if (p.is_perishable && p.shelf_life_days <= 14) {
            const perishableCap = Math.max(
              1,
              Math.floor(cand.avgDailySales * Math.max(1, p.shelf_life_days - 1))
            );
            desiredQty = Math.min(desiredQty, perishableCap);
          }

          const fullCostCents = desiredQty * p.unit_cost_cents;

          if (fullCostCents <= currentCashCents) {
            // Full replenishment affordable
            currentCashCents -= fullCostCents;
            const orderRes = insertOrderStmt.run({
              run_id: runId,
              ordered_day: day,
              expected_delivery_day: day + 1,
              product_id: p.product_id,
              ordered_qty: desiredQty,
              unit_cost: p.unit_cost,
              total_cost: fromCents(fullCostCents),
              reason: cand.reason,
            });
            const orderId = Number(orderRes.lastInsertRowid);

            if (!pendingDeliveriesByDay.has(day + 1)) {
              pendingDeliveriesByDay.set(day + 1, []);
            }
            pendingDeliveriesByDay.get(day + 1).push({
              order_id: orderId,
              product: p,
              ordered_qty: desiredQty,
            });

            dayReplenishmentUnits += desiredQty;
            dayReplenishmentSpendCents += fullCostCents;

            insertEventStmt.run({
              run_id: runId,
              day,
              product_id: p.product_id,
              condition_type: 'REPLENISHMENT_ORDERED',
              severity: 'INFO',
              trigger_metric: `${cand.reason}; priority=${((cand.urgencyScore * p.margin_cents) / 100).toFixed(2)}`,
              action_taken: `Ordered ${desiredQty} units (PO-${orderId}) for Day ${day + 1} delivery`,
              outcome_summary: `Committed A$${fromCents(fullCostCents).toFixed(2)}; remaining cash A$${fromCents(currentCashCents).toFixed(2)}`,
            });
          } else if (p.unit_cost_cents <= currentCashCents) {
            // Partial replenishment affordable under cash constraint
            const affordableQty = Math.floor(currentCashCents / p.unit_cost_cents);
            const partialCostCents = affordableQty * p.unit_cost_cents;
            currentCashCents -= partialCostCents;

            const orderRes = insertOrderStmt.run({
              run_id: runId,
              ordered_day: day,
              expected_delivery_day: day + 1,
              product_id: p.product_id,
              ordered_qty: affordableQty,
              unit_cost: p.unit_cost,
              total_cost: fromCents(partialCostCents),
              reason: `${cand.reason} (cash-capped partial)`,
            });
            const orderId = Number(orderRes.lastInsertRowid);

            if (!pendingDeliveriesByDay.has(day + 1)) {
              pendingDeliveriesByDay.set(day + 1, []);
            }
            pendingDeliveriesByDay.get(day + 1).push({
              order_id: orderId,
              product: p,
              ordered_qty: affordableQty,
            });

            dayReplenishmentUnits += affordableQty;
            dayReplenishmentSpendCents += partialCostCents;

            insertEventStmt.run({
              run_id: runId,
              day,
              product_id: p.product_id,
              condition_type: 'REPLENISHMENT_ORDERED',
              severity: 'INFO',
              trigger_metric: `Partial order ${affordableQty}/${desiredQty} units due to cash ceiling`,
              action_taken: `Ordered ${affordableQty} affordable units (PO-${orderId}) for Day ${day + 1}`,
              outcome_summary: `Committed A$${fromCents(partialCostCents).toFixed(2)}; remaining cash A$${fromCents(currentCashCents).toFixed(2)}`,
            });

            insertEventStmt.run({
              run_id: runId,
              day,
              product_id: p.product_id,
              condition_type: 'CASH_CONSTRAINED',
              severity: 'WARNING',
              trigger_metric: `Desired A$${fromCents(fullCostCents).toFixed(2)} exceeded cash A$${fromCents(currentCashCents + partialCostCents).toFixed(2)}`,
              action_taken: `Scaled order down from ${desiredQty} to ${affordableQty} units (0 overdraft)`,
              outcome_summary: `${desiredQty - affordableQty} units deferred to protect solvency`,
            });
          } else {
            // Even 1 unit cannot be afforded
            insertEventStmt.run({
              run_id: runId,
              day,
              product_id: p.product_id,
              condition_type: 'CASH_CONSTRAINED',
              severity: 'CRITICAL',
              trigger_metric: `Desired ${desiredQty}u (A$${fromCents(fullCostCents).toFixed(2)}) > cash A$${fromCents(currentCashCents).toFixed(2)}`,
              action_taken: 'Skipped replenishment order to enforce zero-overdraft gate',
              outcome_summary: 'Order deferred until daytime sales replenish operating cash',
            });
          }
        }
      } else {
        // Day 60 explicit cutoff: 0 replenishment orders placed, preserving exact 1:1 parity
        // between REPLENISHMENT_ORDERED events and replenishment_orders rows.
      }

      // Compute closing inventory units & value at end of Day d
      let closingInvUnits = 0;
      let closingInvValueCents = 0;
      for (const p of products) {
        const list = batchesByProduct.get(p.product_id);
        for (const b of list) {
          if (b.remaining_qty > 0) {
            closingInvUnits += b.remaining_qty;
            closingInvValueCents += b.remaining_qty * b.unit_cost_cents;
          }
        }
      }

      const dayGrossProfitCents = dayRevenueCents - dayCogsCents;

      insertDailyStmt.run({
        run_id: runId,
        day,
        day_of_week: dayOfWeek,
        is_weekend: isWeekend,
        opening_cash: fromCents(dayOpeningCashCents),
        closing_cash: fromCents(currentCashCents),
        customer_count: customerCount,
        transaction_count: dayTransactions,
        units_sold: dayUnitsSold,
        daily_revenue: fromCents(dayRevenueCents),
        daily_cogs: fromCents(dayCogsCents),
        daily_gross_profit: fromCents(dayGrossProfitCents),
        replenishment_units: dayReplenishmentUnits,
        replenishment_spend: fromCents(dayReplenishmentSpendCents),
        expired_units: dayExpiredUnits,
        expired_writeoff_value: fromCents(dayExpiredValueCents),
        stockout_events: dayStockoutEncounters,
        low_stock_events: dayLowStockSkus,
        closing_inventory_units: closingInvUnits,
        closing_inventory_value: fromCents(closingInvValueCents),
      });

      if (day === SIMULATION_CONFIG.horizonDays) {
        updateRunClosingStmt.run({
          run_id: runId,
          closing_cash: fromCents(currentCashCents),
          closing_inventory_value: fromCents(closingInvValueCents),
        });
      }
    }
  });

  executeTx();
  const durationMs = Date.now() - startTime;

  const runRecord = db
    .prepare('SELECT * FROM simulation_runs WHERE run_id = ?')
    .get(runId);

  return {
    run: runRecord,
    durationMs,
  };
}

module.exports = {
  runSimulation,
  toCents,
  fromCents,
};
