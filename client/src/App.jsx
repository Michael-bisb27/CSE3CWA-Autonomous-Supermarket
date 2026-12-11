import React, { useEffect, useState, useCallback } from 'react';
import { Lock, Copy, Check, Plus } from 'lucide-react';
import CommercialReportTab from './components/CommercialReportTab';
import DailyInspectorTab from './components/DailyInspectorTab';
import AssuranceAuditTab from './components/AssuranceAuditTab';
import ModelCatalogueTab from './components/ModelCatalogueTab';
import NewRunModal from './components/NewRunModal';
import { fmtAUD } from './utils/format';

const VIEW_META = {
  report: {
    name: '60-Day Commercial Report',
    key: '1',
  },
  daily: {
    name: 'Daily Report Inspector',
    key: '2',
  },
  assurance: {
    name: 'Commercial Assurance',
    key: '3',
  },
  model: {
    name: 'Model & SKU Catalogue',
    key: '4',
  },
};

export default function App() {
  const [runs, setRuns] = useState([]);
  const [activeRunId, setActiveRunId] = useState('');
  const [report, setReport] = useState(null);
  const [catalogue, setCatalogue] = useState(null);
  const [activeTab, setActiveTab] = useState('report');
  const [selectedDay, setSelectedDay] = useState(1);
  const [auditProductId, setAuditProductId] = useState('');
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [showNewRunModal, setShowNewRunModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }, []);

  const fetchRunsAndCatalogue = useCallback(async () => {
    const [runsRes, catRes] = await Promise.all([
      fetch('/api/runs').then((r) => r.json()),
      fetch('/api/catalogue').then((r) => r.json()),
    ]);
    setRuns(runsRes.runs || []);
    setCatalogue(catRes);
    if (runsRes.runs && runsRes.runs.length > 0) {
      setActiveRunId((prev) => prev || runsRes.runs[0].run_id);
    }
  }, []);

  useEffect(() => {
    fetchRunsAndCatalogue().catch(() => setLoading(false));
  }, [fetchRunsAndCatalogue]);

  useEffect(() => {
    if (!activeRunId) return;
    let active = true;
    setLoading(true);
    fetch(`/api/runs/${encodeURIComponent(activeRunId)}/report`)
      .then((r) => r.json())
      .then((data) => {
        if (active) {
          setReport(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeRunId]);

  // Keyboard shortcuts (1-4) for seamless live walkthrough navigation
  useEffect(() => {
    function handleKeyDown(e) {
      if (showNewRunModal || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target && e.target.tagName ? e.target.tagName : '').toUpperCase();
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.target?.isContentEditable) {
        return;
      }
      if (e.key === '1') setActiveTab('report');
      else if (e.key === '2') setActiveTab('daily');
      else if (e.key === '3') setActiveTab('assurance');
      else if (e.key === '4') setActiveTab('model');
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showNewRunModal]);

  async function handleNewSimulation(payload = {}) {
    setSimulating(true);
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Simulation failed');
      await fetchRunsAndCatalogue();
      setActiveRunId(data.run.run_id);
      setActiveTab('report');
      setShowNewRunModal(false);
      showToast(`Run ${data.run.run_id} completed in ${data.durationMs}ms`);
    } catch (err) {
      showToast(`Error: ${err.message}`);
    } finally {
      setSimulating(false);
    }
  }

  function handleCopyRunId() {
    if (!activeRunId) return;
    navigator.clipboard?.writeText(activeRunId).catch(() => {});
    setCopied(true);
    showToast(`Copied ${activeRunId}`);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleJumpToDay(day) {
    setSelectedDay(day);
    setActiveTab('daily');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleJumpToSku(productId) {
    setAuditProductId(productId);
    setActiveTab('assurance');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const activeRunMeta = runs.find((r) => r.run_id === activeRunId);
  const getRunDisplayName = (run, index) =>
    run.is_submitted ? 'Swanston Baseline Run' : `Swanston Simulation Run #${index + 1}`;
  const assuranceStatus = report?.part4?.overallStatus || 'PASS';
  const passedChecksCount = report?.part4?.checks
    ? Object.values(report.part4.checks).filter((c) => c.status === 'PASS').length
    : 4;
  const selectedDayMeta = report?.part1?.dailySeries?.find((d) => d.day === selectedDay);

  let contextTag = 'Days 1–60 Aggregate Ledger';
  if (activeTab === 'daily') {
    contextTag = selectedDayMeta
      ? `Day ${selectedDay} of 60 · ${selectedDayMeta.day_of_week}`
      : `Day ${selectedDay} of 60`;
  } else if (activeTab === 'assurance') {
    contextTag = `${passedChecksCount}/4 Live SQLite Checks`;
  } else if (activeTab === 'model') {
    contextTag = `${catalogue?.skuCount || 60} SKUs · A$40k Cap`;
  }

  const openingCostDisplay = report?.run?.opening_inventory_cost ?? catalogue?.openingInventoryCost ?? 38734.35;

  return (
    <div className="app-shell">
      {/* ==================== FIXED LEFT SIDEBAR (260px) ==================== */}
      <aside className="sidebar">
        {/* 1. Store Identity Header */}
        <div className="sidebar-brand">
          <div className="monogram">SAM</div>
          <div>
            <h1 className="sidebar-store-name">Swanston Market</h1>
            <p className="sidebar-store-sub">Melbourne CBD</p>
          </div>
        </div>

        {/* 2. Simulation Run Control Module */}
        <div className="sidebar-run-card">
          {/* Row 1: Header row */}
          <div className="sidebar-run-header">
            <span className="sidebar-module-label">Simulation Ledger</span>
            <span className={`sidebar-lock-badge ${activeRunMeta?.is_submitted ? '' : 'archive'}`}>
              <Lock size={10} />
              {activeRunMeta?.is_submitted ? 'Locked' : 'Read-Only'}
            </span>
          </div>

          {/* Row 2: Full-width run selector */}
          <select
            className="sidebar-run-select"
            value={activeRunId}
            onChange={(e) => setActiveRunId(e.target.value)}
            aria-label="Active Simulation Run"
          >
            {runs.map((r, idx) => (
              <option key={r.run_id} value={r.run_id}>
                {getRunDisplayName(r, idx)}
              </option>
            ))}
          </select>

          {/* Row 3: Full-width Copy ID inset bar */}
          <div className="sidebar-id-bar">
            <span className="sidebar-id-text" title={activeRunId}>
              {activeRunId || '—'}
            </span>
            <button className="sidebar-copy-btn" onClick={handleCopyRunId} title="Copy Run ID">
              {copied ? <Check size={10} /> : <Copy size={10} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {/* Row 4: Full-width New 60-Day Run button */}
          <button
            className="sidebar-new-btn"
            onClick={() => setShowNewRunModal(true)}
            disabled={simulating || !catalogue}
          >
            <Plus size={13} />
            <span>{simulating ? 'Simulating...' : 'New 60-Day Run'}</span>
          </button>
        </div>

        {/* 3. Grouped Primary Navigation (4 Views Only) */}
        <nav className="sidebar-nav" aria-label="Primary Navigation">
          <div>
            <div className="nav-group-label">Commercial &amp; Operations</div>
            <button
              className={`nav-item ${activeTab === 'report' ? 'active' : ''}`}
              onClick={() => setActiveTab('report')}
            >
              <span>60-Day Commercial Report</span>
              <span className="nav-item-right">
                <span className="kbd-hint">1</span>
              </span>
            </button>
            <button
              className={`nav-item ${activeTab === 'daily' ? 'active' : ''}`}
              onClick={() => setActiveTab('daily')}
            >
              <span>Daily Report Inspector</span>
              <span className="nav-item-right">
                <span className="nav-pill">60d</span>
                <span className="kbd-hint">2</span>
              </span>
            </button>
          </div>

          <div>
            <div className="nav-group-label">Audit &amp; Configuration</div>
            <button
              className={`nav-item ${activeTab === 'assurance' ? 'active' : ''}`}
              onClick={() => setActiveTab('assurance')}
            >
              <span>Commercial Assurance</span>
              <span className="nav-item-right">
                <span className={`nav-pill ${assuranceStatus === 'PASS' ? 'pass' : 'fail'}`}>
                  {assuranceStatus}
                </span>
                <span className="kbd-hint">3</span>
              </span>
            </button>
            <button
              className={`nav-item ${activeTab === 'model' ? 'active' : ''}`}
              onClick={() => setActiveTab('model')}
            >
              <span>Model &amp; SKU Catalogue</span>
              <span className="nav-item-right">
                <span className="nav-pill">{catalogue?.skuCount || 60} SKUs</span>
                <span className="kbd-hint">4</span>
              </span>
            </button>
          </div>
        </nav>

        {/* 4. Sidebar System Footer */}
        <div className="sidebar-footer">
          <div>DB: SQLite WAL (Immutable)</div>
          <div>Currency: AUD (A$) · 1d Lead</div>
        </div>
      </aside>

      {/* ==================== WORKSPACE COLUMN ==================== */}
      <div className="workspace-column">
        {/* Slim Sticky Top Context & Breadcrumb Bar (52px) */}
        <header className="context-bar">
          <div className="breadcrumb-group">
            <span className="breadcrumb-root">Melbourne CBD</span>
            <span className="breadcrumb-sep">/</span>
            <span className="breadcrumb-current">{VIEW_META[activeTab].name}</span>
            <span className="context-tag">{contextTag}</span>
          </div>

          <div className="context-pills">
            <span className="context-pill-muted">
              Opening Cap: {fmtAUD(openingCostDisplay)} / A$40k
            </span>
            <button
              className={`context-audit-btn ${assuranceStatus === 'PASS' ? '' : 'fail'}`}
              onClick={() => setActiveTab('assurance')}
              title="Jump to Commercial Assurance"
            >
              Audit: {passedChecksCount}/4 {assuranceStatus}
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="main-container">
          {loading || !report || !catalogue ? (
            <div className="loading-state">Loading 60-day ledger from SQLite...</div>
          ) : (
            <>
              {activeTab === 'report' && (
                <CommercialReportTab
                  report={report}
                  onJumpToDay={handleJumpToDay}
                  onJumpToSku={handleJumpToSku}
                />
              )}
              {activeTab === 'daily' && (
                <DailyInspectorTab
                  runId={activeRunId}
                  dailySeries={report.part1.dailySeries}
                  selectedDay={selectedDay}
                  onSelectDay={setSelectedDay}
                  onJumpToSku={handleJumpToSku}
                />
              )}
              {activeTab === 'assurance' && (
                <AssuranceAuditTab
                  runId={activeRunId}
                  assurance={report.part4}
                  products={catalogue.products}
                  initialProductId={auditProductId}
                  onJumpToDay={handleJumpToDay}
                />
              )}
              {activeTab === 'model' && (
                <ModelCatalogueTab
                  catalogue={catalogue}
                  onJumpToSku={handleJumpToSku}
                />
              )}
            </>
          )}
        </main>
      </div>

      {showNewRunModal && catalogue && (
        <NewRunModal
          catalogue={catalogue}
          onClose={() => setShowNewRunModal(false)}
          onLaunch={handleNewSimulation}
          simulating={simulating}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
