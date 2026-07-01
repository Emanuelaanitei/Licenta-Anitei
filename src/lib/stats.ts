import type { Run, RunSummary, SensorSample } from '../types';

function average(values: number[]): number {
  if (values.length === 0) {
    return Number.NaN;
  }
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total / values.length;
}

// medie care ignoră valorile lipsă/invalide (pentru tensiune)
function averageValid(values: Array<number | null | undefined>): number {
  const valid = values.filter(
    (v): v is number => v != null && !Number.isNaN(v),
  );
  return average(valid);
}

export function summarizeRun(run: Run): RunSummary {
  const heartRates = run.samples.map((s) => s.heartRate);
  const spo2s = run.samples.map((s) => s.spo2);
  const outsideTemps = run.samples.map((s) => s.outsideTemp);
  const objectTemps = run.samples.map((s) => s.objectTemp);

  return {
    id: run.id,
    startedAt: run.startedAt,
    endedAt: run.endedAt,
    durationMs: Math.max(0, run.endedAt - run.startedAt),
    sampleCount: run.samples.length,
    averages: {
      heartRate: average(heartRates),
      spo2: average(spo2s),
      outsideTemp: average(outsideTemps),
      objectTemp: average(objectTemps),
      systolicBp: averageValid(run.samples.map((s) => s.systolicBp)),
      diastolicBp: averageValid(run.samples.map((s) => s.diastolicBp)),
    },
  };
}

export function minMax(
  samples: SensorSample[],
  pick: (s: SensorSample) => number,
): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const sample of samples) {
    const value = pick(sample);
    if (Number.isNaN(value)) continue; // ignoră valorile lipsă (ex. tensiune)
    if (value < min) min = value;
    if (value > max) max = value;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: Number.NaN, max: Number.NaN };
  }
  return { min, max };
}