# M.A.L.I.S Build Log

An Astro blog for posting progress on M.A.L.I.S (Maybe A Little Intelligent System), my passion project. Posts are Markdown files in `src/content/posts`; the time log is `src/data/time-log.json`. You can write and edit both from the live site: every save is a commit to GitHub, and the push makes Vercel redeploy.

The colours follow the visitor's device setting (dark or light).

## Development

Requires Node.js 22.23.4 or newer.

```sh
npm install
cp .env.example .env   # fill in the values
npm run dev
```

## Writing a post by hand

Create `src/content/posts/YYYY-MM-DD-my-title.md`:

```md
---
title: "My title"
description: "Optional one-line summary"
date: 2026-12-07
status: in-progress   # online | in-progress | blocked | milestone
tags: ["voice", "research"]
---

Content in Markdown…
```

To add images, put them next to the post (e.g. `src/content/posts/img/demo.png`) and use `![alt](./img/demo.png)`.

## How editing from the site works

1. Go to `/admin` and log in with your password.
2. **New post**: fill in the form. **Edit or delete a post**: pick it from the list on `/admin`, or use the *Edit entry* link on the post itself (shown only to you while logged in).
3. **Time log** (`/time`): click a day in the month view to log a number of hours (saved at once), or block out time in the week view: drag on an empty spot to create a block, drag a block to move it, drag its bottom edge to resize, click it to add a note or delete it. Week changes are only committed when you press **Save**.
4. The server writes the file through the GitHub Contents API (`src/lib/github.ts`), which commits it to `main`. Vercel sees the push and rebuilds the site (about a minute). Until then, the public pages show the previous version; the editors always load the latest version from GitHub.
5. If the file changed since you opened it (say, in another tab), the save is refused instead of overwriting it: reload and try again.

## First-time setup

1. **GitHub**: create a repository (it can be private) and push this folder to `main`.
2. **Token**: GitHub → Settings → Developer settings → Fine-grained tokens → *Generate new token*.
   - Repository access: *Only select repositories* → this repo
   - Permissions: *Contents: Read and write*
3. **Vercel**: *Add New → Project*, import the repo, and keep the defaults (Astro is detected).
4. **Environment variables** (Vercel → Settings → Environment Variables), then redeploy:

   | Name | Value |
   | --- | --- |
   | `ADMIN_PASSWORD_HASH` | output of `npm run hash-password -- "your-password"` |
   | `SESSION_SECRET` | a long random string, e.g. `openssl rand -hex 32` |
   | `GITHUB_TOKEN` | the token from step 2 |
   | `GITHUB_REPO` | `your-username/your-repo` |

5. Set `site` in `astro.config.mjs` to your Vercel URL.

If something is missing, `/admin` shows what to fix.

## Customising

- Title, author, school, tagline: `src/site.ts`
- Colours and fonts: the variables at the top of `src/styles/global.css` (the light palette is in the `prefers-color-scheme: light` block right below)
- The animated rings: `src/components/HudRings.astro`
