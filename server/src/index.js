const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { getDb, closeDb } = require('./db/database');
const { seedProducts, getOpeningInventoryCost } = require('./data/catalogue');
const { runSimulation } = require('./engine/simulator');
const { SIMULATION_CONFIG } = require('./engine/config');
const { computeAssurance } = require('./services/assuranceService');
const {
  getFullReport,
  getDailyReport,
  getTransactionDetail,
  getAuditLedger,
} = require('./services/reportService');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Initialize database and ensure products catalogue is seeded
const db = getDb();
seedProducts(db);

// ======================== IMMUTABILITY GUARD (CRITICAL) ========================
// All completed simulation runs and historical ledgers are strictly append-only.
// Any PUT, PATCH, or DELETE request against runs, products, batches, or history returns HTTP 403.
app.use('/api', (req, res, next) => {
  if (['PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return res.status(403).json({
      error: 'IMMUTABLE_HISTORY',
      message:
        'Simulation history is strictly append-only. Completed runs, transactions, batches, movements, and Store Brain logs cannot be modified or deleted.',
      method: req.method,
      path: req.originalUrl,
    });
  }
  return next();
});

// ======================== API ENDPOINTS ========================

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Model Declaration & 60-SKU Catalogue
app.get('/api/catalogue', (req, res) => {
  const products = db
    .prepare('SELECT * FROM products ORDER BY category ASC, product_id ASC')
    .all()
    .map((p) => ({
      ...p,
      mission_tags: JSON.parse(p.mission_tags_json),
      gross_margin_pct:
        p.unit_price > 0
          ? Math.round(((p.unit_price - p.unit_cost) / p.unit_price) * 10000) / 100
          : 0,
      opening_cost: Math.round(p.unit_cost * p.initial_qty * 100) / 100,
    }));

  const openingCost = getOpeningInventoryCost();
  res.json({
    config: SIMULATION_CONFIG,
    skuCount: products.length,
    openingInventoryCost: openingCost,
    openingInventoryBudget: SIMULATION_CONFIG.openingInventoryBudget,
    budgetCompliant: openingCost <= SIMULATION_CONFIG.openingInventoryBudget,
    products,
  });
});

// List all simulation runs (Submitted Run first, then newest first)
app.get('/api/runs', (req, res) => {
  const runs = db
    .prepare(`
      SELECT
        r.run_id, r.created_at, r.seed, r.is_submitted, r.status,
        r.opening_inventory_budget, r.opening_inventory_cost,
        r.opening_cash, r.closing_cash, r.closing_inventory_value,
        COALESCE((SELECT SUM(daily_revenue) FROM daily_summaries WHERE run_id = r.run_id), 0) AS total_revenue,
        COALESCE((SELECT SUM(daily_gross_profit) FROM daily_summaries WHERE run_id = r.run_id), 0) AS total_gross_profit,
        COALESCE((SELECT SUM(expired_writeoff_value) FROM daily_summaries WHERE run_id = r.run_id), 0) AS total_writeoff
      FROM simulation_runs r
      ORDER BY r.is_submitted DESC, r.created_at DESC
    `)
    .all();

  res.json({ runs });
});

