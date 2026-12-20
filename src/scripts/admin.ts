/** Wires up the post forms on /admin (new entry) and /admin/posts/<id> (edit). */
export function initPostForms(): void {
  document.querySelectorAll<HTMLFormElement>('form.post-form').forEach(initPostForm);
}

function initPostForm(form: HTMLFormElement): void {
  const status = form.querySelector<HTMLElement>('.form__status')!;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const deleteButton = form.querySelector<HTMLButtonElement>('[data-delete]');
  const sha = form.querySelector<HTMLInputElement>('input[name="sha"]');
  const isEdit = form.dataset.mode === 'edit';
  const action = form.dataset.action!;
  // Only new entries keep a local draft; an edit always starts from what's on GitHub.
  const DRAFT_KEY = isEdit ? null : 'post-draft';
  let dirty = false;

  const setStatus = (message: string, kind: 'info' | 'success' | 'error', link?: { href: string; label: string }) => {
    status.textContent = message;
    if (link) {
      const a = Object.assign(document.createElement('a'), { href: link.href, textContent: link.label });
      status.append(' ', a);
    }
    status.dataset.kind = kind;
  };
  const setBusy = (busy: boolean) => {
    submit.disabled = busy;
    if (deleteButton) deleteButton.disabled = busy;
  };

  // Restore an unsent draft so a refresh or expired session doesn't lose work.
  if (DRAFT_KEY) {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
      for (const [name, value] of Object.entries(draft ?? {})) {
        const field = form.elements.namedItem(name);
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) {
          field.value = String(value);
        }
      }
    } catch {}
  }

  form.addEventListener('input', () => {
    dirty = true;
    if (!DRAFT_KEY) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(Object.fromEntries(new FormData(form))));
    } catch {}
  });

  if (isEdit) {
    window.addEventListener('beforeunload', (event) => {
      if (dirty) event.preventDefault();
    });
  }

  /** Common error handling; returns the parsed body when the request succeeded. */
  async function send(init: RequestInit): Promise<Record<string, any> | null> {
    const res = await fetch(action, init);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      setStatus(`Your session expired. ${DRAFT_KEY ? 'Your draft is saved: r' : 'Copy your changes, then r'}eload the page and log in again.`, 'error');
      return null;
    }
    if (!res.ok) {
      setStatus(data.error ?? 'Something went wrong.', 'error');
      return null;
    }
    return data;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    setBusy(true);
    setStatus(isEdit ? 'Saving…' : 'Uploading to the mainframe…', 'info');
    try {
      const data = await send({ method: isEdit ? 'PUT' : 'POST', body: new FormData(form) });
      if (!data) return;

      if (isEdit) {
        sha!.value = data.sha; // the next save builds on this version
        dirty = false;
        setStatus('Saved. The live page updates in a minute or two, once the site has rebuilt.', 'success', {
          href: `/posts/${data.id}`,
          label: 'View post',
        });
        return;
      }

      try {
        localStorage.removeItem(DRAFT_KEY!);
      } catch {}
      dirty = false;
      const date = (form.elements.namedItem('date') as HTMLInputElement).value;
      form.reset();
      (form.elements.namedItem('date') as HTMLInputElement).value = date;
      setStatus('Published. It will be live in a minute or two, once the site has rebuilt:', 'success', {
        href: `/posts/${data.id}`,
        label: `/posts/${data.id}`,
      });
    } catch {
      setStatus(`Network error.${DRAFT_KEY ? ' Your draft is saved,' : ''} please try again.`, 'error');
    } finally {
      setBusy(false);
    }
  });

  deleteButton?.addEventListener('click', async () => {
    if (!confirm('Delete this post? This removes its file from the repository.')) return;
    setBusy(true);
    setStatus('Deleting…', 'info');
    try {
      const data = await send({
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sha: sha!.value }),
      });
      if (!data) return;
      dirty = false;
      form.querySelectorAll<HTMLElement>('input, textarea, select, button').forEach((el) => el.setAttribute('disabled', ''));
      setStatus('Deleted. It disappears from the site once it has rebuilt.', 'success', { href: '/admin', label: 'Back to admin' });
    } catch {
      setStatus('Network error, please try again.', 'error');
    } finally {
      if (!form.querySelector('[disabled][name="title"]')) setBusy(false);
    }
  });
}
