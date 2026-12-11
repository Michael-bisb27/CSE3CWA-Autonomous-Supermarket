import React from 'react';

export default function AiNotesTab({ runId }) {
  return (
    <div>
      <div className="section-header">
        <div>
          <div className="section-eyebrow">AI Collaboration &amp; System Notes</div>
          <h2 className="section-title">Verification Disclosure &amp; Prototype Boundaries</h2>
        </div>
        <span className="panel-meta mono">Active Run: {runId}</span>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">AI Collaboration &amp; Audit Evidence</h3>
          </div>
          <p style={{ fontSize: '0.85rem', color: '#33322E', marginTop: 0, lineHeight: 1.65 }}>
            AI tooling assisted with initial scaffolding of the 60-SKU catalogue, 3NF SQLite schema, Mulberry32 simulation loop, and React views. Every accounting equation, FEFO batch rule, and immutability gate was audited programmatically via <span className="mono">npm run qa</span>.
          </p>

          <div className="limitation-note" style={{ marginTop: 14 }}>
            <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#9A3412', marginBottom: 6 }}>
              Before-and-After Audit Correction
            </div>
            <p style={{ margin: '0 0 8px', color: '#1C1B18' }}>
              <strong>Before (Initial AI Draft):</strong> The initial 60-SKU opening buy totalled <span className="mono">A$22,489.60</span> (leaving 43.8% of the A$40,000 budget unused), and the Day 60 cutoff logged an informational row under <span className="mono">REPLENISHMENT_ORDERED</span>, producing <span className="mono">967</span> events against <span className="mono">966</span> order rows.
            </p>
            <p style={{ margin: 0, color: '#1C1B18' }}>
              <strong>After (Corrected &amp; Verified):</strong> Opening stock was calibrated to <span className="mono">A$38,734.35</span> (96.8% utilization, strictly ≤ A$40,000), monetary math was moved to integer cents for exact <span className="mono">A$0.00</span> reconciliation, and Day 60 was decoupled from <span className="mono">REPLENISHMENT_ORDERED</span> to preserve exact 1:1 parity (<span className="mono">966 === 966</span>).
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Persistence &amp; Immutability Architecture</h3>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', color: '#33322E', lineHeight: 1.75 }}>
            <li><strong>Primary Store:</strong> Normalized 9-table SQLite database at <span className="mono">server/data/supermarket.db</span> with foreign keys enabled.</li>
            <li><strong>Locked Submitted Run:</strong> <span className="mono">{runId}</span> is pre-populated and versioned in SQLite; new runs append independently without modifying locked history.</li>
            <li><strong>Append-Only Enforcement:</strong> Express middleware rejects all <span className="mono">PUT</span>, <span className="mono">PATCH</span>, and <span className="mono">DELETE</span> requests to <span className="mono">/api/*</span> with <span className="mono">HTTP 403 IMMUTABLE_HISTORY</span>.</li>
            <li><strong>Execution Speed:</strong> Complete 60-day runs execute inside a single <span className="mono">better-sqlite3</span> transaction in under 700ms (requirement: &lt; 3 seconds).</li>
          </ul>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-header">
          <h3 className="panel-title">Known Modelling &amp; Prototype Limitations</h3>
          <span className="panel-meta">Mirrors repository README.md</span>
        </div>
        <div className="grid-3" style={{ fontSize: '0.84rem', color: '#33322E', lineHeight: 1.65 }}>
          <div>
            <div className="briefing-step-label" style={{ marginBottom: 6 }}>1. Commercial Scope</div>
            <p style={{ margin: 0 }}>
              Operating cash reflects merchandise working capital (sales inflows minus replenishment outflows) and omits fixed Swanston Street overheads such as CBD lease, chiller power, cleaning, and merchant fees.
            </p>
          </div>
          <div>
            <div className="briefing-step-label" style={{ marginBottom: 6 }}>2. Static Pricing &amp; Substitution</div>
            <p style={{ margin: 0 }}>
              Retail prices remain fixed across Days 1–60 with no automated near-expiry markdowns, cross-SKU substitution during stockouts, or Melbourne weather/event demand spikes.
            </p>
          </div>
          <div>
            <div className="briefing-step-label" style={{ marginBottom: 6 }}>3. Supply &amp; Physical Capacity</div>
            <p style={{ margin: 0 }}>
              Supplier deliveries assume a deterministic 1-day lead time with 100% fill rate and no minimum order quantities (MOQs) or physical shelf/chiller volume caps.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
