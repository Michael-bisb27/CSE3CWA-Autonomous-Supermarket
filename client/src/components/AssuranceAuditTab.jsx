import React, { useEffect, useState } from 'react';
import { Lock, Search } from 'lucide-react';
import { fmtAUD, fmtInt, fmtBatch } from '../utils/format';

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

  const reconciliationRows = [
    {
      key: 'historyCompleteness',
      title: '1. History Completeness',
      detail: `${fmtInt(checks.historyCompleteness.transactionCount)} transactions · ${fmtInt(checks.historyCompleteness.movementCount)} movements · ${fmtInt(checks.historyCompleteness.storeBrainEventCount)} Store Brain events`,
      data: checks.historyCompleteness,
    },
    {
      key: 'inventoryReconciliation',
      title: '2. Inventory Reconciliation',
      detail: `Discrepancy ${checks.inventoryReconciliation.discrepancyUnits} units · Negative batches ${checks.inventoryReconciliation.negativeBatches} · Oversells ${checks.inventoryReconciliation.oversellBatches} · Expired sales ${checks.inventoryReconciliation.expiredSales}`,
      data: checks.inventoryReconciliation,
    },
    {
      key: 'revenueReconciliation',
      title: '3. Revenue Reconciliation',
      detail: `Cross-table discrepancy ${fmtAUD(checks.revenueReconciliation.discrepancy)} across daily, transaction & line-item ledgers`,
      data: checks.revenueReconciliation,
    },
    {
      key: 'operatingCashReconciliation',
      title: '4. Operating Cash Reconciliation',
      detail: `Discrepancy ${fmtAUD(checks.operatingCashReconciliation.discrepancy)} · Overdraft days ${checks.operatingCashReconciliation.negativeCashDays} · Opening stock ${fmtAUD(checks.operatingCashReconciliation.openingInventoryCost)} / ${fmtAUD(checks.operatingCashReconciliation.openingInventoryBudget)}`,
      data: checks.operatingCashReconciliation,
    },
  ];

  return (
    <div>
      {/* Header Banner */}
      <div className="section-header">
        <div>
          <div className="section-eyebrow">Part 4 · Commercial Assurance &amp; Audit</div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            Live SQLite Reconciliation
            <span className={`pill ${overallStatus === 'PASS' ? 'pill-pass' : 'pill-fail'}`}>
              {overallStatus}
            </span>
          </h2>
        </div>
        <span className="pill pill-info">
          <Lock size={12} /> Append-Only · HTTP 403 on Mutate/Delete
        </span>
      </div>

      {/* Accounting-Style Verification Strips */}
      <div className="recon-list">
        {reconciliationRows.map((row) => (
          <div className="recon-strip" key={row.key}>
            <div>
              <div className="recon-name">{row.title}</div>
              <div className="recon-sub">{row.detail}</div>
            </div>
            <div className="equation-box">{row.data.equation}</div>
            <span className={`pill ${row.data.status === 'PASS' ? 'pill-pass' : 'pill-fail'}`}>
              {row.data.status}
            </span>
          </div>
        ))}
      </div>

      {/* System Integrity Gates */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-header">
          <h3 className="panel-title">Non-Negotiable Operational Invariants</h3>
          <span className="panel-meta mono">{runId}</span>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Control Gate</th>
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
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-header">
          <h3 className="panel-title">Drill-Down Audit Ledger (Batches &amp; Movements)</h3>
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

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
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
            <Search size={14} style={{ position: 'absolute', left: 10, color: '#7C7970' }} />
            <input
              className="input-control mono"
              placeholder="Ref ID (TX-105, PO-12)"
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              style={{ paddingLeft: 30, minWidth: 200 }}
            />
          </div>
        </div>

        {productId && ledger.batches.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#5C5A52', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              FEFO Batch Lifecycle ({ledger.batches.length} batches)
            </div>
            <div className="table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Source</th>
                    <th className="num">Received</th>
                    <th className="num">Expiry</th>
                    <th className="num">Initial Qty</th>
                    <th className="num">Remaining</th>
                    <th className="num">Unit Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.batches.map((b) => (
                    <tr key={b.batch_id}>
                      <td><span className="code-chip">{fmtBatch(b.batch_id)}</span></td>
                      <td>
                        <span className="pill pill-info">{b.source_type}</span>
                      </td>
                      <td className="num">Day {b.received_day}</td>
                      <td className="num">{b.expiry_day ? `Day ${b.expiry_day}` : 'Non-perish'}</td>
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

        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#5C5A52', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Inventory Movements ({loadingLedger ? 'Loading...' : `${ledger.movements.length} rows shown`})
        </div>
        <div className="table-scroll">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Move ID</th>
                <th>Day</th>
                <th>Product</th>
                <th>Movement</th>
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
                      Day {m.day} →
                    </button>
                  </td>
                  <td>
                    <button className="link-btn" onClick={() => setProductId(m.product_id)}>
                      {m.product_name}
                    </button>
                    <div style={{ marginTop: 3 }}><span className="code-chip">{m.sku}</span></div>
                  </td>
                  <td>
                    <span
                      className={`pill ${
                        m.movement_type === 'EXPIRY_WRITEOFF'
                          ? 'pill-critical'
                          : m.movement_type === 'REPLENISHMENT_IN'
                          ? 'pill-pass'
                          : 'pill-info'
                      }`}
                    >
                      {m.movement_type}
                    </span>
                  </td>
                  <td className="num"><span className="code-chip">{fmtBatch(m.batch_id)}</span></td>
                  <td className="num" style={{ color: m.qty_delta < 0 ? '#991B1B' : '#166534', fontWeight: 600 }}>
                    {m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta}
                  </td>
                  <td className="num">{fmtAUD(m.value_impact)}</td>
                  <td><span className="code-chip">{m.reference_id}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
