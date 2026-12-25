import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countSubstantiveUserWords } from "../src/lib/ai.ts";
import {
  canSubmitRequests,
  canUseCommittedTiming,
  canViewAllTeams,
  computeNeedsUpdate,
  formatStatusForAudience,
  getRequesterStage,
  isRequestVisibleToPersona,
} from "../src/lib/rules.ts";
import { extractTimingJourney } from "../src/lib/timingJourney.ts";
import type { RequestRecord } from "../src/lib/types.ts";

function makeBaseRequest(overrides: Partial<RequestRecord> = {}): RequestRecord {
  return {
    id: "O1",
    title: "Test request",
    problem: "Problem statement for testing",
    requestType: "feature",
    requestDetails: null,
    team: "Ops",
    requesterName: "Rashida",
    requesterId: "ops-rashida",
    source: "Feature request form",
    status: "Backlog",
    priority: "Normal",
    roadmapLink: null,
    timingType: "not_estimated",
    timingLabel: null,
    timingEndDate: null,
    nextReviewLabel: "January 2027 planning cycle",
    nextReviewDate: "2027-01-31",
    complianceStatus: "none",
    complianceNote: null,
    complianceScreenedBy: null,
    complianceScreenedAt: null,
    latestUpdateSummary: "Saved in backlog.",
    latestUpdateAt: "2026-12-10",
    submittedAt: "2026-12-01",
    updatedAt: "2026-12-10",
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
        requestId: "O1",
        editorName: "Rashida",
        editorRole: "Ops Requester",
        actionType: "submitted",
        changes: [{ field: "Status", from: "—", to: "Submitted" }],
        reason: "Initial submission.",
        createdAt: "2026-12-01",
      },
    ],
    attachments: [],
    ...overrides,
  };
}

describe("Honest timing rules (PRD §5.3)", () => {
  it("allows Committed timing only for Planned and In progress", () => {
    assert.equal(canUseCommittedTiming("Planned"), true);
    assert.equal(canUseCommittedTiming("In progress"), true);

    assert.equal(canUseCommittedTiming("Submitted"), false);
    assert.equal(canUseCommittedTiming("Under review"), false);
    assert.equal(canUseCommittedTiming("Backlog"), false);
    assert.equal(canUseCommittedTiming("Done"), false);
    assert.equal(canUseCommittedTiming("Declined"), false);
    assert.equal(canUseCommittedTiming("Withdrawn"), false);
  });

  it("flags open requests missing or past review/estimate/committed dates", () => {
    const today = "2026-12-23";

    assert.equal(
      computeNeedsUpdate(
        {
          status: "Backlog",
          timingType: "not_estimated",
          timingEndDate: null,
          nextReviewLabel: null,
          nextReviewDate: null,
        },
        today
      ).needsUpdate,
      true
    );

    assert.equal(
      computeNeedsUpdate(
        {
          status: "Backlog",
          timingType: "not_estimated",
          timingEndDate: null,
          nextReviewLabel: "15 Dec 2026 review",
          nextReviewDate: "2026-12-15",
        },
        today
      ).needsUpdate,
      true
    );

    assert.equal(
      computeNeedsUpdate(
        {
          status: "Backlog",
          timingType: "not_estimated",
          timingEndDate: null,
          nextReviewLabel: "January 2027 planning",
          nextReviewDate: "2027-01-31",
        },
        today
      ).needsUpdate,
      false
    );

    assert.equal(
      computeNeedsUpdate(
        {
          status: "Planned",
          timingType: "estimate",
          timingEndDate: "2026-12-20",
          nextReviewLabel: null,
          nextReviewDate: null,
        },
        today
      ).needsUpdate,
      true
    );

    assert.equal(
      computeNeedsUpdate(
        {
          status: "Planned",
          timingType: "estimate",
          timingEndDate: "2027-01-15",
          nextReviewLabel: null,
          nextReviewDate: null,
        },
        today
      ).needsUpdate,
      false
    );

    assert.equal(
      computeNeedsUpdate(
        {
          status: "In progress",
          timingType: "committed",
          timingEndDate: "2026-12-22",
          nextReviewLabel: null,
          nextReviewDate: null,
        },
        today
      ).needsUpdate,
      true
    );

    // Closed statuses never require updates
    for (const closed of ["Done", "Declined", "Withdrawn"] as const) {
      assert.equal(
        computeNeedsUpdate(
          {
            status: closed,
            timingType: "not_estimated",
            timingEndDate: null,
            nextReviewLabel: null,
            nextReviewDate: null,
          },
          today
        ).needsUpdate,
        false
      );
    }
  });
});

