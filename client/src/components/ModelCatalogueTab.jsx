import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { fmtAUD, fmtInt, fmtPct } from '../utils/format';

export default function ModelCatalogueTab({ catalogue, onJumpToSku }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');

  const categories = useMemo(() => {
    const set = new Set(catalogue.products.map((p) => p.category));
    return ['ALL', ...Array.from(set)];
  }, [catalogue.products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogue.products.filter((p) => {
      if (category !== 'ALL' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [catalogue.products, search, category]);

  const cfg = catalogue.config;

  return (
    <div>
      <div className="section-header">
        <div>
          <div className="section-eyebrow">Model Declaration &amp; Catalogue</div>
          <h2 className="section-title">Operating Parameters, Store Brain Rules &amp; Opening Buy</h2>
        </div>
        <span className="pill pill-pass mono">
          Opening Stock {fmtAUD(catalogue.openingInventoryCost)} / {fmtAUD(catalogue.openingInventoryBudget)} · PASS
        </span>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Financial &amp; Operational Boundaries</h3>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', color: '#33322E', lineHeight: 1.75 }}>
            <li><strong>Store:</strong> {cfg.storeName} ({cfg.location}).</li>
            <li><strong>Horizon:</strong> {cfg.horizonDays} consecutive days (Days 1–60).</li>
            <li><strong>Opening Inventory Cap:</strong> Max {fmtAUD(cfg.openingInventoryBudget)}. Unused budget does not convert into cash.</li>
            <li><strong>Opening Operating Cash:</strong> Fixed {fmtAUD(cfg.openingCash)} on Day 1, used strictly for replenishment.</li>
            <li><strong>Daily Cycle:</strong> Morning deliveries (1-day lead time) &amp; pre-opening expiry write-offs → Daytime FEFO sales → EOD Store Brain review.</li>
            <li><strong>Day 60 Cutoff:</strong> 0 replenishment orders permitted at close of Day 60.</li>
          </ul>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Demand Profile &amp; FEFO Issuance</h3>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', color: '#33322E', lineHeight: 1.75 }}>
            <li><strong>Weekdays (Mon–Fri):</strong> Mean {cfg.trafficProfile.weekday.meanCustomers} customers/day (Morning 30%, Lunch 38%, Evening 22%, Late 10%).</li>
            <li><strong>Weekends (Sat–Sun):</strong> Mean {cfg.trafficProfile.weekend.meanCustomers} customers/day (Morning 16%, Lunch 34%, Evening 34%, Late 16%) with larger top-up baskets.</li>
            <li><strong>Selection Weights:</strong> Staple {cfg.demandTierWeights.staple}x · Frequent {cfg.demandTierWeights.frequent}x · Occasional {cfg.demandTierWeights.occasional}x · Mission boost {cfg.missionMatchBoost}x.</li>
            <li><strong>FEFO Policy:</strong> Strict <span className="mono">ORDER BY expiry_day ASC, batch_id ASC</span>. Zero overselling and zero expired sales.</li>
          </ul>
        </div>

        <div className="panel" style={{ gridColumn: '1 / -1' }}>
          <div className="panel-header">
            <h3 className="panel-title">Autonomous Store Brain Thresholds &amp; Priority Logic</h3>
          </div>
          <div className="grid-3" style={{ fontSize: '0.83rem', color: '#33322E', lineHeight: 1.65 }}>
            <div>
              <div className="briefing-step-label" style={{ marginBottom: 6 }}>Condition Detection (EOD)</div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li><strong>Sold Out:</strong> sellable qty === 0</li>
                <li><strong>Low Stock:</strong> qty &le; reorder point (1.6d short perishable, 2.5d medium, 3.5d long-life)</li>
                <li><strong>Near Expiry:</strong> active batch expiring on Day d+1 or d+2</li>
                <li><strong>Slow-Moving:</strong> after Day 7, 7-day sales &le; 2 units &amp; cover &gt; 18 days</li>
              </ul>
            </div>
            <div>
              <div className="briefing-step-label" style={{ marginBottom: 6 }}>Priority &amp; Perishable Cap</div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li>Ranking: <span className="mono">{cfg.storeBrain.priorityFormula}</span> (descending)</li>
                <li>Perishable cap: <span className="mono">{cfg.storeBrain.perishableOrderCapFormula}</span></li>
                <li>Flagged Slow-Moving SKUs are suppressed from replenishment.</li>
              </ul>
            </div>
            <div>
              <div className="briefing-step-label" style={{ marginBottom: 6 }}>Cash Constraint &amp; Solvency</div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li>Cash is deducted immediately upon placing an order.</li>
                <li>Partial fills occur when full order exceeds cash, logging <strong>Cash Constrained</strong>.</li>
                <li>Orders are deferred if 1 unit exceeds cash (0 overdrafts).</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* 60-SKU Catalogue Table */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 className="panel-title">
              Opening Inventory Catalogue ({catalogue.skuCount} SKUs)
            </h3>
            <div className="mono" style={{ marginTop: 3, fontSize: '0.78rem', color: '#166534' }}>
              SUM(unit_cost × initial_qty) = {fmtAUD(catalogue.openingInventoryCost)} ≤ {fmtAUD(catalogue.openingInventoryBudget)} · Headroom {fmtAUD(catalogue.openingInventoryBudget - catalogue.openingInventoryCost)}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, color: '#7C7970' }} />
              <input
                className="input-control"
                placeholder="Search SKU or product..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 30, minWidth: 220 }}
              />
            </div>
            <select
              className="input-control"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'ALL' ? 'All 8 Categories' : cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-scroll">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product</th>
                <th>Category</th>
                <th>Tier</th>
                <th className="num">Shelf Life</th>
                <th className="num">Unit Cost</th>
                <th className="num">Price</th>
                <th className="num">Margin</th>
                <th className="num">Init Qty</th>
                <th className="num">Opening Cost</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.product_id}>
                  <td className="mono" style={{ fontSize: '0.76rem' }}>{p.sku}</td>
                  <td>
                    <button className="link-btn" onClick={() => onJumpToSku(p.product_id)}>
                      {p.name} →
                    </button>
                  </td>
                  <td style={{ color: '#5C5A52' }}>{p.category}</td>
                  <td><span className="pill pill-info">{p.demand_tier}</span></td>
                  <td className="num">{p.is_perishable ? `${p.shelf_life_days}d` : 'Non-perish'}</td>
                  <td className="num">{fmtAUD(p.unit_cost)}</td>
                  <td className="num">{fmtAUD(p.unit_price)}</td>
                  <td className="num">{fmtPct(p.gross_margin_pct)}</td>
                  <td className="num">{fmtInt(p.initial_qty)}</td>
                  <td className="num"><strong>{fmtAUD(p.opening_cost)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
