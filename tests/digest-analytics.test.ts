import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeWorkspaceAnalytics } from "../src/lib/analytics.ts";
import {
  buildUpdateDigest,
  formatRequestStatusCard,
} from "../src/lib/digest.ts";
import type { RequestRecord } from "../src/lib/types.ts";

const TODAY = "2026-12-23";

const SAMPLE: RequestRecord[] = [
  {
    id: "O6",
    title: "Daily mismatch alert",
    problem: "Catch shortages earlier.",
    requestType: "feature",
    requestDetails: null,
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Feature request form",
    status: "Planned",
    priority: "Critical",
    roadmapLink: null,
    timingType: "committed",
    timingLabel: "15 Jan 2027",
    timingEndDate: "2027-01-15",
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "none",
    complianceNote: null,
    complianceScreenedBy: "Benjamina",
    complianceScreenedAt: "2026-12-10",
    latestUpdateSummary: "Committed for 15 Jan 2027.",
    latestUpdateAt: "2026-12-18",
    submittedAt: "2026-12-10",
    updatedAt: "2026-12-18",
    conversationId: null,
    submissionToken: null,
    discoveryDetails: null,
    devStage: "none",
    releasedAt: null,
    releaseNote: null,
    displacedById: null,
    needsUpdate: false,
    needsUpdateReason: null,
    updates: [
      {
        id: 1,
        requestId: "O6",
        editorName: "Benjamina",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          { field: "Status", from: "Submitted", to: "Planned" },
          {
            field: "Timing",
            from: "Not estimated",
            to: "Committed: 15 Jan 2027",
          },
        ],
        reason: "Approved for January sprint.",
        createdAt: "2026-12-18",
      },
    ],
    attachments: [],
  },
  {
    id: "L10",
    title: "Monthly delivery report",
    problem: "Replace manual decks.",
    requestType: "feature",
    requestDetails: null,
    team: "Logistics",
    requesterName: "Michael",
    requesterId: "logistics-michael",
    source: "Feature request form",
    status: "Backlog",
    priority: "Normal",
    roadmapLink: null,
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: "January 2027 planning",
    nextReviewDate: "2027-01-31",
    complianceStatus: "none",
    complianceNote: null,
    complianceScreenedBy: "Benjamina",
    complianceScreenedAt: "2026-12-12",
    latestUpdateSummary: "Shifted behind O6.",
    latestUpdateAt: "2026-12-20",
    submittedAt: "2026-12-01",
    updatedAt: "2026-12-20",
    conversationId: null,
    submissionToken: null,
    discoveryDetails: null,
    devStage: "none",
    releasedAt: null,
    releaseNote: null,
    displacedById: "O6",
    needsUpdate: false,
    needsUpdateReason: null,
    updates: [
      {
        id: 2,
        requestId: "L10",
        editorName: "Benjamina",
        editorRole: "Product Team",
        actionType: "updated",
        changes: [
          {
            field: "Timing",
            from: "Estimate: 10 Jan 2027 – 20 Jan 2027",
            to: "Not estimated",
          },
          { field: "Displaced by", from: "None", to: "O6" },
        ],
        reason: "Deprioritized for urgent Ops alert.",
        createdAt: "2026-12-20",
      },
    ],
    attachments: [],
  },
  {
    id: "F2",
    title: "Export VAT summary",
    problem: "Speed up tax filing.",
    requestType: "data_export",
    requestDetails: null,
    team: "Finance",
    requesterName: "Senyo",
    requesterId: "finance-senyo",
    source: "Data export request form",
    status: "Done",
    priority: "High",
    roadmapLink: null,
    timingType: "delivered",
    timingLabel: "Delivered",
    timingEndDate: null,
    nextReviewLabel: null,
    nextReviewDate: null,
    complianceStatus: "cleared",
    complianceNote: null,
    complianceScreenedBy: "Benjamina",
    complianceScreenedAt: "2026-12-19",
    latestUpdateSummary: "Live in Reports menu.",
    latestUpdateAt: "2026-12-21",
    submittedAt: "2026-12-10",
    updatedAt: "2026-12-21",
    conversationId: null,
    submissionToken: null,
    discoveryDetails: null,
    devStage: "live",
    releasedAt: "2026-12-21",
    releaseNote: "Available now.",
    displacedById: null,
    needsUpdate: false,
    needsUpdateReason: null,
    updates: [],
    attachments: [],
  },
];

