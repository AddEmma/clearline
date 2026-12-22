import type {
  ComplianceStatus,
  FieldChange,
  RequestStatus,
  TeamName,
  TimingType,
} from "./types";

export interface SeedUpdate {
  editorName: string;
  editorRole: string;
  actionType: "submitted" | "updated" | "declined" | "withdrawn";
  changes: FieldChange[];
  reason: string;
  createdAt: string;
}

export interface SeedRequest {
  id: string;
  title: string;
  problem: string;
  team: TeamName;
  requesterName: string;
  requesterId: string;
  source: string;
  status: RequestStatus;
  priority: string;
  roadmapLink: string | null;
  timingType: TimingType;
  timingLabel: string | null;
  timingEndDate: string | null;
  nextReviewLabel: string | null;
  nextReviewDate: string | null;
  complianceStatus: ComplianceStatus;
  complianceNote: string | null;
  latestUpdateSummary: string;
  latestUpdateAt: string;
  submittedAt: string;
  updatedAt: string;
  displacedById?: string | null;
  updates: SeedUpdate[];
}

export interface SeedNotification {
  requestId: string;
  recipientId: string;
  title: string;
  message: string;
  isRead: number;
  createdAt: string;
}

export const SEED_REQUESTS: SeedRequest[] = [
  {
    id: "L1",
    title: "Track inventory in one place from order to warehouse delivery",
    problem:
      "Stock counts are currently split across spreadsheets and separate apps. Teams have to re-type the same numbers, which leads to duplicate entries, missing items between dispatch and delivery, and hours of manual cleanup each week. We need one simple inventory view from the moment an order is placed until it arrives and is billed.",
    team: "Logistics",
    requesterName: "Joost Westerhout",
    requesterId: "logistics-joost",
    source: "Team request form",
    status: "In progress",
    priority: "Urgent (requested)",
    roadmapLink: "L1 · Unified inventory tracking",
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "review",
    complianceNote:
      "Needs review: Manual stock edits and transfers between warehouses require a simple audit check before launch.",
    latestUpdateSummary:
      "Development has started, but we still need to set a target launch date.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-04-30",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Joost Westerhout",
        editorRole: "Logistics Requester",
        actionType: "submitted",
        changes: [
          { field: "Status", from: "—", to: "Submitted" },
          { field: "Priority", from: "—", to: "Urgent (requested)" },
        ],
        reason: "Submitted to bring all warehouse stock tracking into one place.",
        createdAt: "2026-04-30",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Compliance check", from: "None", to: "Review needed" },
        ],
        reason:
          "Flagged manual stock edits and warehouse transfers for a quick audit check.",
        createdAt: "2026-09-18",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [{ field: "Status", from: "Planned", to: "In progress" }],
        reason:
          "Development has started, but we still need to set a target launch date.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "O5",
    title: "Require manager approval before creating large purchase orders",
    problem:
      "Right now, anyone can submit a follow-up purchase order even if an earlier order hasn't been checked in yet. Adding a quick manager approval step for orders over $5,000 will prevent costly mistakes and keep a clear paper trail.",
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Team request form",
    status: "In progress",
    priority: "Urgent (requested)",
    roadmapLink: "O5 · Manager approval for large purchase orders",
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Development is underway, but we still need to set a target launch date.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-02-23",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Rashida",
        editorRole: "Ops Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Requested to prevent mistakes on large orders over $5,000.",
        createdAt: "2026-02-23",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [{ field: "Status", from: "Planned", to: "In progress" }],
        reason:
          "Development is underway, but we still need to set a target launch date.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "L13",
    title: "Let warehouse managers approve incoming stock receipts",
    problem:
      "Currently, delivery drivers submit stock receipts instead of the warehouse managers who actually inspect the goods. Moving this step to warehouse managers will reduce errors and make responsibility clear.",
    team: "Logistics",
    requesterName: "Michael Kyei",
    requesterId: "logistics-michael",
    source: "Team request form",
    status: "Planned",
    priority: "Urgent (requested)",
    roadmapLink: "L13 · Warehouse manager receipt approvals",
    timingType: "estimate",
    timingLabel: "2 Nov 2026 – 13 Nov 2026",
    timingEndDate: "2026-11-13",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Originally estimated for early November. Needs a fresh check-in from Product.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-29",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Michael Kyei",
        editorRole: "Logistics Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Wrong role submits receipts today, causing confusion at the warehouse.",
        createdAt: "2026-09-29",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Planned" },
          {
            field: "Timing",
            from: "Not estimated",
            to: "Estimate: 2 Nov 2026 – 13 Nov 2026",
          },
        ],
        reason:
          "Originally estimated for early November. Needs a fresh check-in from Product.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "L7",
    title: "Live dashboard of current stock levels by warehouse",
    problem:
      "Operations and logistics staff currently combine multiple spreadsheets every week just to see what's in stock at each warehouse. A single live dashboard would let teams plan deliveries faster with fewer mistakes.",
    team: "Logistics",
    requesterName: "Michael Kyei",
    requesterId: "logistics-michael",
    source: "Team request form",
    status: "Planned",
    priority: "Urgent (requested)",
    roadmapLink: "L7 · Live warehouse stock dashboard",
    timingType: "estimate",
    timingLabel: "2 Nov 2026 – 27 Nov 2026",
    timingEndDate: "2026-11-27",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Originally estimated for November. Needs a fresh check-in from Product.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-28",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Michael Kyei",
        editorRole: "Logistics Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Needed to replace weekly manual stock spreadsheets.",
        createdAt: "2026-09-28",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Backlog", to: "Planned" },
          {
            field: "Timing",
            from: "Not estimated",
            to: "Estimate: 2 Nov 2026 – 27 Nov 2026",
          },
        ],
        reason:
          "Originally estimated for November. Needs a fresh check-in from Product.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "F4",
    title: "Pay suppliers directly by bank transfer or mobile money",
    problem:
      "Finance staff currently export payout lists and re-type every payment into separate bank portals. Letting teams send supplier payouts directly from the app via bank transfer or mobile money will save hours and prevent typing errors.",
    team: "Finance",
    requesterName: "Senyo Dordzi",
    requesterId: "finance-senyo",
    source: "Team request form",
    status: "Planned",
    priority: "Urgent (requested)",
    roadmapLink: "F4 · Direct supplier payouts",
    timingType: "estimate",
    timingLabel: "5 Oct 2026 – 16 Oct 2026",
    timingEndDate: "2026-10-16",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Originally estimated for mid-October. Needs a fresh check-in from Product.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-22",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Senyo Dordzi",
        editorRole: "Finance Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Saves time and avoids errors when paying suppliers.",
        createdAt: "2026-09-22",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Under review", to: "Planned" },
          {
            field: "Timing",
            from: "Not estimated",
            to: "Estimate: 5 Oct 2026 – 16 Oct 2026",
          },
        ],
        reason:
          "Originally estimated for mid-October. Needs a fresh check-in from Product.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "O6",
    title: "Send a daily alert when delivered items don't match the order",
    problem:
      "When the number of items shipped doesn't match what arrives at the warehouse, teams often don't notice until the end-of-week check. A daily alert lets supervisors spot shortages and fix them the very same day.",
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Team request form",
    status: "Planned",
    priority: "Critical",
    roadmapLink: "O6 · Daily delivery mismatch alert",
    timingType: "committed",
    timingLabel: "15 Jan 2027",
    timingEndDate: "2027-01-15",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Final design is approved and the team confirmed delivery for 15 Jan 2027.",
    latestUpdateAt: "2026-12-10",
    submittedAt: "2026-10-10",
    updatedAt: "2026-12-10",
    updates: [
      {
        editorName: "Rashida",
        editorRole: "Ops Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Helps supervisors catch missing items before the weekly close.",
        createdAt: "2026-10-10",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Planned" },
          { field: "Priority", from: "Not yet assigned", to: "Critical" },
          {
            field: "Timing",
            from: "Not estimated",
            to: "Committed: 15 Jan 2027",
          },
        ],
        reason:
          "Final design is approved and the team confirmed delivery for 15 Jan 2027.",
        createdAt: "2026-12-10",
      },
    ],
  },
  {
    id: "L14",
    title: "Auto-match weekly stock counts with finance spreadsheets",
    problem:
      "Staff spend about 6 hours every week matching warehouse stock counts with finance spreadsheets by hand. Small differences in dates or quantities create constant back-and-forth between Operations and Finance.",
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Team request form",
    status: "Planned",
    priority: "High",
    roadmapLink: "L14 · Automatic weekly stock matching",
    timingType: "estimate",
    timingLabel: "18 Jan 2027 – 29 Jan 2027",
    timingEndDate: "2027-01-29",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Moved from late November to late January so the urgent daily delivery alert (O6) could ship first.",
    latestUpdateAt: "2026-12-14",
    submittedAt: "2026-09-14",
    updatedAt: "2026-12-14",
    displacedById: "O6",
    updates: [
      {
        editorName: "Rashida",
        editorRole: "Ops Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Manual weekly matching currently takes 6 hours of staff time.",
        createdAt: "2026-09-14",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Planned" },
          { field: "Priority", from: "Not yet assigned", to: "High" },
          {
            field: "Timing",
            from: "Not estimated",
            to: "Estimate: 16 Nov 2026 – 27 Nov 2026",
          },
        ],
        reason: "Added to the initial schedule while finalizing team capacity.",
        createdAt: "2026-10-02",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          {
            field: "Timing",
            from: "Estimate: 16 Nov 2026 – 27 Nov 2026",
            to: "Estimate: 18 Jan 2027 – 29 Jan 2027",
          },
          {
            field: "Displaced by",
            from: "None",
            to: "O6",
          },
        ],
        reason:
          "Moved from late November to late January so the urgent daily delivery alert (O6) could ship first.",
        createdAt: "2026-12-14",
      },
    ],
  },
  {
    id: "L10",
    title: "Monthly delivery performance report (on-time rate & delays)",
    problem:
      "The logistics team currently builds monthly slide decks by hand to show average delivery times, on-time rates, shipping costs, and missing items per warehouse. An automatic report would give leadership clear numbers in one click.",
    team: "Logistics",
    requesterName: "Michael Kyei",
    requesterId: "logistics-michael",
    source: "Team request form",
    status: "Backlog",
    priority: "Urgent (requested)",
    roadmapLink: "L10 · Monthly delivery report",
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: "January 2027 planning",
    nextReviewDate: "2027-01-31",
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Saved in the backlog for future planning. No delivery date yet.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-28",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Michael Kyei",
        editorRole: "Logistics Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Requested to replace manual monthly slide decks.",
        createdAt: "2026-09-28",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Backlog" },
          {
            field: "Next review",
            from: "Not set",
            to: "January 2027 planning",
          },
        ],
        reason:
          "Saved in the backlog for future planning. No delivery date yet.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "F5",
    title: "Link supplier invoices directly to their purchase orders",
    problem:
      "Finance staff have to open two separate screens and match totals by hand to figure out which supplier invoice belongs to which purchase order. Linking them automatically will speed up monthly checks.",
    team: "Finance",
    requesterName: "Senyo Dordzi",
    requesterId: "finance-senyo",
    source: "Team request form",
    status: "Backlog",
    priority: "Not yet assigned",
    roadmapLink: "F5 · Invoice and order linking",
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: "January 2027 planning",
    nextReviewDate: "2027-01-31",
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Saved in the backlog for future planning. No delivery date yet.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-22",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Senyo Dordzi",
        editorRole: "Finance Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Makes monthly invoice checks much faster for Finance.",
        createdAt: "2026-09-22",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Backlog" },
          {
            field: "Next review",
            from: "Not set",
            to: "January 2027 planning",
          },
        ],
        reason:
          "Saved in the backlog for future planning. No delivery date yet.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "B2",
    title: "Allow seasonal price discounts for regional buyers",
    problem:
      "Business Development wants to apply approved seasonal discounts for specific regions without changing the company's standard base prices for everyone else.",
    team: "BD",
    requesterName: "Ama Mensah",
    requesterId: "bd-ama",
    source: "Stakeholder review",
    status: "Under review",
    priority: "Normal",
    roadmapLink: null,
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: "12 Jan 2027 review",
    nextReviewDate: "2027-01-12",
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Confirming discount approval rules with Finance before estimating effort.",
    latestUpdateAt: "2026-12-09",
    submittedAt: "2026-12-04",
    updatedAt: "2026-12-09",
    updates: [
      {
        editorName: "Ama Mensah",
        editorRole: "BD Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Needed ahead of seasonal buyer agreements next quarter.",
        createdAt: "2026-12-04",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Under review" },
          { field: "Priority", from: "Not yet assigned", to: "Normal" },
          { field: "Next review", from: "Not set", to: "12 Jan 2027 review" },
        ],
        reason:
          "Confirming discount approval rules with Finance before estimating effort.",
        createdAt: "2026-12-09",
      },
    ],
  },
  {
    id: "O8",
    title: "Upload shipping labels in bulk using a spreadsheet",
    problem:
      "Warehouse staff currently create shipping labels one by one during busy weeks. Letting them upload a single spreadsheet would save hours of repetitive typing.",
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Team request form",
    status: "Submitted",
    priority: "Not yet assigned",
    roadmapLink: null,
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: "8 Jan 2027 review",
    nextReviewDate: "2027-01-08",
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary: "Received and queued for the next weekly review.",
    latestUpdateAt: "2026-12-18",
    submittedAt: "2026-12-18",
    updatedAt: "2026-12-18",
    updates: [
      {
        editorName: "Rashida",
        editorRole: "Ops Requester",
        actionType: "submitted",
        changes: [
          { field: "Status", from: "—", to: "Submitted" },
          { field: "Next review", from: "—", to: "8 Jan 2027 review" },
        ],
        reason: "Submitted ahead of our busy January delivery season.",
        createdAt: "2026-12-18",
      },
    ],
  },
  {
    id: "L11",
    title: "Combine small deliveries into one shared box with a single label",
    problem:
      "Small partial deliveries used to be stored in separate boxes, wasting warehouse space and slowing down tracking. Combining them under one label keeps storage neat and easy to follow.",
    team: "Logistics",
    requesterName: "Michael Kyei",
    requesterId: "logistics-michael",
    source: "Team request form",
    status: "Done",
    priority: "High",
    roadmapLink: "L11 · Shared box labels",
    timingType: "delivered",
    timingLabel: "Delivered",
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "cleared",
    complianceNote:
      "Approved: Each individual order stays fully traceable inside the shared box record.",
    latestUpdateSummary: "Completed and ready to use across all warehouses.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-28",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Michael Kyei",
        editorRole: "Logistics Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Helps reduce wasted storage space from half-empty boxes.",
        createdAt: "2026-09-28",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "In progress", to: "Done" },
          { field: "Timing", from: "Estimate", to: "Delivered" },
          { field: "Compliance check", from: "Review needed", to: "Cleared" },
        ],
        reason: "Completed and ready to use across all warehouses.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "O7",
    title: "Notify warehouse staff before a delivery truck arrives",
    problem:
      "Warehouse teams used to find out what was on a truck only when it pulled up to the gate. Sending an early notice with the item type, quantity, and driver lets staff get ready in advance.",
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Team request form",
    status: "Done",
    priority: "High",
    roadmapLink: "O7 · Advance delivery notice",
    timingType: "delivered",
    timingLabel: "Delivered",
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary: "Completed and now live for all warehouse teams.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-02-24",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Rashida",
        editorRole: "Ops Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Gives warehouse teams time to prepare loading bays.",
        createdAt: "2026-02-24",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "In progress", to: "Done" },
          { field: "Timing", from: "Estimate", to: "Delivered" },
        ],
        reason: "Completed and now live for all warehouse teams.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "F8",
    title: "Automatically export personal ID numbers to a shared Google Sheet",
    problem:
      "Finance asked for a nightly export that copies personal ID numbers into a shared Google Sheet so they could double-check payout logs outside the main app.",
    team: "Finance",
    requesterName: "Senyo Dordzi",
    requesterId: "finance-senyo",
    source: "Team request form",
    status: "Declined",
    priority: "Not yet assigned",
    roadmapLink: null,
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "blocked",
    complianceNote:
      "Blocked: Sharing personal ID numbers in an external spreadsheet breaks our privacy policy. Use anonymous reference codes inside the app instead.",
    latestUpdateSummary:
      "Declined due to privacy rules — personal ID numbers cannot be exported to shared spreadsheets.",
    latestUpdateAt: "2026-11-18",
    submittedAt: "2026-11-12",
    updatedAt: "2026-11-18",
    updates: [
      {
        editorName: "Senyo Dordzi",
        editorRole: "Finance Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Intended to speed up checking payment exceptions.",
        createdAt: "2026-11-12",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "declined",
        changes: [
          { field: "Status", from: "Submitted", to: "Declined" },
          { field: "Compliance check", from: "None", to: "Blocked" },
        ],
        reason:
          "Declined due to privacy rules — personal ID numbers cannot be exported to shared spreadsheets. Use anonymous reference codes inside the app instead.",
        createdAt: "2026-11-18",
      },
    ],
  },
  {
    id: "B1",
    title: "Download printable PDF invoices for offline field staff",
    problem:
      "Field staff occasionally asked for printable PDF invoices to use when working in areas without mobile signal.",
    team: "BD",
    requesterName: "Ama Mensah",
    requesterId: "bd-ama",
    source: "Team request form",
    status: "Withdrawn",
    priority: "Low",
    roadmapLink: null,
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Withdrawn because the team switched to mobile receipts, so PDF exports are no longer needed.",
    latestUpdateAt: "2026-11-25",
    submittedAt: "2026-11-03",
    updatedAt: "2026-11-25",
    updates: [
      {
        editorName: "Ama Mensah",
        editorRole: "BD Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Requested as a backup option for offline field visits.",
        createdAt: "2026-11-03",
      },
      {
        editorName: "Ama Mensah",
        editorRole: "BD Requester",
        actionType: "withdrawn",
        changes: [{ field: "Status", from: "Backlog", to: "Withdrawn" }],
        reason:
          "Withdrawn because the team switched to mobile receipts, so PDF exports are no longer needed.",
        createdAt: "2026-11-25",
      },
    ],
  },
];

export const SEED_NOTIFICATIONS: SeedNotification[] = [
  {
    requestId: "L14",
    recipientId: "ops-rashida",
    title: "L14 moved to late January",
    message:
      "Sarah Chen updated the estimate to 18 Jan 2027 – 29 Jan 2027 so the urgent daily delivery alert (O6) could ship first.",
    isRead: 0,
    createdAt: "2026-12-14",
  },
  {
    requestId: "O6",
    recipientId: "ops-rashida",
    title: "O6 delivery date confirmed",
    message:
      "Sarah Chen confirmed a delivery date of 15 Jan 2027 for your daily delivery mismatch alert request.",
    isRead: 0,
    createdAt: "2026-12-10",
  },
];
