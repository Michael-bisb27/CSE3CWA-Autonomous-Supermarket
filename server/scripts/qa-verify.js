const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const path = require('path');
const { getDb, closeDb } = require('../src/db/database');
const { computeAssurance } = require('../src/services/assuranceService');

const SUBMITTED_RUN_ID = 'RUN-2026-SWANSTON-01';
const TEST_PORT = 4199;

function httpRequest(method, urlPath, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: urlPath,
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = JSON.parse(data);
          } catch (_) {
            parsed = data;
          }
          resolve({ status: res.statusCode, body: parsed });
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function startServerInstance() {
  return new Promise((resolve, reject) => {
    const serverPath = path.join(__dirname, '..', 'src', 'index.js');
    const child = spawn(process.execPath, [serverPath], {
      env: { ...process.env, PORT: String(TEST_PORT) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Server failed to start within 5s'));
    }, 5000);

    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('listening')) {
        clearTimeout(timeout);
        resolve(child);
      }
    });

    child.stderr.on('data', (chunk) => {
      // capture errors if any
      process.stderr.write(chunk);
    });

    child.on('exit', (code) => {
      if (code !== null && code !== 0) {
        clearTimeout(timeout);
        reject(new Error(`Server exited prematurely with code ${code}`));
      }
    });
  });
}

function stopServerInstance(child) {
  return new Promise((resolve) => {
    if (!child || child.killed) return resolve();
    child.once('exit', () => resolve());
    child.kill('SIGTERM');
    setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch (_) {}
      resolve();
    }, 2000);
  });
}