// Trigger a brand-new 60-day simulation (append-only, never alters existing runs)
app.post('/api/runs', (req, res) => {
  try {
    const body = req.body || {};

    // Strict seed validation
    let seed;
    if (body.seed !== undefined && body.seed !== '' && body.seed !== null) {
      const numSeed = Number(body.seed);
      if (!Number.isInteger(numSeed) || numSeed < 0 || numSeed > 2147483647) {
        return res.status(400).json({
          error: 'INVALID_SEED',
          message: 'Seed must be a non-negative integer between 0 and 2147483647.',
        });
      }
      seed = numSeed;
    }

    // Strict opening cash boundary check (fixed at A$15,000)
    if (body.openingCash !== undefined && Number(body.openingCash) !== SIMULATION_CONFIG.openingCash) {
      return res.status(400).json({
        error: 'INVALID_OPENING_CASH',
        message: `Opening operating cash is fixed at A$${SIMULATION_CONFIG.openingCash.toFixed(2)}.`,
      });
    }

    // Strict opening inventory quantity validation (reject negative, fractional, non-numeric, unknown SKU)
    let openingQuantities;
    if (body.openingQuantities !== undefined) {
      if (
        typeof body.openingQuantities !== 'object' ||
        body.openingQuantities === null ||
        Array.isArray(body.openingQuantities)
      ) {
        return res.status(400).json({
          error: 'INVALID_OPENING_QUANTITY',
          message: 'openingQuantities must be an object mapping product_id to non-negative integer quantities.',
        });
      }
      const validIds = new Set(
        db.prepare('SELECT product_id FROM products').all().map((r) => r.product_id)
      );
      openingQuantities = {};
      for (const [prodId, rawQty] of Object.entries(body.openingQuantities)) {
        if (!validIds.has(prodId)) {
          return res.status(400).json({
            error: 'UNKNOWN_PRODUCT_ID',
            message: `Unknown product_id: ${prodId}`,
          });
        }
        if (typeof rawQty !== 'number' || !Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 0) {
          return res.status(400).json({
            error: 'INVALID_OPENING_QUANTITY',
            message: `Opening quantity for ${prodId} must be a non-negative whole integer.`,
          });
        }
        openingQuantities[prodId] = rawQty;
      }
    }

    const { run, durationMs } = runSimulation(db, {
      seed,
      openingQuantities,
      isSubmitted: false,
    });

    return res.status(201).json({
      run,
      durationMs,
      message: `Completed 60-day simulation ${run.run_id} in ${durationMs}ms.`,
    });
  } catch (err) {
    if (err.code === 'BUDGET_EXCEEDED' || err.code === 'INVALID_OPENING_QUANTITY') {
      return res.status(400).json({ error: err.code, message: err.message });
    }
    console.error('Simulation error:', err);
    return res.status(500).json({ error: 'SIMULATION_FAILED', message: err.message });
  }
});

// Full 60-Day Commercial Report (Parts 1, 2, 3, and 4)
app.get('/api/runs/:runId/report', (req, res) => {
  const report = getFullReport(db, req.params.runId);
  if (!report) {
    return res.status(404).json({ error: 'RUN_NOT_FOUND', runId: req.params.runId });
  }
  return res.json(report);
});

// Part 4 Commercial Assurance & Reconciliation Endpoint
app.get('/api/runs/:runId/assurance', (req, res) => {
  const assurance = computeAssurance(db, req.params.runId);
  if (!assurance) {
    return res.status(404).json({ error: 'RUN_NOT_FOUND', runId: req.params.runId });
  }
  return res.json(assurance);
});

// Daily Report Inspector (Days 1-60)
app.get('/api/runs/:runId/days/:day', (req, res) => {
  const day = parseInt(req.params.day, 10);
  if (Number.isNaN(day) || day < 1 || day > 60) {
    return res.status(400).json({ error: 'INVALID_DAY', message: 'Day must be between 1 and 60.' });
  }
  const detail = getDailyReport(db, req.params.runId, day);
  if (!detail) {
    return res.status(404).json({ error: 'DAY_NOT_FOUND', runId: req.params.runId, day });
  }
  return res.json(detail);
});

// Transaction Line-Item & FEFO Batch Inspector
app.get('/api/runs/:runId/transactions/:txId', (req, res) => {
  const txId = parseInt(req.params.txId, 10);
  const detail = getTransactionDetail(db, req.params.runId, txId);
  if (!detail) {
    return res.status(404).json({ error: 'TRANSACTION_NOT_FOUND' });
  }
  return res.json(detail);
});

// Drill-Down Audit Ledger (filterable by productId, day, movementType, referenceId)
app.get('/api/runs/:runId/ledger', (req, res) => {
  const run = db.prepare('SELECT run_id FROM simulation_runs WHERE run_id = ?').get(req.params.runId);
  if (!run) {
    return res.status(404).json({ error: 'RUN_NOT_FOUND' });
  }
  const ledger = getAuditLedger(db, req.params.runId, {
    productId: req.query.productId,
    day: req.query.day,
    movementType: req.query.movementType,
    referenceId: req.query.referenceId,
    limit: req.query.limit,
  });
  return res.json(ledger);
});

// Serve built client in production if present
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(clientDist, 'index.html'));
  });
}

if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log(`Swanston Autonomous Market API listening on http://localhost:${PORT}`);
  });

  process.on('SIGINT', () => {
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  });
  process.on('SIGTERM', () => {
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  });
}

module.exports = { app };
