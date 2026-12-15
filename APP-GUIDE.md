# LifeOS — product, architecture and operating notes

## Plan and access rules

### Guest / no sign-in
- The five-day local trial starts on first use in a browser. Clearing browser storage can reset this guest-only timer.
- Workspace changes save to a guest-specific local storage key.
- The guest can use goals, daily actions, habits, notes and the 35-check-in journey during the trial.
- After five days, the workspace is read-only; data can still be viewed and exported.
- Guest trial expiry is stored locally. Clearing browser/site storage can reset it, so it is not a tamper-proof commercial entitlement.

### Signed-in free account
- Registration starts a server-controlled five-day trial immediately, including while the LifeOS ID is waiting for admin approval.
- Admin approval enables cloud access; it does not restart or extend the five-day timer.
- Local activity may be merged into the account workspace after the user confirms.
- Workspace writes and sync require an active trial or Premium subscription.
- After trial expiry, GET access remains available but POST workspace sync is rejected with SUBSCRIPTION_REQUIRED. The user's data is not automatically deleted.

### Premium
- An account is Premium only when plan=premium, subscriptionStatus=active, and the subscription has not expired. The admin role has full access.
- Premium has unlimited tracking while active and can create up to 20 custom reminders.
- The admin screen can activate Premium for 1–3650 days, extend an active subscription by adding days to its current expiry, or cancel Premium immediately. This is a manual entitlement switch, not a payment gateway. If a cancelled account still has time left in its five-day free trial, that free trial can continue.

## Frontend structure

| File / component | Responsibility |
| --- | --- |
| src/main.jsx | Mounts the React app |
| src/App.jsx | React pages, account state, local persistence, trial gate, sync, challenge and reminder UI |
| src/api.js | Same-origin API client |
| src/index.css | Tailwind CSS and global styles |
| Sidebar, MobileNav, Topbar | Responsive navigation and account/sync state |
| Dashboard | Motivation, 35-check-in journey, summary cards, goals and today's actions |
| GoalsPage | Goal CRUD, categories, filtering and progress |
| TodayPage | Daily tasks and repeatable habits |
| NotesPage | Notes list |
| SettingsPage | Plan state, sync, reminder settings, notification permission and backups |
| AccountDialog | Login, ID request, approval status and logout |
| AdminPage | ID approval inbox, variable-duration Premium activation/extension and immediate cancellation |
| PremiumRemindersPanel | Premium reminder list, edit and delete |
| ReminderEditor | Schedule, media and delivery-channel builder |
| ReminderPopup | In-app image/video/text alert display |

## Backend structure

| File / module | Responsibility |
| --- | --- |
| server/index.js | Express server, Atlas TLS connection, Mongo sessions, CSP and static app hosting |
| server/models/User.js | Identity, plan, free-trial timestamps and reminder settings |
| server/models/Workspace.js | One private workspace document per user |
| server/models/PushSubscription.js | Per-device Web Push subscription |
| server/models/ReminderDispatch.js | Per-user, per-reminder, per-time deduplication |
| server/routes/auth.js | Register, login, session, preferences and Premium reminder API |
| server/routes/workspace.js | Own workspace read/sync routes with subscription write gate |
| server/routes/admin.js | ID approval and manual subscription entitlement changes |
| server/routes/push.js | VAPID key, subscribe and unsubscribe |
| server/middleware/security.js | Authentication, approval, admin, trial-write and Premium guards |
| server/utils/entitlements.js | Five-day trial and Premium entitlement calculations |
| server/utils/workspace.js | Data sanitisation and conflict-aware merge |
| server/push/reminders.js | Time-zone-aware reminder scheduler |
| server/scripts/create-admin.js | One-time single-admin bootstrap |
| server/scripts/generate-vapid.js | VAPID key generation |
| server/tests/workspace.test.js | Workspace merge tests |
| server/tests/entitlements.test.js | Free trial and Premium entitlement tests |

## MongoDB collections

### users
Stores unique LifeOS ID, name, normalized email, bcrypt password hash, server-controlled role/status, plan, subscription dates, trial dates and reminder preferences.

A partial unique index on role allows only one admin. Public registration always assigns the user role.

### workspaces
One document per user, uniquely indexed by userId, with goals, tasks, habits, notes, challenge state and sync revision.

