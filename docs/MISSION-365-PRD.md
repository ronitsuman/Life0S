# Mission 365 — Product Requirements Document

Product: LifeOS private admin-only Mission 365 module  
Mission: 22 Dec 2026 (Day 1) to 21 Dec 2027 (Day 365)  
Final review: 22 Dec 2027  
Platform: Existing LifeOS React/Vite PWA; mobile-first; no separate app.

## 1. Product outcome

LifeOS must be an execution system, not a motivational tracker. On opening Mission 365, show today's date, automatically selected Day number, today's main action, expected output, time blocks and simple completion controls. The user should not have to design the daily plan.

Income ambition is uncapped: ₹2,00,000/month is the base destination, ₹3,00,000/month the growth target and ₹5,00,000/month the high-performance target. These are goals, not guaranteed outcomes. Actual income must never be capped.

## 2. Core UX

- Open directly to Today. Do not force a 60-second splash; any intro must be optional and immediately dismissible.
- Auto-select the current local date (Asia/Kolkata) and calculate its Day number from 22 Dec 2026.
- Provide a full-year calendar and month/phase views covering all 365 days.
- Every day must be selectable. Opening a date shows that exact day's plan, steps, expected output, estimated duration, completion state, notes and evidence.
- Make selected date and actual today visually distinct; provide a one-tap Back to Today action.
- Day 1 is 22 Dec 2026; Day 365 is 21 Dec 2027; final review is 22 Dec 2027.
- Each day plan includes date, day number, phase, theme, main action, ordered steps, estimate, why, expected output/proof, priority and rest-day flag.
- Start / Done / Skip with reason states. Done can be unchecked. Skipped days remain visible and never count as completed.
- Sunday is recovery: no compulsory learning, coding or business tasks.
- 12 flexible buffer days for illness, travel, family needs or recovery; never auto-consume them.
- Mobile-first, large tap targets, minimal typing and no horizontal overflow.

## 3. One-year action plan

Every date must have a deterministic, date-specific plan. The user must be able to open every date, not just Today or the last 20 days. Plans must include measurable outputs and proof.

### Phase A — Foundation (Days 1–30; 22 Dec 2026–20 Jan 2027)
Outcome: build a repeatable routine; learn Python, SQL and FastAPI basics; ship a tested mini API.
Curriculum: Python setup, variables/types, operators, conditions, loops, functions, collections, strings, files, exceptions, debugging, modules, packages, virtual environments; Git and clean commits; SQL tables, data types, SELECT/WHERE/ORDER BY, INSERT/UPDATE/DELETE, JOIN, GROUP BY, Python database access; HTTP, JSON, REST, FastAPI setup, routes, path/query parameters, Pydantic, validation, errors, environment variables, CRUD, API docs, auth concepts and password hashing.
Deliverable: working mini API with persistence, tests, README and demo.

### Phase B — Full-stack Builder (Days 31–90; 21 Jan–21 Mar 2027)
Outcome: build and deploy a reliable FastAPI + PostgreSQL application.
Curriculum: project structure, schema design, SQLAlchemy, sessions, service layer, dependency injection, JWT, roles/permissions, password reset, pagination, filtering, search, uploads, background jobs, email, rate limits, CORS, security headers; unit/integration tests, logging, errors, Docker, environment config and deployment; React integration, loading/error states, forms, protected routes, dashboard, responsive layout, accessibility; indexes, docs, smoke tests, feedback, performance, security, deployment fixes, architecture review, integrations, audit trail and portfolio case study.
Deliverable: deployed full-stack project, test evidence, demo and setup guide.

### Phase C — AI Application Builder (Days 91–180; 22 Mar–19 Jun 2027)
Outcome: build useful AI applications with evidence of quality, cost and user value.
Curriculum: LLM/token basics, prompt roles, API calls, structured output, tool calling, prompt evaluation; embeddings, vector search, chunking, ingestion, RAG, retrieval evaluation, citations, memory and grounded responses; guardrails, privacy, prompt-injection awareness, hallucination tests, cost/latency, streaming and observability; tools, human approvals, SQL/document assistants, support assistant, webhooks, retries, failure handling and evaluation datasets.
Deliverable: two working AI demos, evaluation evidence, cost notes, architecture docs, user feedback and an AI automation service offer.

