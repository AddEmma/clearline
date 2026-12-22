import {
  OPEN_STATUSES,
  REQUEST_STATUSES,
  type DevStage,
  type Persona,
  type PersonaRole,
  type RequestCounts,
  type RequestRecord,
  type RequestStatus,
  type RequesterDisplayStatus,
  type RequesterStage,
  type TeamName,
  type TimingType,
} from "./types";

export interface NeedsUpdateResult {
  needsUpdate: boolean;
  reason: string | null;
}

export function isOpenStatus(status: RequestStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

export function canUseCommittedTiming(status: RequestStatus): boolean {
  return status === "Planned" || status === "In progress";
}

export function getTeamPrefix(team: TeamName): string {
  switch (team) {
    case "Logistics":
      return "L";
    case "Ops":
      return "O";
    case "Finance":
      return "F";
    case "BD":
      return "B";
    case "Not stated":
    default:
      return "R";
  }
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

const MONTH_LOOKUP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function extractLastNaturalDateIso(text: string | null | undefined): string | null {
  if (!text) return null;
  const regex = /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})\b/gi;
  let lastMatch: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    lastMatch = m;
  }
  if (!lastMatch) return null;
  const day = Number(lastMatch[1]);
  const monthIdx = MONTH_LOOKUP[lastMatch[2].slice(0, 3).toLowerCase()];
  const year = Number(lastMatch[3]);
  if (monthIdx === undefined || day < 1 || day > 31) return null;
  return `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function daysSinceIso(fromIso: string, todayIso: string): number | null {
  const from = fromIso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const to = todayIso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!from || !to) return null;
  const fromMs = Date.UTC(Number(from[1]), Number(from[2]) - 1, Number(from[3]));
  const toMs = Date.UTC(Number(to[1]), Number(to[2]) - 1, Number(to[3]));
  return Math.floor((toMs - fromMs) / 86_400_000);
}

export function computeNeedsUpdate(
  req: {
    status: RequestStatus;
    timingType: TimingType;
    timingLabel?: string | null;
    timingEndDate: string | null;
    nextReviewLabel: string | null;
    nextReviewDate: string | null;
    latestUpdateAt?: string | null;
  },
  todayIso: string = getTodayIso()
): NeedsUpdateResult {
  if (!isOpenStatus(req.status)) {
    return { needsUpdate: false, reason: null };
  }

  if (req.timingType === "not_estimated") {
    if (!req.nextReviewLabel?.trim()) {
      return {
        needsUpdate: true,
        reason: "No estimate or next review date yet.",
      };
    }
    const effectiveReviewDate =
      req.nextReviewDate || extractLastNaturalDateIso(req.nextReviewLabel);
    if (effectiveReviewDate && effectiveReviewDate < todayIso) {
      return {
        needsUpdate: true,
        reason:
          "The next review date has passed. The product team should confirm a new review or estimate.",
      };
    }
    if (!effectiveReviewDate && req.latestUpdateAt) {
      const age = daysSinceIso(req.latestUpdateAt, todayIso);
      if (
        req.nextReviewLabel.trim().toLowerCase() ===
          "next weekly product intake" &&
        age !== null &&
        age > 7
      ) {
        return {
          needsUpdate: true,
          reason:
            "Weekly intake review window has passed; confirm a review date or status.",
        };
      }
      if (age !== null && age > 14) {
        return {
          needsUpdate: true,
          reason:
            "Next review has no target date and has not been updated in over 14 days.",
        };
      }
    }
    return { needsUpdate: false, reason: null };
  }

  if (req.timingType === "estimate") {
    const effectiveEnd =
      req.timingEndDate || extractLastNaturalDateIso(req.timingLabel);
    if (effectiveEnd && effectiveEnd < todayIso) {
      return {
        needsUpdate: true,
        reason:
          "The estimate has passed. The product team should confirm a new one.",
      };
    }
    return { needsUpdate: false, reason: null };
  }

  if (req.timingType === "committed") {
    const effectiveEnd =
      req.timingEndDate || extractLastNaturalDateIso(req.timingLabel);
    if (effectiveEnd && effectiveEnd < todayIso) {
      return {
        needsUpdate: true,
        reason:
          "The committed delivery date has passed. The product team should post an update.",
      };
    }
    return { needsUpdate: false, reason: null };
  }

  return { needsUpdate: false, reason: null };
}

export function formatShortDate(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return "—";
  const datePart = isoOrDate.slice(0, 10);
  const parts = datePart.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoOrDate;
  const [year, month, day] = parts;
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const monthLabel = months[month - 1] ?? "";
  return `${day} ${monthLabel} ${year}`;
}

export function formatTimingSummary(req: {
  status: RequestStatus;
  timingType: TimingType;
  timingLabel: string | null;
  nextReviewLabel: string | null;
}): string {
  if (req.status === "Done" || req.timingType === "delivered") {
    return "Delivered";
  }
  if (req.status === "Declined" || req.status === "Withdrawn") {
    return "Closed";
  }
  if (req.timingType === "estimate") {
    return `Estimate: ${req.timingLabel ?? "TBD"}`;
  }
  if (req.timingType === "committed") {
    return `Committed: ${req.timingLabel ?? "TBD"}`;
  }
  return req.nextReviewLabel
    ? `Not estimated (next review: ${req.nextReviewLabel})`
    : "Not estimated";
}

export const STATUS_META: Record<
  RequestStatus,
  { color: string; definition: string }
> = {
  Submitted: {
    color: "#8c8b85",
    definition: "Received; not yet reviewed.",
  },
  "Under review": {
    color: "#e09b2d",
    definition: "Being assessed or clarified.",
  },
  Backlog: {
    color: "#5b6b7c",
    definition:
      "Valid request; not currently scheduled. This is not a delivery commitment.",
  },
  Planned: {
    color: "#8e6ce6",
    definition: "Selected for an upcoming period.",
  },
  "In progress": {
    color: "#3b82f6",
    definition: "Work has started.",
  },
  Done: {
    color: "#2ea86b",
    definition: "Work is complete.",
  },
  Declined: {
    color: "#cf4a4a",
    definition: "Will not be pursued; the reason is shown.",
  },
  Withdrawn: {
    color: "#a3a29c",
    definition: "The requester no longer needs it.",
  },
};

export const TIMING_LEGEND = [
  {
    key: "estimate",
    label: "Estimate",
    definition:
      "A provisional window. It can change when priorities change, and is not a promise.",
  },
  {
    key: "committed",
    label: "Committed",
    definition:
      "A delivery date the product team has agreed to. Shown separately from estimates.",
  },
  {
    key: "not_estimated",
    label: "Not estimated",
    definition:
      "It is too early to give a window. The next review date shows when to look again.",
  },
] as const;

export const STATUS_SORT_ORDER: Record<RequestStatus, number> = {
  "In progress": 0,
  Planned: 1,
  "Under review": 2,
  Backlog: 3,
  Submitted: 4,
  Done: 5,
  Declined: 6,
  Withdrawn: 7,
};

export function sortRequests(
  requests: RequestRecord[],
  sortBy: "active" | "newest" | "updated" | "id"
): RequestRecord[] {
  const copy = [...requests];
  if (sortBy === "newest") {
    return copy.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }
  if (sortBy === "updated") {
    return copy.sort((a, b) => b.latestUpdateAt.localeCompare(a.latestUpdateAt));
  }
  if (sortBy === "id") {
    return copy.sort((a, b) =>
      a.id.localeCompare(b.id, undefined, { numeric: true })
    );
  }
  // Default: active first, update needed prioritized within status, then newest updated
  return copy.sort((a, b) => {
    const statusDiff =
      STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
    if (statusDiff !== 0) return statusDiff;
    if (a.needsUpdate !== b.needsUpdate) return a.needsUpdate ? -1 : 1;
    return b.latestUpdateAt.localeCompare(a.latestUpdateAt);
  });
}

export function canViewAllTeams(role: PersonaRole): boolean {
  return role === "product";
}

export function isRequestVisibleToPersona(
  request: { team: TeamName; requesterId: string },
  persona: Pick<Persona, "id" | "role" | "team">
): boolean {
  if (canViewAllTeams(persona.role)) return true;
  if (persona.team && request.team === persona.team) return true;
  if (persona.id && request.requesterId === persona.id) return true;
  return false;
}

export function computeRequestCounts(requests: RequestRecord[]): RequestCounts {
  const byStatus = Object.fromEntries(
    REQUEST_STATUSES.map((s) => [s, 0])
  ) as Record<RequestStatus, number>;

  let needsUpdate = 0;
  let compliance = 0;

  for (const r of requests) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    if (r.needsUpdate) needsUpdate += 1;
    if (r.complianceStatus === "review" || r.complianceStatus === "blocked") {
      compliance += 1;
    }
  }

  return {
    all: requests.length,
    byStatus,
    needsUpdate,
    compliance,
  };
}

export const DEV_STAGE_LABELS: Record<DevStage, string> = {
  none: "Not started",
  user_engagement: "User Engagement",
  in_development: "In Development",
  testing: "Testing",
  live: "Live / Production",
};

export const REQUESTER_STAGE_META: Record<
  RequesterStage,
  { subtitle: string; dotColor: string; description: string }
> = {
  Queued: {
    subtitle: "Accepted & waiting in line",
    dotColor: "#64748b",
    description: "Valid request saved in the queue; no delivery commitment yet.",
  },
  Submitted: {
    subtitle: "Received; not yet reviewed",
    dotColor: "#94a3b8",
    description: "Logged and waiting for Product Team intake review.",
  },
  "User Engagement": {
    subtitle: "Clarifying with your team",
    dotColor: "#f59e0b",
    description:
      "Product is validating requirements and workflows with your team.",
  },
  Planned: {
    subtitle: "Selected for upcoming period",
    dotColor: "#8e6ce6",
    description: "Scheduled for an upcoming sprint or delivery window.",
  },
  "In Development": {
    subtitle: "Engineers are building it",
    dotColor: "#3b82f6",
    description: "Active engineering work is underway.",
  },
  Testing: {
    subtitle: "In QA & verification",
    dotColor: "#8b5cf6",
    description:
      "Feature is built and going through testing before release.",
  },
  "Live / Production": {
    subtitle: "Released & live for users",
    dotColor: "#10b981",
    description: "Deployed to production and ready to use.",
  },
};

export function getRequesterStage(req: {
  status: RequestStatus;
  devStage?: DevStage | null;
}): RequesterDisplayStatus {
  if (req.status === "Declined") return "Declined";
  if (req.status === "Withdrawn") return "Withdrawn";
  if (req.status === "Done" || req.devStage === "live") {
    return "Live / Production";
  }
  if (req.devStage === "testing") return "Testing";
  if (req.devStage === "in_development") return "In Development";
  if (req.devStage === "user_engagement") return "User Engagement";
  if (req.status === "Submitted") return "Submitted";
  if (req.status === "Under review") return "User Engagement";
  if (req.status === "In progress") return "In Development";
  if (req.status === "Planned") return "Planned";
  return "Queued";
}

export function formatStatusForAudience(
  status: string,
  isProduct: boolean
): string {
  if (isProduct) return status;
  switch (status) {
    case "Backlog":
      return "Queued";
    case "Under review":
      return "User Engagement";
    case "In progress":
      return "In Development";
    case "Done":
      return "Live / Production";
    default:
      return status;
  }
}

export function isLiveInProduction(req: {
  status: RequestStatus;
  devStage?: DevStage | null;
}): boolean {
  return req.status === "Done" || req.devStage === "live";
}