### lifeos_sessions
Mongo-backed Express sessions. The browser cookie only contains an opaque identifier, not session data, password or Atlas URI.

### pushSubscriptions and reminderDispatches
Device push subscriptions and deduplication keys for scheduled reminder deliveries.

## API routes

| Method | Route | Access |
| --- | --- | --- |
| POST | /api/auth/register | Public, rate limited |
| POST | /api/auth/login | Public, rate limited |
| GET | /api/auth/me | Current session |
| POST | /api/auth/logout | Signed-in session |
| PATCH | /api/auth/preferences | Approved account; free can toggle standard reminder |
| PUT | /api/auth/reminders | Premium only |
| GET | /api/workspace | Approved account, read own data |
| POST | /api/workspace/sync | Approved account with active trial/Premium |
| GET | /api/admin/requests | Sole admin |
| GET | /api/admin/accounts | Sole admin |
| POST | /api/admin/requests/:userId/decision | Sole admin |
| PATCH | /api/admin/accounts/:userId/subscription | Sole admin |
| GET | /api/push/public-key | Public VAPID key |
| POST | /api/push/subscribe | Approved account |
| POST | /api/push/unsubscribe | Approved account |
| GET | /api/health | Health metadata |

## Reminder schedule model

Each Premium reminder has:
- id, title, message, enabled
- intervalMinutes: 5 to 10,080 (7 days)
- anchorDate: the local date used to align multi-day intervals
- startTime, endTime, daysOfWeek
- contentType: text, image or video
- mediaUrl: optional HTTPS URL for image/video
- channels.push and channels.popup

The scheduler checks every minute using the account time zone. Phone push requires a registered device subscription. Screen pop-ups are evaluated by the open React app. Users may enable either or both channels.

Native notifications show title/message and supported image previews. They do not play video inside the notification; tapping a video reminder opens its media in LifeOS. Direct media upload is not implemented; the current editor accepts a reachable HTTPS URL.

Free trial users have one standard hourly reminder during their trial. Premium custom reminder settings are protected by the server's requirePremium guard.

## Credential and session handling

- Passwords are hashed with bcrypt (cost 12).
- Login regenerates a server-side session to reduce session fixation.
- Production cookie: __Host-lifeos.sid, Secure, HttpOnly, SameSite=Lax, Path=/, no Domain.
- Session documents live in MongoDB through connect-mongo. No JWT is exposed to React.
- Mutating requests require the exact same origin. API responses are Cache-Control: no-store.
- Atlas URI, session secret and VAPID private key are server-only environment variables.
- Workspace APIs derive owner identity from the authenticated session and do not accept a client-selected user ID.

## Local and cloud sync

Each record has an ID, update timestamp and delete tombstone. The backend bounds and sanitises content before merge. Identical IDs use the newest timestamp; independent items merge. Workspace revision checks retry concurrent writes. This is last-write-wins, not a full CRDT.

After a trial expires, the server still permits reading saved workspace data but blocks new sync writes. The UI becomes read-only and provides backup export and an upgrade explanation.

## Deployment and one-time setup

- Render serves compiled React and /api from a single HTTPS origin.
- Atlas MONGODB_URI and SESSION_SECRET must exist before server start.
- Temporarily add ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD (minimum 16 characters) to the Render service environment, run npm run admin:create in the Render Shell, verify LIFE-ADMIN was created, then remove those temporary ADMIN_* variables. MONGODB_URI must already be configured.
- VAPID keys are required for background push.
- Keep the Render service always on for predictable minute-based scheduling.
- Payment gateway checkout and automatic receipt/webhook verification are not connected. Admin Premium activation is manual after external payment verification.

## Honest limitations

- No email verification, password-reset flow, admin email alert or audit trail yet.
- No integrated payment checkout, billing portal, automated renewal, cancellation billing or payment reconciliation. Admin cancellation is an immediate manual plan change.
- Guest trial can reset if browser storage is cleared; approved-account trial is server-enforced.
- Media reminders accept external HTTPS URLs only; no direct file uploads.
- Background phone notifications depend on OS/browser support and permission. Popup-only alerts require the app open.
- Device loss or clearing local storage can remove unsynced guest/pending activity. JSON backups are recommended.
