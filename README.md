# Vitara Requests — Request Tracker

A clean, full-stack **Request Tracking** web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **SQLite** (`node:sqlite` — zero native addon setup).

Every requester can answer three questions without asking the product team:
1. **Was my request logged?**
2. **What is happening with it?**
3. **When should I expect it — or the next decision about it?**

---

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The SQLite database is created and auto-seeded automatically at `data/request-tracker.db` on the first request. Use the **Reset demo data** button in the top bar at any time to restore the 15 sample requests, histories, and notifications.

> **Runtime:** Requires Node.js 22.5+ (uses built-in `node:sqlite`).

---

## Key Features & PRD Alignment

- **Honest Timing (Visually Distinct):**
  - **Not estimated** — muted pill paired with a **Next review** cycle/date (never invents a fake ETA).
  - **Estimate** — dashed-border pill signalling a provisional window that can shift when priorities change.
  - **Committed** — distinct solid green pill with check icon, enforced by the API to only be allowed for **Planned** or **In progress** requests (never **Backlog** or **Submitted**).
  - **Delivered** — calm label for **Done** requests.
- **Automatic `Update needed` Flagging:** Open requests with no estimate and no next review date, or whose estimate/review/committed date has passed, automatically surface an amber **Update needed** badge and a dedicated filter pill.
- **Immutable Audit History & Notifications:** Every submission, Product Team update, decline, and withdrawal records the **date, editor, role, before → after field changes, and explanation**. Material updates automatically generate requester notifications in the bell menu.
- **Non-Destructive Withdrawal & Decline:** Withdrawn and Declined items stay searchable and visible with their reasons so they are never silently lost or re-triaged.
- **Compliance Screening Hook:** Optional `Compliance check` flag (`Review needed`, `Cleared`, `Blocked`) with notes integrated into the request row and expanded detail view.
- **Editorial Dark & Light Modes:** Opens in the calm editorial dark theme by default, with a one-click **Dark / Light** toggle persisted to `localStorage`.
- **Deep Links & Responsive UI:** Multiple inline expandable rows can stay open simultaneously; each row has a **Copy link** button (`?request=ID`), and mobile screens switch cleanly to stacked cards.

---

## Testing All 4 PRD Use Cases (Role Switcher)

Use the **persona switcher** in the top navigation bar:

| Persona | Role | What to try |
| --- | --- | --- |
| **Rashida** | Ops Requester | Default view. Check unread bell notifications for `L14` & `O6`. Filter **My requests**, click **+ Submit request**, or open `O8` and click **Withdraw request** (**UC3**). |
| **Michael Kyei** | Logistics Requester | Inspect `L10` (**UC1** — Backlog with Next review date) or `L13` / `L7` (passed estimates flagged `Update needed`). |
| **Sarah Chen** | Product Team | Click any row → **Update status & timing** to move status, test **Committed** gating on Backlog, shift an estimate with a mandatory reason (**UC2**), or click **Decline** (**UC4** — see `F8`). |
| **David Osei** | Stakeholder / Lead | Read-only view across all teams to inspect what is planned vs. under review or backlog. |
