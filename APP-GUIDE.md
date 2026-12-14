# LifeOS — Feature and code guide

## Overview

LifeOS is a personal planning app. It supports capturing longer-term goals, deciding today's actions, maintaining repeatable habits and saving personal notes.

## Features

### Overview
- Active goal count.
- Today's completed action count.
- Average progress over active goals.
- Quick view of goals and today's actions.

### Goals
Each goal contains an ID, title, area, priority, target date, reason/notes, progress percentage and completion status. The area options are Career, Health, Business, Finance, Learning and Personal. Progress advances in 10% increments.

### Daily actions
One-off tasks are assigned to the current local calendar date and can be completed, reopened or deleted.

### Habits
Repeatable habits can be added, checked off for the current date and removed. This MVP stores only the latest completion date, not a full streak history.

### Notes
Notes contain a title, body and update timestamp. They can be created and deleted.

### Appearance and backups
The theme can follow the system setting or be set to light/dark. A JSON export contains all app data and theme. Import replaces the current local data after confirmation.

## React architecture

| File / component | Responsibility |
| --- | --- |
| `src/main.jsx` | Mounts the React application |
| `src/App.jsx` | App state, local persistence, actions, PWA registration and page composition |
| `Sidebar` | Desktop navigation |
| `MobileNav` | Mobile bottom navigation |
| `Topbar` | Current page and theme toggle |
| `Dashboard` | KPI cards, goals preview and quick task entry |
| `GoalsPage` | Goal filtering and progress controls |
| `TodayPage` | Daily checklist and habits |
| `NotesPage` | Notes list |
| `SettingsPage` | Theme, export, import, install and clear-data actions |
| `GoalForm`, `NoteForm` | Controlled React forms in modal dialogs |
| `src/index.css` | Tailwind import and global styles |
| `vite.config.js` | React plugin, Tailwind Vite plugin and deployment base path |

## Data storage

The app persists one object at localStorage key `lifeos-data-v2`:

```js
{
  goals: [{ id, title, area, priority, date, note, progress, done }],
  tasks: [{ id, text, date, done }],
  habits: [{ id, name, completedOn }],
  notes: [{ id, title, body, updatedAt }],
  theme: "system" | "light" | "dark"
}
```

All user data stays in the current browser profile. There is no API, database, login, multi-user sharing or cross-device cloud sync.

## PWA behavior

- Vite copies the files in `public/` into the production build.
- The web app manifest defines the install name, icon, display and start URL.
- The service worker caches the app shell and same-origin assets.
- The app registers the worker using Vite's `BASE_URL`, so it remains inside the GitHub Pages project path.

## Local development

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Deployment

GitHub Actions runs `npm install`, `npm run build`, uploads `dist/` and deploys it to GitHub Pages. For this repository, Vite's base path must remain `/Life0S/`.

A repository administrator must select **Settings → Pages → Build and deployment → Source: GitHub Actions** once. The GitHub connector cannot change that setting.

## Important limitations

- No backend, account authentication or cloud sync.
- Local data may be lost when browser/site data is cleared.
- JSON backups are the current data portability mechanism.
- No remote push notification service.
- Habit completion is stored as a single last-completed date; historical streak analytics are not implemented.
