import { REQUESTER_STAGE_META, getRequesterStage, isOpenStatus } from "./rules";
import {
  REQUESTER_STAGES,
  TEAMS,
  type RequestRecord,
  type RequesterDisplayStatus,
  type TeamName,
} from "./types";

export interface TeamBreakdownRow {
  team: TeamName;
  inProgress: number;
  planned: number;
  unscheduled: number;
  done: number;
  closedOther: number;
  total: number;
}

export interface StageBreakdownRow {
  stage: RequesterDisplayStatus;
  count: number;
  pct: number;
  color: string;
}

export interface TimingShiftItem {
  requestId: string;
  title: string;
  team: TeamName;
  date: string;
  from: string;
  to: string;
  reason: string;
  displacedById: string | null;
}

export interface UpcomingReviewItem {
  requestId: string;
  title: string;
  team: TeamName;
  status: RequestRecord["status"];
  nextReviewLabel: string;
  nextReviewDate: string;
  daysUntilReview: number;
}

export interface SuccessTargets {
  timingCoverageTargetPct: number;
  reasonCoverageTargetPct: number;
  medianTriageTargetDays: number;
  weeklyFollowupsBaseline: number | null;
  weeklyFollowupsTarget: number | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export const DEFAULT_SUCCESS_TARGETS: SuccessTargets = {
  timingCoverageTargetPct: 95,
  reasonCoverageTargetPct: 100,
  medianTriageTargetDays: 5,
  weeklyFollowupsBaseline: null,
  weeklyFollowupsTarget: null,
  updatedAt: null,
  updatedBy: null,
};

export interface WorkspaceAnalytics {
  totalCount: number;
  openCount: number;
  closedCount: number;
  needsUpdateCount: number;
  timingCoveragePct: number;
  reasonCoveragePct: number;
  explainedDecisionUpdates: number;
  totalDecisionUpdates: number;
  timingBreakdown: {
    committed: number;
    estimate: number;
    notEstimatedReviewed: number;
    needsUpdate: number;
  };
  overdueDatedCount: number;
  teamBreakdown: TeamBreakdownRow[];
  stageBreakdown: StageBreakdownRow[];
  pendingFollowUpCount: number;
  medianTriageDays: number | null;
  recentShifts: TimingShiftItem[];
  upcomingReviews: UpcomingReviewItem[];
}

function diffDaysUtc(fromIso: string, toIso: string): number | null {
  const from = fromIso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const to = toIso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!from || !to) return null;
  const fromMs = Date.UTC(Number(from[1]), Number(from[2]) - 1, Number(from[3]));
  const toMs = Date.UTC(Number(to[1]), Number(to[2]) - 1, Number(to[3]));
  const days = Math.round((toMs - fromMs) / 86_400_000);
  return days < 0 ? 0 : days;
}

function isTimingShiftChange(fromRaw: string, toRaw: string): boolean {
  const from = fromRaw.trim();
  const to = toRaw.trim();
  if (!from || !to || from === to) return false;
  if (from === "—" || to === "Delivered") return false;
  const fromEst = from.startsWith("Estimate:");
  const fromComm = from.startsWith("Committed:");
  const toEst = to.startsWith("Estimate:");
  const toComm = to.startsWith("Committed:");
  const toNotEst = to.toLowerCase() === "not estimated";
  // Estimate -> Committed is a lock-in/upgrade, not a schedule slip/shift
  if (fromEst && toComm) return false;
  return (fromEst || fromComm) && (toEst || toComm || toNotEst);
}

