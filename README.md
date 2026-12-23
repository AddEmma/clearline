# Vitara — Request Tracker

A full-stack internal **Request Tracking & Honest Timing** web application branded with the **Treesyt** theme (`#1AB373`) and built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS 4**, and built-in **SQLite** (`node:sqlite` — zero native addon setup).

Every department requester can answer three questions without chasing the Product Team:
1. **Was my request logged?**
2. **What is happening with it?**
3. **When should I expect it — or the next decision about it?**

---

## How It Works

### 1. Sign-In, Onboarding & Deep-Links
- **Production Auth:** Google Workspace SSO strictly locked to `@vitara.ag` (configurable via `ALLOWED_EMAIL_DOMAIN`).
  - First-time department users pick their department once (`Ops`, `Logistics`, `Finance`, `BD`, or `HR`); returning users keep their saved department and role across logins.
  - `PRODUCT_ADMIN_EMAILS` (`benjamina@vitara.ag`, `emmanuel@vitara.ag`) unlock **Product Manager** access. (`emmanuel@vitara.ag` gets the department picker on Google Sign-In to switch between PM and requester testing; other PM admins route straight to the Product Team workspace.)
- **Deep-Link Preservation:** Clicking **`View request <ID>`** from an email (`/?request=O1`) while signed out preserves the target path through Google OAuth (`cl_oauth_next` `httpOnly` cookie, validated against open redirects) and opens the request detail modal automatically after sign-in. Matching is case-insensitive and surfaces clear not-found / out-of-scope feedback.
- **Isolated Demo Sandbox:** Click **Demo** on `/login` to enter a separate SQLite database (`data/request-tracker-demo.db`) pre-seeded with sample requests. Demo sessions cannot mutate production users, reset production data, trigger external webhooks, or send real emails.

### 2. Request Lifecycle & Triage
1. **Submit (Department Requesters only):** Submit via the guided **New Request** modal (minimal-friction **Feature Request** or 3-step **Data Export Request** with confidentiality acknowledgements and optional file attachments) or the conversational **AI Feature Request Assistant**. Product Managers and Stakeholders cannot submit requests on someone else's behalf.
2. **Triage & Update (Product Team):** Open any request to set lifecycle status (`Submitted`, `Under review`, `Backlog`, `Planned`, `In progress`, `Done`, `Declined`, `Withdrawn`), priority, developer/release stage, compliance screening, **honest timing**, and a **mandatory audit reason** for every change.
3. **Track & Audit (All Roles):** Opens on the **Board** view by default, with quick switching to **List**, **Timeline**, and **Dashboard**. Requesters can withdraw their own open requests with a required reason; all history is retained.

### 3. Notifications (In-App + Requester-Only Email + Optional Webhook)
- **In-App Bell Alerts:** Real-time alerts (refreshing on focus, visibility change, and every 45s) for **Product Team** (new submissions & withdrawals) and **Requesters** (material status, timing, dev stage, decline, and Live updates).
- **Email Notifications (Requesters Only):** Powered primarily by **Gmail / Google Workspace SMTP** (`nodemailer`, `SMTP_USER` + `SMTP_PASS` App Password, defaulting to `smtp.gmail.com:465`), with **Resend HTTPS API** (`RESEND_API_KEY`) retained as an automatic fallback when SMTP is unset.
  - Sent **strictly to department requesters** (`role = 'requester'`) on `updated`, `declined`, and `live` events — Product Team and Stakeholders are never emailed (`submitted` and `withdrawn` stay in-app).
  - Includes the stacked **Vitara / Request Tracker** header, status pill, Department / Status / Timing / Latest update summary table, and a Treesyt green **`View request <ID>`** button.
  - Per-user **Email notifications** On/Off toggle (ON by default, persisted in SQLite `users.email_notifications_enabled`) and a 1-click **`Send test email`** button inside the bell menu for real requester accounts.
  - Completely disabled in **Demo Mode**.
- **Optional External Webhook:** Setting `NOTIFICATION_WEBHOOK_URL` sends non-blocking JSON alerts (Slack, Teams, or generic incoming webhook) on submissions, updates, declines, withdrawals, and Live releases (disabled in Demo Mode).

---

## Roles & Visibility

