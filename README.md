# LifeOS — React, Tailwind and MongoDB Atlas

LifeOS is a mobile-first personal operating system for goals, daily actions, habits, notes and a guided 35-check-in journey. It uses JavaScript, React, Vite, Tailwind CSS and a Node/Express API.

## Plans and tracking access

| Capability | Guest / free trial | Approved free account after trial | Premium |
| --- | --- | --- | --- |
| Tracking and edits | First 5 days on this browser | View-only | Unlimited while active |
| Saved data | Local browser workspace | Existing data stays viewable/exportable | Local + private cloud sync |
| Standard reminder | One standard reminder | Disabled after trial expiry | Available |
| Custom reminder schedules | — | — | Up to 20 reminders |
| Reminder interval | Standard hourly preset | — | 5 minutes to 7 days |
| Reminder content | Text | — | Text, image or video |
| Delivery | In-app / optional device alert | — | Phone push and/or in-app pop-up |

The guest trial starts on first use in that browser. Because a guest has no verified identity, clearing browser storage can reset that local-only trial. A registered account receives a server-controlled five-day trial starting at registration; waiting for admin ID approval does not extend or restart the trial.

When a trial expires, saved content is not automatically deleted. The app becomes read-only: existing data can be viewed and exported, but users cannot add/edit activity or sync new changes until Premium is activated.

## What is included

- Goals with category, priority, target date, notes and progress.
- Today's checklist and repeatable habits.
- Personal notes and a 35-check-in challenge.
- Unique LifeOS ID request and single-admin approval.
- Private per-account MongoDB Atlas workspace after approval.
- Local-first saving, offline recovery and JSON backup.
- Premium custom reminder schedules with weekdays, active hours, interval and delivery type.
- PWA Home Screen installation with a push-notification service worker.

## Reminder behaviour

Premium users can create up to 20 reminders. Each reminder supports an interval from 5 minutes to 7 days, start/end time, selected weekdays, text/image/video content and one or both delivery channels: phone notification and in-app pop-up.

A screen pop-up only appears while LifeOS is open. Background phone alerts need an approved account, an enabled push subscription on that device and VAPID keys configured on the server.

Browser/OS notifications are not a media player. Supported browsers may show an image preview in the notification. Video reminders open inside LifeOS after the user taps the notification. Media is currently supplied by HTTPS URL; direct file upload/storage is not implemented.

Free users receive only the standard hourly reminder during their five-day trial. Premium custom reminder settings are checked on the server and are not available through the free API.

## Tech stack

| Layer | Technology |
| --- | --- |
| UI | React 19, JavaScript, Tailwind CSS 4, Lucide React |
| Frontend tooling | Vite 8 |
| API | Node.js 24, Express 5 |
| Database | MongoDB Atlas, Mongoose 9 |
| Passwords | bcryptjs |
| Sessions | express-session, connect-mongo |
| Validation | Zod |
| Security | Helmet, same-origin mutation guard, rate limiting, HttpOnly cookies |
| Push | Web Push / VAPID, node-cron |
| Hosting | Render Blueprint, single-origin web service |

## Local development

Requires Node.js 24 and a MongoDB database. Copy .env.example to .env, add a development MongoDB connection string and a random session secret. Never commit .env.

~~~bash
npm install
npm run dev:full
~~~

Vite serves the UI at http://localhost:5173 and proxies /api to Express on http://localhost:3001.

~~~bash
npm run check
npm test
npm run build
npm run preview
~~~

## MongoDB Atlas setup

1. Create an Atlas project and cluster.
2. Create a dedicated database user with only the required readWrite role on the LifeOS database.
3. Add the Render service's outbound IP addresses to Atlas Network Access. Do not use 0.0.0.0/0 as a shortcut.
4. Put the Atlas mongodb+srv:// URI in the Render secret MONGODB_URI. URL-encode special characters in the database user's password.
5. Production startup requires an Atlas SRV URI and enables TLS.

