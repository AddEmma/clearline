import { CHAPTER_MS, type Keyframe, type TourChapter } from "./tourTypes";

function makeChapter(
  index: number,
  id: string,
  shortLabel: string,
  label: string,
  caption: string
): TourChapter {
  return {
    id,
    shortLabel,
    label,
    caption,
    startMs: index * CHAPTER_MS,
    endMs: (index + 1) * CHAPTER_MS,
  };
}

export const DEPT_CHAPTERS: readonly TourChapter[] = [
  makeChapter(
    0,
    "dept-dashboard",
    "Dashboard",
    "Dashboard Overview",
    "Start on your department Dashboard — KPI cards, scorecards, schedule health, and recent changes"
  ),
  makeChapter(
    1,
    "dept-submit",
    "New Request",
    "New Request",
    "Submit a Feature Request or 3-step Data Export Request with optional attachments — department is auto-assigned"
  ),
  makeChapter(
    2,
    "dept-ai",
    "AI Assistant",
    "AI Assistant",
    "Describe your need in plain words — AI checks similar requests and drafts a structured brief to review"
  ),
  makeChapter(
    3,
    "dept-requests-list",
    "Requests & Filters",
    "Requests & Filters",
    "Filter by status or request type, sort, search globally, and browse every request in List view"
  ),
  makeChapter(
    4,
    "dept-board",
    "Board View",
    "Board View (6 Columns)",
    "Switch to Board view to track progress across 6 columns (with clear Under review vs. Planned badges) and the retained Declined / Withdrawn strip"
  ),
  makeChapter(
    5,
    "dept-timeline",
    "Timeline View",
    "Timeline View",
    "Switch to Timeline view to see committed dates, estimates, next reviews, and overdue items around Today"
  ),
  makeChapter(
    6,
    "dept-details",
    "Details & Withdraw",
    "Details, Timing & Withdraw",
    "Open any request for its Timing Journey, specs, attachments, full History, Copy link, or Withdraw"
  ),
  makeChapter(
    7,
    "dept-guide",
    "Status Guide",
    "Status Guide",
    "Visit Status Guide anytime for team visibility rules, timing definitions, and all 7 lifecycle stages"
  ),
  makeChapter(
    8,
    "dept-workspace",
    "Notifications & Email",
    "In-App & Email Notifications",
    "Open the bell for real-time updates, toggle Email notifications or send a test email, search (/), switch to Dark mode, or collapse the sidebar"
  ),
];

export const PM_CHAPTERS: readonly TourChapter[] = [
  makeChapter(
    0,
    "pm-dashboard",
    "Dashboard",
    "Cross-Dept Dashboard",
    "Monitor all departments at once — clickable KPIs, scorecards, department breakdown, and schedule feeds"
  ),
  makeChapter(
    1,
    "pm-all-requests",
    "All Requests",
    "All Requests & Filters",
    "Filter across departments, all 8 statuses, and request types — sort, paginate, or click Review inline"
  ),
  makeChapter(
    2,
    "pm-board",
    "Board View",
    "Board View (6 Columns)",
    "Switch to Board view to manage Backlog through Closed across all teams — click column headers or pencil to triage"
  ),
  makeChapter(
    3,
    "pm-timeline",
    "Timeline View",
    "Timeline View",
    "Inspect Upcoming and Overdue dates around Today, spot dashed overdue connectors, and jump straight into Review"
  ),
  makeChapter(
    4,
    "pm-compliance",
    "Compliance",
    "Overview & Compliance",
    "Review specs, attachments, and Data Export checks — complete required Compliance Screening before moving work forward"
  ),
  makeChapter(
    5,
    "pm-triage",
    "Triage & Timing",
    "Review, Dev Stage & Timing",
    "Set status, priority, Developer/Release stage, Estimate or Committed dates, displacement, and a required audit reason"
  ),
  makeChapter(
    6,
    "pm-ai-guide",
    "AI & Guide",
    "AI Assistant & Status Guide",
    "Preview the department AI Assistant to see how teams draft briefs, and check Status Guide for stage mappings"
  ),
  makeChapter(
    7,
    "pm-workspace",
    "Search & Alerts",
    "Notifications & Workspace",
    "Search across all teams with (/), open in-app submission alerts from the Notifications bell, switch themes, or collapse the sidebar ([)"
  ),
  makeChapter(
    8,
    "pm-users",
    "Manage Users",
    "Manage Users & Account",
    "Open the Account menu to manage @vitara.ag user roles, departments, active access, or reset demo data"
  ),
];

