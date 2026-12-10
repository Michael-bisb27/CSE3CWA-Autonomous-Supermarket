import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { AlertTriangle, TrendingUp, PackageCheck, ShieldAlert } from 'lucide-react';
import { fmtAUD, fmtInt, fmtPct, severityClass, conditionLabel } from '../utils/format';

export default function CommercialReportTab({ report, onJumpToDay, onJumpToSku }) {
  const { part1, part2, part3 } = report;
  const { kpis, weekdayVsWeekend, dailySeries, categoryPerformance, top10Products, bottom10Products } = part1;

  return (
    <div>
      {/* ======================== PART 1: BUSINESS PERFORMANCE ======================== */}
      <div className="section-header">
        <div>
          <div className="section-eyebrow">Part 1 — Business Performance</div>
          <h2 className="section-title">60-Day Executive Commercial Summary</h2>
          <p className="section-desc">
            Store-wide revenue, margin, basket behavior, and category performance across Days 1–60. Click any SKU or Day to inspect its underlying ledger.
          </p>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">60-Day Sales Revenue</div>
          <div className="kpi-value positive">{fmtAUD(kpis.salesRevenue)}</div>
          <div className="kpi-sub">Avg {fmtAUD(kpis.salesRevenue / 60)} / day</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Gross Profit &amp; Margin</div>
          <div className="kpi-value">{fmtAUD(kpis.grossProfit)}</div>
          <div className="kpi-sub">
            COGS {fmtAUD(kpis.cogs)} ({fmtPct(kpis.grossMarginPct)} GM)
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Expiry Write-Off Loss</div>
          <div className="kpi-value danger">{fmtAUD(kpis.expiryWriteoffValue)}</div>
          <div className="kpi-sub">{fmtInt(kpis.expiryWriteoffUnits)} expired units written off</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Closing Operating Cash</div>
          <div className="kpi-value positive">{fmtAUD(kpis.closingCash)}</div>
          <div className="kpi-sub">Opening cash {fmtAUD(kpis.openingCash)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Closing Inventory Value</div>
          <div className="kpi-value">{fmtAUD(kpis.closingInventoryValue)}</div>
          <div className="kpi-sub">Opening cost {fmtAUD(kpis.openingInventoryCost)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Customers &amp; Transactions</div>
          <div className="kpi-value">{fmtInt(kpis.totalCustomers)}</div>
          <div className="kpi-sub">
            {fmtInt(kpis.totalTransactions)} paid baskets ({kpis.avgCustomersPerDay}/day)
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Units Sold &amp; Basket Size</div>
          <div className="kpi-value">{fmtInt(kpis.unitsSold)}</div>
          <div className="kpi-sub">
            Avg {kpis.avgBasketSize} units | {fmtAUD(kpis.avgTransactionValue)} / tx
          </div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-title">
            <span>Daily Sales Revenue vs. Closing Operating Cash (Days 1–60)</span>
            <span className="pill pill-info">Click point to inspect day</span>
          </div>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <ComposedChart
                data={dailySeries}
                onClick={(state) => {
                  if (state && state.activeLabel) {
                    onJumpToDay(Number(state.activeLabel));
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E5DD" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value, name) => [fmtAUD(value), name]}
                  labelFormatter={(d) => `Day ${d}`}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="closing_cash"
                  name="Closing Operating Cash"
                  fill="#E8ECE9"
                  stroke="#14362D"
                  strokeWidth={2}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="daily_revenue"
                  name="Daily Sales Revenue"
                  stroke="#C85A17"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            <span>Category Gross Profit vs. Expiry Write-Off Value</span>
          </div>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={categoryPerformance} margin={{ bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E5DD" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 10 }}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={54}
                />
                <YAxis tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} tickFormatter={(v) => `$${v}`} />
                <Tooltip formatter={(value, name) => [fmtAUD(value), name]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="grossProfit" name="Gross Profit (A$)" fill="#14362D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="writeoffValue" name="Expiry Write-Off (A$)" fill="#B91C1C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Weekday vs Weekend + Daily Stockouts/Write-offs */}
      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-title">
            <span>Weekday vs. Weekend Shopper &amp; Basket Comparison</span>
          </div>
          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer>
              <BarChart data={weekdayVsWeekend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E5DD" />
                <XAxis dataKey="segment" tick={{ fontSize: 12 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  yAxisId="left"
                  dataKey="avgCustomersPerDay"
                  name="Avg Customers / Day"
                  fill="#14362D"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  yAxisId="right"
                  dataKey="avgTransactionValue"
                  name="Avg Basket Value (A$)"
                  fill="#C85A17"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="table-wrap" style={{ marginTop: 10 }}>
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Trading Segment</th>
                  <th className="num">Days</th>
                  <th className="num">Cust/Day</th>
                  <th className="num">Avg Basket</th>
                  <th className="num">Avg Tx Value</th>
                  <th className="num">Avg Daily Rev</th>
                </tr>
              </thead>
              <tbody>
                {weekdayVsWeekend.map((row) => (
                  <tr key={row.segment}>
                    <td><strong>{row.segment}</strong></td>
                    <td className="num">{row.daysCount}</td>
                    <td className="num">{row.avgCustomersPerDay}</td>
                    <td className="num">{row.avgBasketSize} u</td>
                    <td className="num">{fmtAUD(row.avgTransactionValue)}</td>
                    <td className="num">{fmtAUD(row.avgDailyRevenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            <span>Daily Operational Friction: Stockout Encounters &amp; Expired Units</span>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <BarChart
                data={dailySeries}
                onClick={(state) => {
                  if (state && state.activeLabel) {
                    onJumpToDay(Number(state.activeLabel));
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E5DD" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                <YAxis tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                <Tooltip labelFormatter={(d) => `Day ${d}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="stockout_events" name="Customer Stockout Encounters" fill="#C85A17" />
                <Bar dataKey="expired_units" name="Expired Units Written Off" fill="#B91C1C" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category Performance Table */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-title">
          <span>Category Commercial Performance Ledger (8 Categories)</span>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Category</th>
                <th className="num">SKUs</th>
                <th className="num">Units Sold</th>
                <th className="num">Sales Revenue</th>
                <th className="num">COGS</th>
                <th className="num">Gross Profit</th>
                <th className="num">Margin %</th>
                <th className="num">Expired Units</th>
                <th className="num">Write-Off Value</th>
              </tr>
            </thead>
            <tbody>
              {categoryPerformance.map((c) => (
                <tr key={c.category}>
                  <td><strong>{c.category}</strong></td>
                  <td className="num">{c.skuCount}</td>
                  <td className="num">{fmtInt(c.unitsSold)}</td>
                  <td className="num">{fmtAUD(c.revenue)}</td>
                  <td className="num">{fmtAUD(c.cogs)}</td>
                  <td className="num">{fmtAUD(c.grossProfit)}</td>
                  <td className="num">{fmtPct(c.grossMarginPct)}</td>
                  <td className="num">{fmtInt(c.expiredUnits)}</td>
                  <td className="num" style={{ color: c.writeoffValue > 0 ? '#B91C1C' : 'inherit' }}>
                    {fmtAUD(c.writeoffValue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top 10 & Bottom 10 Products */}
      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-title">
            <span><TrendingUp size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />Top 10 Selling Products (by Revenue)</span>
          </div>
          <div className="table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th className="num">Units</th>
                  <th className="num">Revenue</th>
                  <th className="num">Gross Profit</th>
                </tr>
              </thead>
              <tbody>
                {top10Products.map((p) => (
                  <tr key={p.product_id}>
                    <td>
                      <button className="link-btn" onClick={() => onJumpToSku(p.product_id)}>
                        {p.name}
                      </button>
                      <div className="mono" style={{ fontSize: '0.72rem', color: '#767D78' }}>{p.sku}</div>
                    </td>
                    <td>{p.category}</td>
                    <td className="num">{fmtInt(p.units_sold)}</td>
                    <td className="num">{fmtAUD(p.revenue)}</td>
                    <td className="num">{fmtAUD(p.grossProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            <span><AlertTriangle size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6, color: '#C85A17' }} />Bottom 10 Slow-Selling Products (by Units)</span>
          </div>
          <div className="table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th className="num">Units Sold</th>
                  <th className="num">Closing Stock</th>
                  <th className="num">Tied Capital</th>
                </tr>
              </thead>
              <tbody>
                {bottom10Products.map((p) => (
                  <tr key={p.product_id}>
                    <td>
                      <button className="link-btn" onClick={() => onJumpToSku(p.product_id)}>
                        {p.name}
                      </button>
                      <div className="mono" style={{ fontSize: '0.72rem', color: '#767D78' }}>{p.sku}</div>
                    </td>
                    <td>{p.category}</td>
                    <td className="num">{fmtInt(p.units_sold)}</td>
                    <td className="num">{fmtInt(p.closing_qty)}</td>
                    <td className="num">{fmtAUD(p.closing_value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ======================== PART 2: INVENTORY & AUTONOMOUS OPERATIONS ======================== */}
      <div className="section-header">
        <div>
          <div className="section-eyebrow">Part 2 — Inventory &amp; Autonomous Operations</div>
          <h2 className="section-title">Store Brain Telemetry, Write-Offs &amp; Replenishment Ledger</h2>
          <p className="section-desc">
            Every required operational event type is reported explicitly (rendering 0 if it did not occur in this run).
          </p>
        </div>
      </div>

      {/* Explicit Zero-Reporting Event Counts */}
      <div className="kpi-grid">
        {part2.eventCounts.map((ev) => (
          <div className="kpi-card" key={ev.conditionType}>
            <div className="kpi-label">{conditionLabel(ev.conditionType)}</div>
            <div
              className={`kpi-value ${
                ev.count === 0
                  ? ''
                  : ev.conditionType === 'SOLD_OUT' || ev.conditionType === 'EXPIRY_WRITEOFF'
                  ? 'danger'
                  : ev.conditionType === 'LOW_STOCK' || ev.conditionType === 'CASH_CONSTRAINED'
                  ? 'warning'
                  : 'positive'
              }`}
            >
              {fmtInt(ev.count)}
            </div>
            <div className="kpi-sub">
              {ev.count === 0 ? 'Explicit 0 — did not occur' : 'Logged Store Brain events'}
            </div>
          </div>
        ))}
      </div>

      {/* Replenishment & Closing Position + Top Write-Off SKUs */}
      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-title">
            <span><PackageCheck size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />Replenishment &amp; Closing Inventory Position</span>
          </div>
          <div className="table-wrap">
            <table className="ledger-table">
              <tbody>
                <tr>
                  <td>Total Replenishment Orders Placed (Days 1–59)</td>
                  <td className="num"><strong>{fmtInt(part2.replenishmentSummary.totalOrders)}</strong></td>
                </tr>
                <tr>
                  <td>Total Replenishment Units Ordered &amp; Delivered</td>
                  <td className="num"><strong>{fmtInt(part2.replenishmentSummary.totalUnitsOrdered)}</strong></td>
                </tr>
                <tr>
                  <td>Total Replenishment Spend</td>
                  <td className="num"><strong>{fmtAUD(part2.replenishmentSummary.totalSpend)}</strong></td>
                </tr>
                <tr>
                  <td>Closing Inventory On-Hand (End of Day 60)</td>
                  <td className="num"><strong>{fmtInt(part2.replenishmentSummary.closingInventoryUnits)} units</strong></td>
                </tr>
                <tr>
                  <td>Closing Inventory Valuation (at Unit Cost)</td>
                  <td className="num"><strong>{fmtAUD(part2.replenishmentSummary.closingInventoryValue)}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>

          <h4 style={{ margin: '18px 0 8px', fontSize: '0.86rem', color: '#14362D' }}>
            Flagged Slow-Moving SKUs ({part2.slowMovingSkus.length})
          </h4>
          {part2.slowMovingSkus.length === 0 ? (
            <p className="section-desc">0 slow-moving SKUs flagged in this run.</p>
          ) : (
            <div className="table-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>SKU / Product</th>
                    <th className="num">Sold</th>
                    <th className="num">Closing</th>
                    <th className="num">Tied Value</th>
                  </tr>
                </thead>
                <tbody>
                  {part2.slowMovingSkus.map((s) => (
                    <tr key={s.product_id}>
                      <td>
                        <button className="link-btn" onClick={() => onJumpToSku(s.product_id)}>
                          {s.name}
                        </button>
                      </td>
                      <td className="num">{fmtInt(s.unitsSold)}</td>
                      <td className="num">{fmtInt(s.closingQty)}</td>
                      <td className="num">{fmtAUD(s.closingValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <span><ShieldAlert size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6, color: '#B91C1C' }} />Top Expiry Write-Off SKUs</span>
          </div>
          <div className="table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">Shelf Life</th>
                  <th className="num">Expired Units</th>
                  <th className="num">Write-Off Value</th>
                </tr>
              </thead>
              <tbody>
                {part2.topWriteoffSkus.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: '#767D78' }}>
                      0 expiry write-offs recorded.
                    </td>
                  </tr>
                ) : (
                  part2.topWriteoffSkus.map((p) => (
                    <tr key={p.product_id}>
                      <td>
                        <button className="link-btn" onClick={() => onJumpToSku(p.product_id)}>
                          {p.name}
                        </button>
                        <div className="mono" style={{ fontSize: '0.72rem', color: '#767D78' }}>{p.category}</div>
                      </td>
                      <td className="num">{p.shelf_life_days}d</td>
                      <td className="num">{fmtInt(p.expired_units)}</td>
                      <td className="num" style={{ color: '#B91C1C', fontWeight: 600 }}>
                        {fmtAUD(p.writeoff_value)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Condition -> Action -> Outcome Table */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-title">
          <span>Autonomous Store Brain Decision Audit: Condition Detected &rarr; Action Taken &rarr; Recorded Outcome</span>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>SKU / Product</th>
                <th>Condition Detected</th>
                <th>Trigger Metric</th>
                <th>Store Brain Action</th>
                <th>Recorded Outcome</th>
              </tr>
            </thead>
            <tbody>
              {part2.materialCases.map((ev) => (
                <tr key={ev.event_id}>
                  <td className="mono">
                    <button className="link-btn" onClick={() => onJumpToDay(ev.day)}>
                      Day {ev.day}
                    </button>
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
                  <td>
                    <span className={`pill ${severityClass(ev.severity)}`}>
                      {conditionLabel(ev.condition_type)}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.79rem' }}>{ev.trigger_metric}</td>
                  <td style={{ fontSize: '0.79rem' }}>{ev.action_taken}</td>
                  <td style={{ fontSize: '0.79rem', color: '#4D544F' }}>{ev.outcome_summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ======================== PART 3: COMMERCIAL DIAGNOSIS ======================== */}
      <div className="section-header">
        <div>
          <div className="section-eyebrow">Part 3 — Commercial Diagnosis &amp; Management Recommendations</div>
          <h2 className="section-title">Three Material Operational Findings</h2>
          <p className="section-desc">
            Dynamically grounded in the active run&apos;s SQLite ledger. Each finding follows Observation &rarr; Evidence &rarr; Diagnosis &rarr; Business Implication &rarr; Recommendation with an explicit Model Limitation.
          </p>
        </div>
      </div>

      {part3.findings.map((f) => (
        <div key={f.id} className={`finding-card ${f.severity === 'HIGH' ? 'high' : ''}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#767D78', marginRight: 8 }}>
                {f.id}
              </span>
              <strong style={{ fontSize: '1.02rem', color: '#14362D' }}>{f.title}</strong>
              <div style={{ fontSize: '0.79rem', color: '#4D544F' }}>{f.categoryFocus}</div>
            </div>
            <span className={`pill ${f.severity === 'HIGH' ? 'pill-warning' : 'pill-info'}`}>
              {f.severity} PRIORITY
            </span>
          </div>

          <div className="finding-blocks">
            <div className="finding-block">
              <div className="finding-block-label">1. Observation</div>
              <p>{f.observation}</p>
            </div>
            <div className="finding-block">
              <div className="finding-block-label">2. Evidence</div>
              <p>{f.evidence}</p>
            </div>
            <div className="finding-block">
              <div className="finding-block-label">3. Diagnosis</div>
              <p>{f.diagnosis}</p>
            </div>
            <div className="finding-block">
              <div className="finding-block-label">4. Business Implication</div>
              <p>{f.businessImplication}</p>
            </div>
            <div className="finding-block" style={{ background: '#EAF7EE', borderColor: '#BBF7D0' }}>
              <div className="finding-block-label" style={{ color: '#15803D' }}>5. Recommendation</div>
              <p>{f.recommendation}</p>
            </div>
          </div>

          <div className="limitation-callout">
            <strong>Model Limitation:</strong> {f.modelLimitation}
          </div>
        </div>
      ))}
    </div>
  );
}
