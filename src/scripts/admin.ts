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
