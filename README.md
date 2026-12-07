# M.A.L.I.S Build Log

An Astro blog for posting progress on M.A.L.I.S (Maybe A Little Intelligent System), my passion project. Posts are Markdown files in `src/content/posts`. You can publish from the live site at `/admin`: that triggers a GitHub Action which commits the new Markdown file, and the push makes Vercel redeploy.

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

## How publishing from the site works

1. Go to `/admin` and log in with your password.
2. Submitting the form calls `/api/posts` (a Vercel function). It validates the input and sends a `repository_dispatch` event (`new-post`) to GitHub.
3. `.github/workflows/new-post.yml` runs `.github/scripts/create-post.mjs`, which writes the Markdown file, then commits and pushes it.
4. Vercel sees the push and rebuilds the site (about a minute).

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

If something is missing, `/admin` shows what to fix. Failed publishes show up under the repo's **Actions** tab.

## Customising

- Title, author, school, tagline: `src/site.ts`
- Colours and fonts: the variables at the top of `src/styles/global.css`
- The animated rings: `src/components/HudRings.astro`
