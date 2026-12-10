const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'supermarket.db');

let dbInstance = null;

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS simulation_runs (
      run_id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      seed INTEGER NOT NULL,
      is_submitted INTEGER NOT NULL DEFAULT 0 CHECK (is_submitted IN (0, 1)),
      status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED')),
      opening_inventory_budget REAL NOT NULL DEFAULT 40000,
      opening_inventory_cost REAL NOT NULL,
      opening_cash REAL NOT NULL DEFAULT 15000,
      closing_cash REAL NOT NULL,
      closing_inventory_value REAL NOT NULL,
      config_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      product_id TEXT PRIMARY KEY,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      pack_size TEXT NOT NULL,
      category TEXT NOT NULL,
      unit_cost REAL NOT NULL,
      unit_price REAL NOT NULL,
      initial_qty INTEGER NOT NULL,
      is_perishable INTEGER NOT NULL CHECK (is_perishable IN (0, 1)),
      shelf_life_days INTEGER,
      demand_tier TEXT NOT NULL CHECK (demand_tier IN ('staple', 'frequent', 'occasional')),
      mission_tags_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_batches (
      batch_id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK (source_type IN ('OPENING', 'REPLENISHMENT')),
      order_id INTEGER,
      received_day INTEGER NOT NULL,
      expiry_day INTEGER,
      initial_qty INTEGER NOT NULL CHECK (initial_qty >= 0),
      remaining_qty INTEGER NOT NULL CHECK (remaining_qty >= 0),
      unit_cost REAL NOT NULL,
      FOREIGN KEY (run_id) REFERENCES simulation_runs(run_id),
      FOREIGN KEY (product_id) REFERENCES products(product_id)
    );

    CREATE TABLE IF NOT EXISTS transactions (
      transaction_id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      day INTEGER NOT NULL CHECK (day >= 1 AND day <= 60),
      day_of_week TEXT NOT NULL,
      is_weekend INTEGER NOT NULL CHECK (is_weekend IN (0, 1)),
      time_slot TEXT NOT NULL CHECK (time_slot IN ('MORNING_COMMUTE', 'LUNCH_RUSH', 'EVENING_TOPUP', 'LATE_CONVENIENCE')),
      mission_type TEXT NOT NULL,
      total_units INTEGER NOT NULL,
      total_revenue REAL NOT NULL,
      total_cogs REAL NOT NULL,
      FOREIGN KEY (run_id) REFERENCES simulation_runs(run_id)
    );

    CREATE TABLE IF NOT EXISTS transaction_items (
      item_id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id INTEGER NOT NULL,
      run_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      batch_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price REAL NOT NULL,
      unit_cost REAL NOT NULL,
      line_revenue REAL NOT NULL,
      line_cogs REAL NOT NULL,
      FOREIGN KEY (transaction_id) REFERENCES transactions(transaction_id),
      FOREIGN KEY (run_id) REFERENCES simulation_runs(run_id),
      FOREIGN KEY (product_id) REFERENCES products(product_id),
      FOREIGN KEY (batch_id) REFERENCES inventory_batches(batch_id)
    );

    CREATE TABLE IF NOT EXISTS inventory_movements (
      movement_id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      day INTEGER NOT NULL CHECK (day >= 1 AND day <= 60),
      product_id TEXT NOT NULL,
      batch_id INTEGER NOT NULL,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('OPENING', 'REPLENISHMENT_IN', 'SALE_OUT', 'EXPIRY_WRITEOFF')),
      qty_delta INTEGER NOT NULL,
      unit_cost REAL NOT NULL,
      value_impact REAL NOT NULL,
      reference_id TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES simulation_runs(run_id),
      FOREIGN KEY (product_id) REFERENCES products(product_id),
      FOREIGN KEY (batch_id) REFERENCES inventory_batches(batch_id)
    );

    CREATE TABLE IF NOT EXISTS replenishment_orders (
      order_id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      ordered_day INTEGER NOT NULL CHECK (ordered_day >= 1 AND ordered_day <= 59),
      expected_delivery_day INTEGER NOT NULL CHECK (expected_delivery_day >= 2 AND expected_delivery_day <= 60),
      product_id TEXT NOT NULL,
      ordered_qty INTEGER NOT NULL CHECK (ordered_qty > 0),
      unit_cost REAL NOT NULL,
      total_cost REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'DELIVERED' CHECK (status IN ('DELIVERED')),
      reason TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES simulation_runs(run_id),
      FOREIGN KEY (product_id) REFERENCES products(product_id)
    );

    CREATE TABLE IF NOT EXISTS store_brain_events (
      event_id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      day INTEGER NOT NULL CHECK (day >= 1 AND day <= 60),
      product_id TEXT,
      condition_type TEXT NOT NULL CHECK (condition_type IN (
        'LOW_STOCK', 'SOLD_OUT', 'NEAR_EXPIRY', 'EXPIRY_WRITEOFF',
        'SLOW_MOVING', 'REPLENISHMENT_ORDERED', 'CASH_CONSTRAINED'
      )),
      severity TEXT NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
      trigger_metric TEXT NOT NULL,
      action_taken TEXT NOT NULL,
      outcome_summary TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES simulation_runs(run_id),
      FOREIGN KEY (product_id) REFERENCES products(product_id)
    );

    CREATE TABLE IF NOT EXISTS daily_summaries (
      summary_id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      day INTEGER NOT NULL CHECK (day >= 1 AND day <= 60),
      day_of_week TEXT NOT NULL,
      is_weekend INTEGER NOT NULL CHECK (is_weekend IN (0, 1)),
      opening_cash REAL NOT NULL,
      closing_cash REAL NOT NULL,
      customer_count INTEGER NOT NULL,
      transaction_count INTEGER NOT NULL,
      units_sold INTEGER NOT NULL,
      daily_revenue REAL NOT NULL,
      daily_cogs REAL NOT NULL,
      daily_gross_profit REAL NOT NULL,
      replenishment_units INTEGER NOT NULL,
      replenishment_spend REAL NOT NULL,
      expired_units INTEGER NOT NULL,
      expired_writeoff_value REAL NOT NULL,
      stockout_events INTEGER NOT NULL,
      low_stock_events INTEGER NOT NULL,
      closing_inventory_units INTEGER NOT NULL,
      closing_inventory_value REAL NOT NULL,
      FOREIGN KEY (run_id) REFERENCES simulation_runs(run_id),
      UNIQUE (run_id, day)
    );

    CREATE INDEX IF NOT EXISTS idx_batches_run_prod ON inventory_batches(run_id, product_id);
    CREATE INDEX IF NOT EXISTS idx_tx_run_day ON transactions(run_id, day);
    CREATE INDEX IF NOT EXISTS idx_tx_items_run_tx ON transaction_items(run_id, transaction_id);
    CREATE INDEX IF NOT EXISTS idx_tx_items_run_prod ON transaction_items(run_id, product_id);
    CREATE INDEX IF NOT EXISTS idx_movements_run_day ON inventory_movements(run_id, day);
    CREATE INDEX IF NOT EXISTS idx_movements_run_prod ON inventory_movements(run_id, product_id);
    CREATE INDEX IF NOT EXISTS idx_orders_run_day ON replenishment_orders(run_id, ordered_day);
    CREATE INDEX IF NOT EXISTS idx_orders_run_deliv ON replenishment_orders(run_id, expected_delivery_day);
    CREATE INDEX IF NOT EXISTS idx_events_run_day ON store_brain_events(run_id, day);
    CREATE INDEX IF NOT EXISTS idx_events_run_type ON store_brain_events(run_id, condition_type);
    CREATE INDEX IF NOT EXISTS idx_daily_run_day ON daily_summaries(run_id, day);
  `);
}

function getDb() {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new Database(DB_PATH);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  initSchema(db);
  dbInstance = db;
  return dbInstance;
}

function closeDb() {
  if (dbInstance) {
    try {
      dbInstance.pragma('wal_checkpoint(TRUNCATE)');
    } catch (_) {
      // ignore if read-only
    }
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  DB_PATH,
  getDb,
  closeDb,
  initSchema,
};