export function computeWorkspaceAnalytics(
  requests: RequestRecord[],
  today: string
): WorkspaceAnalytics {
  const totalCount = requests.length;
  const openRequests = requests.filter((r) => isOpenStatus(r.status));
  const openCount = openRequests.length;
  const closedCount = totalCount - openCount;
  const needsUpdateCount = openRequests.filter((r) => r.needsUpdate).length;

  const timingCoveragePct =
    openCount === 0
      ? 100
      : Math.round(((openCount - needsUpdateCount) / openCount) * 100);

  let totalDecisionUpdates = 0;
  let explainedDecisionUpdates = 0;
  const triageDurations: number[] = [];
  const shiftItems: TimingShiftItem[] = [];
  const shiftedRequestIds = new Set<string>();

  for (const r of requests) {
    const decisionUpdates = r.updates.filter(
      (u) => u.actionType !== "submitted"
    );
    const productTriageUpdates = decisionUpdates.filter(
      (u) =>
        u.actionType !== "withdrawn" &&
        u.changes.some((c) => c.field !== "Update note")
    );

    if (productTriageUpdates.length > 0) {
      const earliest = [...productTriageUpdates].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt)
      )[0];
      const days = diffDaysUtc(r.submittedAt, earliest.createdAt);
      if (days !== null) {
        triageDurations.push(days);
      }
    }

    for (const u of decisionUpdates) {
      totalDecisionUpdates += 1;
      if (u.reason.trim().length > 0) {
        explainedDecisionUpdates += 1;
      }

      const timingChange = u.changes.find((c) => c.field === "Timing");
      const displacedChange = u.changes.find((c) => c.field === "Displaced by");
      const displacedId =
        displacedChange &&
        displacedChange.to &&
        displacedChange.to !== "None" &&
        displacedChange.to !== "—"
          ? displacedChange.to.trim()
          : null;

      const hasShift =
        Boolean(
          timingChange &&
            isTimingShiftChange(timingChange.from, timingChange.to)
        ) || Boolean(displacedId);

      if (hasShift) {
        shiftedRequestIds.add(r.id);
        shiftItems.push({
          requestId: r.id,
          title: r.title,
          team: r.team,
          date: u.createdAt,
          from: timingChange?.from ?? "Current schedule",
          to: timingChange?.to ?? (displacedId ? `Prioritized behind ${displacedId}` : r.status),
          reason: u.reason,
          displacedById: displacedId ?? r.displacedById,
        });
      }
    }

    if (r.displacedById && !shiftedRequestIds.has(r.id)) {
      shiftItems.push({
        requestId: r.id,
        title: r.title,
        team: r.team,
        date: r.latestUpdateAt,
        from: "Previous priority",
        to: `Prioritized behind ${r.displacedById}`,
        reason: r.latestUpdateSummary,
        displacedById: r.displacedById,
      });
    }
  }

  const reasonCoveragePct =
    totalDecisionUpdates === 0
      ? 100
      : Math.round((explainedDecisionUpdates / totalDecisionUpdates) * 100);

  let medianTriageDays: number | null = null;
  if (triageDurations.length > 0) {
    const sorted = [...triageDurations].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    medianTriageDays =
      sorted.length % 2 === 0
        ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
        : sorted[mid];
  }

  const timingBreakdown = {
    committed: 0,
    estimate: 0,
    notEstimatedReviewed: 0,
    needsUpdate: 0,
  };
  let overdueDatedCount = 0;

  for (const r of openRequests) {
    if (r.needsUpdate) {
      timingBreakdown.needsUpdate += 1;
      if (r.timingType === "committed" || r.timingType === "estimate") {
        overdueDatedCount += 1;
      }
    } else if (r.timingType === "committed") {
      timingBreakdown.committed += 1;
    } else if (r.timingType === "estimate") {
      timingBreakdown.estimate += 1;
    } else {
      timingBreakdown.notEstimatedReviewed += 1;
    }
  }

  const teamBreakdown: TeamBreakdownRow[] = [];
  for (const team of TEAMS) {
    const teamReqs = requests.filter((r) => r.team === team);
    if (teamReqs.length === 0) continue;

    let inProgress = 0;
    let planned = 0;
    let unscheduled = 0;
    let done = 0;
    let closedOther = 0;

    for (const r of teamReqs) {
      if (r.status === "In progress") inProgress += 1;
      else if (r.status === "Planned") planned += 1;
      else if (r.status === "Done") done += 1;
      else if (r.status === "Declined" || r.status === "Withdrawn")
        closedOther += 1;
      else unscheduled += 1;
    }

    teamBreakdown.push({
      team,
      inProgress,
      planned,
      unscheduled,
      done,
      closedOther,
      total: teamReqs.length,
    });
  }

  const stageCounts = new Map<RequesterDisplayStatus, number>();
  for (const r of requests) {
    const st = getRequesterStage(r);
    stageCounts.set(st, (stageCounts.get(st) ?? 0) + 1);
  }
  const orderedStages: RequesterDisplayStatus[] = [
    ...REQUESTER_STAGES,
    "Declined",
    "Withdrawn",
  ];
  const stageBreakdown: StageBreakdownRow[] = orderedStages
    .map((stage) => {
      const count = stageCounts.get(stage) ?? 0;
      const color =
        stage === "Declined"
          ? "#f43f5e"
          : stage === "Withdrawn"
            ? "#94a3b8"
            : REQUESTER_STAGE_META[stage].dotColor;
      return {
        stage,
        count,
        pct: totalCount > 0 ? Math.round((count / totalCount) * 100) : 0,
        color,
      };
    })
    .filter((row) => row.count > 0 || (row.stage !== "Declined" && row.stage !== "Withdrawn"));

  const pendingFollowUpCount = requests.reduce(
    (sum, r) => sum + (r.pendingFollowUpCount ?? 0),
    0
  );

  const recentShifts = shiftItems
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);

  const upcomingReviews: UpcomingReviewItem[] = openRequests
    .filter(
      (r) =>
        r.timingType === "not_estimated" &&
        Boolean(r.nextReviewDate) &&
        (r.nextReviewDate as string) >= today
    )
    .sort((a, b) =>
      (a.nextReviewDate as string).localeCompare(b.nextReviewDate as string)
    )
    .slice(0, 10)
    .map((r) => ({
      requestId: r.id,
      title: r.title,
      team: r.team,
      status: r.status,
      nextReviewLabel: r.nextReviewLabel || r.nextReviewDate || "Scheduled review",
      nextReviewDate: r.nextReviewDate as string,
      daysUntilReview: diffDaysUtc(today, r.nextReviewDate as string) ?? 0,
    }));

  return {
    totalCount,
    openCount,
    closedCount,
    needsUpdateCount,
    timingCoveragePct,
    reasonCoveragePct,
    explainedDecisionUpdates,
    totalDecisionUpdates,
    timingBreakdown,
    overdueDatedCount,
    teamBreakdown,
    stageBreakdown,
    pendingFollowUpCount,
    medianTriageDays,
    recentShifts,
    upcomingReviews,
  };
}
