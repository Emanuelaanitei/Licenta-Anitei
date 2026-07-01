import { useState, useCallback } from 'react';

const BACKEND_URL = 'http://localhost:8000';

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('auth_token');
  return token ? { 'Authorization': `Bearer ${token}` } : {};
}

export type InfluxMeasurement = {
  time: string;
  heart_rate_bpm: number;
  spo2_percent: number;
  outside_temperature_c: number;
  object_temperature_c: number;
};

export type InfluxStats = {
  heart_rate_bpm?: { min: number; max: number; avg: number; count: number };
  spo2_percent?: { min: number; max: number; avg: number; count: number };
  object_temperature_c?: { min: number; max: number; avg: number; count: number };
  systolic_bp?: { min: number; max: number; avg: number; count: number };
  diastolic_bp?: { min: number; max: number; avg: number; count: number };
};

export type UseInfluxDataResult = {
  measurements: InfluxMeasurement[];
  stats: InfluxStats;
  loading: boolean;
  error: string | null;
  fetchData: (hours?: number) => Promise<void>;
  exportCsv: (hours?: number) => Promise<void>;
};

export function useInfluxData(): UseInfluxDataResult {
  const [measurements, setMeasurements] = useState<InfluxMeasurement[]>([]);
  const [stats, setStats] = useState<InfluxStats>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async (hours = 24) => {
    setLoading(true);
    setError(null);
    try {
      const headers = getAuthHeaders();
      const [measRes, statsRes] = await Promise.all([
        fetch(`${BACKEND_URL}/api/measurements?hours=${hours}`, { headers }),
        fetch(`${BACKEND_URL}/api/stats?hours=${hours}`, { headers }),
      ]);

      if (!measRes.ok || !statsRes.ok) {
        throw new Error('Eroare la preluarea datelor din backend.');
      }

      const measData = await measRes.json();
      const statsData = await statsRes.json();

      setMeasurements(measData.data ?? []);
      const rawStats = statsData.stats ?? {};
      const roundedStats: InfluxStats = {};
      for (const key of Object.keys(rawStats) as (keyof InfluxStats)[]) {
        const s = rawStats[key];
        if (s) {
          const decimals = key === 'object_temperature_c' ? 1 : 0;
          roundedStats[key] = {
            min: Number(s.min.toFixed(decimals)),
            max: Number(s.max.toFixed(decimals)),
            avg: Number(s.avg.toFixed(decimals)),
            count: s.count,
          };
        }
      }
      setStats(roundedStats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Eroare necunoscută.');
    } finally {
      setLoading(false);
    }
  }, []);

  const exportCsv = useCallback(async (hours = 24) => {
    try {
      const response = await fetch(
        `${BACKEND_URL}/api/measurements/export?hours=${hours}`,
        { headers: getAuthHeaders() }
      );
      if (!response.ok) throw new Error('Export eșuat.');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `health_data_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export CSV error:', err);
    }
  }, []);

  return { measurements, stats, loading, error, fetchData, exportCsv };
}