Never put MONGODB_URI, a database password, session secret or VAPID private key in React code, a VITE_* variable or a committed file.

## Deploy the full app to Render

GitHub Pages only serves static files and cannot host the Node API or server-side sessions. LifeOS uses a single-origin Node service so the app and /api share one HTTPS origin.

1. In Render, choose **New → Blueprint** and connect ronitsuman/Life0S.
2. Render reads render.yaml and creates the lifeos web service. It uses an always-on Starter plan so the hourly scheduler is not suspended by free-tier spin-down.
3. Set MONGODB_URI to the Atlas connection string. Render generates SESSION_SECRET.
4. Wait for /api/health to report healthy.
5. The server uses Render's RENDER_EXTERNAL_URL as its HTTPS origin.

## Create the single administrator

Run once from the Render shell or a secure one-off command. Use a unique password of at least 16 characters:

~~~bash
ADMIN_EMAIL="admin@example.com" \
ADMIN_NAME="LifeOS Admin" \
ADMIN_PASSWORD="use-a-unique-strong-password-here" \
npm run admin:create
~~~

This creates/promotes the configured account to LIFE-ADMIN. A unique partial index prevents a second admin role. Do not commit the password or leave it in temporary environment variables after bootstrap.

The admin approves new IDs and can grant 30-day Premium from the admin screen after independently verifying payment. This is a manual activation path; it does not itself collect or verify payment.

## Enable background alerts

Generate VAPID keys:

~~~bash
npm run push:keys
~~~

Add VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT to Render environment secrets. Never commit the private key.

An approved Premium user opens **Settings → Custom reminders** and enables phone notifications on each device. On iPhone, first add LifeOS to the Home Screen from Safari and open the installed app before granting notification permission.

## Authentication and data flow

1. Registration validates the request, hashes the password with bcrypt and creates a pending user with a generated LifeOS ID.
2. Login regenerates a server-side session. The browser receives only an opaque HttpOnly cookie.
3. Guest users get five days locally. A registered account gets five days from registration, even while its ID request is pending; admin approval enables cloud sync but does not restart the timer.
4. When the trial ends, the UI becomes read-only and the sync write route returns 402 SUBSCRIPTION_REQUIRED.
5. The sole administrator can approve an ID and later activate Premium after payment verification.
6. Approved accounts sync into a MongoDB Workspace whose userId comes only from the authenticated server session.
7. Local and cloud records merge by item ID and update timestamp; deletions remain as tombstones.

See APP-GUIDE.md for the component map, collections, APIs and entitlement rules.

## Security notes

- Password hashes stay on the server; plaintext passwords are not stored in browser data.
- Production session cookies are Secure, HttpOnly, SameSite=Lax, host-only and use the __Host- prefix. Session records are stored in MongoDB.
- Mutating API requests must have the exact same origin. API responses are Cache-Control: no-store.
- Helmet headers, input validation, body limits, login rate limiting and server-side role checks are applied.
- Atlas connections use TLS. Restrict Atlas network access to the service's outbound addresses.
- Workspace queries use the authenticated MongoDB user ID, not a client-provided ID.
- The admin role is protected by a partial unique index.

## Current limitations

- **Production is not live yet.** Render must be connected, Atlas configured and the first admin bootstrapped.
- **Payment checkout is not integrated.** Premium can currently be activated manually by the admin after a payment is verified elsewhere. No price is configured in this repository.
- No email verification, password reset, automated receipt verification or admin email alert yet.
- Guest trial enforcement is browser-local and can reset if the user clears site data. Signed-in account trial expiry is server-controlled from registration.
- Background push requires VAPID configuration and user permission on each device. Popup-only alerts work only while the app is open.
- Image/video reminder media must be publicly reachable by HTTPS URL; direct uploads are not implemented.
- Offline edits stay local until an approved, entitled account reconnects. Export JSON backups regularly.