### Phase D — Career & Income Builder (Days 181–270; 20 Jun–17 Sep 2027)
Outcome: convert skills into credible job opportunities and paid customer experiments.
Curriculum: resume, LinkedIn, GitHub, portfolio, case studies, walkthroughs; React/JavaScript/Python/FastAPI/SQL interviews, system design, behavioral answers, English introduction, mock interviews and salary discussions; role research, applications, referrals and tracking; AI service leads, outreach, discovery, proposals, paid pilot scope, demo, delivery, feedback, follow-up, recurring support and onboarding; P2sole sales review, unit economics, margin, retailer follow-up, collections and local sales experiments.
Deliverable: documented interview and customer pipelines, paid-pilot attempts and evidence-based business review.

### Phase E — Consolidation & Scale (Days 271–365; 18 Sep–21 Dec 2027)
Outcome: strengthen what works, improve net profit and recurring income, protect health.
Curriculum: strengthen skills and portfolio; improve delivery speed, automation reliability, templates, onboarding and retention; review job performance, client pipeline, service margins, P2sole margins, sales conversion, stock and collections; review spending, savings, emergency fund, health baseline, sleep, movement and workload; security, backups, restore tests, backlog cleanup, reliability, case studies, year-end portfolio and next-year plan.
Deliverable: complete 365-day report and next-year priorities.

### Weekly operating rhythm
- Monday: learn one concept and create notes/example.
- Tuesday: solve exercises and code.
- Wednesday: build one project feature.
- Thursday: communication, English or interview practice.
- Friday: AI service or P2sole customer action.
- Saturday: test, ship, review and record evidence.
- Sunday: recovery; no compulsory work.
If a weekday is missed, reschedule the sequence; do not create unrealistic catch-up loads.

### Daily workload defaults
Normal workday: 90 minutes focused work before the 12 PM–8 PM job; optional 30-minute review during break; 60 minutes practice/shipping after work. Minimum viable day: 60 minutes on one high-priority action. Sunday: rest, family and optional reflection. Health: movement, 10-minute meditation and sleep protection. Never sacrifice sleep to meet quotas.

## 4. Income and finance tracking

Sources: job/freelance development, AI services (client/invoice/payment), P2sole/LICEF (sales, cost, expenses, collections), and custom other income.

Every income/expense/savings entry has date, amount, source/category, optional client/product, payment status and note. Allow multiple entries per day and zero-income days. New entries must never overwrite earlier entries.

Calculate daily gross income, expenses and net income; month-to-date and calendar-month totals by source; year-to-date totals and trends; revenue vs net profit; savings deposits/withdrawals and balance; unpaid invoices/collections; actual vs each target and remaining gap. Never label revenue as profit.

Monthly targets: ₹2L base, ₹3L growth, ₹5L high-performance. Show attainment percentage and gap for each tier. Actual earnings above ₹5L are recorded in full. Show job income, AI service net profit and P2sole net profit separately; do not conflate combined revenue with combined net profit.

## 5. Measurement

Daily: plan status (not started/in progress/done/skipped), planned vs actual minutes, habit checks (learning, coding, movement, meditation, English, business, sleep), expected output vs actual proof, spending and income transactions.

Weekly/monthly: completion rate, focused hours, shipped features, projects, interview actions, outreach, leads, paid pilots, sales, collections, gross revenue, expenses, net profit and savings. Streaks are informative, not punitive. Empty history must say No record; never fabricate historical activity.

## 6. Data model

Recommended records:
- DailyPlan: date, dayNumber, phaseId, task, steps, estimate, expectedOutput, proofType, restDay.
- DailyLog: date, status, actualMinutes, habitChecks, note, skipReason, proofUrl.
- MoneyTransaction: id, date, type (income/expense/saving), source, category, amount, clientOrProduct, paymentStatus, note.
- MonthlyTarget: month, baseTarget, growthTarget, highTarget.
- Milestone: dayNumber, dueDate, title, acceptanceCriteria, status, evidence.
- SkillProgress: skill, level, evidence, updatedAt.

Data must persist across reloads. Prefer authenticated backend sync for cross-device reliability. If local-only storage remains in this release, label it clearly, provide export and import/restore, and never imply sync. Include schema versioning and migration tests.

