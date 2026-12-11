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
import { fmtAUD, fmtInt, fmtPct, severityClass, conditionLabel } from '../utils/format';

const DAY_TICKS = [1, 15, 30, 45, 60];

function CurrencyTooltip({ active, payload, label, labelPrefix = '' }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">
        {labelPrefix ? `${labelPrefix}${label}` : label}
      </div>
      {payload.map((entry) => (
        <div className="chart-tooltip-row" key={entry.dataKey}>
          <span style={{ color: '#5C5A52' }}>{entry.name}</span>
          <span className="mono" style={{ fontWeight: 600, color: entry.color || '#1C1B18' }}>
            {entry.unit === 'int' ? fmtInt(entry.value) : fmtAUD(entry.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

function SegmentTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{label}</div>
      {payload.map((entry) => (
        <div className="chart-tooltip-row" key={entry.dataKey}>
          <span style={{ color: '#5C5A52' }}>{entry.name}</span>
          <span className="mono" style={{ fontWeight: 600 }}>
            {entry.dataKey === 'avgTransactionValue'
              ? fmtAUD(entry.value)
              : `${Number(entry.value).toFixed(1)}`}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function CommercialReportTab({ report, onJumpToDay, onJumpToSku }) {
  const { part1, part2, part3 } = report;
  const {
    kpis,
    weekdayVsWeekend,
    dailySeries,
    categoryPerformance,
    top10Products,
    bottom10Products,
  } = part1;

  return (
    <div>
      {/* ==================== PART 1: BUSINESS PERFORMANCE ==================== */}
      <div className="section-header">
        <div>
          <div className="section-eyebrow">Part 1 · Business Performance</div>
          <h2 className="section-title">60-Day Commercial Performance</h2>
        </div>
        <span className="panel-meta">Select any SKU or day to trace underlying ledger entries</span>
      </div>

      {/* Primary Financial Focal Strip */}
      <div className="hero-kpi-strip">
        <div className="hero-kpi">
          <div className="hero-kpi-label">Sales Revenue</div>
          <div className="hero-kpi-value positive">{fmtAUD(kpis.salesRevenue)}</div>
          <div className="hero-kpi-sub">Avg {fmtAUD(kpis.salesRevenue / 60)} per day</div>
        </div>
        <div className="hero-kpi">
          <div className="hero-kpi-label">Gross Profit</div>
          <div className="hero-kpi-value">{fmtAUD(kpis.grossProfit)}</div>
          <div className="hero-kpi-sub">
            {fmtPct(kpis.grossMarginPct)} margin · COGS {fmtAUD(kpis.cogs)}
          </div>
        </div>
        <div className="hero-kpi">
          <div className="hero-kpi-label">Closing Operating Cash</div>
          <div className="hero-kpi-value positive">{fmtAUD(kpis.closingCash)}</div>
          <div className="hero-kpi-sub">Opening cash {fmtAUD(kpis.openingCash)}</div>
        </div>
        <div className="hero-kpi">
          <div className="hero-kpi-label">Expired Write-Off Loss</div>
          <div className="hero-kpi-value danger">{fmtAUD(kpis.expiryWriteoffValue)}</div>
          <div className="hero-kpi-sub">{fmtInt(kpis.expiryWriteoffUnits)} expired units written off</div>
        </div>
      </div>

      {/* Secondary Operational Strip */}
      <div className="kpi-grid-3" style={{ marginTop: 14 }}>
        <div className="kpi-card">
          <div className="kpi-label">Closing Inventory Value</div>
          <div className="kpi-value">{fmtAUD(kpis.closingInventoryValue)}</div>
          <div className="kpi-sub">Opening stock cost {fmtAUD(kpis.openingInventoryCost)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Customers &amp; Paid Transactions</div>
          <div className="kpi-value">{fmtInt(kpis.totalCustomers)}</div>
          <div className="kpi-sub">
            {fmtInt(kpis.totalTransactions)} transactions · {kpis.avgCustomersPerDay} customers/day
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Units Sold &amp; Basket Metrics</div>
          <div className="kpi-value">{fmtInt(kpis.unitsSold)}</div>
          <div className="kpi-sub">
            {kpis.avgBasketSize} units/basket · {fmtAUD(kpis.avgTransactionValue)} avg transaction
          </div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid-2" style={{ marginTop: 20 }}>
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Daily Revenue vs. Operating Cash (Days 1–60)</h3>
            <span className="panel-meta">Click day to inspect →</span>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <ComposedChart
                data={dailySeries}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                onClick={(state) => {
                  if (state && state.activeLabel) onJumpToDay(Number(state.activeLabel));
                }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#EAE7DF" />
                <XAxis
                  dataKey="day"
                  ticks={DAY_TICKS}
                  tickFormatter={(d) => `Day ${d}`}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#7C7970', fontFamily: 'JetBrains Mono' }}
                />
                <YAxis
                  yAxisId="left"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#7C7970', fontFamily: 'JetBrains Mono' }}
                  tickFormatter={(v) => `A$${(v / 1000).toFixed(1)}k`}
                  width={56}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#7C7970', fontFamily: 'JetBrains Mono' }}
                  tickFormatter={(v) => `A$${Math.round(v / 1000)}k`}
                  width={52}
                />
                <Tooltip content={<CurrencyTooltip labelPrefix="Day " />} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="closing_cash"
                  name="Closing Cash"
                  fill="#EBF2EF"
                  stroke="#6B9080"
                  strokeWidth={1.75}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="daily_revenue"
                  name="Daily Revenue"
                  stroke="#14362D"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Category Gross Profit vs. Expired Write-Off</h3>
            <span className="panel-meta">AUD across 8 categories</span>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <BarChart data={categoryPerformance} margin={{ top: 8, right: 8, left: 0, bottom: 24 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#EAE7DF" />
                <XAxis
                  dataKey="category"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10.5, fill: '#5C5A52' }}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={56}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#7C7970', fontFamily: 'JetBrains Mono' }}
                  tickFormatter={(v) => `A$${Math.round(v / 1000)}k`}
                  width={52}
                />
                <Tooltip content={<CurrencyTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="grossProfit" name="Gross Profit" fill="#14362D" radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Bar dataKey="writeoffValue" name="Expired Write-Off" fill="#C86D2D" radius={[3, 3, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Weekday vs Weekend + Daily Operational Friction */}
      <div className="grid-2" style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Weekday vs. Weekend Trading Profile</h3>
            <span className="panel-meta">Mon–Fri vs. Sat–Sun</span>
          </div>
          <div style={{ width: '100%', height: 195 }}>
            <ResponsiveContainer>
              <BarChart data={weekdayVsWeekend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#EAE7DF" />
                <XAxis
                  dataKey="segment"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11.5, fill: '#5C5A52' }}
                />
                <YAxis
                  yAxisId="left"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#7C7970', fontFamily: 'JetBrains Mono' }}
                  width={42}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#7C7970', fontFamily: 'JetBrains Mono' }}
                  tickFormatter={(v) => `A$${v}`}
                  width={48}
                />
                <Tooltip content={<SegmentTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 4 }} />
                <Bar
                  yAxisId="left"
                  dataKey="avgCustomersPerDay"
                  name="Avg Customers / Day"
                  fill="#6B9080"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={38}
                />
                <Bar
                  yAxisId="right"
                  dataKey="avgTransactionValue"
                  name="Avg Transaction (A$)"
                  fill="#A39E93"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={38}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="table-wrap" style={{ marginTop: 14 }}>
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Segment</th>
                  <th className="num">Days</th>
                  <th className="num">Cust/Day</th>
                  <th className="num">Basket</th>
                  <th className="num">Avg Tx</th>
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

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Daily Stockout Encounters &amp; Expired Units</h3>
            <span className="panel-meta">Click bar to inspect day →</span>
          </div>
          <div style={{ width: '100%', height: 290 }}>
            <ResponsiveContainer>
              <BarChart
                data={dailySeries}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                onClick={(state) => {
                  if (state && state.activeLabel) onJumpToDay(Number(state.activeLabel));
                }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#EAE7DF" />
                <XAxis
                  dataKey="day"
                  ticks={DAY_TICKS}
                  tickFormatter={(d) => `Day ${d}`}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#7C7970', fontFamily: 'JetBrains Mono' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#7C7970', fontFamily: 'JetBrains Mono' }}
                  width={36}
                />
                <Tooltip content={<CurrencyTooltip labelPrefix="Day " />} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Bar dataKey="stockout_events" name="Stockout Encounters" unit="int" fill="#C86D2D" />
                <Bar dataKey="expired_units" name="Expired Units" unit="int" fill="#991B1B" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category Performance Table */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-header">
          <h3 className="panel-title">Category Performance Ledger</h3>
          <span className="panel-meta">60-day totals across all 8 categories</span>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Category</th>
                <th className="num">SKUs</th>
                <th className="num">Units Sold</th>
                <th className="num">Revenue</th>
                <th className="num">COGS</th>
                <th className="num">Gross Profit</th>
                <th className="num">Margin</th>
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
                  <td className="num" style={{ color: c.writeoffValue > 0 ? '#991B1B' : 'inherit' }}>
                    {fmtAUD(c.writeoffValue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top 10 & Bottom 10 Products */}
      <div className="grid-2" style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Top 10 Selling Products</h3>
            <span className="panel-meta">Ranked by 60-day revenue</span>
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
                        {p.name} →
                      </button>
                      <div className="mono" style={{ fontSize: '0.72rem', color: '#7C7970' }}>{p.sku}</div>
                    </td>
                    <td style={{ color: '#5C5A52' }}>{p.category}</td>
                    <td className="num">{fmtInt(p.units_sold)}</td>
                    <td className="num">{fmtAUD(p.revenue)}</td>
                    <td className="num">{fmtAUD(p.grossProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Bottom 10 Slow-Selling Products</h3>
            <span className="panel-meta">Ranked by units sold</span>
          </div>
          <div className="table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th className="num">Sold</th>
                  <th className="num">Closing Qty</th>
                  <th className="num">Tied Capital</th>
                </tr>
              </thead>
              <tbody>
                {bottom10Products.map((p) => (
                  <tr key={p.product_id}>
                    <td>
                      <button className="link-btn" onClick={() => onJumpToSku(p.product_id)}>
                        {p.name} →
                      </button>
                      <div className="mono" style={{ fontSize: '0.72rem', color: '#7C7970' }}>{p.sku}</div>
                    </td>
                    <td style={{ color: '#5C5A52' }}>{p.category}</td>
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

      {/* ==================== PART 2: INVENTORY & AUTONOMOUS OPERATIONS ==================== */}
      <div className="section-header">
        <div>
          <div className="section-eyebrow">Part 2 · Inventory &amp; Autonomous Operations</div>
          <h2 className="section-title">Store Brain Events, Write-Offs &amp; Replenishment</h2>
        </div>
        <span className="panel-meta">Explicit zero reporting applied to all 7 event states</span>
      </div>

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
                  : ''
              }`}
            >
              {fmtInt(ev.count)}
            </div>
            <div className="kpi-sub">
              {ev.count === 0 ? 'Explicit 0 in this run' : 'Recorded events'}
            </div>
          </div>
        ))}
      </div>

      <div className="grid-2" style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Replenishment &amp; Closing Inventory</h3>
            <span className="panel-meta">Days 1–59 orders · Day 60 closing</span>
          </div>
          <div className="table-wrap">
            <table className="ledger-table">
              <tbody>
                <tr>
                  <td>Replenishment Orders Placed (Days 1–59)</td>
                  <td className="num"><strong>{fmtInt(part2.replenishmentSummary.totalOrders)}</strong></td>
                </tr>
                <tr>
                  <td>Replenishment Units Delivered</td>
                  <td className="num"><strong>{fmtInt(part2.replenishmentSummary.totalUnitsOrdered)}</strong></td>
                </tr>
                <tr>
                  <td>Total Replenishment Spend</td>
                  <td className="num"><strong>{fmtAUD(part2.replenishmentSummary.totalSpend)}</strong></td>
                </tr>
                <tr>
                  <td>Closing Inventory On-Hand (Day 60)</td>
                  <td className="num"><strong>{fmtInt(part2.replenishmentSummary.closingInventoryUnits)} u</strong></td>
                </tr>
                <tr>
                  <td>Closing Inventory Valuation (Unit Cost)</td>
                  <td className="num"><strong>{fmtAUD(part2.replenishmentSummary.closingInventoryValue)}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 20, paddingTop: 14, borderTop: '1px solid #E4E1D8' }}>
            <div className="panel-header" style={{ marginBottom: 10 }}>
              <h4 className="panel-title" style={{ fontSize: '0.86rem' }}>
                Flagged Slow-Moving SKUs ({part2.slowMovingSkus.length})
              </h4>
            </div>
            {part2.slowMovingSkus.length === 0 ? (
              <p className="section-desc">0 slow-moving SKUs flagged in this run.</p>
            ) : (
              <div className="table-wrap">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Product</th>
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
                            {s.name} →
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
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Highest Expiry Write-Off SKUs</h3>
            <span className="panel-meta">Pre-opening FEFO quarantines</span>
          </div>
          <div className="table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">Shelf Life</th>
                  <th className="num">Expired</th>
                  <th className="num">Cost Loss</th>
                </tr>
              </thead>
              <tbody>
                {part2.topWriteoffSkus.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: '#7C7970' }}>
                      0 expiry write-offs recorded.
                    </td>
                  </tr>
                ) : (
                  part2.topWriteoffSkus.map((p) => (
                    <tr key={p.product_id}>
                      <td>
                        <button className="link-btn" onClick={() => onJumpToSku(p.product_id)}>
                          {p.name} →
                        </button>
                        <div style={{ fontSize: '0.73rem', color: '#7C7970' }}>{p.category}</div>
                      </td>
                      <td className="num">{p.shelf_life_days}d</td>
                      <td className="num">{fmtInt(p.expired_units)}</td>
                      <td className="num" style={{ color: '#991B1B', fontWeight: 600 }}>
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
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-header">
          <h3 className="panel-title">Store Brain Decision Log: Condition → Action → Outcome</h3>
          <span className="panel-meta">Material operational cases</span>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Product</th>
                <th>Condition</th>
                <th>Trigger Metric</th>
                <th>Action Taken</th>
                <th>Recorded Outcome</th>
              </tr>
            </thead>
            <tbody>
              {part2.materialCases.map((ev) => (
                <tr key={ev.event_id}>
                  <td className="mono">
                    <button className="link-btn" onClick={() => onJumpToDay(ev.day)}>
                      Day {ev.day} →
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
                  <td style={{ fontSize: '0.8rem' }}>{ev.trigger_metric}</td>
                  <td style={{ fontSize: '0.8rem' }}>{ev.action_taken}</td>
                  <td style={{ fontSize: '0.8rem', color: '#5C5A52' }}>{ev.outcome_summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ==================== PART 3: COMMERCIAL DIAGNOSIS ==================== */}
      <div className="section-header">
        <div>
          <div className="section-eyebrow">Part 3 · Commercial Diagnosis &amp; Management Recommendations</div>
          <h2 className="section-title">Executive Findings &amp; Action Plan</h2>
        </div>
        <span className="panel-meta">Grounded in live SQLite run figures</span>
      </div>

      {part3.findings.map((f) => (
        <article key={f.id} className="briefing-card">
          <div className="briefing-head">
            <div>
              <div>
                <span className="briefing-id">{f.id}</span>
                <h3 className="briefing-title" style={{ display: 'inline' }}>{f.title}</h3>
              </div>
              <div className="briefing-scope">{f.categoryFocus}</div>
            </div>
            <span className={`pill ${f.severity === 'HIGH' ? 'pill-warning' : 'pill-info'}`}>
              {f.severity === 'HIGH' ? 'High Priority' : 'Medium Priority'}
            </span>
          </div>

          <div className="briefing-steps">
            <div className="briefing-step">
              <div className="briefing-step-label">01 · Observation</div>
              <p className="briefing-step-body">{f.observation}</p>
            </div>
            <div className="briefing-step">
              <div className="briefing-step-label">02 · Evidence</div>
              <p className="briefing-step-body">{f.evidence}</p>
            </div>
            <div className="briefing-step">
              <div className="briefing-step-label">03 · Diagnosis</div>
              <p className="briefing-step-body">{f.diagnosis}</p>
            </div>
            <div className="briefing-step">
              <div className="briefing-step-label">04 · Business Implication</div>
              <p className="briefing-step-body">{f.businessImplication}</p>
            </div>
            <div className="briefing-step">
              <div className="briefing-step-label rec">05 · Recommendation</div>
              <p className="briefing-step-body" style={{ fontWeight: 500 }}>{f.recommendation}</p>
            </div>
          </div>

          <div className="limitation-note">
            <strong>Model Limitation:</strong> {f.modelLimitation}
          </div>
        </article>
      ))}
    </div>
  );
}
