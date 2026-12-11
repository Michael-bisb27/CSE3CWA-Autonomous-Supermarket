import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fmtAUD, fmtInt, fmtPO, fmtTx, fmtBatch, severityClass, conditionLabel } from '../utils/format';

export default function DailyInspectorTab({ runId, dailySeries, selectedDay, onSelectDay, onJumpToSku }) {
  const [dayData, setDayData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expandedTx, setExpandedTx] = useState(null);
  const [txDetail, setTxDetail] = useState(null);
  const [txLimit, setTxLimit] = useState(30);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setExpandedTx(null);
    setTxDetail(null);
    setTxLimit(30);

    fetch(`/api/runs/${encodeURIComponent(runId)}/days/${selectedDay}`)
      .then((r) => r.json())
      .then((data) => {
        if (active) {
          setDayData(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [runId, selectedDay]);

  async function inspectTransaction(txId) {
    if (expandedTx === txId) {
      setExpandedTx(null);
      setTxDetail(null);
      return;
    }
    setExpandedTx(txId);
    const res = await fetch(`/api/runs/${encodeURIComponent(runId)}/transactions/${txId}`);
    const data = await res.json();
    setTxDetail(data);
  }

  return (
    <div>
      {/* Day Navigation Panel */}
      <div className="panel">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div className="section-eyebrow">Daily Report Inspector</div>
            <h2 className="section-title">
              Day {selectedDay} of 60
              {dayData?.summary
                ? ` · ${dayData.summary.day_of_week} (${dayData.summary.is_weekend ? 'Weekend' : 'Weekday'})`
                : ''}
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="btn-secondary"
              disabled={selectedDay <= 1}
              onClick={() => onSelectDay(selectedDay - 1)}
            >
              <ChevronLeft size={15} /> Prev
            </button>
            <select
              className="input-control mono"
              value={selectedDay}
              onChange={(e) => onSelectDay(Number(e.target.value))}
            >
              {dailySeries.map((d) => (
                <option key={d.day} value={d.day}>
                  Day {String(d.day).padStart(2, '0')} ({d.day_of_week}) — {fmtAUD(d.daily_revenue)}
                </option>
              ))}
            </select>
            <button
              className="btn-secondary"
              disabled={selectedDay >= 60}
              onClick={() => onSelectDay(selectedDay + 1)}
            >
              Next <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {/* 60-Day Interactive Strip */}
        <div className="day-strip">
          {dailySeries.map((d) => (
            <button
              key={d.day}
              className={`day-cell ${d.is_weekend ? 'weekend' : ''} ${d.day === selectedDay ? 'selected' : ''}`}
              onClick={() => onSelectDay(d.day)}
              title={`Day ${d.day} (${d.day_of_week}) · Rev ${fmtAUD(d.daily_revenue)} · Expired ${d.expired_units} · Stockouts ${d.stockout_events}`}
            >
              <div>{d.day}</div>
              <div>
                {d.expired_units > 0 && <span className="day-dot" style={{ background: '#991B1B' }} />}
                {d.stockout_events > 0 && <span className="day-dot" style={{ background: '#C86D2D' }} />}
              </div>
            </button>
          ))}
        </div>
        <div style={{ marginTop: 10, fontSize: '0.74rem', color: '#7C7970', display: 'flex', gap: 18, flexWrap: 'wrap' }}>
          <span><span className="day-dot" style={{ background: '#991B1B' }} /> Expired Write-Off</span>
          <span><span className="day-dot" style={{ background: '#C86D2D' }} /> Stockout Encounter</span>
          <span>Tinted cells = Weekend (Sat–Sun)</span>
        </div>
      </div>

      {loading || !dayData ? (
        <div className="loading-state">Loading Day {selectedDay} ledger...</div>
      ) : (
        <>
          {/* Day KPI Strip */}
          <div className="kpi-grid" style={{ marginTop: 18 }}>
            <div className="kpi-card">
              <div className="kpi-label">Opening Cash</div>
              <div className="kpi-value">{fmtAUD(dayData.summary.opening_cash)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Day Revenue</div>
              <div className="kpi-value positive">{fmtAUD(dayData.summary.daily_revenue)}</div>
              <div className="kpi-sub">Gross profit {fmtAUD(dayData.summary.daily_gross_profit)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Replenishment Spend</div>
              <div className="kpi-value warning">{fmtAUD(dayData.summary.replenishment_spend)}</div>
              <div className="kpi-sub">{fmtInt(dayData.summary.replenishment_units)} units ordered</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Closing Cash</div>
              <div className="kpi-value">{fmtAUD(dayData.summary.closing_cash)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Customers &amp; Units</div>
              <div className="kpi-value">{fmtInt(dayData.summary.customer_count)}</div>
              <div className="kpi-sub">
                {fmtInt(dayData.summary.units_sold)} units · {fmtInt(dayData.summary.transaction_count)} txs
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Expired Write-Off</div>
              <div className={`kpi-value ${dayData.summary.expired_units > 0 ? 'danger' : ''}`}>
                {fmtInt(dayData.summary.expired_units)} u
              </div>
              <div className="kpi-sub">{fmtAUD(dayData.summary.expired_writeoff_value)}</div>
            </div>
          </div>

          {/* PHASE A: MORNING PRE-OPENING */}
          <div className="grid-2" style={{ marginTop: 18 }}>
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">Morning Deliveries Received</h3>
                <span className="panel-meta mono">{dayData.morning.deliveries.length} POs</span>
              </div>
              {dayData.morning.deliveries.length === 0 ? (
                <p className="section-desc">0 deliveries scheduled for Day {selectedDay}.</p>
              ) : (
                <div className="table-wrap">
                  <table className="ledger-table">
                    <thead>
                      <tr>
                        <th>PO</th>
                        <th>Product</th>
                        <th className="num">Qty</th>
                        <th className="num">Batch</th>
                        <th className="num">Expiry</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dayData.morning.deliveries.map((d) => (
                        <tr key={d.order_id}>
                          <td><span className="code-chip">{fmtPO(d.order_id)}</span></td>
                          <td>
                            <button className="link-btn" onClick={() => onJumpToSku(d.product_id)}>
                              {d.product_name} →
                            </button>
                          </td>
                          <td className="num">{fmtInt(d.ordered_qty)}</td>
                          <td className="num"><span className="code-chip">{fmtBatch(d.batch_id)}</span></td>
                          <td className="num">{d.expiry_day ? `Day ${d.expiry_day}` : 'Non-perish'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">Pre-Opening Expired Write-Offs</h3>
                <span className="panel-meta mono">{dayData.morning.writeoffs.length} batches</span>
              </div>
              {dayData.morning.writeoffs.length === 0 ? (
                <p className="section-desc">0 batches expired on Day {selectedDay}.</p>
              ) : (
                <div className="table-wrap">
                  <table className="ledger-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th className="num">Batch</th>
                        <th className="num">Expired</th>
                        <th className="num">Cost Loss</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dayData.morning.writeoffs.map((w) => (
                        <tr key={w.movement_id}>
                          <td>
                            <button className="link-btn" onClick={() => onJumpToSku(w.product_id)}>
                              {w.product_name} →
                            </button>
                          </td>
                          <td className="num"><span className="code-chip">{fmtBatch(w.batch_id)}</span></td>
                          <td className="num">{fmtInt(-w.qty_delta)}</td>
                          <td className="num" style={{ color: '#991B1B', fontWeight: 600 }}>
                            {fmtAUD(-w.value_impact)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* PHASE B: DAYTIME TRADING */}
          <div className="panel" style={{ marginTop: 18 }}>
            <div className="panel-header">
              <h3 className="panel-title">Daytime Trading &amp; FEFO Transactions</h3>
              <span className="panel-meta mono">
                Showing {Math.min(txLimit, dayData.daytime.transactions.length)} of {dayData.daytime.transactions.length}
              </span>
            </div>

            <div className="table-wrap" style={{ marginBottom: 18 }}>
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Time Window</th>
                    <th>Shopping Mission</th>
                    <th className="num">Transactions</th>
                    <th className="num">Units Sold</th>
                    <th className="num">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {dayData.daytime.timeSlotBreakdown.map((slot) => (
                    <tr key={slot.time_slot}>
                      <td className="mono">{slot.time_slot}</td>
                      <td>{slot.mission_type}</td>
                      <td className="num">{fmtInt(slot.transaction_count)}</td>
                      <td className="num">{fmtInt(slot.units_sold)}</td>
                      <td className="num">{fmtAUD(slot.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="table-scroll">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Tx ID</th>
                    <th>Time Window</th>
                    <th>Mission</th>
                    <th className="num">Units</th>
                    <th className="num">Revenue</th>
                    <th className="num">COGS</th>
                    <th>FEFO Batches</th>
                  </tr>
                </thead>
                <tbody>
                  {dayData.daytime.transactions.slice(0, txLimit).map((tx) => (
                    <React.Fragment key={tx.transaction_id}>
                      <tr>
                        <td><span className="code-chip">{fmtTx(tx.transaction_id)}</span></td>
                        <td className="mono" style={{ fontSize: '0.76rem' }}>{tx.time_slot}</td>
                        <td>{tx.mission_type}</td>
                        <td className="num">{tx.total_units}</td>
                        <td className="num">{fmtAUD(tx.total_revenue)}</td>
                        <td className="num">{fmtAUD(tx.total_cogs)}</td>
                        <td>
                          <button className="link-btn" onClick={() => inspectTransaction(tx.transaction_id)}>
                            {expandedTx === tx.transaction_id ? 'Hide' : 'Trace →'}
                          </button>
                        </td>
                      </tr>
                      {expandedTx === tx.transaction_id && txDetail && (
                        <tr>
                          <td colSpan={7} style={{ background: '#FAF9F6', padding: '12px 16px' }}>
                            <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: 8, color: '#14362D', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                              FEFO Batch Allocation · TX-{tx.transaction_id}
                            </div>
                            <table className="ledger-table">
                              <thead>
                                <tr>
                                  <th>SKU</th>
                                  <th>Product</th>
                                  <th className="num">Batch</th>
                                  <th className="num">Expiry</th>
                                  <th className="num">Qty</th>
                                  <th className="num">Line Rev</th>
                                </tr>
                              </thead>
                              <tbody>
                                {txDetail.items.map((it) => (
                                  <tr key={it.item_id}>
                                    <td><span className="code-chip">{it.sku}</span></td>
                                    <td>{it.product_name}</td>
                                    <td className="num"><span className="code-chip">{fmtBatch(it.batch_id)}</span> <span style={{ fontSize: '0.72rem', color: '#7C7970' }}>{it.source_type}</span></td>
                                    <td className="num">{it.expiry_day ? `Day ${it.expiry_day}` : 'Non-perish'}</td>
                                    <td className="num">{it.quantity}</td>
                                    <td className="num">{fmtAUD(it.line_revenue)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {txLimit < dayData.daytime.transactions.length && (
              <div style={{ marginTop: 12 }}>
                <button className="btn-secondary" onClick={() => setTxLimit((v) => v + 50)}>
                  Load 50 more transactions
                </button>
              </div>
            )}
          </div>

          {/* PHASE C: END OF DAY STORE BRAIN */}
          <div className="panel" style={{ marginTop: 18 }}>
            <div className="panel-header">
              <h3 className="panel-title">End-of-Day Store Brain Decisions</h3>
              {dayData.endOfDay.day60CutoffApplied ? (
                <span className="pill pill-pass">Day 60 Cutoff · 0 Orders Placed</span>
              ) : (
                <span className="panel-meta mono">{dayData.endOfDay.brainEvents.length} events</span>
              )}
            </div>

            {dayData.endOfDay.ordersPlaced.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#5C5A52', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Replenishment Orders Placed (Delivering Day {selectedDay + 1})
                </div>
                <div className="table-wrap">
                  <table className="ledger-table">
                    <thead>
                      <tr>
                        <th>PO</th>
                        <th>Product</th>
                        <th>Reason</th>
                        <th className="num">Qty</th>
                        <th className="num">Unit Cost</th>
                        <th className="num">Total Spend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dayData.endOfDay.ordersPlaced.map((o) => (
                        <tr key={o.order_id}>
                          <td><span className="code-chip">{fmtPO(o.order_id)}</span></td>
                          <td>
                            <button className="link-btn" onClick={() => onJumpToSku(o.product_id)}>
                              {o.product_name} →
                            </button>
                          </td>
                          <td>{o.reason}</td>
                          <td className="num">{fmtInt(o.ordered_qty)}</td>
                          <td className="num">{fmtAUD(o.unit_cost)}</td>
                          <td className="num">{fmtAUD(o.total_cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Condition</th>
                    <th>Product</th>
                    <th>Trigger Metric</th>
                    <th>Action Taken</th>
                    <th>Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {dayData.endOfDay.brainEvents.map((ev) => (
                    <tr key={ev.event_id}>
                      <td>
                        <span className={`pill ${severityClass(ev.severity)}`}>
                          {conditionLabel(ev.condition_type)}
                        </span>
                      </td>
                      <td>
                        {ev.product_id ? (
                          <button className="link-btn" onClick={() => onJumpToSku(ev.product_id)}>
                            {ev.product_name}
                          </button>
                        ) : (
                          'Store-Wide'
                        )}
                      </td>
                      <td style={{ fontSize: '0.8rem' }}>{ev.trigger_metric}</td>
                      <td style={{ fontSize: '0.8rem' }}>{ev.action_taken}</td>
                      <td style={{ fontSize: '0.8rem', color: '#5C5A52' }}>{ev.outcome_summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
