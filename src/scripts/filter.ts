/** Client-side search + tag filtering for the log list on the home page. */
export function initPostFilter(): void {
  const search = document.querySelector<HTMLInputElement>('#post-search');
  const chips = [...document.querySelectorAll<HTMLButtonElement>('.chip[data-tag]')];
  const cards = [...document.querySelectorAll<HTMLElement>('.log-card')];
  const emptyState = document.querySelector<HTMLElement>('#empty-state');
  if (!search || cards.length === 0) return;

  const params = new URLSearchParams(location.search);
  let activeTag = params.get('tag') ?? '';
  search.value = params.get('q') ?? '';

  function apply(): void {
    const query = search!.value.trim().toLowerCase();
    let visible = 0;

    for (const card of cards) {
      const tags: string[] = JSON.parse(card.dataset.tags ?? '[]');
      const matchesTag = !activeTag || tags.includes(activeTag);
      const matchesQuery = !query || (card.dataset.search ?? '').includes(query);
      card.hidden = !(matchesTag && matchesQuery);
      if (!card.hidden) visible++;
    }

    for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.dataset.tag === activeTag));
    if (emptyState) emptyState.hidden = visible > 0;

    // Keep the URL shareable without adding history entries on every keystroke.
    const url = new URL(location.href);
    activeTag ? url.searchParams.set('tag', activeTag) : url.searchParams.delete('tag');
    query ? url.searchParams.set('q', query) : url.searchParams.delete('q');
    history.replaceState(null, '', url);
  }

  for (const chip of chips) {
    chip.addEventListener('click', () => {
      activeTag = chip.dataset.tag === activeTag ? '' : (chip.dataset.tag ?? '');
      apply();
    });
  }
  search.addEventListener('input', apply);
  apply();
}
