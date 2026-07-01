import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  formatDuration,
  formatNumber,
  formatSampleCount,
  formatSavedRunCount,
  formatTimestamp,
} from '../lib/format';
import { requestHealthFeedback } from '../lib/foundry';
import { summarizeRun } from '../lib/stats';
import { useInfluxData } from '../hooks/useInfluxData';
import type { Run } from '../types';

type Props = {
  open: boolean;
  runs: Run[];
  selectedRunId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  onClose: () => void;
};

export function HistoryModal({
  open,
  runs,
  selectedRunId,
  onSelect,
  onDelete,
  onClear,
  onClose,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const summaries = useMemo(() => runs.map((run) => summarizeRun(run)), [runs]);
  const [feedbackMarkdown, setFeedbackMarkdown] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [isFeedbackLoading, setIsFeedbackLoading] = useState(false);
  const [selectedHours, setSelectedHours] = useState(24);

  const { stats, loading: influxLoading, error: influxError, fetchData, exportCsv } = useInfluxData();

  useEffect(() => {
    if (open) {
      fetchData(selectedHours);
    }
  }, [open, selectedHours, fetchData]);

  const handleRequestFeedback = useCallback(async () => {
    setFeedbackError(null);
    setIsFeedbackLoading(true);
    try {
      const response = await requestHealthFeedback(runs);
      setFeedbackMarkdown(response);
    } catch (error) {
      setFeedbackError(
        error instanceof Error ? error.message : 'Nu s-au putut genera observațiile despre sănătate.',
      );
    } finally {
      setIsFeedbackLoading(false);
    }
  }, [runs]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-modal-title"
        tabIndex={-1}
        ref={dialogRef}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <div>
            <h2 id="history-modal-title">Istoric sesiuni</h2>
            <p className="modal-subtitle">
              {formatSavedRunCount(runs.length)}
            </p>
          </div>
          <div className="modal-header-actions">
            <button
              type="button"
              className="btn btn-foundry"
              onClick={handleRequestFeedback}
              disabled={runs.length === 0 || isFeedbackLoading}
            >
              <span className="foundry-logo" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18">
                  <path
                    d="M12 2.75 20.01 7.38v9.24L12 21.25l-8.01-4.63V7.38L12 2.75Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                  <path
                    d="M12 7.25 16.1 9.62v4.76L12 16.75l-4.1-2.37V9.62L12 7.25Z"
                    fill="currentColor"
                    opacity="0.22"
                  />
                  <path
                    d="M12 7.25v9.5M7.9 9.62l8.2 4.76M16.1 9.62l-8.2 4.76"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              {isFeedbackLoading ? 'Se citesc sesiunile…' : 'Cere detalii de la Foundry'}
            </button>
            <button
              type="button"
              className="btn btn-export"
              onClick={() => exportCsv(selectedHours)}
              title="Exportă datele din baza de date ca fișier CSV"
            >
              ⬇ Export CSV
            </button>
            <select
              className="hours-select"
              value={selectedHours}
              onChange={(e) => setSelectedHours(Number(e.target.value))}
              title="Interval de timp pentru date"
            >
              <option value={1}>Ultima oră</option>
              <option value={6}>Ultimele 6 ore</option>
              <option value={24}>Ultimele 24 ore</option>
              <option value={168}>Ultima săptămână</option>
            </select>
            <button
              type="button"
              className="link-button danger"
              onClick={onClear}
              disabled={runs.length === 0}
            >
              Șterge tot
            </button>
            <button type="button" className="modal-close" aria-label="Închide" onClick={onClose}>
              ×
            </button>
          </div>
        </header>

        <div className="modal-body">
          {/* Statistici din InfluxDB */}
          {!influxLoading && !influxError && Object.keys(stats).length > 0 && (
            <section className="influx-stats-card">
              <h3>Statistici din baza de date ({selectedHours}h)</h3>
              <div className="influx-stats-grid">
                {stats.heart_rate_bpm && (
                  <div className="influx-stat-item">
                    <span className="influx-stat-label">Puls</span>
                    <span className="influx-stat-value">{stats.heart_rate_bpm.avg} bpm</span>
                    <span className="influx-stat-range">
                      {stats.heart_rate_bpm.min} – {stats.heart_rate_bpm.max} bpm
                    </span>
                    <span className="influx-stat-count">{stats.heart_rate_bpm.count} măsurători</span>
                  </div>
                )}
                {stats.spo2_percent && (
                  <div className="influx-stat-item">
                    <span className="influx-stat-label">SpO₂</span>
                    <span className="influx-stat-value">{stats.spo2_percent.avg}%</span>
                    <span className="influx-stat-range">
                      {stats.spo2_percent.min} – {stats.spo2_percent.max}%
                    </span>
                    <span className="influx-stat-count">{stats.spo2_percent.count} măsurători</span>
                  </div>
                )}
                {stats.object_temperature_c && (
                  <div className="influx-stat-item">
                    <span className="influx-stat-label">Temperatură</span>
                    <span className="influx-stat-value">{stats.object_temperature_c.avg}°C</span>
                    <span className="influx-stat-range">
                      {stats.object_temperature_c.min} – {stats.object_temperature_c.max}°C
                    </span>
                    <span className="influx-stat-count">{stats.object_temperature_c.count} măsurători</span>
                  </div>
                )}
                {stats.systolic_bp && (
  <div className="influx-stat-item">
    <span className="influx-stat-label">Tensiune sistolică</span>
    <span className="influx-stat-value">{stats.systolic_bp.avg} mmHg</span>
    <span className="influx-stat-range">
      {stats.systolic_bp.min} – {stats.systolic_bp.max} mmHg
    </span>
    <span className="influx-stat-count">{stats.systolic_bp.count} măsurători</span>
  </div>
)}
{stats.diastolic_bp && (
  <div className="influx-stat-item">
    <span className="influx-stat-label">Tensiune diastolică</span>
    <span className="influx-stat-value">{stats.diastolic_bp.avg} mmHg</span>
    <span className="influx-stat-range">
      {stats.diastolic_bp.min} – {stats.diastolic_bp.max} mmHg
    </span>
    <span className="influx-stat-count">{stats.diastolic_bp.count} măsurători</span>
  </div>
)}
              </div>
            </section>
          )}

          {influxError && (
            <p className="ai-feedback-error">Backend offline: {influxError}</p>
          )}

          {runs.length === 0 ? (
            <p className="history-empty">
              Nu există sesiuni încă. Începe înregistrarea datelor medicale conectându-te la fluxul MQTT.
            </p>
          ) : (
            <>
              <section className="ai-feedback-card" aria-live="polite">
                <div className="ai-feedback-header">
                  <span className="foundry-logo large" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="22" height="22">
                      <path
                        d="M12 2.75 20.01 7.38v9.24L12 21.25l-8.01-4.63V7.38L12 2.75Z"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M12 7.25 16.1 9.62v4.76L12 16.75l-4.1-2.37V9.62L12 7.25Z"
                        fill="currentColor"
                        opacity="0.22"
                      />
                      <path
                        d="M12 7.25v9.5M7.9 9.62l8.2 4.76M16.1 9.62l-8.2 4.76"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                  <div>
                    <h3>Note AI despre sănătate</h3>
                    <p>Folosește toate sesiunile salvate în acest browser.</p>
                  </div>
                </div>

                {isFeedbackLoading ? (
                  <p className="ai-feedback-muted">Se analizează parametrii înregistrați…</p>
                ) : null}

                {feedbackError ? (
                  <p className="ai-feedback-error" role="alert">
                    {feedbackError}
                  </p>
                ) : null}

                {feedbackMarkdown ? (
                  <div className="markdown-response">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {feedbackMarkdown}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <p className="ai-feedback-muted">
                    Selectează butonul de mai sus pentru a genera o explicație
                    despre tendințele înregistrate pentru puls, SpO₂, temperatură și tensiune.
                  </p>
                )}
              </section>

              <ul className="history-list">
                {summaries.map((summary) => {
                  const isActive = summary.id === selectedRunId;
                  return (
                    <li key={summary.id}>
                      <button
                        type="button"
                        className={`history-item${isActive ? ' active' : ''}`}
                        onClick={() => onSelect(summary.id)}
                      >
                        <div className="history-item-row">
                          <span className="history-item-time">
                            {formatTimestamp(summary.startedAt)}
                          </span>
                          <span className="history-item-duration">
                            {formatDuration(summary.durationMs)}
                          </span>
                        </div>
                        <div className="history-item-meta">
                          <span>{formatSampleCount(summary.sampleCount)}</span>
                          <span>Puls {formatNumber(summary.averages.heartRate, 0)} bpm</span>
                          <span>SpO₂ {formatNumber(summary.averages.spo2, 0)}%</span>
                          <span>Amb {formatNumber(summary.averages.outsideTemp, 1)}°C</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="history-delete"
                        aria-label="Șterge sesiunea"
                        onClick={() => onDelete(summary.id)}
                      >
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}