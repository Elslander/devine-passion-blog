// Run by .github/workflows/new-post.yml. Reads the repository_dispatch payload
// and writes it to src/content/posts/<slug>.md. Values are read from the event
// file (never interpolated into shell commands) and frontmatter strings are
// JSON-encoded, which is valid YAML, so user input can't break the file.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const POSTS_DIR = 'src/content/posts';
// Keep in sync with STATUSES in src/site.ts.
const STATUSES = ['online', 'in-progress', 'blocked', 'milestone'];

const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const p = event.client_payload ?? {};

const fail = (message) => {
  console.error(`::error::${message}`);
  process.exit(1);
};

const isStringArray = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');

if (typeof p.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)) fail('Invalid slug');
if (typeof p.title !== 'string' || !p.title.trim()) fail('Missing title');
if (typeof p.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) fail('Invalid date');
if (typeof p.body !== 'string' || !p.body.trim()) fail('Missing body');
if (p.tags !== undefined && !isStringArray(p.tags)) fail('Invalid tags');
if (p.status !== undefined && !STATUSES.includes(p.status)) fail('Invalid status');

// Never overwrite an existing post: append -2, -3, ... when the slug is taken.
let slug = p.slug;
for (let n = 2; existsSync(join(POSTS_DIR, `${slug}.md`)); n++) slug = `${p.slug}-${n}`;

const yamlString = (value) => JSON.stringify(String(value).trim());
const yamlList = (values) => `[${values.map(yamlString).join(', ')}]`;

const frontmatter = [
  '---',
  `title: ${yamlString(p.title)}`,
  ...(p.description?.trim() ? [`description: ${yamlString(p.description)}`] : []),
  `date: ${p.date}`,
  `status: ${p.status ?? 'in-progress'}`,
  `tags: ${yamlList(p.tags ?? [])}`,
  '---',
].join('\n');

// Git doesn't track empty directories, so the folder is missing once every post is deleted.
mkdirSync(POSTS_DIR, { recursive: true });
const filePath = join(POSTS_DIR, `${slug}.md`);
writeFileSync(filePath, `${frontmatter}\n\n${p.body.trim()}\n`);
console.log(`Created ${filePath}`);

// Expose values to later workflow steps.
appendFileSync(process.env.GITHUB_OUTPUT, `file=${filePath}\n`);
writeFileSync(process.env.RUNNER_TEMP + '/commit-message.txt',
  `Add post: ${p.title.trim().replace(/\s+/g, ' ')}\n\nSubmitted via the blog's /admin page.\n`);
