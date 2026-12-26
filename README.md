# Vitara — Request Tracker

A full-stack internal **Request Tracking & Honest Timing** web application branded with the **Treesyt** theme (`#1AB373`) and built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS 4**, a **hybrid PostgreSQL (Neon) + isolated SQLite (`node:sqlite`)** database layer, and a **multi-provider AI layer** (**Google Gemini**, **Neon AI Gateway**, **OpenRouter**, **OpenAI**, plus an offline grounded fallback).

Every department requester can answer three questions without chasing the Product Team:
1. **Was my request logged?**
2. **What is happening with it?**
3. **When should I expect it — or the next decision about it?**

---

## How It Works

### 1. Sign-In, Onboarding, Deep-Links & Security
- **Production Auth:** Google Workspace SSO strictly locked to `@vitara.ag` (configurable via `ALLOWED_EMAIL_DOMAIN`).
  - First-time department users pick their department once (`Ops`, `Logistics`, `Finance`, `BD`, or `HR`); returning users keep their saved department and role across logins.
  - `PRODUCT_ADMIN_EMAILS` (`benjamina@vitara.ag`, `emmanuel@vitara.ag`) unlock **Product Manager** access. (`emmanuel@vitara.ag` gets the department picker on Google Sign-In to switch between PM and requester testing; other PM admins route straight to the Product Team workspace.)
  - Legacy password auth endpoints (`/api/auth/login` & `/api/auth/register`) are **disabled by default** (`ALLOW_PASSWORD_AUTH=false`), paired with per-endpoint rate limiting and HTTP security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and `Strict-Transport-Security` in production).
- **Deep-Link Preservation:** Clicking **`View request <ID>`** from an email (`/?request=O1`) while signed out preserves the target path through Google OAuth (`cl_oauth_next` `httpOnly` cookie, validated against open redirects) and opens the request detail modal automatically after sign-in. Matching is case-insensitive and surfaces clear not-found / out-of-scope feedback.
- **Isolated Demo Sandbox:** Click **Demo** on `/login` to enter an always-isolated SQLite database (`data/request-tracker-demo.db`) completely separated from production PostgreSQL. Demo sessions cannot mutate production users, reset production data, trigger external webhooks, or send real emails.

### 2. Request Lifecycle, Triage & Tripartite Group Chat
1. **Submit (Department Requesters only):** Submit via the guided **New Request** modal (minimal-friction **Feature Request** or 3-step **Data Export Request** with confidentiality acknowledgements and optional file attachments) or the conversational **AI Feature Request Assistant**. Product Managers and Stakeholders cannot submit requests on someone else's behalf.
2. **Triage & Update (Product Team):** Open any request to set lifecycle status (`Submitted`, `Under review`, `Backlog`, `Planned`, `In progress`, `Done`, `Declined`, `Withdrawn`), priority, developer/release stage, compliance screening, **honest timing**, displacement links (`displacedById`), and a **mandatory audit reason** for every change.
3. **Collaborate in Tripartite Request Chat (`@VitaraAI`):** Inside each request's **Group Chat** tab, the **Requester**, **Product / Engineering**, and **`@VitaraAI`** (grounded 3rd participant) collaborate with an `@` mention picker, file attachments, and tracked follow-up resolution. AI replies quote exact status and timing and strictly refuse to invent ETAs.
4. **Track & Audit (All Roles):** Opens on the **Board** view by default, with quick switching to **List**, **Timeline**, and **Dashboard**. The **Timing Journey Strip** visualizes every schedule shift, commitment upgrade, and displacement link. Requesters can withdraw their own open requests with a required reason; all history is retained.

### 3. Notifications (In-App + Requester-Only Email + Optional Webhook)
- **In-App Bell Alerts:** Real-time alerts (refreshing on focus, visibility change, and every 45s) for **Product Team** (new submissions & withdrawals) and **Requesters** (material status, timing, dev stage, follow-up, decline, and Live updates).
- **Email Notifications (Requesters Only):** Controlled by `EMAIL_PROVIDER` (default: `auto`), preferring HTTPS APIs that work on Railway without blocked SMTP ports:
  1. **Brevo HTTPS** (`BREVO_API_KEY`, `BREVO_FROM`) — primary, zero-DNS single-sender verification.
  2. **Resend HTTPS** (`RESEND_API_KEY`, `RESEND_FROM`) — requires a verified DNS domain.
  3. **Gmail / Google Workspace SMTP** (`nodemailer`, `SMTP_USER` + `SMTP_PASS` App Password, defaulting to `smtp.gmail.com:465`) — fallback.
  - Sent **strictly to department requesters** (`role = 'requester'`) on `updated`, `declined`, `live`, and `followup` events — Product Team and Stakeholders are never emailed (`submitted` and `withdrawn` stay in-app).
  - Includes the **Vitara / Request Tracker** header, status pill, Department / Status / Timing / Latest update summary table, and a Treesyt green **`View request <ID>`** button.
  - Per-user **Email notifications** On/Off toggle (ON by default, persisted in `users.email_notifications_enabled`) and a 1-click **`Send test email`** button inside the bell menu for real requester accounts.
  - Completely disabled in **Demo Mode**.