| Role | Scope | Capabilities |
| --- | --- | --- |
| **Department Requester** | Own department only (`Ops`, `Logistics`, `Finance`, `BD`, `HR`) | Submit Feature & Data Export requests, use the AI Assistant, attach files, track progress across 7 clear stages, manage email notification preference / test email, and withdraw own open requests. |
| **Stakeholder / Lead** | All departments (**read-only**) | Inspect all 8 statuses, distinguish `Under review` vs. `Planned`, view Dashboard & Weekly Digest, and audit timing changes without write, admin, or email-notification controls. |
| **Product Team** | All departments | Full triage & prioritization, edit status/dev stage/timing, set mandatory **Next review** dates when `Not estimated`, screen compliance, manage users & roles, edit PRD §8 targets, preview the AI Assistant (**Preview Mode** with dismissible banner & **Copy draft brief**), and share Weekly Digests. |

---

## Key Features

- **Default Board View (+ List & Timeline):** Opens straight to the **Board** (`Board` / `List` / `Timeline` tabs; explicit switches persist in `localStorage` under `vi-view-mode-v2`). Requesters see 6 chronological columns (`Review & Planned` displays explicit `Under review` / `Planned` pills on every card).
- **Honest Timing:**
  - **Not estimated** — requires an explicit **Next review** cycle or date when saving an open request.
  - **Estimate** — dashed-border provisional date window that can shift when priorities change.
  - **Committed** — solid green pill with shield icon, enforced server-side for **Planned** or **In progress** requests only.
  - **Delivered** — calm completed label for **Done / Live** requests.
- **Automatic `Needs update` Flagging:** Open requests missing a review date, or whose review/estimate/committed date has passed, automatically surface an amber badge and filter.
- **Prominent Latest Update & Audit History:** Request detail modal surfaces the latest update (plus Decline/Withdrawal reason) and default-open immutable history recording date, editor, role, before → after changes, and explanation.
- **AI Feature Request Assistant:** Uses OpenRouter (`OPENROUTER_API_KEY`) or a built-in local fallback. Handles casual greetings (`Hi`, `Hello`, `Test`) without burning follow-ups, checks similar existing requests, and drafts structured briefs. Product Managers see a clear **PM Preview** mode (`1 Test intake → 2 Clarify → 3 Preview & Copy Brief`) with a dismissible info banner.
- **Analytics Dashboard, PRD §8 Targets & Weekly Digest:** Tracks timing coverage, reason coverage, schedule shifts, upcoming reviews, persisted **Launch Baselines & Success Targets** (`GET`/`PATCH /api/analytics/targets`), and one-click **Weekly Update Digest** (copy, Markdown download, optional `DIGEST_WEBHOOK_URL`).
- **Interactive Quick Tour:** Built-in role-specific walkthrough showcasing Dashboard, submission, AI Assistant, Board, Timeline, Request Details, and **In-App & Email Notifications** (with animated toggle preview).
- **Treesyt Branding:** Uses `/treesyt-logo.png`, `src/app/icon.png` favicon, **Vitara / Request Tracker** lockup, and light/dark Treesyt green palettes (`#159962` light / `#1ab373` dark).

---

## Architecture & Data Model

### Dual SQLite Databases (`node:sqlite`, Schema v15)
- **Production:** `${DATA_DIR}/request-tracker.db` (defaults to `./data/request-tracker.db`; mount `/data` volume on Railway).
- **Demo Sandbox:** `${DATA_DIR}/request-tracker-demo.db` (auto-seeded with realistic requests).
- **Attachments:** `${DATA_DIR}/uploads/` (production) and `${DATA_DIR}/uploads-demo/` (demo).
- **Key Tables:** `requests`, `request_updates`, `notifications`, `users` (includes `email_notifications_enabled`), `sessions`, `conversation_messages`, `request_attachments`, `app_meta`.

