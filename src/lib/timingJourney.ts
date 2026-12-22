import type { RequestRecord, TimingType } from "./types";

export interface TimingMilestone {
  id: string;
  date: string;
  kind: TimingType;
  label: string;
  reason: string;
  isShift: boolean;
  displacedById: string | null;
}

export interface TimingJourneyResult {
  milestones: TimingMilestone[];
  shiftCount: number;
  hasCommitmentUpgrade: boolean;
}

function parseTimingField(raw: string): { kind: TimingType; label: string } {
  const value = raw.trim();
  if (!value || value === "—" || value.toLowerCase() === "not estimated") {
    return { kind: "not_estimated", label: "Not estimated" };
  }
  if (value.toLowerCase() === "delivered") {
    return { kind: "delivered", label: "Delivered" };
  }
  if (value.startsWith("Committed:")) {
    const label = value.slice("Committed:".length).trim() || "TBD";
    return { kind: "committed", label };
  }
  if (value.startsWith("Estimate:")) {
    const label = value.slice("Estimate:".length).trim() || "TBD";
    return { kind: "estimate", label };
  }
  if (value.toLowerCase() === "estimate") {
    return { kind: "estimate", label: "Provisional window" };
  }
  if (value.toLowerCase() === "committed") {
    return { kind: "committed", label: "Committed" };
  }
  return { kind: "estimate", label: value };
}

function formatCurrentMilestone(request: RequestRecord): {
  kind: TimingType;
  label: string;
} {
  if (request.status === "Done" || request.timingType === "delivered") {
    return { kind: "delivered", label: "Delivered" };
  }
  if (request.timingType === "committed") {
    return { kind: "committed", label: request.timingLabel?.trim() || "TBD" };
  }
  if (request.timingType === "estimate") {
    return { kind: "estimate", label: request.timingLabel?.trim() || "TBD" };
  }
  const review = request.nextReviewLabel?.trim();
  return {
    kind: "not_estimated",
    label: review ? `Review: ${review}` : "Not estimated",
  };
}

export function extractTimingJourney(
  request: RequestRecord
): TimingJourneyResult {
  const sortedUpdates = [...request.updates].sort((a, b) => {
    const dateCmp = a.createdAt.localeCompare(b.createdAt);
    if (dateCmp !== 0) return dateCmp;
    return a.id - b.id;
  });

  const milestones: TimingMilestone[] = [];
  let hasCommitmentUpgrade = false;

  const pushMilestone = (candidate: Omit<TimingMilestone, "id" | "isShift">) => {
    const prev = milestones[milestones.length - 1];
    if (
      prev &&
      prev.kind === candidate.kind &&
      prev.label.toLowerCase() === candidate.label.toLowerCase()
    ) {
      // Preserve displacement link if added on the same timing state
      if (candidate.displacedById && !prev.displacedById) {
        prev.displacedById = candidate.displacedById;
      }
      return;
    }

    let isShift = false;
    if (prev) {
      const prevDated = prev.kind === "estimate" || prev.kind === "committed";
      const nextDated =
        candidate.kind === "estimate" || candidate.kind === "committed";

      if (prev.kind === "committed" && candidate.kind === "estimate") {
        isShift = true;
      } else if (
        (prev.kind === "committed" || prev.kind === "estimate") &&
        candidate.kind === "not_estimated"
      ) {
        isShift = true;
      } else if (
        prevDated &&
        nextDated &&
        prev.kind === candidate.kind &&
        prev.label.toLowerCase() !== candidate.label.toLowerCase()
      ) {
        isShift = true;
      } else if (
        prev.kind === "not_estimated" &&
        candidate.kind === "not_estimated" &&
        prev.label.startsWith("Review:") &&
        candidate.label.startsWith("Review:") &&
        prev.label.toLowerCase() !== "review: next weekly product intake" &&
        prev.label.toLowerCase() !== candidate.label.toLowerCase()
      ) {
        isShift = true;
      }

      if (
        candidate.kind === "committed" &&
        (prev.kind === "not_estimated" || prev.kind === "estimate")
      ) {
        hasCommitmentUpgrade = true;
      }
    }

    milestones.push({
      id: `${request.id}-tm-${milestones.length}`,
      date: candidate.date,
      kind: candidate.kind,
      label: candidate.label,
      reason: candidate.reason,
      isShift,
      displacedById: candidate.displacedById,
    });
  };

  // Seed initial submission milestone
  const submissionUpdate = sortedUpdates.find(
    (u) => u.actionType === "submitted"
  );
  const initialReviewChange = submissionUpdate?.changes.find(
    (c) => c.field === "Next review"
  );
  const initialReviewVal = initialReviewChange?.to?.trim();
  const hasRealInitialReview =
    initialReviewVal &&
    initialReviewVal !== "—" &&
    initialReviewVal.toLowerCase() !== "not set";

  pushMilestone({
    date: submissionUpdate?.createdAt ?? request.submittedAt,
    kind: "not_estimated",
    label: hasRealInitialReview ? `Review: ${initialReviewVal}` : "Not estimated",
    reason: submissionUpdate?.reason ?? "Request submitted.",
    displacedById: null,
  });

  // Walk chronological updates
  for (const update of sortedUpdates) {
    if (update.actionType === "submitted") continue;

    const timingChange = update.changes.find((c) => c.field === "Timing");
    const reviewChange = update.changes.find((c) => c.field === "Next review");
    const displacedChange = update.changes.find(
      (c) => c.field === "Displaced by"
    );
    const displacedId =
      displacedChange &&
      displacedChange.to &&
      displacedChange.to !== "None" &&
      displacedChange.to !== "—"
        ? displacedChange.to.trim()
        : null;

    if (timingChange) {
      const parsed = parseTimingField(timingChange.to);
      pushMilestone({
        date: update.createdAt,
        kind: parsed.kind,
        label: parsed.label,
        reason: update.reason,
        displacedById: displacedId,
      });
    } else if (reviewChange) {
      const reviewVal = reviewChange.to?.trim();
      const hasReview =
        reviewVal &&
        reviewVal !== "—" &&
        reviewVal.toLowerCase() !== "not set";
      pushMilestone({
        date: update.createdAt,
        kind: "not_estimated",
        label: hasReview ? `Review: ${reviewVal}` : "Not estimated",
        reason: update.reason,
        displacedById: displacedId,
      });
    } else if (displacedId) {
      const last = milestones[milestones.length - 1];
      if (last && !last.displacedById) {
        last.displacedById = displacedId;
      }
    }
  }

  // Ensure current state is reflected as final milestone
  const current = formatCurrentMilestone(request);
  if (
    request.status !== "Declined" &&
    request.status !== "Withdrawn"
  ) {
    pushMilestone({
      date: request.latestUpdateAt || request.updatedAt,
      kind: current.kind,
      label: current.label,
      reason: request.latestUpdateSummary,
      displacedById: request.displacedById,
    });
  }

  const shiftCount = milestones.filter((m) => m.isShift).length;

  return {
    milestones,
    shiftCount,
    hasCommitmentUpgrade,
  };
}