- **Optional External Webhook:** Setting `NOTIFICATION_WEBHOOK_URL` sends non-blocking JSON alerts (Slack, Teams, or generic incoming webhook) on submissions, updates, declines, withdrawals, and Live releases (disabled in Demo Mode).

---

## Roles & Visibility

| Role | Scope | Capabilities |
| --- | --- | --- |
| **Department Requester** | Own department only (`Ops`, `Logistics`, `Finance`, `BD`, `HR`) | Submit Feature & Data Export requests, use the AI Assistant, attach files, collaborate in the `@VitaraAI` Group Chat, track progress across 7 clear stages, manage email notification preference / test email, and withdraw own open requests. |
| **Stakeholder / Lead** | All departments (**read-only**) | Inspect all 8 statuses, distinguish `Under review` vs. `Planned`, view audience-scoped Dashboard, Timing Journey & Weekly Digest, and audit timing changes without write, admin, chat-mutation, or email-notification controls (enforced server-side with HTTP `403`). |
| **Product Team** | All departments | Full triage & prioritization, edit status/dev stage/timing/displacement links, set mandatory **Next review** dates when `Not estimated`, screen compliance, participate in `@VitaraAI` Group Chat, manage users & roles, export admin backups, edit PRD §8 targets, preview the AI Assistant (**Preview Mode** with dismissible banner & **Copy draft brief**), and share Weekly Digests. |

---

## Key Features

- **Default Board View (+ List & Timeline):** Opens straight to the **Board** (`Board` / `List` / `Timeline` tabs; explicit switches persist in `localStorage` under `vi-view-mode-v2`). Requesters see 6 chronological columns (`Review & Planned` displays explicit `Under review` / `Planned` pills on every card).
- **Honest Timing:**
  - **Not estimated** — requires an explicit **Next review** cycle or date when saving an open request.
  - **Estimate** — dashed-border provisional date window that can shift when priorities change.
  - **Committed** — solid green pill with shield icon, enforced server-side for **Planned** or **In progress** requests only.
  - **Delivered** — calm completed label for **Done / Live** requests.
- **Timing Journey Strip & Displacement Links:** Visual timeline (`src/lib/timingJourney.ts`, `src/components/TimingJourneyStrip.tsx`) inside each request detail view tracking estimate shifts, commitment upgrades, and explicit `displacedById` links (UC2).
- **Automatic `Needs update` Flagging:** Open requests missing a review date, or whose review/estimate/committed date has passed, automatically surface an amber badge and filter.
- **Prominent Latest Update & Audit History:** Request detail modal surfaces the latest update (plus Decline/Withdrawal reason) and default-open immutable history recording date, editor, role, before → after changes, and explanation.
- **Tripartite Request Group Chat (`@VitaraAI`):** Built-in 3-way thread (`src/lib/requestChat.ts`, `src/components/RequestChatPanel.tsx`) with `@` mention picker (excluding the current user), rich AI card formatting, file attachments, follow-up resolution flags, and strict Honest Timing enforcement so AI never invents ETAs.
- **Multi-Provider AI Feature Request Assistant:** Powered by `src/lib/llm.ts`, auto-detecting providers in order: **Google Gemini** (`@google/genai`, default `gemini-3.5-flash-lite` with automatic failover to `gemini-3.1-flash-lite` / `gemini-3.8-flash` and per-model cooldowns) → **Neon AI Gateway** → **OpenRouter** → **OpenAI** → built-in offline grounded fallback. Handles casual greetings without burning follow-ups, asks clarifying questions on brief inputs, reduces false-positive comparisons against existing requests, drafts structured **Problem / End Goal / Current Workflow** briefs, and offers **PM Preview Mode** (`1 Test intake → 2 Clarify → 3 Preview & Copy Brief`).
- **Audience-Scoped Insights Dashboard, PRD §8 Targets & Weekly Digest:** Tracks timing coverage, reason coverage, schedule shifts, upcoming reviews, persisted **Launch Baselines & Success Targets** (`GET`/`PATCH /api/analytics/targets`), and one-click **Weekly Update Digest** (copy, Markdown download, optional `DIGEST_WEBHOOK_URL`).
- **Interactive Quick Tour:** Built-in role-specific walkthrough with natural AI voiceover narration and mute toggle (`public/tour-audio/*.mp3`), covering Dashboard, submission, AI Assistant, Board, Timeline, Request Details, and **In-App & Email Notifications**.
- **Treesyt Branding:** Vector interlocking **`RT` monogram** (`src/components/BrandLogo.tsx`, `src/app/icon.svg`), **Vitara / Request Tracker** lockup, and light/dark Treesyt green palettes (`#159962` light / `#1ab373` dark).

