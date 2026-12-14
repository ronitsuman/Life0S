# LifeOS — React, Tailwind and MongoDB Atlas

LifeOS is a mobile-first personal operating system for goals, daily actions, habits, notes and a guided 35-check-in challenge. It is built with JavaScript, React, Vite, Tailwind CSS and a Node/Express API.

## What is included

- **Local-first use:** goals, actions, habits, notes and the 35-day journey save in the browser immediately.
- **ID requests:** register with email and password to receive a generated LifeOS ID. New IDs start as pending.
- **Single-admin approval:** one configured administrator can approve or reject pending IDs.
- **Per-ID cloud data:** only approved accounts can read or sync their private workspace in MongoDB Atlas.
- **Offline recovery:** unsynced changes remain on the device and can sync after the approved account reconnects.
- **35-day reset:** 35 daily check-ins; missed days do not erase earlier check-ins.
- **Hourly reminders:** local in-app nudges while LifeOS is open; background Web Push after account approval and device subscription.
- **PWA:** installable Home Screen app with app-shell caching and a push-notification service worker.
- **Backup:** export and import a JSON copy of local workspace data.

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
| Hosting | Render Blueprint (single-origin web service) |

## Local development

Requires Node.js 24 and access to a MongoDB database. For local development, copy .env.example to .env, then set a development MongoDB connection string and a random session secret. Keep .env out of Git.

~~~bash
npm install
npm run dev:full
~~~

Vite serves the UI on http://localhost:5173 and proxies /api to the Express server on http://localhost:3001.

Useful checks:

~~~bash
npm run check
npm test
npm run build
npm run preview
~~~

## MongoDB Atlas setup

1. Create an Atlas project and cluster.
2. Create a dedicated database user for LifeOS. Grant the minimum required role, normally readWrite on the LifeOS database only.
3. Add the Render service's outbound IP addresses to the Atlas Network Access list. Do not use 0.0.0.0/0 as a shortcut.
4. Copy the Atlas mongodb+srv connection string into the Render environment variable MONGODB_URI. URL-encode special characters in the database user's password.
5. Production startup explicitly requires an Atlas SRV URI and enables TLS.

Never put MONGODB_URI, a database password, session secret or VAPID private key in React code, a VITE_* variable, or a committed file.

## Deploy the full app to Render

GitHub Pages only serves static files and cannot host the Node API or server-side session store. LifeOS now uses a single-origin Node service so the app and /api share one HTTPS origin.

1. In Render, choose **New → Blueprint** and connect this repository: ronitsuman/Life0S.
2. Render reads render.yaml and creates the lifeos web service. The Blueprint uses the Starter plan so the hourly scheduler is not suspended by free-tier spin-down.
3. Set MONGODB_URI to the Atlas connection string. Render generates SESSION_SECRET.
4. Deploy. Wait for the service health check /api/health to report healthy.
5. The server uses Render's RENDER_EXTERNAL_URL to determine its own HTTPS origin. You do not need a second frontend/API domain.
6. Open the Render service URL and request the first LifeOS ID only after the administrator has been bootstrapped.

### Create the single administrator

Run the admin bootstrap script once from the Render service shell or a secure one-off command. Supply the admin identity and a strong password (at least 16 characters):

~~~bash
ADMIN_EMAIL="admin@example.com" \
ADMIN_NAME="LifeOS Admin" \
ADMIN_PASSWORD="use-a-unique-strong-password-here" \
npm run admin:create
~~~

The script connects to Atlas, creates required user indexes, creates/promotes the configured account to LIFE-ADMIN, and marks it approved. A partial unique database index prevents a second admin role. Do not commit the admin password. Remove any temporary environment variable containing it after bootstrap.

Sign in with this admin email and password. The **Admin requests** page displays pending ID requests. Approving a request unlocks that account's cloud workspace; rejecting it leaves the person's local-only workspace available.

### Enable background hourly push

Local reminders can display while LifeOS is open without VAPID. Background push while the app is closed needs server VAPID keys:

~~~bash
npm run push:keys
~~~

Add the generated VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT to the Render service's environment settings. Never commit the private key. Restart the service after adding them.

A signed-in, approved user then opens **Settings → Hourly reset reminders → Enable notifications** on each device. On iPhone, first add LifeOS to the Home Screen from Safari and then open the installed app before granting notification permission. iOS Web Push is supported for Home Screen web apps on iOS/iPadOS 16.4 and later.

Default reminder window: 09:00 to 21:00 in the account time zone (default Asia/Kolkata). Users can change the window or disable reminders. The scheduler sends no more than one push per account per local hour.

## Authentication and data flow

1. Registration validates the request, hashes the password with bcrypt and creates a pending user. The generated LifeOS ID is unique.
2. Login regenerates a server-side session. The browser receives only an opaque HttpOnly cookie; it does not receive a JWT or database credential.
3. Pending/rejected accounts can use their local browser workspace. Protected cloud routes return 403 APPROVAL_REQUIRED.
4. The sole admin signs in and approves the request.
5. The approved account syncs to a MongoDB Workspace document whose userId is taken from the authenticated server session, never from a client-supplied ID.
6. Local and cloud records are merged by item ID and update timestamp; deletions are kept as tombstones to avoid deleted items being resurrected by another device.

See APP-GUIDE.md for the API routes, models, components and security details.

## Security notes

- Password hashes are stored server-side; plaintext passwords are never stored in browser data.
- Session records live in MongoDB, not in the cookie. Production cookies are Secure, HttpOnly, SameSite=Lax, host-only and use the __Host- prefix.
- Mutating API requests must have the exact same origin. API responses are marked no-store.
- Helmet security headers, input validation, request limits, login rate limiting and server-side role checks are applied.
- The database connection uses TLS. Restrict Atlas network access to the service's outbound addresses.
- Each workspace query is scoped to the authenticated MongoDB user ID. A user cannot choose another account's workspace ID in the request.
- The single-admin role is protected by a partial unique index and admin routes require both an approved session and the admin role.

## Current limitations — be clear about these

- This repository contains the implementation and deployment configuration, but production is **not live until Render is connected, Atlas credentials are configured and the first admin is bootstrapped**.
- No email verification, password-reset flow or admin email alert is included yet. Admin requests appear in the in-app approval inbox.
- Background push requires VAPID configuration and a user permission grant on each device.
- Offline updates remain local until the approved account reconnects and sync succeeds. JSON backup is still recommended.
- The 35-day challenge is 35 check-ins, not an enforced 35-calendar-day deadline.
