/** Site-wide settings. Change these to make the blog your own. */
export const SITE = {
  title: 'M.A.L.I.S Build Log',
  shortTitle: 'M.A.L.I.S.',
  author: 'Kjell Elslander',
  school: 'Devine 2026',
  description: 'Progress logs from building M.A.L.I.S: Maybe A Little Intelligent System, my own take on JARVIS.',
  tagline: 'Maybe A Little Intelligent System',
};

/** Status shown on each log entry. Keep in sync with .github/scripts/create-post.mjs. */
export const STATUSES = ['online', 'in-progress', 'blocked', 'milestone'] as const;

export const STATUS_LABELS: Record<(typeof STATUSES)[number], string> = {
  online: 'Online',
  'in-progress': 'In progress',
  blocked: 'Blocked',
  milestone: 'Milestone',
};
