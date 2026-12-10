import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, Search, Filter } from 'lucide-react';
import { fmtAUD, fmtInt } from '../utils/format';

export default function AssuranceAuditTab({ runId, assurance, products, initialProductId, onJumpToDay }) {
  const [productId, setProductId] = useState(initialProductId || '');
  const [day, setDay] = useState('');
  const [movementType, setMovementType] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [ledger, setLedger] = useState({ movements: [], batches: [] });
  const [loadingLedger, setLoadingLedger] = useState(false);

  useEffect(() => {
    if (initialProductId !== undefined) {
      setProductId(initialProductId);
    }
  }, [initialProductId]);

  useEffect(() => {
    let active = true;
    setLoadingLedger(true);
    const params = new URLSearchParams();
    if (productId) params.set('productId', productId);
    if (day) params.set('day', day);
    if (movementType) params.set('movementType', movementType);
    if (referenceId) params.set('referenceId', referenceId);

    fetch(`/api/runs/${encodeURIComponent(runId)}/ledger?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (active) {
          setLedger(data);
          setLoadingLedger(false);
        }
      })
      .catch(() => {
        if (active) setLoadingLedger(false);
      });

    return () => {
      active = false;
    };
  }, [runId, productId, day, movementType, referenceId]);

  const { checks, invariants, overallStatus } = assurance;

  const checkCards = [
    { key: 'historyCompleteness', title: '1. History Completeness', data: checks.historyCompleteness },
    { key: 'inventoryReconciliation', title: '2. Inventory Reconciliation', data: checks.inventoryReconciliation },
    { key: 'revenueReconciliation', title: '3. Revenue Reconciliation', data: checks.revenueReconciliation },
    { key: 'operatingCashReconciliation', title: '4. Operating Cash Reconciliation', data: checks.operatingCashReconciliation },
  ];

  return (
    <div>
      {/* Overall Banner */}
      <div
        className="card"
        style={{
          borderLeft: `5px solid ${overallStatus === 'PASS' ? '#15803D' : '#B91C1C'}`,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div>
          <div className="section-eyebrow">Part 4 — Commercial Assurance &amp; Live SQLite Verification</div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={22} color={overallStatus === 'PASS' ? '#15803D' : '#B91C1C'} />
            Overall Reconciliation Status:{' '}
            <span className={`pill ${overallStatus === 'PASS' ? 'pill-pass' : 'pill-fail'}`}>
              {overallStatus}
            </span>
          </h2>
          <p className="section-desc">
            All four financial and operational equations are verified live against normalized SQLite tables for run{' '}
            <span className="mono">{runId}</span>.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="pill pill-info">
            <Lock size={13} /> Append-Only History (HTTP 403 on Mutate/Delete)
          </span>
        </div>
      </div>

      {/* 4 Verification Cards */}
      <div className="grid-2" style={{ marginTop: 16 }}>
        {checkCards.map((c) => (
          <div className="card" key={c.key}>
            <div className="card-title">
              <span>{c.title}</span>
              <span className={`pill ${c.data.status === 'PASS' ? 'pill-pass' : 'pill-fail'}`}>
                {c.data.status}
              </span>
            </div>
            <div className="equation-box">{c.data.equation}</div>
            <div style={{ marginTop: 10, fontSize: '0.8rem', color: '#4D544F' }}>
              {c.key === 'historyCompleteness' && (
                <span>
                  Transactions: <strong className="mono">{fmtInt(c.data.transactionCount)}</strong> | Line Items:{' '}
                  <strong className="mono">{fmtInt(c.data.transactionItemCount)}</strong> | Movements:{' '}
                  <strong className="mono">{fmtInt(c.data.movementCount)}</strong> | Brain Events:{' '}
                  <strong className="mono">{fmtInt(c.data.storeBrainEventCount)}</strong>
                </span>
              )}
              {c.key === 'inventoryReconciliation' && (
                <span>
                  Discrepancy: <strong className="mono">{c.data.discrepancyUnits} units</strong> | Negative Batches:{' '}
                  <strong className="mono">{c.data.negativeBatches}</strong> | Oversells:{' '}
                  <strong className="mono">{c.data.oversellBatches}</strong> | Expired Sales:{' '}
                  <strong className="mono">{c.data.expiredSales}</strong>
                </span>
              )}
              {c.key === 'revenueReconciliation' && (
                <span>
                  Discrepancy across daily, transaction &amp; line-item tables:{' '}
                  <strong className="mono">{fmtAUD(c.data.discrepancy)}</strong>
                </span>
              )}
              {c.key === 'operatingCashReconciliation' && (
                <span>
                  Discrepancy: <strong className="mono">{fmtAUD(c.data.discrepancy)}</strong> | Overdraft Days:{' '}
                  <strong className="mono">{c.data.negativeCashDays}</strong> | Opening Budget:{' '}
                  <strong className="mono">{fmtAUD(c.data.openingInventoryCost)} / {fmtAUD(c.data.openingInventoryBudget)}</strong>
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Invariants Table */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-title">
          <span>System Integrity &amp; Non-Negotiable Boundary Gates</span>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Audit Gate / Invariant</th>
                <th className="num">Verified Value</th>
                <th className="num">Status</th>
              </tr>
            </thead>
            <tbody>
              {invariants.map((inv) => (
                <tr key={inv.label}>
                  <td>{inv.label}</td>
                  <td className="num">{inv.value}</td>
                  <td className="num">
                    <span className={`pill ${inv.status === 'PASS' ? 'pill-pass' : 'pill-fail'}`}>
                      {inv.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Drill-Down Audit Ledger */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-title">
          <span><Filter size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />Interactive Drill-Down Audit Ledger (Batches &amp; Movements)</span>
          <button
            className="btn-secondary"
            onClick={() => {
              setProductId('');
              setDay('');
              setMovementType('');
              setReferenceId('');
            }}
          >
            Reset Filters
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <select
            className="input-control"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            style={{ minWidth: 260 }}
          >
            <option value="">All 60 SKUs</option>
            {products.map((p) => (
              <option key={p.product_id} value={p.product_id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>

          <select
            className="input-control mono"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          >
            <option value="">All Days (1–60)</option>
            {Array.from({ length: 60 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>Day {d}</option>
            ))}
          </select>

          <select
            className="input-control"
            value={movementType}
            onChange={(e) => setMovementType(e.target.value)}
          >
            <option value="">All Movement Types</option>
            <option value="OPENING">OPENING</option>
            <option value="REPLENISHMENT_IN">REPLENISHMENT_IN</option>
            <option value="SALE_OUT">SALE_OUT</option>
            <option value="EXPIRY_WRITEOFF">EXPIRY_WRITEOFF</option>
          </select>

          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, color: '#767D78' }} />
            <input
              className="input-control mono"
              placeholder="Ref ID (e.g. TX-105 or PO-12)"
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              style={{ paddingLeft: 30, minWidth: 210 }}
            />
          </div>
        </div>

        {/* Batch Lifecycle Panel when a specific SKU is selected */}
        {productId && ledger.batches.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            <h4 style={{ margin: '0 0 8px', fontSize: '0.84rem', color: '#14362D' }}>
              FEFO Batch Lifecycle for Selected SKU ({ledger.batches.length} batches)
            </h4>
            <div className="table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Batch ID</th>
                    <th>Source</th>
                    <th className="num">Received Day</th>
                    <th className="num">Expiry Day</th>
                    <th className="num">Initial Qty</th>
                    <th className="num">Remaining Qty</th>
                    <th className="num">Unit Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.batches.map((b) => (
                    <tr key={b.batch_id}>
                      <td className="mono">#{b.batch_id}</td>
                      <td>
                        <span className={`pill ${b.source_type === 'OPENING' ? 'pill-info' : 'pill-neutral'}`}>
                          {b.source_type}
                        </span>
                      </td>
                      <td className="num">Day {b.received_day}</td>
                      <td className="num">{b.expiry_day ? `Day ${b.expiry_day}` : 'Non-perishable'}</td>
                      <td className="num">{fmtInt(b.initial_qty)}</td>
                      <td className="num"><strong>{fmtInt(b.remaining_qty)}</strong></td>
                      <td className="num">{fmtAUD(b.unit_cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <h4 style={{ margin: '0 0 8px', fontSize: '0.84rem', color: '#14362D' }}>
          Inventory Movement Ledger ({loadingLedger ? 'Loading...' : `${ledger.movements.length} rows shown`})
        </h4>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Move ID</th>
                <th>Day</th>
                <th>SKU / Product</th>
                <th>Movement Type</th>
                <th className="num">Batch</th>
                <th className="num">Qty Delta</th>
                <th className="num">Value Impact</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {ledger.movements.map((m) => (
                <tr key={m.movement_id}>
                  <td className="mono">#{m.movement_id}</td>
                  <td className="mono">
                    <button className="link-btn" onClick={() => onJumpToDay(m.day)}>
                      Day {m.day}
                    </button>
                  </td>
                  <td>
                    <button className="link-btn" onClick={() => setProductId(m.product_id)}>
                      {m.product_name}
                    </button>
                    <div className="mono" style={{ fontSize: '0.72rem', color: '#767D78' }}>{m.sku}</div>
                  </td>
                  <td>
                    <span
                      className={`pill ${
                        m.movement_type === 'EXPIRY_WRITEOFF'
                          ? 'pill-critical'
                          : m.movement_type === 'REPLENISHMENT_IN'
                          ? 'pill-pass'
                          : m.movement_type === 'OPENING'
                          ? 'pill-info'
                          : 'pill-neutral'
                      }`}
                    >
                      {m.movement_type}
                    </span>
                  </td>
                  <td className="num">#{m.batch_id}</td>
                  <td className="num" style={{ color: m.qty_delta < 0 ? '#B91C1C' : '#15803D', fontWeight: 600 }}>
                    {m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta}
                  </td>
                  <td className="num">{fmtAUD(m.value_impact)}</td>
                  <td className="mono" style={{ fontSize: '0.76rem' }}>{m.reference_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
