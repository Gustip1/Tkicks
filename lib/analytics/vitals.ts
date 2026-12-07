/**
 * Fluidez real: lo que tardó la web en el celular de cada visita.
 *
 * Las tres medidas son las de Google (Core Web Vitals), tomadas con su librería
 * `web-vitals` en `components/WebVitalsReporter.tsx` y guardadas como un evento
 * `web_vitals` por carga de página. Acá se resumen para /admin/analytics.
 *
 * Se informa el valor que cumplen 3 de cada 4 visitas (percentil 75), que es
 * como lo evalúa Google: un promedio escondería a quienes la pasan mal.
 */

export const VITALS_EVENT = 'web_vitals';

export type VitalKey = 'lcp' | 'inp' | 'cls';
export type VitalRating = 'good' | 'fair' | 'poor';

/** Límites de Google: hasta `good` está bien; pasado `poor`, mal */
export const VITAL_LIMITS: Record<VitalKey, { good: number; poor: number }> = {
  lcp: { good: 2500, poor: 4000 },
  inp: { good: 200, poor: 500 },
  cls: { good: 0.1, poor: 0.25 },
};

/** Con menos mediciones que estas el número se mueve demasiado para mostrarlo */
export const VITALS_MIN_SAMPLES = 20;

export interface VitalSummary {
  key: VitalKey;
  /** Mediciones válidas en el período */
  samples: number;
  /** Valor que cumplen 3 de cada 4 visitas; null si hay pocas mediciones */
  p75: number | null;
  rating: VitalRating | null;
  /** Porcentaje de visitas dentro del límite bueno */
  goodShare: number | null;
}

export function rateVital(key: VitalKey, value: number): VitalRating {
  const { good, poor } = VITAL_LIMITS[key];
  return value <= good ? 'good' : value <= poor ? 'fair' : 'poor';
}

function percentile(sorted: number[], p: number): number {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[i];
}

/** Un valor medido es un número finito y no negativo, dentro de lo físicamente posible */
function reading(key: VitalKey, raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return null;
  // Una pestaña que quedó horas en segundo plano puede informar disparates
  if (key === 'cls' ? raw > 10 : raw > 120000) return null;
  return raw;
}

export function summarizeVitals(
  rows: { event_data: Record<string, unknown> | null }[],
  /** Solo las visitas de este tipo de dispositivo; sin filtro, todas */
  device?: 'mobile' | 'desktop',
): VitalSummary[] {
  const data = rows
    .map((r) => r.event_data ?? {})
    .filter((d) => !device || d.device === device);

  return (['lcp', 'inp', 'cls'] as VitalKey[]).map((key) => {
    const values = data
      .map((d) => reading(key, d[key]))
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);
    if (values.length < VITALS_MIN_SAMPLES) {
      return { key, samples: values.length, p75: null, rating: null, goodShare: null };
    }
    const p75 = percentile(values, 0.75);
    const good = values.filter((v) => v <= VITAL_LIMITS[key].good).length;
    return {
      key,
      samples: values.length,
      p75,
      rating: rateVital(key, p75),
      goodShare: (good / values.length) * 100,
    };
  });
}

/** `2,4 s`, `180 ms`, `0,05` */
export function formatVital(key: VitalKey, value: number): string {
  if (key === 'cls') return value.toFixed(2).replace('.', ',');
  if (key === 'inp') return `${Math.round(value)} ms`;
  return `${(value / 1000).toFixed(1).replace('.', ',')} s`;
}