---

## Architecture & Data Model

### Hybrid PostgreSQL + SQLite Architecture (`src/lib/dbClient.ts`, Schema v18)
- **Production (`DATABASE_URL` set):** PostgreSQL via `pg` (recommended: **Neon** managed PostgreSQL), storing all application tables plus DB-backed attachments (`BYTEA` in `request_attachments`). Includes automatic one-shot SQLite → PostgreSQL cutover migration (`src/lib/migrateSqlite.ts`) and a manual CLI script (`npm run migrate:pg`). When `DATABASE_URL` is omitted, local dev and tests fall back to `${DATA_DIR}/request-tracker.db` (SQLite via built-in `node:sqlite`).
- **Demo Sandbox (always isolated SQLite):** `${DATA_DIR}/request-tracker-demo.db` + `${DATA_DIR}/uploads-demo/`, completely separated from production PostgreSQL.
- **Key Tables (9):** `requests`, `request_updates`, `request_messages`, `request_attachments`, `notifications`, `users` (includes `email_notifications_enabled`), `sessions`, `conversation_messages`, `app_meta`.

### API Routes (`src/app/api/`, 24 route handlers)
- **Auth:** `google`, `google/callback`, `demo`, `me`, `logout` *(plus `login` & `register`, disabled unless `ALLOW_PASSWORD_AUTH=true`)*
- **Requests & Collaboration:** `GET`/`POST /api/requests`, `PATCH /api/requests/[id]`, `POST /api/requests/[id]/withdraw`, `POST /api/requests/[id]/attachments`, `GET`/`DELETE /api/requests/[id]/attachments/[attachmentId]`, `GET`/`POST`/`PATCH /api/requests/[id]/messages` *(Tripartite Group Chat & follow-up resolution)*
- **AI Intake Assistant:** `POST /api/chat/start`, `POST /api/chat/send`, `POST /api/chat/submit`, `GET /api/chat/[conversationId]`
- **Notifications:** `GET`/`PATCH`/`POST /api/notifications` *(fetch alerts, mark read, toggle requester email preference, send requester test email)*
- **Analytics & Digest:** `GET`/`PATCH /api/analytics/targets`, `GET`/`POST /api/digest`
- **Admin & Sandbox:** `GET /api/users`, `PATCH /api/users/[id]`, `GET /api/admin/backup` *(admin JSON backup)*, `POST /api/reset` *(demo-only; blocked in production)*

---

## Environment Variables

Copy `.env.example` to `.env.local` for local development (or configure in **Railway → Variables**):