// Coordinates are % of the exact 1280×720 virtual stage (scale always 1 so zero clipping).
// Sidebar = 0..20% width (collapsed 0..5%); Header = 0..7.8% height; Toolbar = ~19% height.
export const DEPT_KEYFRAMES: readonly (readonly Keyframe[])[] = [
  // 0: Dashboard Overview
  [
    { t: 0, x: 10, y: 24 },
    { t: 350, x: 10, y: 24, click: true },
    { t: 1300, x: 38, y: 28 },
    { t: 2500, x: 56, y: 50 },
    { t: 4000, x: 40, y: 42 },
    { t: 5600, x: 74, y: 54 },
    { t: 6800, x: 58, y: 44 },
  ],
  // 1: New Request
  [
    { t: 0, x: 48, y: 40 },
    { t: 600, x: 10, y: 13 },
    { t: 750, x: 10, y: 13, click: true },
    { t: 1500, x: 46, y: 46 },
    { t: 2600, x: 48, y: 60 },
    { t: 3450, x: 63, y: 24 },
    { t: 3600, x: 63, y: 24, click: true },
    { t: 4700, x: 54, y: 31 },
    { t: 4850, x: 54, y: 31, click: true },
    { t: 5300, x: 45, y: 56, click: true },
    { t: 6100, x: 68, y: 88, click: true },
    { t: 6800, x: 56, y: 46 },
  ],
  // 2: AI Assistant
  [
    { t: 0, x: 10, y: 34 },
    { t: 350, x: 10, y: 34, click: true },
    { t: 1600, x: 44, y: 56 },
    { t: 3100, x: 44, y: 74 },
    { t: 3300, x: 44, y: 74, click: true },
    { t: 4900, x: 52, y: 52 },
    { t: 6400, x: 42, y: 82 },
  ],
  // 3: Requests & Filters
  [
    { t: 0, x: 10, y: 29 },
    { t: 300, x: 10, y: 29, click: true },
    { t: 1600, x: 27, y: 20 },
    { t: 1800, x: 27, y: 20, click: true },
    { t: 3400, x: 40, y: 20 },
    { t: 3600, x: 40, y: 20, click: true },
    { t: 5200, x: 58, y: 20 },
    { t: 5400, x: 58, y: 20, click: true },
    { t: 6400, x: 76, y: 86 },
  ],
  // 4: Board View (6 Business Stages)
  [
    { t: 0, x: 87, y: 12.5 },
    { t: 350, x: 87, y: 12.5, click: true },
    { t: 2200, x: 64, y: 36 },
    { t: 2400, x: 96, y: 56, click: true },
    { t: 4500, x: 44, y: 86 },
    { t: 4700, x: 44, y: 86, click: true },
    { t: 6500, x: 52, y: 72 },
  ],
  // 5: Timeline View
  [
    { t: 0, x: 94, y: 12.5 },
    { t: 350, x: 94, y: 12.5, click: true },
    { t: 1800, x: 56, y: 34 },
    { t: 3400, x: 32, y: 28 },
    { t: 3600, x: 32, y: 28, click: true },
    { t: 5400, x: 62, y: 48 },
    { t: 6800, x: 54, y: 44 },
  ],
  // 6: Details, Timing Journey & Withdraw
  [
    { t: 0, x: 46, y: 42 },
    { t: 400, x: 46, y: 42, click: true },
    { t: 1500, x: 64, y: 46 },
    { t: 2300, x: 20, y: 74 },
    { t: 2500, x: 20, y: 74, click: true },
    { t: 4600, x: 84, y: 89 },
    { t: 4800, x: 84, y: 89, click: true },
    { t: 6600, x: 56, y: 54 },
  ],
  // 7: Status Guide
  [
    { t: 0, x: 10, y: 39 },
    { t: 350, x: 10, y: 39, click: true },
    { t: 1800, x: 48, y: 34 },
    { t: 3800, x: 56, y: 48 },
    { t: 5800, x: 50, y: 56 },
  ],
  // 8: In-App & Email Notifications, Search, Dark Mode & Collapse Sidebar
  [
    { t: 0, x: 92.8, y: 4 },
    { t: 400, x: 92.8, y: 4, click: true },
    { t: 1200, x: 93.5, y: 17.5 },
    { t: 1350, x: 93.5, y: 17.5, click: true },
    { t: 1950, x: 93.5, y: 17.5 },
    { t: 2050, x: 93.5, y: 17.5, click: true },
    { t: 2600, x: 91, y: 11.5 },
    { t: 2750, x: 91, y: 11.5, click: true },
    { t: 3500, x: 80, y: 4 },
    { t: 3600, x: 80, y: 4, click: true },
    { t: 4850, x: 96.5, y: 4 },
    { t: 5000, x: 96.5, y: 4, click: true },
    { t: 5800, x: 22.8, y: 4 },
    { t: 5950, x: 22.8, y: 4, click: true },
    { t: 6800, x: 42, y: 36 },
  ],
];

