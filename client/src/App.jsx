import React, { useEffect, useState, useCallback } from 'react';
import { Lock, Copy, Check, Plus } from 'lucide-react';
import CommercialReportTab from './components/CommercialReportTab';
import DailyInspectorTab from './components/DailyInspectorTab';
import AssuranceAuditTab from './components/AssuranceAuditTab';
import ModelCatalogueTab from './components/ModelCatalogueTab';
import AiNotesTab from './components/AiNotesTab';
import NewRunModal from './components/NewRunModal';

const TABS = [
  { id: 'report', label: '60-Day Commercial Report' },
  { id: 'daily', label: 'Daily Report Inspector (Days 1–60)' },
  { id: 'assurance', label: 'Commercial Assurance & Audit' },
  { id: 'model', label: 'Model Declaration & Catalogue' },
  { id: 'notes', label: 'AI Collaboration & System Notes' },
];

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

  return (
    <div>
      {/* Persistent Top Bar */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-block">
            <h1 className="brand-title">Swanston Autonomous Market — Melbourne CBD</h1>
            <p className="brand-subtitle">
              Swanston St &amp; Melbourne Town Hall · Autonomous Operations &amp; Commercial Ledger
            </p>
          </div>

          <div className="topbar-controls">
            <select
              className="run-select"
              value={activeRunId}
              onChange={(e) => setActiveRunId(e.target.value)}
              aria-label="Active Simulation Run"
            >
              {runs.map((r) => (
                <option key={r.run_id} value={r.run_id}>
                  {r.run_id} {r.is_submitted ? '(Submitted)' : ''}
                </option>
              ))}
            </select>

            {activeRunMeta?.is_submitted ? (
              <span className="badge-submitted">
                <Lock size={11} /> Submitted Run (Locked)
              </span>
            ) : (
              <span className="badge-immutable">
                <Lock size={11} /> Read-Only Archive
              </span>
            )}

            <button className="copy-pill" onClick={handleCopyRunId} title="Copy Run ID">
              {copied ? <Check size={12} /> : <Copy size={12} />}
              <span>{activeRunId || '—'}</span>
            </button>

            <button
              className="btn-primary"
              onClick={() => setShowNewRunModal(true)}
              disabled={simulating || !catalogue}
            >
              <Plus size={14} />
              <span>{simulating ? 'Simulating...' : 'New Simulation'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Top-Level Navigation */}
      <nav className="tabbar">
        <div className="tabbar-inner">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>

      {/* Main Content */}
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
            {activeTab === 'notes' && <AiNotesTab runId={activeRunId} />}
          </>
        )}
      </main>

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
