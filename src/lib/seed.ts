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
    title:
      "End-to-end inventory management in TreeSyt (bag-level QR, balances, transfers, reconciliation)",
    problem:
      "Vitara's inventory process is currently split across TreeSyt, Google Sheets, and finance reporting tools. This creates manual data entry, duplicate records, mismatches between outbound and inbound stock movements, unclear stock ownership by agent, and limited real-time visibility of stock by warehouse, commodity, agent, and bag. Finance and operations currently spend significant time resolving inconsistencies, while stock losses, non-standard bag weights, aggregator purchases, and warehouse transfers are difficult to trace accurately. The requested feature would solve the lack of a single, reliable inventory management flow inside TreeSyt, from sourcing request to warehouse inbound, transfer, dispatch, sale, and finance reconciliation.",
    team: "Logistics",
    requesterName: "Joost Westerhout",
    requesterId: "logistics-joost",
    source: "Team request form",
    status: "In progress",
    priority: "Requester scored P1",
    roadmapLink: "L1 · Complete inventory management system in TreeSyt",
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "review",
    complianceNote:
      "Review: A large inventory programme that also asks for stock adjustments and transfers between warehouses. Only those parts are a concern.",
    latestUpdateSummary:
      "Work has started according to the Q4 roadmap workbook (2 Oct 2026).",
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
          { field: "Priority", from: "—", to: "Requester scored P1" },
        ],
        reason: "Logged from team request form for Q4 roadmap consideration.",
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
          "Flagged stock adjustments and warehouse-to-warehouse transfer controls for compliance review.",
        createdAt: "2026-09-18",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [{ field: "Status", from: "Planned", to: "In progress" }],
        reason:
          "Work has started according to the Q4 roadmap workbook (2 Oct 2026).",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "O5",
    title:
      "Block new purchase requests until prior goods are handed over and inbound confirmed",
    problem:
      "Linking requests to confirmed inbound record will strengthen our control and audit trail, similar to enforcing a proper goods received.",
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Team request form",
    status: "In progress",
    priority: "Requester scored P1",
    roadmapLink:
      "O5 · Block new purchase request until previous goods are inbounded and mismatches resolved",
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Work has started according to the Q4 roadmap workbook (2 Oct 2026).",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-02-23",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Rashida",
        editorRole: "Ops Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Submitted to close audit gap on unconfirmed handovers.",
        createdAt: "2026-02-23",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [{ field: "Status", from: "Planned", to: "In progress" }],
        reason:
          "Work has started according to the Q4 roadmap workbook (2 Oct 2026).",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "L13",
    title: "PREs under inventory submitted by Inventory Officers, not agents",
    problem:
      "PREs under inventory should be submitted by Inventory Officers (Warehouse officers) instead of agents. The reason is that PREs submitted at this stage cover activities post stock receipt at the warehouse.",
    team: "Logistics",
    requesterName: "Michael Kyei",
    requesterId: "logistics-michael",
    source: "Team request form",
    status: "Planned",
    priority: "Requester scored P1",
    roadmapLink: "L01 · PREs under inventory should be submitted by Inventory Officers",
    timingType: "estimate",
    timingLabel: "Sprint S3, 2 Nov 2026 to 13 Nov 2026",
    timingEndDate: "2026-11-13",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Scheduled in sprint S3 in the Q4 roadmap workbook (2 Oct 2026). Not re-confirmed since.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-29",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Michael Kyei",
        editorRole: "Logistics Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Role mismatch creates confusion during warehouse intake.",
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
            to: "Estimate: Sprint S3, 2 Nov 2026 to 13 Nov 2026",
          },
        ],
        reason:
          "Scheduled in sprint S3 in the Q4 roadmap workbook (2 Oct 2026). Not re-confirmed since.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "L7",
    title:
      "Stock balances by warehouse, agent, commodity, weight and bag size",
    problem:
      "Operations and logistics teams need a single view of current stock balances broken down by warehouse, agent, commodity, weight, and bag size to avoid manual spreadsheet consolidation before dispatch.",
    team: "Logistics",
    requesterName: "Michael Kyei",
    requesterId: "logistics-michael",
    source: "Team request form",
    status: "Planned",
    priority: "Requester scored P1",
    roadmapLink: "L07 · Live stock balances across warehouses",
    timingType: "estimate",
    timingLabel: "Sprint S3 to S4, 2 Nov 2026 to 27 Nov 2026",
    timingEndDate: "2026-11-27",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Scheduled in sprint S3 to S4 in the Q4 roadmap workbook (2 Oct 2026). Not re-confirmed since.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-28",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Michael Kyei",
        editorRole: "Logistics Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Needed for weekly warehouse balance reporting.",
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
            to: "Estimate: Sprint S3 to S4, 2 Nov 2026 to 27 Nov 2026",
          },
        ],
        reason:
          "Scheduled in sprint S3 to S4 in the Q4 roadmap workbook (2 Oct 2026). Not re-confirmed since.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "F4",
    title:
      "T-Pay in Aggregator Purchases (bank or MoMo; T-Pay only for aggregator PREs)",
    problem:
      "T-Pay integration is needed inside Aggregator Purchases supporting bank or MoMo payouts, restricted strictly to aggregator PREs.",
    team: "Finance",
    requesterName: "Senyo Dordzi",
    requesterId: "finance-senyo",
    source: "Team request form",
    status: "Planned",
    priority: "Requester scored P1",
    roadmapLink:
      "F4 · T-Pay in Aggregator Purchases (bank or MoMo; T-Pay only for aggregator PRE)",
    timingType: "estimate",
    timingLabel: "Sprint S1, 5 Oct 2026 to 16 Oct 2026",
    timingEndDate: "2026-10-16",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Scheduled in sprint S1 in the Q4 roadmap workbook (2 Oct 2026). Not re-confirmed since.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-22",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Senyo Dordzi",
        editorRole: "Finance Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Eliminates manual payout reconciliation for aggregators.",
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
            to: "Estimate: Sprint S1, 5 Oct 2026 to 16 Oct 2026",
          },
        ],
        reason:
          "Scheduled in sprint S1 in the Q4 roadmap workbook (2 Oct 2026). Not re-confirmed since.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "O6",
    title: "Automated daily warehouse handover discrepancy alert",
    problem:
      "When outbound quantity recorded by dispatch does not match inbound confirmed at the warehouse, ops currently notices days later during weekly checks. A daily summary alert lets supervisors resolve mismatches the same day.",
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Team request form",
    status: "Planned",
    priority: "P1 — Critical",
    roadmapLink: "O6 · Daily handover discrepancy notification",
    timingType: "committed",
    timingLabel: "15 Jan 2027",
    timingEndDate: "2027-01-15",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Scope locked and engineering capacity confirmed for 15 Jan 2027 delivery.",
    latestUpdateAt: "2026-12-10",
    submittedAt: "2026-10-10",
    updatedAt: "2026-12-10",
    updates: [
      {
        editorName: "Rashida",
        editorRole: "Ops Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Needed to catch transit discrepancies before weekly close.",
        createdAt: "2026-10-10",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Planned" },
          { field: "Priority", from: "Not yet assigned", to: "P1 — Critical" },
          {
            field: "Timing",
            from: "Not estimated",
            to: "Committed: 15 Jan 2027",
          },
        ],
        reason:
          "Scope locked and engineering capacity confirmed for 15 Jan 2027 delivery.",
        createdAt: "2026-12-10",
      },
    ],
  },
  {
    id: "L14",
    title:
      "Improve inventory reconciliation across TreeSyt and finance sheets",
    problem:
      "Staff reconcile inventory manually across two sources every week. Differences in bag counts and valuation dates force repeated back-and-forth between Operations and Finance.",
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Team request form",
    status: "Planned",
    priority: "P2 — High",
    roadmapLink: "REQ-104 · Reconciliation workflow improvements",
    timingType: "estimate",
    timingLabel: "Q1 Sprint S2, 18 Jan 2027 to 29 Jan 2027",
    timingEndDate: "2027-01-29",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Shifted from Q4 Sprint S4 to Q1 Sprint S2 after urgent handover discrepancy alert (O6) took P1 engineering capacity.",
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
        reason: "Manual reconciliation currently takes 6 hours per week.",
        createdAt: "2026-09-14",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Planned" },
          { field: "Priority", from: "Not yet assigned", to: "P2 — High" },
          {
            field: "Timing",
            from: "Not estimated",
            to: "Estimate: Q4 Sprint S4, 16 Nov 2026 to 27 Nov 2026",
          },
        ],
        reason: "Included in initial Q4 roadmap estimate pending final sprint capacity.",
        createdAt: "2026-10-02",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          {
            field: "Timing",
            from: "Estimate: Q4 Sprint S4, 16 Nov 2026 to 27 Nov 2026",
            to: "Estimate: Q1 Sprint S2, 18 Jan 2027 to 29 Jan 2027",
          },
          {
            field: "Displaced by",
            from: "None",
            to: "O6",
          },
        ],
        reason:
          "Shifted from Q4 Sprint S4 to Q1 Sprint S2 after urgent handover discrepancy alert (O6) took P1 engineering capacity.",
        createdAt: "2026-12-14",
      },
    ],
  },
  {
    id: "L10",
    title:
      "Quarterly logistics KPI tracking (delivery days, on-time, PRC per bag, losses)",
    problem:
      "Quarterly KPI tracking for logistics team: average delivery days from Vitara's warehouse (5 days); on-time deliveries; average PRC per bag (GHS 85); total deliveries (kgs & MT); stock losses per warehouse.",
    team: "Logistics",
    requesterName: "Michael Kyei",
    requesterId: "logistics-michael",
    source: "Team request form",
    status: "Backlog",
    priority: "Requester scored P1",
    roadmapLink: "LG7 · Track processes and create KPIs",
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: "January 2027 planning",
    nextReviewDate: "2027-01-31",
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "In the roadmap workbook backlog. Kept for prioritisation; no delivery window agreed.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-28",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Michael Kyei",
        editorRole: "Logistics Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Requested to replace manual quarterly KPI slide decks.",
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
          "In the roadmap workbook backlog. Kept for prioritisation; no delivery window agreed.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "F5",
    title: "Link aggregator PREs to aggregator purchase requests",
    problem:
      "Finance cannot reliably trace which aggregator PRE belongs to which purchase request without opening separate records and matching amounts manually.",
    team: "Finance",
    requesterName: "Senyo Dordzi",
    requesterId: "finance-senyo",
    source: "Team request form",
    status: "Backlog",
    priority: "Not yet assigned",
    roadmapLink: "F5 · Aggregator PRE traceability",
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: "January 2027 planning",
    nextReviewDate: "2027-01-31",
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "In the roadmap workbook backlog. Kept for prioritisation; no delivery window agreed.",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-22",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Senyo Dordzi",
        editorRole: "Finance Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Speeds up monthly aggregator audit checks.",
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
          "In the roadmap workbook backlog. Kept for prioritisation; no delivery window agreed.",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "B2",
    title: "Regional buyer pricing tier overrides for seasonal contracts",
    problem:
      "Business Development needs the ability to apply approved regional pricing overrides during seasonal procurement campaigns without altering global base prices.",
    team: "BD",
    requesterName: "Ama Mensah",
    requesterId: "bd-ama",
    source: "Stakeholder review",
    status: "Under review",
    priority: "P3 — Normal",
    roadmapLink: null,
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: "12 Jan 2027 triage",
    nextReviewDate: "2027-01-12",
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Clarifying approval workflow rules with Finance before sizing the effort.",
    latestUpdateAt: "2026-12-09",
    submittedAt: "2026-12-04",
    updatedAt: "2026-12-09",
    updates: [
      {
        editorName: "Ama Mensah",
        editorRole: "BD Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Needed ahead of Q2 seasonal buyer agreements.",
        createdAt: "2026-12-04",
      },
      {
        editorName: "Sarah Chen",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Under review" },
          { field: "Priority", from: "Not yet assigned", to: "P3 — Normal" },
          { field: "Next review", from: "Not set", to: "12 Jan 2027 triage" },
        ],
        reason:
          "Clarifying approval workflow rules with Finance before sizing the effort.",
        createdAt: "2026-12-09",
      },
    ],
  },
  {
    id: "O8",
    title: "Bulk upload warehouse bag labels from CSV",
    problem:
      "Warehouse staff currently generate QR bag labels one batch at a time during peak intake days. Allowing a validated CSV upload would save hours during harvest surges.",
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
    nextReviewLabel: "8 Jan 2027 intake",
    nextReviewDate: "2027-01-08",
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary: "Received; queued for the next weekly intake review.",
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
          { field: "Next review", from: "—", to: "8 Jan 2027 intake" },
        ],
        reason: "Submitted ahead of the January harvest intake rush.",
        createdAt: "2026-12-18",
      },
    ],
  },
  {
    id: "L11",
    title: "Consolidate multiple farmer stock in one bag with a single code",
    problem:
      "Smallholder deliveries that partially fill a bag had to be stored separately, wasting bag capacity and complicating warehouse tracking.",
    team: "Logistics",
    requesterName: "Michael Kyei",
    requesterId: "logistics-michael",
    source: "Team request form",
    status: "Done",
    priority: "P2 — High",
    roadmapLink: "L11 · Multi-farmer consolidated bag QR",
    timingType: "delivered",
    timingLabel: "Delivered",
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "cleared",
    complianceNote:
      "Cleared: farmer-level weight attribution remains traceable on the consolidated bag record.",
    latestUpdateSummary:
      "Completed according to the Q4 roadmap workbook (2 Oct 2026).",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-09-28",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Michael Kyei",
        editorRole: "Logistics Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Reduces partial-bag wastage across collection centers.",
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
        reason:
          "Completed according to the Q4 roadmap workbook (2 Oct 2026).",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "O7",
    title: "Warehouse incoming-delivery notice (type, quantity, agent)",
    problem:
      "Warehouse teams received trucks without advance visibility into commodity type, expected quantity, or delivering agent, creating intake bottlenecks.",
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Team request form",
    status: "Done",
    priority: "P2 — High",
    roadmapLink: "O7 · Advance delivery notice",
    timingType: "delivered",
    timingLabel: "Delivered",
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Completed according to the Q4 roadmap workbook (2 Oct 2026).",
    latestUpdateAt: "2026-10-02",
    submittedAt: "2026-02-24",
    updatedAt: "2026-10-02",
    updates: [
      {
        editorName: "Rashida",
        editorRole: "Ops Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Gives warehouse officers advance notice to prepare bays.",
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
        reason:
          "Completed according to the Q4 roadmap workbook (2 Oct 2026).",
        createdAt: "2026-10-02",
      },
    ],
  },
  {
    id: "F8",
    title: "Auto-export raw farmer national ID numbers to external BI sheet",
    problem:
      "Finance requested an automatic nightly export containing raw farmer national ID numbers into a shared Google Sheet for ad-hoc cross-checking against payout logs.",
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
      "Blocked: Exporting unmasked national IDs to an external spreadsheet violates our data-handling rules. Use hashed farmer reference IDs inside TreeSyt instead.",
    latestUpdateSummary:
      "Declined under data-handling policy — raw national IDs cannot leave the core database. Retained for audit visibility.",
    latestUpdateAt: "2026-11-18",
    submittedAt: "2026-11-12",
    updatedAt: "2026-11-18",
    updates: [
      {
        editorName: "Senyo Dordzi",
        editorRole: "Finance Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Intended to speed up exception matching on payouts.",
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
          "Declined under data-handling policy — raw national IDs cannot leave the core database. Use anonymized farmer reference IDs instead.",
        createdAt: "2026-11-18",
      },
    ],
  },
  {
    id: "B1",
    title: "Legacy PDF invoice export for offline agents",
    problem:
      "Field agents occasionally asked for printable legacy PDF invoice templates when operating without mobile network coverage.",
    team: "BD",
    requesterName: "Ama Mensah",
    requesterId: "bd-ama",
    source: "Team request form",
    status: "Withdrawn",
    priority: "P4 — Low",
    roadmapLink: null,
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    latestUpdateSummary:
      "Team switched to mobile receipts in TreeSyt; PDF export no longer needed.",
    latestUpdateAt: "2026-11-25",
    submittedAt: "2026-11-03",
    updatedAt: "2026-11-25",
    updates: [
      {
        editorName: "Ama Mensah",
        editorRole: "BD Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Requested as a fallback for offline field receipts.",
        createdAt: "2026-11-03",
      },
      {
        editorName: "Ama Mensah",
        editorRole: "BD Requester",
        actionType: "withdrawn",
        changes: [{ field: "Status", from: "Backlog", to: "Withdrawn" }],
        reason:
          "Team switched to mobile receipts in TreeSyt; PDF export no longer needed.",
        createdAt: "2026-11-25",
      },
    ],
  },
];

export const SEED_NOTIFICATIONS: SeedNotification[] = [
  {
    requestId: "L14",
    recipientId: "ops-rashida",
    title: "L14 estimate shifted to Q1 Sprint S2",
    message:
      "Sarah Chen updated the estimate to 18 Jan 2027 – 29 Jan 2027 after urgent payment-audit work took priority.",
    isRead: 0,
    createdAt: "2026-12-14",
  },
  {
    requestId: "O6",
    recipientId: "ops-rashida",
    title: "O6 delivery date committed",
    message:
      "Sarah Chen confirmed a committed delivery date of 15 Jan 2027 for your handover discrepancy alert request.",
    isRead: 0,
    createdAt: "2026-12-10",
  },
];
