export function fmtAUD(value) {
  const num = Number(value || 0);
  const abs = Math.abs(num).toLocaleString('en-AU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-A$${abs}` : `A$${abs}`;
}

export function fmtInt(value) {
  return Number(value || 0).toLocaleString('en-AU');
}

export function fmtPct(value) {
  return `${Number(value || 0).toFixed(2)}%`;
}

export function severityClass(severity) {
  if (severity === 'CRITICAL') return 'pill-critical';
  if (severity === 'WARNING') return 'pill-warning';
  return 'pill-info';
}

const EXACT_CONDITION_LABELS = {
  LOW_STOCK: 'Low Stock',
  SOLD_OUT: 'Sold Out',
  NEAR_EXPIRY: 'Near Expiry',
  EXPIRY_WRITEOFF: 'Expired Write-Off',
  SLOW_MOVING: 'Slow-Moving',
  REPLENISHMENT_ORDERED: 'Replenishment',
  CASH_CONSTRAINED: 'Cash Constrained',
};

export function conditionLabel(type) {
  return EXACT_CONDITION_LABELS[type] || String(type || '').replace(/_/g, ' ');
}

export function fmtPO(orderId) {
  return `PO-${String(orderId).padStart(4, '0')}`;
}

export function fmtTx(txId) {
  return `TX-${String(txId).padStart(4, '0')}`;
}

export function fmtBatch(batchId) {
  return `BATCH #${batchId}`;
}
