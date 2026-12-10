import React, { useMemo, useState } from 'react';
import { BookOpen, Search, CheckCircle2 } from 'lucide-react';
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
          <div className="section-eyebrow">Model Declaration &amp; 60-SKU Catalogue</div>
          <h2 className="section-title">Simulation Rules, Store Brain Logic &amp; Opening Inventory Proof</h2>
        </div>
      </div>

      {/* Model Declaration Cards */}
      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span><BookOpen size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />Financial &amp; Operational Boundaries</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', color: '#333A36', lineHeight: 1.7 }}>
            <li><strong>Store Profile:</strong> {cfg.storeName} ({cfg.location}).</li>
            <li><strong>Horizon:</strong> {cfg.horizonDays} consecutive simulated days (Days 1–60).</li>
            <li><strong>Opening Inventory Cap:</strong> Max {fmtAUD(cfg.openingInventoryBudget)}. Unused budget does <em>not</em> convert into cash.</li>
            <li><strong>Opening Operating Cash:</strong> {fmtAUD(cfg.openingCash)} at start of Day 1, used strictly for replenishment.</li>
            <li><strong>Daily Cycle:</strong> Morning deliveries (fixed 1-day lead time) &amp; pre-opening expiry write-offs &rarr; Daytime FEFO sales &rarr; EOD Store Brain review.</li>
            <li><strong>Day 60 Cutoff:</strong> Zero replenishment orders permitted at the close of Day 60.</li>
          </ul>
        </div>

        <div className="card">
          <div className="card-title">
            <span>Customer Demand &amp; Time-Slot Mission Weights</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', color: '#333A36', lineHeight: 1.7 }}>
            <li><strong>Weekday Foot Traffic (Mon–Fri):</strong> Mean {cfg.trafficProfile.weekday.meanCustomers} customers/day (Morning Commute 30%, Lunch Rush 38%, Evening Top-Up 22%, Late Convenience 10%).</li>
            <li><strong>Weekend Foot Traffic (Sat–Sun):</strong> Mean {cfg.trafficProfile.weekend.meanCustomers} customers/day (Morning 16%, Lunch 34%, Evening Pantry Restock 34%, Late Convenience 16%) with larger top-up baskets.</li>
            <li><strong>Demand Tiers:</strong> Staple weight {cfg.demandTierWeights.staple}x, Frequent {cfg.demandTierWeights.frequent}x, Occasional {cfg.demandTierWeights.occasional}x, with {cfg.missionMatchBoost}x mission-tag affinity boost.</li>
            <li><strong>FEFO Fulfillment:</strong> Strict <span className="mono">ORDER BY expiry_day ASC, batch_id ASC</span>; 0 overselling and 0 expired sales.</li>
          </ul>
        </div>

        <div className="card" style={{ gridColumn: '1 / -1' }}>
          <div className="card-title">
            <span>Autonomous Store Brain Rules &amp; Prioritization Formula</span>
          </div>
          <div className="grid-3" style={{ fontSize: '0.83rem', color: '#333A36' }}>
            <div>
              <strong>Condition Detection (EOD):</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                <li><span className="mono">SOLD_OUT</span>: sellable qty === 0</li>
                <li><span className="mono">LOW_STOCK</span>: qty &le; reorderPoint (1.6d short perishable, 2.5d medium, 3.5d long-life)</li>
                <li><span className="mono">NEAR_EXPIRY</span>: active batch expiring on Day d+1 or d+2</li>
                <li><span className="mono">SLOW_MOVING</span>: after Day 7, 7-day sales &le; 2 units &amp; cover &gt; 18 days</li>
              </ul>
            </div>
            <div>
              <strong>Replenishment Priority &amp; Perishable Cap:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                <li>Priority Score: <span className="mono">{cfg.storeBrain.priorityFormula}</span> (descending)</li>
                <li>Perishable Order Cap: <span className="mono">{cfg.storeBrain.perishableOrderCapFormula}</span></li>
                <li>Slow-moving SKUs are automatically suppressed from replenishment.</li>
              </ul>
            </div>
            <div>
              <strong>Cash Constraint &amp; Solvency Gate:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                <li>Cash deducted immediately when order is placed.</li>
                <li>If full order exceeds cash, orders maximum affordable partial qty and logs <span className="mono">CASH_CONSTRAINED</span>.</li>
                <li>If 1 unit exceeds cash, defers order (zero overdrafts).</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Budget Proof Banner + Catalogue Table */}
      <div className="card" style={{ marginTop: 16 }}>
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
            <h3 style={{ margin: 0, fontSize: '1rem', color: '#14362D' }}>
              Swanston Street Opening Catalogue ({catalogue.skuCount} SKUs)
            </h3>
            <div style={{ marginTop: 4, fontSize: '0.82rem', color: '#15803D', display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={15} />
              <span className="mono">
                SUM(unit_cost * initial_qty) = {fmtAUD(catalogue.openingInventoryCost)} &le; {fmtAUD(catalogue.openingInventoryBudget)} (Budget Headroom: {fmtAUD(catalogue.openingInventoryBudget - catalogue.openingInventoryCost)})
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, color: '#767D78' }} />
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

        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product Name</th>
                <th>Category</th>
                <th>Tier</th>
                <th className="num">Shelf Life</th>
                <th className="num">Unit Cost</th>
                <th className="num">Retail Price</th>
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
                      {p.name}
                    </button>
                  </td>
                  <td>{p.category}</td>
                  <td><span className="pill pill-neutral">{p.demand_tier}</span></td>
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
