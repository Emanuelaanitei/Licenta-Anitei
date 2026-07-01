import { useMemo } from 'react';
import type { SensorSample, StreamStatus } from '../types';
import { minMax } from '../lib/stats';
import { MetricCard } from './MetricCard';
import { MetricChart } from './MetricChart';
import { DigitalTwin } from './DigitalTwin';

const COLORS = {
  heart: '#f43f5e',
  spo2: '#22d3ee',
  outsideTemp: '#f59e0b',
  objectTemp: '#a855f7',
  bpSys: '#10b981',
  bpDia: '#6366f1',
};

const HeartIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    <path d="M12 21s-7-4.35-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.65-9.5 9-9.5 9Z" />
  </svg>
);

const Spo2Icon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 3s6 7 6 11a6 6 0 1 1-12 0c0-4 6-11 6-11Z" />
  </svg>
);

const ObjectTempIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);

const WarnIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

const BpIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);

type Alert = {
  id: string;
  level: 'warning' | 'danger';
  message: string;
};

type Props = {
  samples: SensorSample[];
  latest: SensorSample | null;
  streamStatus: StreamStatus;
};

function average(samples: SensorSample[], pick: (s: SensorSample) => number): number {
  const valid = samples.map(pick).filter((v) => Number.isFinite(v));
  if (valid.length === 0) return Number.NaN;
  let total = 0;
  for (const v of valid) total += v;
  return total / valid.length;
}

function getAlerts(latest: SensorSample | null): Alert[] {
  if (!latest) return [];
  const alerts: Alert[] = [];

  if (latest.heartRate > 100) {
    alerts.push({
      id: 'hr-high',
      level: 'warning',
      message: `Ritm cardiac ridicat: ${Math.round(latest.heartRate)} bpm (normal: 50–100 bpm)`,
    });
  }
  if (latest.heartRate < 50) {
    alerts.push({
      id: 'hr-low',
      level: 'warning',
      message: `Ritm cardiac scăzut: ${Math.round(latest.heartRate)} bpm (normal: 50–100 bpm)`,
    });
  }
  if (latest.spo2 < 95) {
    alerts.push({
      id: 'spo2-low',
      level: 'danger',
      message: `Saturație oxigen scăzută: ${Math.round(latest.spo2)}% (normal: ≥ 95%)`,
    });
  }
  if (latest.objectTemp > 37.5) {
    alerts.push({
      id: 'temp-high',
      level: 'warning',
      message: `Temperatură corporală ridicată: ${latest.objectTemp.toFixed(1)}°C (normal: ≤ 37.5°C)`,
    });
  }
  if (latest.systolicBp !== null && latest.systolicBp !== undefined && latest.systolicBp > 140) {
    alerts.push({
      id: 'bp-high',
      level: 'warning',
      message: `Tensiune arterială ridicată: ${Math.round(latest.systolicBp)}/${Math.round(latest.diastolicBp ?? 0)} mmHg (normal: ≤ 140/90 mmHg)`,
    });
  }

  return alerts;
}