| Category | Variable | Required | Description |
| --- | --- | --- | --- |
| **Auth** | `ALLOWED_EMAIL_DOMAIN` | Yes | Organization domain lock for Google SSO (default: `vitara.ag`). |
| | `NEXT_PUBLIC_APP_URL` | Yes | Canonical app URL used for Google OAuth callbacks and email **`View request`** links. |
| | `GOOGLE_CLIENT_ID` | Yes (prod) | Google OAuth 2.0 Web Client ID. |
| | `GOOGLE_CLIENT_SECRET` | Yes (prod) | Google OAuth 2.0 Web Client Secret. |
| | `PRODUCT_ADMIN_EMAILS` | Optional | Comma-separated `@vitara.ag` emails granted Product Team access. |
| | `ALLOW_PASSWORD_AUTH` | Optional | Legacy password auth switch (default `false`; Google SSO + Demo Mode only). |
| **Database** | `DATABASE_URL` | Recommended (prod) | PostgreSQL connection string (recommended: Neon). Falls back to SQLite when omitted. |
| | `DATABASE_SSL` | Optional | SSL override (`true` \| `false`; auto-detected for Neon, Supabase, `sslmode=require`). |
| | `DATA_DIR` | Optional | Persistent directory for SQLite DBs & demo uploads (e.g. `/data` on Railway; defaults to `./data`). |
| | `SEED_DEMO_DATA` | Optional | Set `"true"` to seed sample requests into the database when empty. |
| | `SEED_LEAD_REVIEW_REQUEST` | Optional | Opt-in one-time seed (`"true"`) to create the live `O1` lead review request if absent. |
| **AI Providers** | `AI_PROVIDER` | Optional | `auto` (default: `gemini` → `neon` → `openrouter` → `openai`) \| `gemini` \| `neon` \| `openrouter` \| `openai`. |
| | `GEMINI_API_KEY` | Recommended | Google Gemini API key (`@google/genai`). |
| | `GEMINI_MODEL` | Optional | Gemini model override (code default: `gemini-3.5-flash-lite`; `.env.example`: `gemini-3.8-flash`). |
| | `NEON_AI_GATEWAY_BASE_URL` | Optional | Neon AI Gateway base URL. |
| | `NEON_AI_GATEWAY_TOKEN` | Optional | Neon AI Gateway bearer token. |
| | `NEON_AI_GATEWAY_MODEL` | Optional | Neon AI Gateway model ID (default: `databricks-claude-sonnet-4`). |
| | `OPENROUTER_API_KEY` | Optional | OpenRouter API key. |
| | `OPENROUTER_MODEL` | Optional | OpenRouter model ID (default: `openrouter/auto`). |
| | `OPENAI_API_KEY` | Optional | OpenAI API key. |
| | `OPENAI_MODEL` | Optional | OpenAI model ID (default: `gpt-4o-mini`). |
| **Email** | `EMAIL_PROVIDER` | Optional | `auto` (default: `brevo` → `resend` → `smtp`) \| `brevo` \| `resend` \| `smtp`. |
| | `BREVO_API_KEY` | Recommended | Brevo HTTPS API key (zero-DNS single-sender verification). |
| | `BREVO_FROM` | Optional | Sender display address for Brevo. |
| | `RESEND_API_KEY` | Optional | Resend HTTPS API key (requires verified DNS domain). |
| | `RESEND_FROM` | Optional | Sender display address for Resend. |
| | `SMTP_USER` / `SMTP_PASS` | Optional | Gmail / Google Workspace email & 16-char App Password fallback. |
| | `SMTP_HOST` / `SMTP_PORT` | Optional | SMTP host/port overrides (default: `smtp.gmail.com` / `465`). |
| | `EMAIL_FROM` | Optional | Shared sender display address fallback. |
| **Webhooks** | `NOTIFICATION_WEBHOOK_URL` | Optional | Incoming webhook URL for non-blocking per-event Slack/Teams alerts (disabled in Demo Mode). |
| | `DIGEST_WEBHOOK_URL` | Optional | Incoming webhook URL for 1-click Weekly Update Digest posting (simulated in Demo Mode). |

---

## Quick Start, Verification & Scripts

> **Runtime:** Node.js `22.13+` (built-in `node:sqlite`).

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run typecheck    # TypeScript strict check (tsc --noEmit)
npm test             # 40 unit, timing journey, auth/DB isolation, markdown & API tests (8 suites)
npm run test:e2e     # End-to-end Playwright suite (tests/e2e/playwright.e2e.mjs)
npm run build        # Production Next.js build
npm run migrate:pg   # Manual SQLite -> PostgreSQL migration script
npm run record:tour  # Re-record interactive tour video
```

> **Note:** Stop `npm run dev` before running `npm run build` locally so `.next` isn't overwritten while the dev server is active.

### Executive Walkthrough Deck
A 6-slide reviewer presentation is included at `docs/Vitara-Request-Tracker-Walkthrough.pptx`, built from live Demo Mode UI captures:
- `scripts/capture-walkthrough-screenshots.mjs` — captures 2× Retina Demo Mode screenshots & vector logo PNG.
- `scripts/generate-walkthrough-ppt.py` — generates and verifies the 6-slide `.pptx` (`python scripts/generate-walkthrough-ppt.py --verify`).

---

## Deployment (Railway + Neon)

- **Builder:** Railpack (`RAILPACK_NODE_VERSION=22`), `npm run build`, `npm run start`.
- **Database & Storage:** Set `DATABASE_URL` to your **Neon managed PostgreSQL** connection string for persistent production data and `BYTEA` attachments. Mount a persistent Railway volume at `/data` and set `DATA_DIR=/data` for the isolated Demo Mode SQLite database and uploads.
- **Email delivery:** Railway Hobby/Trial plans block outbound SMTP ports `465`/`587`. Configure **Brevo HTTPS** (`BREVO_API_KEY`, `BREVO_FROM`) or **Resend HTTPS** (`RESEND_API_KEY`, `RESEND_FROM`) alongside `NEXT_PUBLIC_APP_URL` in **Railway → Variables**; keep Gmail SMTP only as a local/non-blocked fallback.
- **AI assistant:** Set `GEMINI_API_KEY` (recommended) or any supported provider key (`NEON_AI_GATEWAY_*`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY`).
- **Deploy:**
  ```bash
  railway up --ci -m "Release summary"
  ```