describe("Status mapping & role permissions (PRD §3, §5.2)", () => {
  it("keeps Under review and Planned distinct for requesters", () => {
    assert.equal(
      getRequesterStage({ status: "Under review", devStage: "user_engagement" }),
      "Under review"
    );
    assert.equal(
      getRequesterStage({ status: "Planned", devStage: "none" }),
      "Planned"
    );
    assert.notEqual(
      getRequesterStage({ status: "Under review" }),
      getRequesterStage({ status: "Planned" })
    );
    assert.equal(
      getRequesterStage({ status: "In progress", devStage: "in_development" }),
      "In Development"
    );
    assert.equal(
      getRequesterStage({ status: "In progress", devStage: "testing" }),
      "Testing"
    );
    assert.equal(
      getRequesterStage({ status: "Done", devStage: "live" }),
      "Live"
    );
    assert.equal(getRequesterStage({ status: "Declined" }), "Declined");
    assert.equal(getRequesterStage({ status: "Withdrawn" }), "Withdrawn");

    assert.equal(formatStatusForAudience("Under review", false), "Under review");
    assert.equal(formatStatusForAudience("Planned", false), "Planned");
    assert.equal(formatStatusForAudience("In progress", false), "In Development");
    assert.equal(formatStatusForAudience("Done", false), "Live");
  });

  it("enforces cross-team visibility and submission permissions per role", () => {
    assert.equal(canViewAllTeams("requester"), false);
    assert.equal(canViewAllTeams("stakeholder"), true);
    assert.equal(canViewAllTeams("product"), true);

    assert.equal(canSubmitRequests("requester"), true);
    assert.equal(canSubmitRequests("product"), false);
    assert.equal(canSubmitRequests("stakeholder"), false);

    const financeReq = { team: "Finance" as const, requesterId: "u-fin" };
    assert.equal(
      isRequestVisibleToPersona(financeReq, {
        id: "u-ops",
        role: "requester",
        team: "Ops",
      }),
      false
    );
    // Even if requesterId matches, a department requester must NOT see another department's request
    assert.equal(
      isRequestVisibleToPersona(financeReq, {
        id: "u-fin",
        role: "requester",
        team: "Ops",
      }),
      false
    );
    assert.equal(
      isRequestVisibleToPersona(financeReq, {
        id: "u-fin",
        role: "requester",
        team: "Finance",
      }),
      true
    );
    assert.equal(
      isRequestVisibleToPersona(financeReq, {
        id: "u-stake",
        role: "stakeholder",
        team: "Leadership",
      }),
      true
    );
    assert.equal(
      isRequestVisibleToPersona(financeReq, {
        id: "u-pm",
        role: "product",
        team: "Product",
      }),
      true
    );
  });
});

describe("Timing journey (UC2)", () => {
  it("detects estimate shifts, displacement, and commitment upgrades", () => {
    const req = makeBaseRequest({
      id: "L14",
      status: "Planned",
      timingType: "committed",
      timingLabel: "29 Jan 2027",
      timingEndDate: "2027-01-29",
      displacedById: "O6",
      updates: [
        {
          id: 1,
          requestId: "L14",
          editorName: "Michael",
          editorRole: "Logistics Requester",
          actionType: "submitted",
          changes: [{ field: "Status", from: "—", to: "Submitted" }],
          reason: "Initial request.",
          createdAt: "2026-10-01",
        },
        {
          id: 2,
          requestId: "L14",
          editorName: "Benjamina",
          editorRole: "Product Team",
          actionType: "updated",
          changes: [
            {
              field: "Timing",
              from: "Not estimated",
              to: "Estimate: 16 Nov 2026 – 27 Nov 2026",
            },
          ],
          reason: "Initial estimate.",
          createdAt: "2026-10-10",
        },
        {
          id: 3,
          requestId: "L14",
          editorName: "Benjamina",
          editorRole: "Product Team",
          actionType: "updated",
          changes: [
            {
              field: "Timing",
              from: "Estimate: 16 Nov 2026 – 27 Nov 2026",
              to: "Estimate: 18 Jan 2027 – 29 Jan 2027",
            },
            { field: "Displaced by", from: "None", to: "O6" },
          ],
          reason: "Shifted behind urgent O6 alert.",
          createdAt: "2026-12-14",
        },
        {
          id: 4,
          requestId: "L14",
          editorName: "Benjamina",
          editorRole: "Product Team",
          actionType: "updated",
          changes: [
            {
              field: "Timing",
              from: "Estimate: 18 Jan 2027 – 29 Jan 2027",
              to: "Committed: 29 Jan 2027",
            },
          ],
          reason: "Locked into sprint.",
          createdAt: "2026-12-20",
        },
      ],
    });

    const journey = extractTimingJourney(req);
    assert.equal(journey.shiftCount, 1);
    assert.equal(journey.hasCommitmentUpgrade, true);
    assert.ok(journey.milestones.some((m) => m.displacedById === "O6"));
  });
});

describe("AI thin-input clarification helper", () => {
  it("excludes greetings and comparison quick-replies when counting substantive words", () => {
    const thinCount = countSubstantiveUserWords([
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hi! How can I help?" },
      {
        role: "user",
        content: "Currently there is no feature or a way to keep track on my agents work",
      },
      { role: "assistant", content: "Is this the same, connected, or different?" },
      { role: "user", content: "It's a different request" },
    ]);
    assert.equal(thinCount, 15);
    assert.ok(thinCount < 25);

    const detailedCount = countSubstantiveUserWords([
      {
        role: "user",
        content:
          "Add a weekly damaged-stock photo log inside the Ops portal so warehouse supervisors can upload photos of spoiled or broken items during shift handover, tag the supplier, and export a summary PDF for claims. Currently we use WhatsApp and lose track of photos.",
      },
    ]);
    assert.ok(detailedCount >= 25);
  });
});
