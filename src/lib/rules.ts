import {
  OPEN_STATUSES,
  type RequestRecord,
  type RequestStatus,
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

export function computeNeedsUpdate(
  req: {
    status: RequestStatus;
    timingType: TimingType;
    timingEndDate: string | null;
    nextReviewLabel: string | null;
    nextReviewDate: string | null;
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
    if (req.nextReviewDate && req.nextReviewDate < todayIso) {
      return {
        needsUpdate: true,
        reason:
          "The next review date has passed. The product team should confirm a new review or estimate.",
      };
    }
    return { needsUpdate: false, reason: null };
  }

  if (req.timingType === "estimate") {
    if (req.timingEndDate && req.timingEndDate < todayIso) {
      return {
        needsUpdate: true,
        reason:
          "The estimate has passed. The product team should confirm a new one.",
      };
    }
    return { needsUpdate: false, reason: null };
  }

  if (req.timingType === "committed") {
    if (req.timingEndDate && req.timingEndDate < todayIso) {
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
