/**
 * The /time page: small month calendars (hours per day) beside a week planner
 * of time blocks.
 *
 * Everyone sees the log as it was at the last build. When the author is logged in,
 * the page loads the live log from /api/time and turns on editing: drag in the week
 * to block out time, drag blocks to move them, drag their bottom edge to resize,
 * click one to edit it. Changes stay local until "Save", which commits the log.
 * Clicking a day in the month view logs a plain number of hours and saves at once.
 * "Start tracking" runs a timer (kept in localStorage, so it survives a reload);
 * click the live block to change its start time. Every new block (drawn, added
 * with "+ Block" or tracked) ends with the same "Save this time block?" prompt.
 */
import {
  addDays,
  entryHours,
  formatHours,
  formatHoursShort,
  fromDateKey,
  fromMinutes,
  isoWeek,
  MAX_NOTE,
  newId,
  sortEntries,
  startOfWeek,
  toDateKey,
  toMinutes,
  type TimeEntry,
} from '../lib/time';

const SNAP = 15; // minutes
const DAY_MINUTES = 24 * 60;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Tiny DOM builder; text always goes through textContent, so notes can't inject markup. */
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, any> = {},
  ...children: (Node | string | null | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false || value === null) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style') el.style.cssText = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key in el && typeof value !== 'string') (el as any)[key] = value;
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child !== null && child !== false) el.append(child);
  return el;
}