describe("Analytics & Digest", () => {
  it("computes timing coverage, reason coverage, shifts, and upcoming reviews", () => {
    const analytics = computeWorkspaceAnalytics(SAMPLE, TODAY);
    assert.equal(analytics.totalCount, 3);
    assert.equal(analytics.openCount, 2);
    assert.equal(analytics.closedCount, 1);
    assert.equal(analytics.timingCoveragePct, 100);
    assert.equal(analytics.reasonCoveragePct, 100);
    assert.equal(analytics.overdueDatedCount, 0);
    assert.equal(analytics.recentShifts.length, 1);
    assert.equal(analytics.recentShifts[0].requestId, "L10");
    assert.equal(analytics.upcomingReviews.length, 1);
    assert.equal(analytics.upcomingReviews[0].requestId, "L10");
    assert.equal(analytics.upcomingReviews[0].daysUntilReview, 39);
    assert.equal(analytics.pendingFollowUpCount, 0);
    assert.ok(analytics.stageBreakdown.some((s) => s.stage === "Planned" && s.count === 1));
    assert.ok(analytics.stageBreakdown.some((s) => s.stage === "Backlog" && s.count === 1));
    assert.ok(analytics.stageBreakdown.some((s) => s.stage === "Live" && s.count === 1));
  });

  it("generates scoped Email/Markdown digests and status cards", () => {
    const allDigest = buildUpdateDigest(SAMPLE, {
      team: "All",
      windowDays: 7,
      today: TODAY,
      format: "markdown",
      origin: "https://tracker.vitara.ag",
    });
    assert.equal(allDigest.stats.shipped, 1);
    assert.equal(allDigest.stats.shifted, 1);
    assert.equal(allDigest.stats.active, 1);
    assert.equal(allDigest.stats.upcomingReviews, 1);
    assert.ok(allDigest.body.includes("[F2](https://tracker.vitara.ag/?request=F2)"));
    assert.ok(allDigest.body.includes("Deprioritized for urgent Ops alert."));

    const opsOnly = buildUpdateDigest(SAMPLE, {
      team: "Ops",
      windowDays: 7,
      today: TODAY,
      format: "email",
    });
    assert.equal(opsOnly.stats.shipped, 0);
    assert.equal(opsOnly.stats.active, 1);
    assert.ok(opsOnly.body.includes("O6"));
    assert.ok(!opsOnly.body.includes("L10"));

    const card = formatRequestStatusCard(SAMPLE[1], "https://tracker.vitara.ag");
    assert.ok(card.includes("L10 — Monthly delivery report"));
    assert.ok(card.includes("Prioritized behind: O6"));
    assert.ok(card.includes("https://tracker.vitara.ag/?request=L10"));
  });

  it("supports custom date ranges and clean plain-text email format", () => {
    const customEmail = buildUpdateDigest(SAMPLE, {
      team: "All",
      windowDays: 7,
      fromDate: "2026-12-21",
      toDate: "2026-12-21",
      today: TODAY,
      format: "email",
    });
    assert.equal(customEmail.stats.shipped, 1);
    assert.equal(customEmail.stats.shifted, 0);
    assert.ok(customEmail.body.includes("Timeframe: 21 Dec 2026"));
    assert.ok(customEmail.body.includes("Shipped / Live (1)"));
    assert.ok(customEmail.body.includes("F2 — Export VAT summary"));
    assert.ok(!customEmail.body.includes("*Shipped"));
    assert.ok(!customEmail.body.includes("<http"));
  });
});