### API Routes (`src/app/api/`)
- **Auth:** `google`, `google/callback`, `demo`, `me`, `logout` *(plus server-only `login` & `register` domain-locked endpoints)*
- **Requests:** `GET`/`POST /api/requests`, `PATCH /api/requests/[id]`, `POST /api/requests/[id]/withdraw`, `POST /api/requests/[id]/attachments`, `GET`/`DELETE /api/requests/[id]/attachments/[attachmentId]`
- **AI Assistant:** `POST /api/chat/start`, `POST /api/chat/send`, `POST /api/chat/submit`, `GET /api/chat/[conversationId]`
- **Notifications:** `GET`/`PATCH`/`POST /api/notifications` *(fetch alerts, mark read, toggle requester email preference, send requester test email)*
- **Analytics & Digest:** `GET`/`PATCH /api/analytics/targets`, `GET`/`POST /api/digest`
- **Admin & Sandbox:** `GET /api/users`, `PATCH /api/users/[id]`, `POST /api/reset` *(demo-only; blocked in production)*

---

## Environment Variables

Copy `.env.example` to `.env.local` for local development (or configure in **Railway → Variables**):

| Variable | Required | Description |
| --- | --- | --- |
| `ALLOWED_EMAIL_DOMAIN` | Yes | Organization domain lock for Google SSO (default: `vitara.ag`). |
| `NEXT_PUBLIC_APP_URL` | Yes | Canonical app URL used for Google OAuth callbacks and email **`View request`** links. |
| `GOOGLE_CLIENT_ID` | Yes (prod) | Google OAuth 2.0 Web Client ID. |
| `GOOGLE_CLIENT_SECRET` | Yes (prod) | Google OAuth 2.0 Web Client Secret. |
| `PRODUCT_ADMIN_EMAILS` | Optional | Comma-separated `@vitara.ag` emails granted Product Team access. |
| `SMTP_USER` | Optional | Gmail / Google Workspace email address for primary SMTP email delivery (e.g. `emmanuel@vitara.ag`). |
| `SMTP_PASS` | Optional | 16-character Google App Password for `SMTP_USER` (spaces are stripped automatically). |
| `SMTP_HOST` | Optional | SMTP host override (default: `smtp.gmail.com`). |
| `SMTP_PORT` | Optional | SMTP port override (default: `465`, SSL/TLS; auto-uses STARTTLS if non-465 unless `SMTP_SECURE` is set). |
| `RESEND_API_KEY` | Optional | Resend API key (`re_...`) fallback when SMTP credentials are not configured (requires a verified domain). |
| `EMAIL_FROM` | Optional | Sender display address (e.g. `Vitara Request Tracker <emmanuel@vitara.ag>`). Ignores `onboarding@resend.dev` when SMTP is active. |
| `OPENROUTER_API_KEY` | Optional | Enables LLM-powered AI Assistant (falls back to built-in local assistant when omitted). |
| `OPENROUTER_MODEL` | Optional | OpenRouter model ID (default: `openrouter/auto`). |
| `NOTIFICATION_WEBHOOK_URL` | Optional | Incoming webhook URL for non-blocking per-event Slack/Teams alerts (disabled in Demo Mode). |
| `DIGEST_WEBHOOK_URL` | Optional | Incoming webhook URL for 1-click Weekly Update Digest posting (simulated in Demo Mode). |
| `DATA_DIR` | Optional | Persistent directory for SQLite DBs and uploads (e.g. `/data` on Railway; defaults to `./data`). |
| `SEED_LEAD_REVIEW_REQUEST` | Optional | Opt-in one-time seed (`"true"`) to create the live `O1` lead review request if absent. |

---

## Quick Start & Verification

> **Runtime:** Node.js `22.13+` (built-in `node:sqlite`).

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run typecheck   # TypeScript strict check (tsc --noEmit)
npm test            # 23 unit, auth/DB isolation, & HTTP API integration tests
npm run build       # Production Next.js build
```

> **Note:** Stop `npm run dev` before running `npm run build` locally so `.next` isn't overwritten while the dev server is active.

---

## Deployment (Railway)

- **Builder:** Railpack (`RAILPACK_NODE_VERSION=22`), `npm run build`, `npm run start`.
- **Storage:** Mount a persistent Railway volume at `/data` and set `DATA_DIR=/data`.
- **Email delivery:** Set `SMTP_USER`, `SMTP_PASS` (Google App Password), `EMAIL_FROM`, and `NEXT_PUBLIC_APP_URL` in **Railway → Variables** (or verify a domain in **Resend → Domains** and set `RESEND_API_KEY` as fallback).
- **Deploy:**
  ```bash
  railway up --ci -m "Release summary"
  ```