export const PM_KEYFRAMES: readonly (readonly Keyframe[])[] = [
  // 0: Cross-Dept Dashboard
  [
    { t: 0, x: 10, y: 14 },
    { t: 350, x: 10, y: 14, click: true },
    { t: 1350, x: 40, y: 28 },
    { t: 2500, x: 56, y: 46 },
    { t: 4000, x: 42, y: 44 },
    { t: 5700, x: 74, y: 54 },
    { t: 6800, x: 56, y: 44 },
  ],
  // 1: All Requests & Filters
  [
    { t: 0, x: 10, y: 19 },
    { t: 300, x: 10, y: 19, click: true },
    { t: 1500, x: 10, y: 47 },
    { t: 1650, x: 10, y: 47, click: true },
    { t: 3300, x: 27, y: 20 },
    { t: 3500, x: 27, y: 20, click: true },
    { t: 5150, x: 58, y: 20 },
    { t: 5300, x: 58, y: 20, click: true },
    { t: 6500, x: 76, y: 86 },
  ],
  // 2: Board View (6 PM Columns)
  [
    { t: 0, x: 87, y: 12.5 },
    { t: 350, x: 87, y: 12.5, click: true },
    { t: 3100, x: 96, y: 56 },
    { t: 3300, x: 96, y: 56, click: true },
    { t: 5400, x: 72, y: 38 },
    { t: 6600, x: 58, y: 48 },
  ],
  // 3: Timeline View
  [
    { t: 0, x: 94, y: 12.5 },
    { t: 350, x: 94, y: 12.5, click: true },
    { t: 1900, x: 56, y: 36 },
    { t: 3350, x: 38, y: 28 },
    { t: 3500, x: 38, y: 28, click: true },
    { t: 5400, x: 56, y: 46 },
    { t: 6700, x: 60, y: 44 },
  ],
  // 4: Overview & Compliance Screening
  [
    { t: 0, x: 46, y: 42 },
    { t: 350, x: 46, y: 42, click: true },
    { t: 2050, x: 88, y: 40 },
    { t: 2200, x: 88, y: 40, click: true },
    { t: 3450, x: 26, y: 48 },
    { t: 3600, x: 26, y: 48, click: true },
    { t: 4550, x: 24, y: 61 },
    { t: 4700, x: 24, y: 61, click: true },
    { t: 6500, x: 62, y: 50 },
  ],
  // 5: Triage: Status, Dev Stage, Timing & Reason
  [
    { t: 0, x: 24, y: 34 },
    { t: 700, x: 24, y: 34, click: true },
    { t: 2000, x: 26, y: 52 },
    { t: 3250, x: 34, y: 48 },
    { t: 3400, x: 34, y: 48, click: true },
    { t: 4600, x: 28, y: 68 },
    { t: 6200, x: 87, y: 89, click: true },
  ],
  // 6: AI Assistant & Status Guide
  [
    { t: 0, x: 10, y: 24 },
    { t: 300, x: 10, y: 24, click: true },
    { t: 1850, x: 48, y: 52 },
    { t: 3250, x: 10, y: 29 },
    { t: 3400, x: 10, y: 29, click: true },
    { t: 5200, x: 54, y: 50 },
    { t: 6700, x: 56, y: 48 },
  ],
  // 7: Notifications, Search, Dark Mode & Collapse Sidebar
  [
    { t: 0, x: 80, y: 4 },
    { t: 500, x: 80, y: 4, click: true },
    { t: 2350, x: 92.8, y: 4 },
    { t: 2500, x: 92.8, y: 4, click: true },
    { t: 3500, x: 89, y: 12 },
    { t: 3650, x: 89, y: 12, click: true },
    { t: 4350, x: 96.5, y: 4 },
    { t: 4500, x: 96.5, y: 4, click: true },
    { t: 5600, x: 22.8, y: 4 },
    { t: 5750, x: 22.8, y: 4, click: true },
    { t: 6800, x: 42, y: 36 },
  ],
  // 8: Account Menu & Manage Users Modal
  [
    { t: 0, x: 10, y: 92 },
    { t: 450, x: 10, y: 92, click: true },
    { t: 1850, x: 10, y: 74 },
    { t: 2000, x: 10, y: 74, click: true },
    { t: 4150, x: 60, y: 63 },
    { t: 4300, x: 60, y: 63, click: true },
    { t: 5800, x: 68, y: 63 },
  ],
];