async function runQa() {
  console.log('================================================================');
  console.log('CSE3CWA Autonomous Supermarket — Automated QA Verification Suite');
  console.log('================================================================');

  const db = getDb();
  const run = db.prepare('SELECT * FROM simulation_runs WHERE run_id = ?').get(SUBMITTED_RUN_ID);
  assert(run, `Submitted run ${SUBMITTED_RUN_ID} must exist in SQLite`);
  assert.strictEqual(run.is_submitted, 1, 'Submitted run must have is_submitted = 1');

  // (a) Opening budget & opening cash
  assert(
    run.opening_inventory_cost <= 40000,
    `Opening inventory cost ${run.opening_inventory_cost} exceeds A$40,000`
  );
  assert.strictEqual(run.opening_cash, 15000, 'Opening cash must equal A$15,000');
  console.log(`[PASS] (a) Opening budget A$${run.opening_inventory_cost.toFixed(2)} <= A$40,000.00 & opening cash = A$15,000.00`);

  // (b)-(e) Live assurance equations
  const assurance = computeAssurance(db, SUBMITTED_RUN_ID);
  assert.strictEqual(assurance.overallStatus, 'PASS', 'Assurance overallStatus must be PASS');
  assert.strictEqual(assurance.checks.historyCompleteness.daysRecorded, 60, 'Must have 60/60 daily summaries');
  assert.strictEqual(assurance.checks.historyCompleteness.day60OrdersCount, 0, 'Must have 0 Day 60 replenishment orders');
  console.log('[PASS] (b) History completeness: 60/60 days present, 0 Day 60 orders');

  assert.strictEqual(assurance.checks.inventoryReconciliation.discrepancyUnits, 0, 'Inventory discrepancy must be 0');
  assert.strictEqual(assurance.checks.inventoryReconciliation.negativeBatches, 0, 'Negative batches must be 0');
  assert.strictEqual(assurance.checks.inventoryReconciliation.expiredSales, 0, 'Expired sales must be 0');
  assert.strictEqual(assurance.checks.inventoryReconciliation.oversellBatches, 0, 'Oversells must be 0');
  console.log(`[PASS] (c) Inventory equation exact match: ${assurance.checks.inventoryReconciliation.equation}`);

  assert.strictEqual(assurance.checks.revenueReconciliation.discrepancy, 0, 'Revenue discrepancy must be 0.00');
  console.log(`[PASS] (d) Revenue equation exact cent match: ${assurance.checks.revenueReconciliation.equation}`);

  assert.strictEqual(assurance.checks.operatingCashReconciliation.discrepancy, 0, 'Cash discrepancy must be 0.00');
  assert.strictEqual(assurance.checks.operatingCashReconciliation.negativeCashDays, 0, 'Negative cash days must be 0');
  console.log(`[PASS] (e) Operating cash equation exact cent match: ${assurance.checks.operatingCashReconciliation.equation}`);

  // Verify 1:1 parity between REPLENISHMENT_ORDERED events and replenishment_orders rows
  const orderCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM replenishment_orders WHERE run_id = ?')
    .get(SUBMITTED_RUN_ID).cnt;
  const orderEventCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM store_brain_events WHERE run_id = ? AND condition_type = 'REPLENISHMENT_ORDERED'")
    .get(SUBMITTED_RUN_ID).cnt;
  assert.strictEqual(orderCount, orderEventCount, 'REPLENISHMENT_ORDERED events must match replenishment_orders count');
  console.log(`[PASS] (e2) Replenishment parity verified: ${orderCount} orders === ${orderEventCount} events`);

  closeDb();

  // (f) Live HTTP API + Immutability (HTTP 403) + Restart Persistence
  let server = await startServerInstance();
  try {
    const assuranceRes = await httpRequest('GET', `/api/runs/${SUBMITTED_RUN_ID}/assurance`);
    assert.strictEqual(assuranceRes.status, 200, 'GET /assurance must return 200');
    assert.strictEqual(assuranceRes.body.overallStatus, 'PASS', 'API assurance must return PASS');

    const delRes = await httpRequest('DELETE', `/api/runs/${SUBMITTED_RUN_ID}`);
    assert.strictEqual(delRes.status, 403, 'DELETE on Submitted Run must return HTTP 403');
    assert.strictEqual(delRes.body.error, 'IMMUTABLE_HISTORY');

    const putRes = await httpRequest('PUT', `/api/runs/${SUBMITTED_RUN_ID}`, { closing_cash: 999999 });
    assert.strictEqual(putRes.status, 403, 'PUT on Submitted Run must return HTTP 403');
    assert.strictEqual(putRes.body.error, 'IMMUTABLE_HISTORY');

    const patchRes = await httpRequest('PATCH', `/api/runs/${SUBMITTED_RUN_ID}`, { status: 'EDITED' });
    assert.strictEqual(patchRes.status, 403, 'PATCH on Submitted Run must return HTTP 403');
    assert.strictEqual(patchRes.body.error, 'IMMUTABLE_HISTORY');

    // Strict input validation gates (HTTP 400 on negative, fractional, over-budget, or altered cash)
    const negRes = await httpRequest('POST', '/api/runs', { openingQuantities: { 'PRD-001': -5 } });
    assert.strictEqual(negRes.status, 400, 'Negative opening qty must return HTTP 400');

    const fracRes = await httpRequest('POST', '/api/runs', { openingQuantities: { 'PRD-001': 12.5 } });
    assert.strictEqual(fracRes.status, 400, 'Fractional opening qty must return HTTP 400');

    const overRes = await httpRequest('POST', '/api/runs', { openingQuantities: { 'PRD-059': 5000 } });
    assert.strictEqual(overRes.status, 400, 'Over-budget (>A$40,000) opening stock must return HTTP 400');
    assert.strictEqual(overRes.body.error, 'BUDGET_EXCEEDED');

    const cashRes = await httpRequest('POST', '/api/runs', { openingCash: 25000 });
    assert.strictEqual(cashRes.status, 400, 'Altered opening cash must return HTTP 400');

    console.log('[PASS] (f1) Live API assurance=PASS, HTTP 403 on DELETE/PUT/PATCH, & HTTP 400 on invalid/over-budget inputs');
  } finally {
    await stopServerInstance(server);
  }

  // Restart server to confirm SQLite persistence across process restarts
  server = await startServerInstance();
  try {
    const afterRestart = await httpRequest('GET', `/api/runs/${SUBMITTED_RUN_ID}/assurance`);
    assert.strictEqual(afterRestart.status, 200, 'GET /assurance after restart must return 200');
    assert.strictEqual(afterRestart.body.overallStatus, 'PASS', 'Assurance must remain PASS after restart');
    console.log('[PASS] (f2) Server restart persistence confirmed for RUN-2026-SWANSTON-01');
  } finally {
    await stopServerInstance(server);
  }

  // Re-checkpoint cleanly so supermarket.db stays self-contained for Git (skip if another dev server holds WAL)
  try {
    const dbFinal = getDb();
    dbFinal.pragma('wal_checkpoint(TRUNCATE)');
    dbFinal.pragma('journal_mode = DELETE');
    closeDb();
  } catch (_) {
    closeDb();
  }

  console.log('================================================================');
  console.log('ALL QA GATES PASSED (100%)');
  console.log('================================================================');
}

runQa().catch((err) => {
  console.error('\n[FAIL] QA Verification Failed:', err);
  process.exit(1);
});