const clone = (entries: TimeEntry[]) => entries.map((e) => ({ ...e }));
const sameLog = (a: TimeEntry[], b: TimeEntry[]) => JSON.stringify(sortEntries(a)) === JSON.stringify(sortEntries(b));
const longDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export function initTimeLog(): void {
  const root = document.querySelector<HTMLElement>('#time-log');
  if (!root) return;

  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const monthView = $('#month-view');
  const weekGrid = $('#week-grid');
  const weekLabel = $('#week-label');
  const weekTotal = $('#week-total');
  const stats = $('#time-stats');
  const saveBar = $('#save-bar');
  const saveStatus = $('#save-status');
  const saveButton = $<HTMLButtonElement>('#save-button');
  const discardButton = $<HTMLButtonElement>('#discard-button');
  const closeSaveBar = $<HTMLButtonElement>('#close-save-bar');
  const blockDialog = $<HTMLDialogElement>('#block-dialog');
  const dayDialog = $<HTMLDialogElement>('#day-dialog');

  let saved: TimeEntry[] = JSON.parse(document.getElementById('time-data')?.textContent ?? '[]');
  let working = clone(saved);
  let sha: string | null = null;
  let editing = false;
  let saving = false;
  let weekStart = startOfWeek(new Date());
  let hourPx = 36;

  const isDirty = () => !sameLog(working, saved);
  const savedById = () => new Map(saved.map((e) => [e.id, JSON.stringify(e)]));

  function dayTotals(entries: TimeEntry[]): Map<string, number> {
    const totals = new Map<string, number>();
    for (const entry of entries) totals.set(entry.date, (totals.get(entry.date) ?? 0) + entryHours(entry));
    return totals;
  }

  // ----- Rendering -------------------------------------------------------------

  function render(): void {
    const totals = dayTotals(working);
    renderStats(totals);
    renderMonths(totals);
    renderWeek(totals);
    renderSaveBar();
  }

  function renderStats(totals: Map<string, number>): void {
    const today = new Date();
    const monthPrefix = toDateKey(today).slice(0, 7);
    const weekKeys = new Set(Array.from({ length: 7 }, (_, i) => toDateKey(addDays(startOfWeek(today), i))));
    let total = 0;
    let month = 0;
    let week = 0;
    let days = 0;
    for (const [date, hours] of totals) {
      total += hours;
      if (date.startsWith(monthPrefix)) month += hours;
      if (weekKeys.has(date)) week += hours;
      if (hours > 0) days++;
    }
    const stat = (label: string, value: string) => h('div', { class: 'stat' }, h('dt', {}, label), h('dd', {}, value));
    stats.replaceChildren(
      stat('Total', formatHours(total)),
      stat('This month', formatHours(month)),
      stat('This week', formatHours(week)),
      stat('Days logged', String(days).padStart(3, '0')),
    );
  }

  function renderMonths(totals: Map<string, number>): void {
    const todayKey = toDateKey(new Date());
    const weekKeys = new Set(Array.from({ length: 7 }, (_, i) => toDateKey(addDays(weekStart, i))));
    // The configured months, stretched to cover any logged day outside them.
    const keys = [...totals.keys()].filter((key) => totals.get(key)! > 0).sort();
    const from = [monthView.dataset.from!, keys[0]?.slice(0, 7)].filter(Boolean).sort()[0]!;
    const to = [monthView.dataset.to!, keys.at(-1)?.slice(0, 7)].filter(Boolean).sort().at(-1)!;
    const monthIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;

    const calendars: HTMLElement[] = [];
    for (let index = monthIndex(from); index <= monthIndex(to); index++) {
      const y = Math.floor(index / 12);
      const m = index % 12;
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const offset = (new Date(y, m, 1).getDay() + 6) % 7; // Monday first
      let monthTotal = 0;

      const cells: HTMLElement[] = WEEKDAYS.map((day) => h('span', { class: 'mini-cal__weekday', 'aria-hidden': 'true' }, day[0]));
      for (let i = 0; i < offset; i++) cells.push(h('span', { 'aria-hidden': 'true' }));
      for (let d = 1; d <= daysInMonth; d++) {
        const date = new Date(y, m, d);
        const key = toDateKey(date);
        const hours = totals.get(key) ?? 0;
        monthTotal += hours;
        const level = hours === 0 ? 0 : hours < 2 ? 1 : hours < 4 ? 2 : hours < 6 ? 3 : 4;
        cells.push(
          h(
            'button',
            {
              type: 'button',
              class: 'day',
              title: `${longDate(date)}: ${formatHours(hours)}`,
              'aria-label': `${longDate(date)}: ${formatHours(hours)}`,
              dataset: {
                date: key,
                level: String(level),
                ...(key === todayKey ? { today: '' } : {}),
                ...(key > todayKey ? { future: '' } : {}),
                ...(weekKeys.has(key) ? { inWeek: '' } : {}),
              },
            },
            h('span', { class: 'day__num' }, String(d)),
            h('span', { class: 'day__hours' }, hours ? formatHoursShort(hours) : ''),
          ),
        );
      }
      calendars.push(
        h(
          'div',
          { class: 'mini-cal' },
          h(
            'div',
            { class: 'mini-cal__head' },
            h('span', { class: 'mini-cal__name' }, `${MONTHS[m]} `, h('span', {}, String(y))),
            h('span', { class: 'mini-cal__total' }, formatHours(monthTotal)),
          ),
          h('div', { class: 'mini-cal__grid' }, ...cells),
        ),
      );
    }
    monthView.replaceChildren(...calendars);
  }

  function renderWeek(totals: Map<string, number>): void {
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const keys = days.map(toDateKey);
    const todayKey = toDateKey(new Date());
    const end = days[6];
    const sameMonth = weekStart.getMonth() === end.getMonth();
    weekLabel.textContent = `Week ${isoWeek(weekStart)} · ${weekStart.getDate()}${sameMonth ? '' : ` ${MONTHS[weekStart.getMonth()]}`} – ${end.getDate()} ${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
    weekTotal.textContent = formatHours(keys.reduce((sum, key) => sum + (totals.get(key) ?? 0), 0));

    const savedMap = savedById();
    const isUnsaved = (e: TimeEntry) => savedMap.get(e.id) !== JSON.stringify(e);
    const byDay = new Map(keys.map((key) => [key, working.filter((e) => e.date === key)]));

    const head = h(
      'div',
      { class: 'week__row week__head' },
      h('div', { class: 'week__corner' }),
      ...days.map((date, i) =>
        h(
          'div',
          { class: 'week__day', dataset: keys[i] === todayKey ? { today: '' } : {} },
          h('span', { class: 'week__dayname' }, WEEKDAYS[i]),
          h('strong', {}, String(date.getDate())),
          h('span', { class: 'week__daytotal' }, totals.get(keys[i]) ? formatHours(totals.get(keys[i])!) : ''),
        ),
      ),
    );

    // Hours logged without a time (from the month view) sit above the grid.
    const allDay = h(
      'div',
      { class: 'week__row week__allday' },
      h('div', { class: 'week__corner' }, 'Logged'),
      ...keys.map((key) =>
        h(
          'div',
          { class: 'week__allday-cell' },
          ...byDay
            .get(key)!
            .filter((e) => !e.start)
            .map((e) =>
              h(
                'button',
                { type: 'button', class: 'hours-chip', dataset: { date: key, ...(isUnsaved(e) ? { unsaved: '' } : {}) }, title: e.note ?? '' },
                formatHours(entryHours(e)),
                e.note ? h('span', {}, ` ${e.note}`) : null,
              ),
            ),
        ),
      ),
    );

    const times = h(
      'div',
      { class: 'week__times', 'aria-hidden': 'true' },
      ...Array.from({ length: 24 }, (_, hour) => h('span', { style: `top:${hour * hourPx}px` }, hour ? fromMinutes(hour * 60) : '')),
    );
    const columns = keys.map((key) => {
      const col = h('div', { class: 'week__col', dataset: { date: key } });
      for (const entry of byDay.get(key)!.filter((e) => e.start)) col.append(blockElement(entry, isUnsaved(entry)));
      if (key === todayKey) {
        const now = new Date();
        col.append(h('div', { class: 'week__now', style: `top:${((now.getHours() * 60 + now.getMinutes()) / 60) * hourPx}px` }));
      }
      return col;
    });
    const body = h('div', { class: 'week__body', style: `height:${24 * hourPx}px; --hour:${hourPx}px` }, times, ...columns);
    weekGrid.replaceChildren(head, allDay, body);
    renderLiveBlocks();
  }

  function blockElement(entry: TimeEntry, unsaved: boolean): HTMLElement {
    const start = toMinutes(entry.start!);
    const end = toMinutes(entry.end!);
    const el = h(
      editing ? 'button' : 'div',
      {
        ...(editing ? { type: 'button' } : {}),
        class: 'block',
        style: `top:${(start / 60) * hourPx}px; height:${((end - start) / 60) * hourPx}px`,
        title: `${entry.start}–${entry.end}${entry.note ? `: ${entry.note}` : ''}`,
        dataset: { id: entry.id, ...(unsaved ? { unsaved: '' } : {}), ...(end - start <= 30 ? { short: '' } : {}) },
      },
      h('span', { class: 'block__time' }, `${entry.start}–${entry.end}`),
      entry.note ? h('span', { class: 'block__note' }, entry.note) : null,
      editing ? h('span', { class: 'block__handle', 'aria-hidden': 'true' }) : null,
    );
    return el;
  }

  function renderSaveBar(message?: string, kind: 'info' | 'success' | 'error' = 'info'): void {
    const dirty = isDirty();
    saveButton.disabled = saving || !dirty;
    discardButton.disabled = saving || !dirty;
    // Save and Discard only make sense while there are changes; a plain message just needs a close button.
    saveButton.hidden = !dirty;
    discardButton.hidden = !dirty;
    closeSaveBar.hidden = dirty || saving;
    if (message !== undefined) {
      saveStatus.textContent = message;
      saveStatus.dataset.kind = kind;
    } else if (!saving && saveStatus.dataset.kind !== 'error') {
      saveStatus.textContent = dirty ? 'Unsaved changes' : '';
      saveStatus.dataset.kind = 'info';
    }
    saveBar.hidden = !saveStatus.textContent && !(editing && dirty);
  }

  // ----- Saving ----------------------------------------------------------------

  async function save(): Promise<void> {
    if (saving || !isDirty()) return;
    saving = true;
    renderSaveBar('Saving…');
    const snapshot = sortEntries(clone(working));
    try {
      const res = await fetch('/api/time', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries: snapshot, sha }),
      });
      const data = await res.json().catch(() => ({}));
      saving = false;
      if (res.status === 401) return renderSaveBar('Your session expired. Log in again in another tab, then press Save.', 'error');
      if (!res.ok) return renderSaveBar(data.error ?? 'Something went wrong.', 'error');
      saved = snapshot;
      sha = data.sha;
      render();
      renderSaveBar('Saved. The public page updates in a minute or two, once the site has rebuilt.', 'success');
      setTimeout(() => {
        if (saveStatus.dataset.kind === 'success') {
          saveStatus.textContent = '';
          renderSaveBar();
        }
      }, 6000);
    } catch {
      saving = false;
      renderSaveBar('Network error. Nothing was lost, press Save to try again.', 'error');
    }
  }

  function change(mutate: () => void): void {
    mutate();
    if (saveStatus.dataset.kind !== 'info') saveStatus.textContent = '';
    saveStatus.dataset.kind = 'info';
    render();
  }

  saveButton.addEventListener('click', save);
  closeSaveBar.addEventListener('click', () => {
    saveStatus.textContent = '';
    saveStatus.dataset.kind = 'info';
    renderSaveBar();
  });
  discardButton.addEventListener('click', () => {
    if (confirm('Throw away your unsaved changes?')) change(() => (working = clone(saved)));
  });
  window.addEventListener('beforeunload', (event) => {
    if (editing && isDirty()) event.preventDefault();
  });

  // ----- Week navigation -------------------------------------------------------

  const goToWeek = (date: Date) => {
    weekStart = startOfWeek(date);
    render();
  };
  $('#week-prev').addEventListener('click', () => goToWeek(addDays(weekStart, -7)));
  $('#week-next').addEventListener('click', () => goToWeek(addDays(weekStart, 7)));
  $('#week-today').addEventListener('click', () => goToWeek(new Date()));

  // ----- Month view: click a day ---------------------------------------------------

  monthView.addEventListener('click', (event) => {
    const day = (event.target as HTMLElement).closest<HTMLElement>('.day');
    if (!day) return;
    goToWeek(fromDateKey(day.dataset.date!));
    if (editing) openDayDialog(day.dataset.date!);
    else $('#week-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  weekGrid.addEventListener('click', (event) => {
    const chip = (event.target as HTMLElement).closest<HTMLElement>('.hours-chip');
    if (chip && editing) openDayDialog(chip.dataset.date!);
  });

  const dayForm = dayDialog.querySelector('form')!;
  const dayHours = dayForm.elements.namedItem('hours') as HTMLInputElement;
  const dayMinutes = dayForm.elements.namedItem('minutes') as HTMLInputElement;
  const dayNote = dayForm.elements.namedItem('note') as HTMLInputElement;

  function openDayDialog(date: string): void {
    const entries = working.filter((e) => e.date === date);
    const plain = entries.filter((e) => !e.start);
    const blocked = entries.filter((e) => e.start).reduce((sum, e) => sum + entryHours(e), 0);
    dayForm.dataset.date = date;
    dayDialog.querySelector('[data-day-title]')!.textContent = longDate(fromDateKey(date));
    dayDialog.querySelector('[data-day-blocks]')!.textContent = blocked
      ? `Plus ${formatHours(blocked)} in time blocks this day (edit those in the week view).`
      : '';
    const minutes = Math.round(plain.reduce((sum, e) => sum + entryHours(e), 0) * 60);
    dayHours.value = minutes ? String(Math.floor(minutes / 60)) : '';
    dayMinutes.value = minutes % 60 ? String(minutes % 60) : '';
    dayNote.value = plain.map((e) => e.note).filter(Boolean).join('; ').slice(0, MAX_NOTE);
    dayDialog.showModal();
    dayHours.focus();
  }

  dayForm.addEventListener('input', () => dayMinutes.setCustomValidity(''));
  dayForm.addEventListener('submit', (event) => {
    if ((event.submitter as HTMLButtonElement | null)?.value !== 'save') return; // Cancel closes the dialog
    if (!dayForm.reportValidity()) return event.preventDefault();
    const date = dayForm.dataset.date!;
    const minutes = Number(dayHours.value || 0) * 60 + Number(dayMinutes.value || 0);
    if (minutes > DAY_MINUTES) {
      event.preventDefault();
      dayMinutes.setCustomValidity('A day has 24 hours at most.');
      dayMinutes.reportValidity();
      return;
    }
    const hours = minutes / 60;
    const note = dayNote.value.trim();
    change(() => {
      // One plain-hours entry per day: replace whatever was there.
      const previous = working.find((e) => e.date === date && !e.start);
      working = working.filter((e) => e.date !== date || e.start);
      if (hours > 0) working.push({ id: previous?.id ?? newId(), date, hours, ...(note ? { note } : {}) });
    });
    save(); // logging hours is a single step: no separate Save needed
  });

  // ----- Week view: block dialog -----------------------------------------------------

  const blockForm = blockDialog.querySelector('form')!;
  const field = (name: string) => blockForm.elements.namedItem(name) as HTMLInputElement;
  const deleteBlock = blockForm.querySelector<HTMLButtonElement>('[value="delete"]')!;

  function openBlockDialog(entry?: TimeEntry): void {
    const day = toDateKey(weekStart) <= toDateKey(new Date()) && toDateKey(new Date()) <= toDateKey(addDays(weekStart, 6)) ? new Date() : weekStart;
    blockForm.dataset.id = entry?.id ?? '';
    blockDialog.querySelector('[data-block-title]')!.textContent = entry ? 'Edit time block' : 'New time block';
    field('date').value = entry?.date ?? toDateKey(day);
    field('start').value = entry?.start ?? '09:00';
    field('end').value = entry?.end === '24:00' ? '23:59' : (entry?.end ?? '10:00');
    field('note').value = entry?.note ?? '';
    deleteBlock.hidden = !entry;
    field('end').setCustomValidity('');
    blockDialog.showModal();
    field('note').focus();
  }

  $('#add-block').addEventListener('click', () => openBlockDialog());

  blockForm.addEventListener('submit', (event) => {
    const action = (event.submitter as HTMLButtonElement | null)?.value;
    const id = blockForm.dataset.id;
    if (action === 'delete' && id) return change(() => (working = working.filter((e) => e.id !== id)));
    if (action !== 'save') return;

    const start = snap(toMinutes(field('start').value || '00:00'));
    // A <input type="time"> can't hold 24:00, so 23:59 means "until midnight".
    const endValue = field('end').value === '23:59' ? DAY_MINUTES : snap(toMinutes(field('end').value || '00:00'));
    if (!field('date').value || endValue <= start) {
      event.preventDefault();
      field('end').setCustomValidity('The block must end after it starts.');
      field('end').reportValidity();
      return;
    }
    const note = field('note').value.trim();
    const entry: TimeEntry = { id: id || newId(), date: field('date').value, start: fromMinutes(start), end: fromMinutes(endValue), ...(note ? { note } : {}) };
    change(() => {
      working = working.filter((e) => e.id !== entry.id);
      working.push(entry);
    });
    if (entry.date < toDateKey(weekStart) || entry.date > toDateKey(addDays(weekStart, 6))) goToWeek(fromDateKey(entry.date));
    if (!id) promptSave([entry.id]);
  });

  // ----- "Save this time block?" -------------------------------------------------------

  const savePrompt = $<HTMLDialogElement>('#save-prompt');
  const savePromptForm = savePrompt.querySelector('form')!;
  const savePromptNote = savePromptForm.elements.namedItem('note') as HTMLInputElement;
  let promptIds: string[] = [];

  /** Asks whether to commit the new block(s) now, keep them as a draft, or throw them away. */
  function promptSave(ids: string[]): void {
    // Let a dialog that is closing (it submitted this) finish first.
    setTimeout(() => {
      const entries = working.filter((e) => ids.includes(e.id));
      if (entries.length === 0) return;
      promptIds = ids;
      const hours = entries.reduce((sum, e) => sum + entryHours(e), 0);
      savePrompt.querySelector('[data-prompt-summary]')!.textContent = entries
        .map((e) => `${longDate(fromDateKey(e.date))} · ${e.start}–${e.end}`)
        .concat(entries.length > 1 ? [`${formatHours(hours)} in total`] : [`${formatHours(hours)}`])
        .join('\n');
      savePromptNote.value = entries[0].note ?? '';
      savePrompt.showModal();
      savePromptForm.querySelector<HTMLButtonElement>('[value="save"]')!.focus();
    });
  }

  savePromptForm.addEventListener('submit', (event) => {
    const action = (event.submitter as HTMLButtonElement | null)?.value ?? 'later';
    const ids = promptIds;
    const note = savePromptNote.value.trim();
    if (action === 'discard') return change(() => (working = working.filter((e) => !ids.includes(e.id))));
    change(() => {
      for (const entry of working.filter((e) => ids.includes(e.id))) {
        if (note) entry.note = note;
        else delete entry.note;
      }
    });
    if (action === 'save') save();
  });
  // Escape = "Not yet": the block stays, unsaved.
  field('end').addEventListener('input', () => field('end').setCustomValidity(''));

  // ----- Week view: drag to create, move and resize ---------------------------------

  const snap = (minutes: number) => Math.round(minutes / SNAP) * SNAP;
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

  function minuteAt(col: HTMLElement, clientY: number): number {
    return clamp(snap(((clientY - col.getBoundingClientRect().top) / hourPx) * 60), 0, DAY_MINUTES);
  }
  function columnAt(clientX: number): HTMLElement | null {
    return [...weekGrid.querySelectorAll<HTMLElement>('.week__col')].find((col) => {
      const rect = col.getBoundingClientRect();
      return clientX >= rect.left && clientX < rect.right;
    }) ?? null;
  }
  function place(el: HTMLElement, start: number, end: number): void {
    el.style.top = `${(start / 60) * hourPx}px`;
    el.style.height = `${((end - start) / 60) * hourPx}px`;
    const time = el.querySelector('.block__time');
    if (time) time.textContent = `${fromMinutes(start)}–${fromMinutes(end)}`;
  }

  weekGrid.addEventListener('pointerdown', (event) => {
    if (!editing || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('[data-live]')) return; // the running timer isn't a block yet
    const block = target.closest<HTMLElement>('.block');
    const col = target.closest<HTMLElement>('.week__col');
    if (!col) return;
    event.preventDefault();

    const originX = event.clientX;
    const originY = event.clientY;
    let moved = false;

    if (block) {
      // Move the block, or resize it from its bottom edge.
      const entry = working.find((e) => e.id === block.dataset.id)!;
      const resizing = target.classList.contains('block__handle');
      const start = toMinutes(entry.start!);
      const end = toMinutes(entry.end!);
      let next = { date: entry.date, start, end };
      block.dataset.dragging = '';

      const onMove = (e: PointerEvent) => {
        if (!moved && Math.hypot(e.clientX - originX, e.clientY - originY) < 4) return;
        moved = true;
        const delta = snap(((e.clientY - originY) / hourPx) * 60);
        if (resizing) {
          next = { ...next, end: clamp(end + delta, start + SNAP, DAY_MINUTES) };
        } else {
          const length = end - start;
          const newStart = clamp(start + delta, 0, DAY_MINUTES - length);
          const newCol = columnAt(e.clientX);
          if (newCol && newCol !== block.parentElement) newCol.append(block);
          next = { date: (block.parentElement as HTMLElement).dataset.date!, start: newStart, end: newStart + length };
        }
        place(block, next.start, next.end);
      };
      const onUp = (e: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        delete block.dataset.dragging;
        if (e.type === 'pointercancel') return render(); // put it back
        if (!moved) return openBlockDialog(entry);
        change(() => {
          entry.date = next.date;
          entry.start = fromMinutes(next.start);
          entry.end = fromMinutes(next.end);
        });
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      return;
    }

    // Drag on an empty spot to draw a new block; a plain click makes a one-hour block.
    const anchor = clamp(Math.floor(((event.clientY - col.getBoundingClientRect().top) / hourPx) * 60 / SNAP) * SNAP, 0, DAY_MINUTES - SNAP);
    let range = { start: anchor, end: Math.min(anchor + 60, DAY_MINUTES) };
    const preview = h('div', { class: 'block', dataset: { unsaved: '', dragging: '' } }, h('span', { class: 'block__time' }));
    place(preview, range.start, range.end);
    col.append(preview);

    const onMove = (e: PointerEvent) => {
      if (!moved && Math.abs(e.clientY - originY) < 4) return;
      moved = true;
      const at = minuteAt(col, e.clientY);
      range = at >= anchor ? { start: anchor, end: Math.max(at, anchor + SNAP) } : { start: at, end: anchor + SNAP };
      place(preview, range.start, range.end);
    };
    const onUp = (e: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (e.type === 'pointercancel') return preview.remove();
      const id = newId();
      change(() => working.push({ id, date: col.dataset.date!, start: fromMinutes(range.start), end: fromMinutes(range.end) }));
      promptSave([id]);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  });

  // Keyboard users: Delete removes a focused block.
  weekGrid.addEventListener('keydown', (event) => {
    const block = (event.target as HTMLElement).closest<HTMLElement>('.block');
    if (editing && block && (event.key === 'Delete' || event.key === 'Backspace')) {
      change(() => (working = working.filter((e) => e.id !== block.dataset.id)));
    }
  });

  // ----- Live time tracking ----------------------------------------------------------

  const TIMER_KEY = 'malis-time-tracking';
  const timerButton = $<HTMLButtonElement>('#timer-button');
  const baseTitle = document.title;
  let timerStart: number | null = readTimer();
  let ticker: number | undefined;

  function readTimer(): number | null {
    try {
      const value = Number(localStorage.getItem(TIMER_KEY));
      return value > 0 && value <= Date.now() ? value : null;
    } catch {
      return null;
    }
  }
  function writeTimer(value: number | null): void {
    try {
      value ? localStorage.setItem(TIMER_KEY, String(value)) : localStorage.removeItem(TIMER_KEY);
    } catch {}
  }

  /** A time range cut into one piece per day (blocks can't cross midnight), in whole minutes. */
  function splitByDay(from: number, to: number): { date: string; start: number; end: number }[] {
    const pieces = [];
    const startDate = new Date(from);
    const endDate = new Date(to);
    const lastKey = toDateKey(endDate);
    for (let day = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()); toDateKey(day) <= lastKey; day = addDays(day, 1)) {
      const key = toDateKey(day);
      const start = key === toDateKey(startDate) ? startDate.getHours() * 60 + startDate.getMinutes() : 0;
      const end = key === lastKey ? endDate.getHours() * 60 + endDate.getMinutes() : DAY_MINUTES;
      if (end > start) pieces.push({ date: key, start, end });
    }
    return pieces;
  }

  const elapsed = (ms: number) => {
    const total = Math.floor(ms / 1000);
    const hh = Math.floor(total / 3600);
    const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  };

  /** The running timer, drawn into the visible week. Redrawn every tick without touching the rest. */
  function renderLiveBlocks(): void {
    weekGrid.querySelectorAll('[data-live]').forEach((el) => el.remove());
    if (!timerStart || !editing) return;
    // Show at least a sliver so a timer that just started is visible.
    for (const piece of splitByDay(timerStart, Math.max(Date.now(), timerStart + 60_000))) {
      const col = weekGrid.querySelector<HTMLElement>(`.week__col[data-date="${piece.date}"]`);
      if (!col) continue;
      const el = h(
        'button',
        { type: 'button', class: 'block block--live', dataset: { live: '' }, title: 'Tracking now: click to change the start time' },
        h('span', { class: 'block__time' }, `${fromMinutes(piece.start)}–now`),
        h('span', { class: 'block__note' }, 'Tracking…'),
      );
      el.style.top = `${(piece.start / 60) * hourPx}px`;
      el.style.height = `${(Math.max(piece.end - piece.start, SNAP) / 60) * hourPx}px`;
      col.append(el);
    }
  }

  function renderTimer(): void {
    const running = timerStart !== null;
    timerButton.dataset.running = running ? 'true' : 'false';
    timerButton.textContent = running ? `■ Stop  ${elapsed(Date.now() - timerStart!)}` : '● Start tracking';
    timerButton.setAttribute('aria-label', running ? 'Stop tracking and save' : 'Start tracking time');
    document.title = running ? `● ${elapsed(Date.now() - timerStart!).slice(0, -3)} · ${baseTitle}` : baseTitle;
  }

  function syncTimer(): void {
    clearInterval(ticker);
    renderTimer();
    renderLiveBlocks();
    if (timerStart) {
      let lastMinute = -1;
      ticker = window.setInterval(() => {
        renderTimer();
        const minute = new Date().getMinutes();
        if (minute !== lastMinute) {
          lastMinute = minute;
          renderLiveBlocks();
        }
      }, 1000);
    }
  }

  function stopTimer(): void {
    if (!timerStart) return;
    const pieces = splitByDay(timerStart, Date.now());
    timerStart = null;
    writeTimer(null);
    syncTimer();
    if (pieces.length === 0) return renderSaveBar('Tracked less than a minute, so nothing was logged.', 'info');
    const ids = pieces.map(() => newId());
    change(() => {
      pieces.forEach((piece, i) => working.push({ id: ids[i], date: piece.date, start: fromMinutes(piece.start), end: fromMinutes(piece.end) }));
    });
    promptSave(ids);
  }

  timerButton.addEventListener('click', () => {
    if (!editing) return;
    if (timerStart) return stopTimer();
    timerStart = Date.now();
    writeTimer(timerStart);
    goToWeek(new Date()); // show where the block is growing
    syncTimer();
  });

  // Clicking the live block: change when the timer started, stop it, or throw it away.
  const timerDialog = $<HTMLDialogElement>('#timer-dialog');
  const timerForm = timerDialog.querySelector('form')!;
  const timerStartInput = timerForm.elements.namedItem('start') as HTMLInputElement;
  const timerElapsed = timerDialog.querySelector<HTMLElement>('[data-timer-elapsed]')!;
  let dialogTicker: number | undefined;

  function openTimerDialog(): void {
    if (!timerStart) return;
    const started = new Date(timerStart);
    timerDialog.querySelector('[data-timer-title]')!.textContent = `Started ${longDate(started)}`;
    timerStartInput.value = fromMinutes(started.getHours() * 60 + started.getMinutes());
    timerStartInput.setCustomValidity('');
    const tick = () => timerStart && (timerElapsed.textContent = `Running for ${elapsed(Date.now() - timerStart)}`);
    tick();
    clearInterval(dialogTicker);
    dialogTicker = window.setInterval(tick, 1000);
    timerDialog.showModal();
  }
  timerDialog.addEventListener('close', () => clearInterval(dialogTicker));
  timerStartInput.addEventListener('input', () => timerStartInput.setCustomValidity(''));

  weekGrid.addEventListener('click', (event) => {
    if (editing && (event.target as HTMLElement).closest('[data-live]')) openTimerDialog();
  });

  timerForm.addEventListener('submit', (event) => {
    const action = (event.submitter as HTMLButtonElement | null)?.value;
    if (!timerStart) return;
    if (action === 'discard') {
      if (!confirm('Stop the timer without logging the time?')) return event.preventDefault();
      timerStart = null;
      writeTimer(null);
      return syncTimer();
    }
    if (action !== 'update' && action !== 'stop') return;

    // The new start is on the day the timer started.
    const day = new Date(timerStart);
    const [hh, mm] = timerStartInput.value.split(':').map(Number);
    const newStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm).getTime();
    if (!timerStartInput.value || newStart > Date.now()) {
      event.preventDefault();
      timerStartInput.setCustomValidity("The start can't be in the future.");
      timerStartInput.reportValidity();
      return;
    }
    timerStart = newStart;
    writeTimer(timerStart);
    syncTimer();
    if (action === 'stop') stopTimer();
  });

  // Started or stopped in another tab.
  window.addEventListener('storage', (event) => {
    if (event.key !== TIMER_KEY) return;
    timerStart = readTimer();
    syncTimer();
  });

  // ----- Start --------------------------------------------------------------------

  const compact = matchMedia('(max-width: 760px)');
  const setScale = () => {
    hourPx = compact.matches ? 30 : 36;
    render();
  };
  compact.addEventListener('change', setScale);
  setScale();

  // Logged in: swap the build-time data for the live log and turn on editing.
  if (document.cookie.split('; ').includes('malis_admin=1')) {
    renderSaveBar('Loading the live log…');
    fetch('/api/time')
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // 401: the hint cookie outlived the session; just show the public view.
          renderSaveBar(res.status === 401 ? '' : (data.error ?? 'Could not load the live log.'), res.status === 401 ? 'info' : 'error');
          return;
        }
        saved = sortEntries(data.entries);
        working = clone(saved);
        sha = data.sha;
        editing = true;
        root.dataset.editing = '';
        syncTimer();
        saveStatus.textContent = '';
        render();
      })
      .catch(() => renderSaveBar('Could not load the live log. Editing is off.', 'error'));
  }
}
