/**
 * The time log: src/data/time-log.json. Shared by the API (validation) and the
 * /time page script (rendering). No server-only imports here.
 *
 * An entry is either a time block (start + end, from the week planner) or a
 * plain number of hours for a day (from the month view).
 */

export const TIME_LOG_PATH = 'src/data/time-log.json';

export interface TimeEntry {
  id: string;
  date: string; // YYYY-MM-DD, local
  start?: string; // HH:MM
  end?: string; // HH:MM, may be 24:00
  hours?: number;
  note?: string;
}

export interface TimeLog {
  entries: TimeEntry[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-4]):([0-5]\d)$/;
export const MAX_NOTE = 200;

/** "09:30" → 570 */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** 570 → "09:30" */
export function fromMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function entryHours(entry: TimeEntry): number {
  if (entry.start && entry.end) return (toMinutes(entry.end) - toMinutes(entry.start)) / 60;
  return entry.hours ?? 0;
}

/** 1.75 → "1h 45m", 2 → "2h", 0.5 → "30m", 0 → "0h" */
export function formatHours(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!m) return `${h}h`;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** Shorter, for small calendar cells: 1.75 → "1:45", 2 → "2h" */
export function formatHoursShort(hours: number): string {
  const total = Math.round(hours * 60);
  const m = total % 60;
  return m ? `${Math.floor(total / 60)}:${String(m).padStart(2, '0')}` : `${total / 60}h`;
}

/** Local date ⇄ YYYY-MM-DD, without the UTC shift of toISOString(). */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** The Monday of the date's week. */
export function startOfWeek(date: Date): Date {
  const day = (date.getDay() + 6) % 7; // Monday = 0
  return addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), -day);
}

/** ISO 8601 week number. */
export function isoWeek(date: Date): number {
  const thursday = addDays(startOfWeek(date), 3);
  const firstThursday = addDays(startOfWeek(new Date(thursday.getFullYear(), 0, 4)), 3);
  return 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * 864e5));
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function sortEntries(entries: TimeEntry[]): TimeEntry[] {
  return [...entries].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? '') || a.id.localeCompare(b.id),
  );
}

/** Checks untrusted input (the API body) and returns clean entries, or the first problem found. */
export function validateEntries(input: unknown): { entries: TimeEntry[]; error?: string } {
  if (!Array.isArray(input)) return { entries: [], error: 'Entries must be a list.' };
  if (input.length > 20_000) return { entries: [], error: 'Too many entries.' };

  const entries: TimeEntry[] = [];
  const ids = new Set<string>();
  for (const raw of input as Record<string, unknown>[]) {
    const where = typeof raw?.date === 'string' ? ` (${raw.date})` : '';
    const { id, date, start, end, hours, note } = raw ?? {};
    if (typeof id !== 'string' || !/^[a-z0-9]{1,32}$/i.test(id) || ids.has(id)) return { entries: [], error: `Invalid entry id${where}.` };
    if (typeof date !== 'string' || !DATE_RE.test(date) || toDateKey(fromDateKey(date)) !== date) {
      return { entries: [], error: `Invalid date${where}.` };
    }
    if (note !== undefined && (typeof note !== 'string' || note.length > MAX_NOTE)) {
      return { entries: [], error: `Notes must be ${MAX_NOTE} characters or fewer${where}.` };
    }

    const entry: TimeEntry = { id, date };
    if (start !== undefined || end !== undefined) {
      if (typeof start !== 'string' || typeof end !== 'string' || !TIME_RE.test(start) || !TIME_RE.test(end)) {
        return { entries: [], error: `Invalid start or end time${where}.` };
      }
      if (toMinutes(end) <= toMinutes(start) || toMinutes(end) > 24 * 60) return { entries: [], error: `A block must end after it starts${where}.` };
      entry.start = start;
      entry.end = end;
    } else {
      if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0 || hours > 24) {
        return { entries: [], error: `Hours must be between 0 and 24${where}.` };
      }
      entry.hours = Math.round(hours * 10_000) / 10_000;
    }
    if (typeof note === 'string' && note.trim()) entry.note = note.trim();

    ids.add(id);
    entries.push(entry);
  }
  return { entries: sortEntries(entries) };
}

/** One entry per line keeps git diffs of the log readable. */
export function serializeTimeLog(entries: TimeEntry[]): string {
  if (entries.length === 0) return '{\n  "entries": []\n}\n';
  return `{\n  "entries": [\n${entries.map((e) => `    ${JSON.stringify(e)}`).join(',\n')}\n  ]\n}\n`;
}
