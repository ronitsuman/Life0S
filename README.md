# LifeOS — React + Tailwind PWA

LifeOS is an iPhone-first personal planning Progressive Web App built with **JavaScript, React, Vite and Tailwind CSS**.

## Features

- Goals with category, priority, target date, notes and progress.
- Today's checklist with completion controls.
- Repeatable daily habits.
- Personal notes.
- Adaptive system theme plus manual light/dark modes.
- Local-first persistence and JSON backup/restore.
- Installable PWA with an offline app shell.
- Responsive mobile bottom navigation and desktop sidebar.

## Tech stack

| Technology | Usage |
| --- | --- |
| JavaScript | App logic |
| React 19 | Component-based UI and state |
| Vite 8 | Development server and production build |
| Tailwind CSS 4 | Utility-first responsive styling |
| Lucide React | Interface icons |
| GitHub Actions | Build and deploy to GitHub Pages |

## Run locally

Requires Node.js 22.12+ (Node 24 is used in deployment).

```bash
npm install
npm run dev
```

Create a production build:

```bash
npm run build
npm run preview
```

## GitHub Pages

This repository is published under `https://ronitsuman.github.io/Life0S/`, so `vite.config.js` sets the Vite base path to `/Life0S/`.

One-time repository configuration:

1. Open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions** and save.
3. Open **Actions** and verify the **Deploy LifeOS to GitHub Pages** workflow.
4. After a successful deployment, visit https://ronitsuman.github.io/Life0S/.

The workflow installs npm dependencies, runs the Vite production build, then deploys the generated `dist/` directory. The connected GitHub integration cannot change the Pages setting, so the one-time source selection must be done by a repository administrator.

## Data and privacy

The app stores goals, tasks, habits, notes and theme in this browser's `localStorage`. It does not currently connect to a backend, provide user login, or sync across devices. Use **Settings → Export JSON** before moving devices or clearing browser data.

## Project structure

- `index.html` — Vite HTML entry point
- `src/main.jsx` — React root
- `src/App.jsx` — pages, components, state and application logic
- `src/index.css` — Tailwind CSS entry and global styles
- `vite.config.js` — React and Tailwind plugins plus GitHub Pages base path
- `public/manifest.webmanifest` — PWA install metadata
- `public/sw.js` — offline shell caching
- `public/icon.svg` — app icon
- `.github/workflows/deploy.yml` — production build and Pages deployment

See [APP-GUIDE.md](./APP-GUIDE.md) for the user features and implementation notes.

## Current MVP limitations

No backend, authentication, cloud sync, cross-device merge, push notifications, or historical habit streak calendar is included yet. The app is local-first and offers JSON backup/restore.
