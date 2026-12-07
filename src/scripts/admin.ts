/** Submits the "New log entry" form to /api/posts and reports the result. */
export function initPostForm(): void {
  const form = document.querySelector<HTMLFormElement>('#post-form');
  const status = document.querySelector<HTMLElement>('#form-status');
  if (!form || !status) return;

  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const DRAFT_KEY = 'post-draft';

  const setStatus = (message: string, kind: 'info' | 'success' | 'error') => {
    status.textContent = message;
    status.dataset.kind = kind;
  };

  // Restore an unsent draft so a refresh or expired session doesn't lose work.
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (draft) {
      for (const [name, value] of Object.entries(draft)) {
        const field = form.elements.namedItem(name);
        if (
          field instanceof HTMLInputElement ||
          field instanceof HTMLTextAreaElement ||
          field instanceof HTMLSelectElement
        ) {
          field.value = String(value);
        }
      }
    }
  } catch {}

  form.addEventListener('input', () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(Object.fromEntries(new FormData(form))));
    } catch {}
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    submit.disabled = true;
    setStatus('Uploading to the mainframe…', 'info');

    try {
      const res = await fetch('/api/posts', { method: 'POST', body: new FormData(form) });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        setStatus('Your session expired. Your draft is saved: reload the page and log in again.', 'error');
        return;
      }
      if (!res.ok) {
        setStatus(data.error ?? 'Something went wrong.', 'error');
        return;
      }

      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
      const date = (form.elements.namedItem('date') as HTMLInputElement).value;
      form.reset();
      (form.elements.namedItem('date') as HTMLInputElement).value = date;
      setStatus(`Submitted. The entry will be live at /posts/${data.slug} in a minute or two, once the site has rebuilt.`, 'success');
    } catch {
      setStatus('Network error. Your draft is saved, please try again.', 'error');
    } finally {
      submit.disabled = false;
    }
  });
}

/** Live side-by-side preview of the post, rendered by /api/preview with the same Markdown setup as the site. */
export function initPreview(): void {
  const form = document.querySelector<HTMLFormElement>('#post-form');
  const titleOut = document.querySelector<HTMLElement>('#preview-title');
  const bodyOut = document.querySelector<HTMLElement>('#preview-body');
  const status = document.querySelector<HTMLElement>('#preview-status');
  if (!form || !titleOut || !bodyOut || !status) return;

  const title = form.elements.namedItem('title') as HTMLInputElement;
  const body = form.elements.namedItem('body') as HTMLTextAreaElement;
  const EMPTY = '<p class="muted">Start writing to see a preview.</p>';

  let timer: number | undefined;
  let inFlight: AbortController | undefined;
  let lastRendered: string | undefined;

  const showStatus = (message = '') => {
    status.textContent = message;
    status.hidden = !message;
  };

  const render = async () => {
    const markdown = body.value;
    if (markdown === lastRendered) return;
    if (!markdown.trim()) {
      inFlight?.abort();
      lastRendered = markdown;
      bodyOut.innerHTML = EMPTY;
      showStatus();
      return;
    }

    inFlight?.abort();
    const controller = (inFlight = new AbortController());
    try {
      const res = await fetch('/api/preview', { method: 'POST', body: markdown, signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) return showStatus('Session expired: reload and log in again to keep previewing.');
      if (!res.ok) return showStatus(data.error ?? 'Preview unavailable.');
      lastRendered = markdown;
      bodyOut.innerHTML = data.html;
      showStatus();
    } catch (error) {
      if ((error as Error).name !== 'AbortError') showStatus('Preview unavailable (network error).');
    }
  };

  const update = () => {
    titleOut.textContent = title.value.trim();
    window.clearTimeout(timer);
    timer = window.setTimeout(render, 300);
  };

  form.addEventListener('input', update);
  // Field values only change after the reset event, so wait a tick.
  form.addEventListener('reset', () => window.setTimeout(update));
  update();
}
