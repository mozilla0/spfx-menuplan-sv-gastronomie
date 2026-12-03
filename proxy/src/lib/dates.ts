/** Datums-Hilfsfunktionen auf Basis von Kalendertagen (UTC-Arithmetik, keine Uhrzeit). */

export const TIME_ZONE = 'Europe/Zurich';

/** Heutiges Datum in Zürich als YYYY-MM-DD. */
export function todayInZurich(now: Date = new Date()): string {
  return toZurichDate(now);
}

/** Wandelt einen Zeitpunkt in das Kalenderdatum in Zürich um (YYYY-MM-DD). */
export function toZurichDate(value: Date): string {
  // en-CA liefert das Format YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(value);
}

export function parseDay(iso: string): Date {
  const [y, m, d] = iso.substring(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatDay(d: Date): string {
  return d.toISOString().substring(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = parseDay(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDay(d);
}

/** Montag der ISO-Woche. */
export function mondayOf(iso: string): string {
  const d = parseDay(iso);
  const weekday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - weekday);
  return formatDay(d);
}

export function isoWeek(iso: string): { year: number; week: number } {
  const d = parseDay(iso);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
  return { year: d.getUTCFullYear(), week };
}