## 7. Screens
1. Today: auto-selected date/day, main task, steps, progress, time blocks and quick income/expense add.
2. Year plan: 12-month/phase overview and all 365 selectable days.
3. Day detail: plan, checklist, start/done/skip, notes, actual time and evidence.
4. History: date range, filters, outcomes; open any date.
5. Money: transaction ledger, daily/monthly/yearly totals, source breakdown, target tiers and savings.
6. Roadmap: milestones, acceptance criteria and evidence.
7. Skills: skill levels and practical proof.
8. Settings/backup: export/restore, timezone and data status.

## 8. Acceptance criteria
- Current local date and matching Day number auto-select on open.
- All 365 dates are browseable and each opens a complete day plan.
- Back to Today returns to the current mission day.
- Date boundaries and timezone-safe date arithmetic are correct.
- Sundays have no compulsory work actions.
- Multiple income entries per day add correctly and never overwrite.
- Monthly/yearly totals reconcile to transaction records.
- Revenue, expenses, net profit and savings are separate.
- ₹2L/₹3L/₹5L targets and gaps are accurate; actuals are uncapped.
- Empty historical days show no record.
- Admin-only access remains enforced.
- Mobile PWA has no horizontal overflow and accessible tap targets.
- Export/import restore all logs and transactions.
- Tests cover 365-day coverage, date selection, transactions, totals, migration and access control.

## 9. Release sequence
1. PRD and data contract.
2. Full-year browsing and deterministic day selection.
3. Transaction-based income/expense/profit/savings ledger and monthly/yearly summaries.
4. Daily execution logs, time tracking, evidence and history.
5. Backend sync, backup/restore and admin authorization validation.
6. Mobile QA, automated tests and deployment verification.

Non-negotiable: no fabricated history, no guaranteed income claims, no revenue/profit confusion, no forced blocking intro, and no requirement that the user invent the daily plan.


## 11. Daily, weekly, monthly and yearly progress reports

- Add a Reports view with Day, Week, Month and Year-to-date scopes. Default to the current week and recalculate automatically from saved records.
- Show habit check-ins, consistency percentage, active days, water logged, expenses, achievements, reflection notes, skill-level changes and savings where the selected period supports an accurate total.
- Provide a chronological activity timeline with date, checked habits, note, achievement, skill change, expenses and water intake. Each day entry links back to that day's detail screen.
- Daily/weekly/monthly/yearly summaries must be based on real recorded data. Empty periods show zero/no record; never invent completed work or motivational streaks.
- Skill level changes are timestamped in a history log instead of retaining only the latest level.
- Current income values are monthly snapshots, not dated transactions. Do not attribute them to individual days or weeks; transaction-based income history remains a later finance-ledger requirement.
- Savings are monthly snapshots. Do not show a weekly/daily savings sum; show savings only in monthly/year-to-date views, clearly labeled as recorded monthly values.
- The report is intended to make progress visible, not to pressure the user. Missed days remain visible and do not reset or fabricate history.

## 10. Office hydration reminder

- Default office window: Monday–Saturday, 12:00 PM–8:00 PM (Asia/Kolkata).
- Suggested daily office hydration target: 2,000 ml, treated as a flexible guide rather than a medical prescription or forced quota.
- Reminder times: 12:30, 1:30, 2:30, 3:30, 4:30, 5:30, 6:30 and 7:30 PM.
- Each reminder opens an in-app prompt asking whether water was consumed, with 150 ml / 250 ml / 500 ml quick-log choices, Snooze 10 minutes and Skip.
- Dashboard shows actual logged millilitres, progress against the guide, and recent entries. Persist entries by date and include them in backup.
- Never auto-log water when a reminder is displayed; only record an amount selected by the user.
- Server-side scheduler reuses the existing node-cron + Web Push infrastructure. It sends admin-only hydration pushes Monday–Saturday at the eight configured office reminder times, using the user's Asia/Kolkata timezone and idempotent per-day/per-time dispatch keys.
- Tapping a background push opens LifeOS with a hydration deep link, routes an authenticated admin to Mission 365, and opens the water amount prompt. The amount is recorded only after the user chooses it.
- Foreground in-app reminders remain available. Delivery still depends on valid VAPID settings, an approved/admin account, an active device push subscription, network connectivity and the hosting process running. iOS notification permission and PWA installation/settings must be enabled; do not promise delivery if the OS suppresses notifications.
- Add user controls later for target, schedule, weekdays and quiet hours. Do not infer water intake from notifications.
