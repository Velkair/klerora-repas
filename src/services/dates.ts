// Dates au format ISO local (AAAA-MM-JJ), semaines commençant le lundi.

export function iso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parse(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function today(): string {
  return iso(new Date());
}

export function addDays(s: string, n: number): string {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((parse(a).getTime() - parse(b).getTime()) / 86_400_000);
}

/** Lundi de la semaine contenant la date. */
export function monday(s: string): string {
  const d = parse(s);
  const wd = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - wd);
  return iso(d);
}

export function weekDays(mon: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

export function month(s: string): number {
  return Number(s.slice(5, 7));
}

export function weekday(s: string): number {
  return parse(s).getDay();
}

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DAYS_S = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_S = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export const dayName = (s: string) => DAYS[weekday(s)];
export const dayShort = (s: string) => DAYS_S[weekday(s)];
export const monthName = (m: number) => MONTHS[m - 1];
export const monthShort = (m: number) => MONTHS_S[m - 1];
export const WEEKDAY_NAMES = DAYS;

export function longDate(s: string): string {
  const d = parse(s);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function shortDate(s: string): string {
  const d = parse(s);
  return `${d.getDate()} ${MONTHS_S[d.getMonth()]}`;
}

export function relDay(s: string): string {
  const n = diffDays(s, today());
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  if (n === -1) return 'Hier';
  return longDate(s).replace(/^./, (c) => c.toUpperCase());
}

export function weekLabel(mon: string): string {
  const end = addDays(mon, 6);
  return `${shortDate(mon)} – ${shortDate(end)}`;
}

/** Prochaine date (incluse) tombant sur ce jour de la semaine. */
export function nextWeekday(from: string, wd: number): string {
  let d = from;
  for (let i = 0; i < 7; i++) {
    if (weekday(d) === wd) return d;
    d = addDays(d, 1);
  }
  return from;
}
