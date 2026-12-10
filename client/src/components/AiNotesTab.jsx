import React from 'react';
import { Sparkles, CheckCircle2, AlertCircle, Database } from 'lucide-react';

export default function AiNotesTab({ runId }) {
  return (
    <div>
      <div className="section-header">
        <div>
          <div className="section-eyebrow">AI Collaboration &amp; System Architecture Notes</div>
          <h2 className="section-title">Verification Disclosure, Before-and-After Audit &amp; Prototype Boundaries</h2>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span><Sparkles size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />AI Collaboration &amp; Engineering Verification</span>
          </div>
          <p style={{ fontSize: '0.85rem', color: '#333A36', marginTop: 0 }}>
            AI coding assistance was used to accelerate scaffolding of the 60-SKU Melbourne CBD catalogue, normalized 3NF SQLite schema, deterministic Mulberry32 simulation loop, and executive ledger UI. Every financial invariant, FEFO batch rule, and Store Brain threshold was independently verified via automated SQLite reconciliation (`npm run qa`) rather than trusted on generation.
          </p>

          <div style={{ background: '#FEF3EB', border: '1px solid #FAD7BC', borderRadius: 8, padding: 14, marginTop: 12 }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#9A3412', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Concrete Before-and-After Audit Correction
            </div>
            <p style={{ fontSize: '0.82rem', margin: '6px 0' }}>
              <strong>Before (Initial AI Draft):</strong> The first draft of the 60-SKU opening catalogue totalled only <span className="mono">A$22,489.60</span> (leaving 43.8% of the A$40,000 opening inventory budget unused), and the Day 60 cutoff logged an informational event under <span className="mono">REPLENISHMENT_ORDERED</span>, inflating the Store Brain event count to <span className="mono">967</span> when only <span className="mono">966</span> rows existed in <span className="mono">replenishment_orders</span>.
            </p>
            <p style={{ fontSize: '0.82rem', margin: '6px 0 0' }}>
              <strong>After (Audited &amp; Corrected):</strong> Opening quantities across long-shelf-life staples and non-perishables were calibrated to <span className="mono">A$38,734.35</span> (96.8% budget utilization, strictly &le; A$40,000 while keeping 2–3 day perishable opening stock realistic). All monetary arithmetic was moved to integer cents to eliminate IEEE-754 floating-point drift, and the Day 60 cutoff was decoupled from <span className="mono">REPLENISHMENT_ORDERED</span> so event counts reconcile 1:1 with the orders table.
            </p>
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            <span><Database size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />Persistence, Immutability &amp; Architecture</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', color: '#333A36', lineHeight: 1.7 }}>
            <li><strong>Primary Database:</strong> Normalized 9-table SQLite database stored at <span className="mono">server/data/supermarket.db</span> with foreign keys enabled.</li>
            <li><strong>Locked Submitted Run:</strong> <span className="mono">{runId}</span> is pre-populated and committed inside SQLite; markers can also trigger separate new 60-day runs without affecting the locked run.</li>
            <li><strong>Strict Append-Only Gate:</strong> Express middleware blocks all <span className="mono">PUT</span>, <span className="mono">PATCH</span>, and <span className="mono">DELETE</span> requests against simulation history with <span className="mono">HTTP 403 IMMUTABLE_HISTORY</span>.</li>
            <li><strong>Single-Transaction Performance:</strong> Each complete 60-day run executes inside a single <span className="mono">better-sqlite3</span> transaction in under 500ms (requirement: &lt; 3 seconds).</li>
          </ul>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-title">
          <span><AlertCircle size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6, color: '#C85A17' }} />Known Modelling &amp; Prototype Limitations</span>
        </div>
        <div className="grid-3" style={{ fontSize: '0.83rem', color: '#333A36' }}>
          <div>
            <strong>1. Commercial Scope</strong>
            <p style={{ marginTop: 4 }}>
              Operating cash models merchandise working capital (sales inflows minus replenishment outflows) and excludes fixed Melbourne CBD overheads such as Swanston St lease costs, electricity/chiller power, security monitoring, and payment gateway fees.
            </p>
          </div>
          <div>
            <strong>2. Pricing &amp; Demand Elasticity</strong>
            <p style={{ marginTop: 4 }}>
              Retail prices are static across Days 1–60. The prototype does not model dynamic near-expiry markdowns, promotional bundles, cross-SKU substitution during stockouts, or Melbourne weather/event demand spikes.
            </p>
          </div>
          <div>
            <strong>3. Supply Chain &amp; Physical Space</strong>
            <p style={{ marginTop: 4 }}>
              Supplier deliveries assume a deterministic 1-day lead time with 100% fill rate and no minimum order quantities (MOQs) or physical shelf/refrigerator volume limits.
            </p>
          </div>
        </div>
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #E2DFD7', fontSize: '0.8rem', color: '#15803D', display: 'flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle2 size={15} />
          Full technical documentation and setup instructions are also maintained in the repository root <span className="mono">README.md</span>.
        </div>
      </div>
    </div>
  );
}
