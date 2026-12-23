# Vitara Requests — Request Tracker

A full-stack **Request Tracking** web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **SQLite** (`node:sqlite` — zero native addon setup).

Every requester can answer three questions without asking the product team:
1. **Was my request logged?**
2. **What is happening with it?**
3. **When should I expect it — or the next decision about it?**

---

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **Runtime:** Requires Node.js 22.13+ (uses built-in `node:sqlite`).

### Authentication & Demo Sandbox

- **Production:** Google Workspace SSO restricted to `@vitara.ag` (configurable via `ALLOWED_EMAIL_DOMAIN`). Returning users keep their assigned department and role across sign-ins.
- **Demo Mode:** Click **Demo** on the login page to launch an isolated SQLite sandbox (`data/request-tracker-demo.db`) pre-seeded with realistic requests. Demo sessions cannot mutate production users or reset production data.

---

## Roles & Visibility

| Role | Scope | Capabilities |
| --- | --- | --- |
| **Department Requester** | Own department only (`Ops`, `Logistics`, `Finance`, `BD`, `HR`) | Submit Feature & Data Export requests, use the AI Assistant, attach files, track progress across 7 clear stages, and withdraw their own open requests. |
| **Stakeholder / Lead** | All departments (**read-only**) | Inspect all 8 PRD statuses, distinguish `Under review` vs. `Planned`, view Dashboard & Weekly Digest, and track timing changes without write/admin permissions. |
| **Product Team** | All departments | Full triage & prioritization, edit status/dev stage/timing, set or update **Next review** dates when `Not estimated`, screen compliance, manage users & roles, and send Weekly Digests. |

---

## Key Features & PRD Alignment

- **Honest Timing (Visually Distinct):**
  - **Not estimated** — neutral pill paired with an editable **Next review** cycle/date (never forces an invented delivery date).
  - **Estimate** — dashed-border pill signalling a provisional window that can shift when priorities change.
  - **Committed** — solid green pill with shield icon, enforced by the API to only be allowed for **Planned** or **In progress** requests.
  - **Delivered** — calm label for **Done** requests.
- **Automatic `Needs update` Flagging:** Open requests missing a review date, or whose review/estimate/committed date has passed, automatically surface an amber badge and filter.
- **Prominent Latest Update & Audit History:** The request detail modal prominently shows the latest update (and Decline/Withdrawal reason) alongside an immutable change history recording date, editor, role, before → after changes, and explanation.
- **Minimal-Friction Intake + Optional Details:** Feature requests require only a title and problem description (with optional outcome, reference model, consequences, requested timeline, and attachments). Data Export requests guide users through a 3-step scope & confidentiality acknowledgement flow.
- **AI Discovery Assistant:** Conversational intake assistant (OpenRouter or built-in local fallback) that checks for duplicate/related requests and drafts structured briefs for review. Product Managers see a clear **Preview Mode** banner explaining that other departments use this tool to submit requests (PMs can test & copy briefs, not submit).
- **Notifications & Per-Event Webhook (Optional):** In-app bell alerts (with focus & 45s refresh) plus an optional `NOTIFICATION_WEBHOOK_URL` for non-blocking Slack/Teams/generic webhook delivery on submissions, material updates, declines, withdrawals, and Live releases.
- **Launch Baselines & Success Targets:** Configurable pre-launch weekly follow-up baselines and target thresholds on the Dashboard (`GET`/`PATCH /api/analytics/targets`).
- **Multiple Views & Weekly Digest:** List (paginated), Board (6 PRD status columns for Product/Stakeholder; 6 chronological stage columns for Requesters with explicit `Under review` vs. `Planned` badges), Timeline, and Analytics Dashboard with one-click **Weekly Update Digest** (copy, Markdown download, and optional Slack/Teams webhook).

---

## Verification

```bash
npm run typecheck   # TypeScript strict check
npm test            # Automated unit & DB isolation tests
npm run build       # Production Next.js build
```
