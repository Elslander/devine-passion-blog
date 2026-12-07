/** Site-wide settings. Change these to make the blog your own. */
export const SITE = {
  title: 'J.A.R.V.I.S. Build Log',
  shortTitle: 'J.A.R.V.I.S.',
  author: 'Kjell Elslander',
  description: 'Progress logs from building my own JARVIS: a personal AI assistant.',
  tagline: 'Just A Rather Very Intelligent System',
};

/** Status light shown on each log entry. Keep in sync with .github/scripts/create-post.mjs. */
export const STATUSES = ['online', 'in-progress', 'blocked', 'milestone'] as const;

export const STATUS_LABELS: Record<(typeof STATUSES)[number], string> = {
  online: 'Online',
  'in-progress': 'In progress',
  blocked: 'Blocked',
  milestone: 'Milestone',
};
