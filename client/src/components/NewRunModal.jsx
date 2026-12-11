import React, { useMemo, useState } from 'react';
import { X, Play, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { fmtAUD } from '../utils/format';

const MAX_BUDGET = 40000;

export default function NewRunModal({ catalogue, onClose, onLaunch, simulating }) {
  const [seedInput, setSeedInput] = useState('');
  const [showStockEditor, setShowStockEditor] = useState(false);
  const [qtyInputs, setQtyInputs] = useState(() => {
    const init = {};
    for (const p of catalogue.products) {
      init[p.product_id] = String(p.initial_qty);
    }
    return init;
  });

  const validation = useMemo(() => {
    const errors = [];
    const parsedQuantities = {};
    let totalCostCents = 0;

    // Validate optional seed
    let parsedSeed;
    if (seedInput.trim() !== '') {
      if (!/^\d+$/.test(seedInput.trim())) {
        errors.push('Seed must be a non-negative whole integer.');
      } else {
        const n = Number(seedInput.trim());
        if (!Number.isInteger(n) || n < 0 || n > 2147483647) {
          errors.push('Seed must be between 0 and 2,147,483,647.');
        } else {
          parsedSeed = n;
        }
      }
    }

    // Validate every SKU opening quantity (reject negative, fractional, non-numeric)
    for (const p of catalogue.products) {
      const raw = (qtyInputs[p.product_id] ?? '').trim();
      if (raw === '' || !/^\d+$/.test(raw)) {
        errors.push(`${p.sku}: Opening quantity "${raw}" must be a non-negative whole integer (no negatives, decimals, or text).`);
        continue;
      }
      const q = Number(raw);
      if (!Number.isInteger(q) || q < 0) {
        errors.push(`${p.sku}: Opening quantity must be >= 0.`);
        continue;
      }
      parsedQuantities[p.product_id] = q;
      totalCostCents += Math.round(p.unit_cost * 100) * q;
    }

    const totalCost = totalCostCents / 100;
    const budgetExceeded = totalCostCents > MAX_BUDGET * 100;
    if (budgetExceeded) {
      errors.push(
        `Opening inventory cost ${fmtAUD(totalCost)} exceeds the strict A$40,000.00 ceiling by ${fmtAUD(totalCost - MAX_BUDGET)}.`
      );
    }

    return {
      isValid: errors.length === 0,
      errors,
      totalCost,
      budgetExceeded,
      parsedSeed,
      parsedQuantities,
    };
  }, [catalogue.products, qtyInputs, seedInput]);

  function handleResetDefaults() {
    const init = {};
    for (const p of catalogue.products) {
      init[p.product_id] = String(p.initial_qty);
    }
    setQtyInputs(init);
    setSeedInput('');
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!validation.isValid || simulating) return;
    onLaunch({
      seed: validation.parsedSeed,
      openingQuantities: showStockEditor ? validation.parsedQuantities : undefined,
    });
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(20, 54, 45, 0.48)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        zIndex: 80,
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 740,
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '22px 24px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <div className="section-eyebrow">Append-Only Simulation Runner</div>
            <h3 style={{ margin: 0, fontSize: '1.08rem', color: '#14362D' }}>
              Launch New 60-Day Simulation
            </h3>
          </div>
          <button className="btn-secondary" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: '0 0 14px', fontSize: '0.83rem', color: '#4D544F' }}>
          Creates a separate new 60-day run in SQLite without altering the locked Submitted Run (<code>RUN-2026-SWANSTON-01</code>). Opening operating cash is fixed at <strong>A$15,000.00</strong> and opening inventory cost must satisfy <code>SUM(unit_cost * initial_qty) &le; A$40,000.00</code>.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="grid-2" style={{ marginBottom: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                Optional Deterministic Seed (Whole Integer)
              </label>
              <input
                className="input-control mono"
                style={{ width: '100%' }}
                placeholder="Leave blank for random seed"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                Opening Operating Cash (Fixed Boundary)
              </label>
              <input
                className="input-control mono"
                style={{ width: '100%', background: '#F1EFE9', color: '#4D544F' }}
                value="A$15,000.00 (Locked)"
                readOnly
                disabled
              />
            </div>
          </div>

          {/* Live Budget Gauge */}
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 8,
              border: `1px solid ${validation.isValid ? '#BBF7D0' : '#FECACA'}`,
              background: validation.isValid ? '#EAF7EE' : '#FEECEC',
              marginBottom: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.83rem', fontWeight: 600 }}>
              {validation.isValid ? (
                <CheckCircle2 size={16} color="#15803D" />
              ) : (
                <AlertTriangle size={16} color="#B91C1C" />
              )}
              <span className="mono">
                Opening Inventory Cost: {fmtAUD(validation.totalCost)} / A$40,000.00
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowStockEditor((v) => !v)}
              >
                {showStockEditor ? 'Hide Opening Stock Editor' : 'Customize Opening Quantities'}
              </button>
              {showStockEditor && (
                <button type="button" className="btn-secondary" onClick={handleResetDefaults}>
                  Reset Defaults
                </button>
              )}
            </div>
          </div>

          {/* Validation Errors */}
          {!validation.isValid && (
            <div
              style={{
                background: '#FEECEC',
                border: '1px solid #FECACA',
                borderRadius: 8,
                padding: '10px 14px',
                marginBottom: 14,
                fontSize: '0.8rem',
                color: '#B91C1C',
              }}
            >
              <strong>Validation Blocked Launch:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {validation.errors.slice(0, 5).map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
                {validation.errors.length > 5 && (
                  <li>...and {validation.errors.length - 5} more validation error(s).</li>
                )}
              </ul>
            </div>
          )}

          {/* Optional Opening Stock Quantity Editor */}
          {showStockEditor && (
            <div className="table-wrap" style={{ maxHeight: 260, overflowY: 'auto', marginBottom: 14, border: '1px solid #E2DFD7', borderRadius: 8 }}>
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th className="num">Unit Cost</th>
                    <th className="num">Opening Qty</th>
                    <th className="num">Line Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogue.products.map((p) => {
                    const raw = qtyInputs[p.product_id] ?? '';
                    const valid = /^\d+$/.test(raw.trim());
                    const lineCost = valid ? p.unit_cost * Number(raw) : 0;
                    return (
                      <tr key={p.product_id}>
                        <td className="mono" style={{ fontSize: '0.74rem' }}>{p.sku}</td>
                        <td style={{ fontSize: '0.8rem' }}>{p.name}</td>
                        <td className="num">{fmtAUD(p.unit_cost)}</td>
                        <td className="num">
                          <input
                            type="text"
                            inputMode="numeric"
                            className="input-control mono"
                            value={raw}
                            onChange={(e) =>
                              setQtyInputs((prev) => ({ ...prev, [p.product_id]: e.target.value }))
                            }
                            style={{
                              width: 78,
                              padding: '4px 7px',
                              textAlign: 'right',
                              borderColor: valid ? '#CFCBC0' : '#B91C1C',
                              background: valid ? '#FFFFFF' : '#FEECEC',
                            }}
                          />
                        </td>
                        <td className="num">{fmtAUD(lineCost)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={!validation.isValid || simulating}
            >
              <Play size={14} />
              {simulating ? 'Simulating 60 Days...' : 'Run 60-Day Simulation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