export function Dashboard({ samples, latest, streamStatus }: Props) {
  const isFrozen = streamStatus === 'stale' || streamStatus === 'stopped';
  const isIdle = streamStatus === 'idle';
  const emptyMessage = isIdle
    ? 'Se așteaptă următoarea achiziție…'
    : 'Se așteaptă măsurători…';

  const stats = useMemo(() => {
    const hr = minMax(samples, (s) => s.heartRate);
    const sp = minMax(samples, (s) => s.spo2);
    const ot = minMax(samples, (s) => s.outsideTemp);
    const obj = minMax(samples, (s) => s.objectTemp);
    const sys = minMax(samples, (s) => s.systolicBp ?? Number.NaN);
    const dia = minMax(samples, (s) => s.diastolicBp ?? Number.NaN);
    return {
      heartRate: { ...hr, avg: average(samples, (s) => s.heartRate) },
      spo2: { ...sp, avg: average(samples, (s) => s.spo2) },
      outsideTemp: { ...ot, avg: average(samples, (s) => s.outsideTemp) },
      objectTemp: { ...obj, avg: average(samples, (s) => s.objectTemp) },
      systolicBp: { ...sys, avg: average(samples, (s) => s.systolicBp ?? Number.NaN) },
      diastolicBp: { ...dia, avg: average(samples, (s) => s.diastolicBp ?? Number.NaN) },
    };
  }, [samples]);

  const alerts = useMemo(() => getAlerts(latest), [latest]);

  return (
    <div className="dashboard">
      <div className="metric-grid">
        <MetricCard
          label="Puls"
          value={latest?.heartRate ?? Number.NaN}
          unit="bpm"
          digits={0}
          accent="pink"
          icon={HeartIcon}
          trend={samples.length > 0 ? stats.heartRate : undefined}
          isStale={isFrozen}
        />
        <MetricCard
          label="SpO₂"
          value={latest?.spo2 ?? Number.NaN}
          unit="%"
          digits={0}
          accent="cyan"
          icon={Spo2Icon}
          trend={samples.length > 0 ? stats.spo2 : undefined}
          isStale={isFrozen}
        />
        <MetricCard
          label="Temp. obiect"
          value={latest?.objectTemp ?? Number.NaN}
          unit="°C"
          digits={1}
          accent="violet"
          icon={ObjectTempIcon}
          trend={samples.length > 0 ? stats.objectTemp : undefined}
          isStale={isFrozen}
        />
        <MetricCard
          label="Tensiune sistolică"
          value={latest?.systolicBp ?? Number.NaN}
          unit="mmHg"
          digits={0}
          accent="cyan"
          icon={BpIcon}
          trend={samples.length > 0 ? stats.systolicBp : undefined}
          isStale={isFrozen}
        />
        <MetricCard
          label="Tensiune diastolică"
          value={latest?.diastolicBp ?? Number.NaN}
          unit="mmHg"
          digits={0}
          accent="violet"
          icon={BpIcon}
          trend={samples.length > 0 ? stats.diastolicBp : undefined}
          isStale={isFrozen}
        />
      </div>

      <DigitalTwin
  connected={streamStatus === 'live'}
  readings={{
    hr: latest?.heartRate,
    spo2: latest?.spo2,
    tempObj: latest?.objectTemp,
    tempAmb: latest?.outsideTemp,
    bpSys: latest?.systolicBp,
    bpDia: latest?.diastolicBp,
  }}
/>

      {alerts.length > 0 && (
        <div className="alerts-container">
          {alerts.map((alert) => (
            <div key={alert.id} className={`alert alert-${alert.level}`}>
              <span className="alert-icon">{WarnIcon}</span>
              <span className="alert-message">{alert.message}</span>
            </div>
          ))}
        </div>
      )}

      <div className="chart-grid">
        <MetricChart
          title="Puls (bpm)"
          samples={samples}
          isStale={isFrozen}
          emptyMessage={emptyMessage}
          series={[
            { key: 'heartRate', label: 'Puls', color: COLORS.heart, unit: 'bpm', digits: 0 },
          ]}
        />
        <MetricChart
          title="SpO₂ (%)"
          samples={samples}
          isStale={isFrozen}
          yDomain={[80, 100]}
          emptyMessage={emptyMessage}
          series={[
            { key: 'spo2', label: 'SpO₂', color: COLORS.spo2, unit: '%', digits: 0 },
          ]}
        />
        <MetricChart
          title="Temperaturi (°C)"
          samples={samples}
          isStale={isFrozen}
          emptyMessage={emptyMessage}
          series={[
            { key: 'outsideTemp', label: 'Ambientală', color: COLORS.outsideTemp, unit: '°C', digits: 1 },
            { key: 'objectTemp', label: 'Obiect', color: COLORS.objectTemp, unit: '°C', digits: 1 },
          ]}
        />
        <MetricChart
          title="Tensiune arterială (mmHg)"
          samples={samples}
          isStale={isFrozen}
          emptyMessage={emptyMessage}
          series={[
            { key: 'systolicBp', label: 'Sistolică', color: COLORS.bpSys, unit: 'mmHg', digits: 0 },
            { key: 'diastolicBp', label: 'Diastolică', color: COLORS.bpDia, unit: 'mmHg', digits: 0 },
          ]}
        />
      </div>
    </div>
  );
}