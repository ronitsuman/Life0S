# LifeOS app guide

## What the app does

LifeOS is a personal planning PWA. It gives you one place to capture longer-term goals, decide today's actions, keep repeatable habits, and store quick notes.

### 1. Overview
- Shows the number of active goals.
- Shows how many tasks scheduled for the current local calendar day are complete.
- Calculates average progress across active goals.
- Shows a short list of goals and today's actions.

### 2. My goals
Each goal stores:
- Title
- Area (Career, Health, Business, Finance, Learning, Personal)
- Priority (High, Medium, Low)
- Optional target date
- Optional reason/notes
- Progress from 0% to 100% in 10% increments

Goals can be created, edited, progressed, and deleted.

### 3. Daily actions
- Add one-off actions for today.
- Mark actions complete or incomplete.
- Delete actions.
- Add repeatable habits and check each habit off for the current day.

### 4. Notes
- Save a title and free-form note body.
- View notes with their last-updated date.
- Delete notes.

### 5. Appearance and backups
- Theme can follow the device, or be forced to light/dark.
- Export all LifeOS data as a JSON backup.
- Import a previous JSON backup. Import replaces the current browser data after confirmation.
- Clear all local data after confirmation.

## How it is implemented

| File | Responsibility |
| --- | --- |
| `index.html` | App shell, navigation, goal/note dialogs, and script/style references |
| `styles.css` | Responsive layouts, iPhone bottom navigation, theme tokens, forms, cards and dialog styling |
| `app.js` | App state, rendering, event handlers, CRUD operations, progress, local storage and backup import/export |
| `manifest.webmanifest` | PWA name, icons, launch URL and standalone display settings |
| `sw.js` | Caches the app shell for repeat and offline visits |
| `icon.svg` | Simple app icon |
| `.github/workflows/deploy.yml` | Publishes repository root to GitHub Pages on pushes to `main` |

## Data model

The app stores one JSON object under the browser key `lifeos-data-v1`:

```js
{
  goals: [{ id, title, area, priority, date, note, progress, done }],
  tasks: [{ id, text, date, done }],
  habits: [{ id, name, completedOn }],
  notes: [{ id, title, body, updatedAt }],
  theme: "system" | "light" | "dark"
}
```

All persistent app data is stored in browser `localStorage`. There is no API call, database, account system, login, cross-device sync, or server-side copy in this MVP.

## Important limitations

- Data is tied to a browser profile on one device. Browser/site-data clearing can erase it.
- Use JSON export before switching devices or clearing browser data.
- The service worker caches the app shell, not a remote database.
- Habits currently store whether they were completed today, not a historical streak calendar.
- This version does not send push notifications or reminders.
- It is a personal tracker, not a multi-user family workspace.

## Deployment

The site is deployed through GitHub Actions. One-time setup is required by a repository administrator:

1. Open **Settings → Pages** in the Life0S repository.
2. In **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open **Actions** and re-run the latest **Deploy LifeOS to GitHub Pages** workflow (or push a new commit to `main`).
4. Wait for the workflow to complete successfully. Only then is the public Pages URL live.

Expected URL: https://ronitsuman.github.io/Life0S/
