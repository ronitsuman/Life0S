# LifeOS — your personal goal companion

A lightweight, iPhone-first Progressive Web App (PWA) for capturing goals, planning today's actions, and keeping personal notes. The interface is Hinglish-first and adapts to the device's light/dark appearance.

See [APP-GUIDE.md](./APP-GUIDE.md) for the full feature list, implementation map, data model, and limitations.

## Features in this MVP

- **Goals:** create goals with an area, priority, target date, notes, and progress.
- **Today:** add small daily actions and mark them complete.
- **Notes:** save quick thoughts and plans.
- **Offline-first:** the app shell is cached and your data is saved in this browser.
- **Backup & restore:** export all data to JSON and import it later on another device/browser.
- **Installable:** add it to an iPhone Home Screen or install it in supported browsers.
- **Adaptive theme:** follows the device appearance, with manual light/dark options.

## Run locally

No build step or package manager is required. Serve the repository over HTTP:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

Opening `index.html` directly with a `file://` URL will not enable service workers or PWA installation.

## Publish with GitHub Pages

The workflow at `.github/workflows/deploy.yml` deploys the static site after each push to `main`.

1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, choose **GitHub Actions** as the source and save the setting. This one-time activation must be done by a repository administrator.
3. Open **Actions** and re-run the latest **Deploy LifeOS to GitHub Pages** workflow (or push a new commit to `main`).
4. Confirm that the workflow finishes successfully. The connected GitHub integration cannot activate Pages itself because GitHub rejects that account-level setting change.
5. After it succeeds, the site will be available at:
   `https://ronitsuman.github.io/Life0S/`

The first deployment can take a few minutes. The workflow is committed, but a live URL should only be treated as ready after the Pages workflow succeeds.

## iPhone installation

1. Open the published HTTPS URL in **Safari**.
2. Tap **Share** → **Add to Home Screen**.
3. Confirm **Add**. Launch LifeOS from the new Home Screen icon.

## Data and privacy

- Goal, task, note, and theme data is stored in this browser's `localStorage`.
- Data is not uploaded to a server by the default configuration.
- Use **Settings → Export backup** regularly. Keep the JSON file somewhere safe.
- Clearing Safari/site data or using a different browser/device can remove or hide local data. Import your backup to move data.
- Do not store passwords, financial account details, or highly sensitive records in notes.

## Cloud sync status

The first version is local-first. The app keeps its storage boundary small and does **not** pretend cloud sync is active. A cloud sync provider and account configuration still need to be selected and configured before data can sync across devices. JSON export/import is available now as a portable backup.

## Project structure

- `index.html` — app shell and dialogs
- `styles.css` — responsive interface and theme tokens
- `app.js` — goals, daily actions, notes, local persistence, backup/restore
- `manifest.webmanifest` — install metadata
- `sw.js` — offline app-shell caching
- `icon.svg` — app icon
- `.github/workflows/deploy.yml` — GitHub Pages deployment

## MVP limits

This is a client-only PWA. There is no backend, shared family space, user login, push notification service, or automatic cloud sync yet. Those features need a backend and explicit access-control rules; they should not be simulated in the browser.
