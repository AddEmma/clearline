"use client";

import {
  AlertTriangle,
  CalendarClock,
  CalendarRange,
  Check,
  CheckCircle2,
  Clock,
  FlaskConical,
  Inbox,
  Layers,
  MessageSquare,
  PlayCircle,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  DEV_STAGE_LABELS,
  formatShortDate,
  getRequesterStage,
} from "@/lib/rules";
import type {
  ComplianceStatus,
  DevStage,
  RequestStatus,
  RequesterStage,
  TeamName,
  TimingType,
} from "@/lib/types";

const STATUS_STYLE_MAP: Record<
  RequestStatus,
  { bg: string; border: string; text: string }
> = {
  Submitted: {
    bg: "var(--status-submitted-bg)",
    border: "var(--status-submitted-border)",
    text: "var(--status-submitted-text)",
  },
  "Under review": {
    bg: "var(--status-review-bg)",
    border: "var(--status-review-border)",
    text: "var(--status-review-text)",
  },
  Backlog: {
    bg: "var(--status-backlog-bg)",
    border: "var(--status-backlog-border)",
    text: "var(--status-backlog-text)",
  },
  Planned: {
    bg: "var(--status-planned-bg)",
    border: "var(--status-planned-border)",
    text: "var(--status-planned-text)",
  },
  "In progress": {
    bg: "var(--status-progress-bg)",
    border: "var(--status-progress-border)",
    text: "var(--status-progress-text)",
  },
  Done: {
    bg: "var(--status-done-bg)",
    border: "var(--status-done-border)",
    text: "var(--status-done-text)",
  },
  Declined: {
    bg: "var(--status-declined-bg)",
    border: "var(--status-declined-border)",
    text: "var(--status-declined-text)",
  },
  Withdrawn: {
    bg: "var(--status-withdrawn-bg)",
    border: "var(--status-withdrawn-border)",
    text: "var(--status-withdrawn-text)",
  },
};

export function StatusIcon({
  status,
  color,
  className = "h-3.5 w-3.5 shrink-0",
}: {
  status: RequestStatus;
  color?: string;
  className?: string;
}) {
  const iconColor = color ?? STATUS_STYLE_MAP[status].text;
  const props = {
    className,
    strokeWidth: 1.9,
    style: { color: iconColor },
    "aria-hidden": true as const,
  };

  switch (status) {
    case "Submitted":
      return <Inbox {...props} />;
    case "Under review":
      return <Clock {...props} />;
    case "Backlog":
      return <Layers {...props} />;
    case "Planned":
      return <CalendarRange {...props} />;
    case "In progress":
      return <PlayCircle {...props} />;
    case "Done":
      return <CheckCircle2 {...props} />;
    case "Declined":
      return <XCircle {...props} />;
    case "Withdrawn":
      return <Undo2 {...props} />;
  }
}

export function StatusPill({
  status,
  size = "sm",
}: {
  status: RequestStatus;
  size?: "xs" | "sm";
}) {
  const style = STATUS_STYLE_MAP[status];
  return (
    <span
      className={`inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full border font-medium ${
        size === "xs"
          ? "px-2 py-0.5 text-[11px] leading-[16px]"
          : "px-2.5 py-0.5 text-xs leading-[18px]"
      }`}
      style={{
        backgroundColor: style.bg,
        borderColor: style.border,
        color: style.text,
      }}
    >
      <StatusIcon
        status={status}
        color={style.text}
        className={size === "xs" ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"}
      />
      <span>{status}</span>
    </span>
  );
}

const REQUESTER_STAGE_STYLES: Record<
  RequesterStage,
  { bg: string; border: string; text: string }
> = {
  Queued: {
    bg: "var(--status-backlog-bg)",
    border: "var(--status-backlog-border)",
    text: "var(--status-backlog-text)",
  },
  Submitted: {
    bg: "var(--status-submitted-bg)",
    border: "var(--status-submitted-border)",
    text: "var(--status-submitted-text)",
  },
  "User Engagement": {
    bg: "var(--status-review-bg)",
    border: "var(--status-review-border)",
    text: "var(--status-review-text)",
  },
  Planned: {
    bg: "var(--status-planned-bg)",
    border: "var(--status-planned-border)",
    text: "var(--status-planned-text)",
  },
  "In Development": {
    bg: "var(--status-progress-bg)",
    border: "var(--status-progress-border)",
    text: "var(--status-progress-text)",
  },
  Testing: {
    bg: "var(--accent-soft)",
    border: "var(--accent-border)",
    text: "var(--accent-text)",
  },
  "Live / Production": {
    bg: "var(--committed-bg)",
    border: "var(--committed-border)",
    text: "var(--committed-text)",
  },
};

export function RequesterStageIcon({
  stage,
  color,
  className = "h-3.5 w-3.5 shrink-0",
}: {
  stage: RequesterStage;
  color?: string;
  className?: string;
}) {
  const props = {
    className,
    strokeWidth: 1.9,
    style: { color: color ?? REQUESTER_STAGE_STYLES[stage].text },
    "aria-hidden": true as const,
  };
  switch (stage) {
    case "Queued":
      return <Layers {...props} />;
    case "Submitted":
      return <Inbox {...props} />;
    case "User Engagement":
      return <MessageSquare {...props} />;
    case "Planned":
      return <CalendarRange {...props} />;
    case "In Development":
      return <Wrench {...props} />;
    case "Testing":
      return <FlaskConical {...props} />;
    case "Live / Production":
      return <Rocket {...props} />;
  }
}

export function RequesterStagePill({
  status,
  devStage,
  releasedAt,
  size = "sm",
}: {
  status: RequestStatus;
  devStage?: DevStage | null;
  releasedAt?: string | null;
  size?: "xs" | "sm";
}) {
  const stage = getRequesterStage({ status, devStage });
  if (stage === "Declined" || stage === "Withdrawn") {
    return <StatusPill status={stage} size={size} />;
  }
  const style = REQUESTER_STAGE_STYLES[stage];
  const label =
    stage === "Live / Production" && releasedAt && size === "sm"
      ? `Live · ${formatShortDate(releasedAt)}`
      : stage;

  return (
    <span
      className={`inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full border font-medium ${
        size === "xs"
          ? "px-2 py-0.5 text-[11px] leading-[16px]"
          : "px-2.5 py-0.5 text-xs leading-[18px]"
      }`}
      style={{
        backgroundColor: style.bg,
        borderColor: style.border,
        color: style.text,
      }}
    >
      <RequesterStageIcon
        stage={stage}
        color={style.text}
        className={size === "xs" ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"}
      />
      <span>{label}</span>
    </span>
  );
}

export function DevStageBadge({
  devStage,
  releasedAt,
}: {
  devStage?: DevStage | null;
  releasedAt?: string | null;
}) {
  if (!devStage || devStage === "none") return null;

  const isLive = devStage === "live";
  const style =
    devStage === "live"
      ? {
          bg: "var(--committed-bg)",
          border: "var(--committed-border)",
          text: "var(--committed-text)",
        }
      : devStage === "testing"
        ? {
            bg: "var(--status-planned-bg)",
            border: "var(--status-planned-border)",
            text: "var(--status-planned-text)",
          }
        : devStage === "in_development"
          ? {
              bg: "var(--status-progress-bg)",
              border: "var(--status-progress-border)",
              text: "var(--status-progress-text)",
            }
          : {
              bg: "var(--status-review-bg)",
              border: "var(--status-review-border)",
              text: "var(--status-review-text)",
            };

  const label = isLive
    ? releasedAt
      ? `Live · ${formatShortDate(releasedAt)}`
      : "Live / Production"
    : `Dev: ${DEV_STAGE_LABELS[devStage]}`;

  return (
    <span
      className="inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-medium leading-[14px]"
      style={{
        backgroundColor: style.bg,
        borderColor: style.border,
        color: style.text,
      }}
    >
      {isLive ? (
        <Rocket className="h-2.5 w-2.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      ) : devStage === "testing" ? (
        <FlaskConical className="h-2.5 w-2.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      ) : devStage === "in_development" ? (
        <Wrench className="h-2.5 w-2.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      ) : (
        <MessageSquare className="h-2.5 w-2.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}

export function UpdateNeededBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full border font-medium ${
        compact
          ? "px-2 py-0.5 text-[11px] leading-[16px]"
          : "px-2 py-0.5 text-[11px] leading-[16px]"
      }`}
      style={{
        backgroundColor: "var(--amber-bg)",
        borderColor: "var(--amber-border)",
        color: "var(--amber-text)",
      }}
    >
      <AlertTriangle className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>Needs update</span>
    </span>
  );
}

export function ComplianceBadge({ status }: { status: ComplianceStatus }) {
  if (status === "none") return null;

  if (status === "cleared") {
    return (
      <span
        className="inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-[16px]"
        style={{
          backgroundColor: "var(--committed-bg)",
          borderColor: "var(--committed-border)",
          color: "var(--committed-text)",
        }}
      >
        <ShieldCheck className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span>Compliance cleared</span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-[16px]"
      style={{
        backgroundColor: "var(--rose-bg)",
        borderColor: "var(--rose-border)",
        color: "var(--rose-text)",
      }}
    >
      <ShieldAlert className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{status === "blocked" ? "Compliance blocked" : "Compliance check"}</span>
    </span>
  );
}

const TEAM_COLORS: Record<TeamName, string> = {
  Ops: "#4f46e5",
  Logistics: "#0284c7",
  Finance: "#059669",
  BD: "#d97706",
  "Not stated": "#64748b",
};

export function TeamTag({ team }: { team: TeamName }) {
  return (
    <span
      className="inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium leading-[16px]"
      style={{
        backgroundColor: "var(--bg-subtle)",
        borderColor: "var(--border-hairline)",
        color: "var(--text-secondary)",
      }}
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: TEAM_COLORS[team] ?? "#64748b" }}
        aria-hidden="true"
      />
      <span>{team}</span>
    </span>
  );
}

export function AvatarInitials({
  name,
  role,
  size = "sm",
}: {
  name: string;
  role?: "requester" | "product" | "stakeholder" | string;
  size?: "xs" | "sm" | "md";
}) {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) ?? "?").toUpperCase();

  const palette =
    role === "product" || role === "Product Team"
      ? { bg: "var(--accent-soft)", fg: "var(--accent-text)", border: "var(--accent-border)" }
      : role === "stakeholder" || role === "Stakeholder / Lead"
        ? { bg: "var(--committed-bg)", fg: "var(--committed-text)", border: "var(--committed-border)" }
        : { bg: "var(--neutral-bg)", fg: "var(--text-secondary)", border: "var(--border-hairline)" };

  const sizeClass =
    size === "xs"
      ? "h-5 w-5 text-[10px]"
      : size === "md"
        ? "h-8 w-8 text-xs"
        : "h-6 w-6 text-[10px]";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-semibold tracking-tight ${sizeClass}`}
      style={{
        backgroundColor: palette.bg,
        color: palette.fg,
        borderColor: palette.border,
      }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function TimingBadge({
  status,
  timingType,
  timingLabel,
  nextReviewLabel,
  variant = "cell",
}: {
  status: RequestStatus;
  timingType: TimingType;
  timingLabel: string | null;
  nextReviewLabel: string | null;
  variant?: "cell" | "card" | "hero";
}) {
  if (status === "Done" || timingType === "delivered") {
    return (
      <div className="flex flex-col gap-0.5">
        <span
          className={`inline-flex w-fit items-center gap-1.5 rounded-md border font-medium ${
            variant === "hero"
              ? "px-2.5 py-1 text-xs"
              : "px-2 py-0.5 text-[11px] leading-[16px]"
          }`}
          style={{
            backgroundColor: "var(--committed-bg)",
            borderColor: "var(--committed-border)",
            color: "var(--committed-text)",
          }}
        >
          <CheckCircle2 className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>Delivered</span>
        </span>
      </div>
    );
  }

  if (status === "Declined" || status === "Withdrawn") {
    return (
      <span
        className={`inline-flex w-fit items-center gap-1.5 rounded-md border font-medium ${
          variant === "hero"
            ? "px-2.5 py-1 text-xs"
            : "px-2 py-0.5 text-[11px] leading-[16px]"
        }`}
        style={{
          backgroundColor: "var(--neutral-bg)",
          borderColor: "var(--border-hairline)",
          color: "var(--text-muted)",
        }}
      >
        <span>Closed</span>
      </span>
    );
  }

  if (timingType === "committed") {
    return (
      <div className={`flex flex-col ${variant === "card" ? "gap-1" : "gap-1"}`}>
        <span
          className={`inline-flex w-fit items-center gap-1.5 rounded-md border font-semibold ${
            variant === "hero"
              ? "px-2.5 py-1 text-xs"
              : "px-2 py-0.5 text-[11px] leading-[16px]"
          }`}
          style={{
            backgroundColor: "var(--committed-bg)",
            borderColor: "var(--committed-border)",
            color: "var(--committed-text)",
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>Committed · {timingLabel ?? "TBD"}</span>
        </span>
        {variant === "hero" && (
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Agreed delivery date
          </span>
        )}
      </div>
    );
  }

  if (timingType === "estimate") {
    return (
      <div className="flex flex-col gap-1">
        <span
          className={`inline-flex w-fit items-center gap-1.5 rounded-md border border-dashed font-medium ${
            variant === "hero"
              ? "px-2.5 py-1 text-xs"
              : "px-2 py-0.5 text-[11px] leading-[16px]"
          }`}
          style={{
            backgroundColor: "var(--estimate-bg)",
            borderColor: "var(--estimate-border)",
            color: "var(--estimate-text)",
          }}
        >
          <CalendarClock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
          <span>Estimate: {timingLabel ?? "TBD"}</span>
        </span>
        {variant !== "card" && (
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Provisional — can shift
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <span
        className={`inline-flex w-fit items-center gap-1.5 rounded-md border font-medium ${
          variant === "hero"
            ? "px-2.5 py-1 text-xs"
            : "px-2 py-0.5 text-[11px] leading-[16px]"
        }`}
        style={{
          backgroundColor: "var(--neutral-bg)",
          borderColor: "var(--neutral-border)",
          color: "var(--text-secondary)",
        }}
      >
        <span>Not estimated</span>
      </span>
      <span
        className={`text-[11px] leading-[16px] ${
          variant === "card" ? "line-clamp-1" : ""
        }`}
        style={{
          color: nextReviewLabel ? "var(--text-secondary)" : "var(--amber-text)",
        }}
      >
        {nextReviewLabel
          ? `Next review: ${nextReviewLabel}`
          : "Review date needed"}
      </span>
    </div>
  );
}

const ACTIVE_STEPS: RequestStatus[] = [
  "Submitted",
  "Under review",
  "Backlog",
  "Planned",
  "In progress",
  "Done",
];

const REQUESTER_PROGRESS_STEPS: RequesterStage[] = [
  "Submitted",
  "Queued",
  "User Engagement",
  "Planned",
  "In Development",
  "Testing",
  "Live / Production",
];

export function LifecycleStepper({
  status,
  devStage,
  audience = "product",
}: {
  status: RequestStatus;
  devStage?: DevStage | null;
  audience?: "product" | "requester";
}) {
  if (status === "Declined" || status === "Withdrawn") {
    const isDeclined = status === "Declined";
    return (
      <div
        className="rounded-xl border px-4 py-3"
        style={{
          backgroundColor: isDeclined ? "var(--rose-bg)" : "var(--bg-subtle)",
          borderColor: isDeclined ? "var(--rose-border)" : "var(--border-hairline)",
        }}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className="inline-flex items-center gap-1 font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            <span
              className="flex h-4 w-4 items-center justify-center rounded-full"
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-strong)",
              }}
            >
              <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
            </span>
            Submitted
          </span>
          <span
            className="h-px w-8"
            style={{
              backgroundColor: isDeclined
                ? "var(--rose-border)"
                : "var(--border-strong)",
            }}
            aria-hidden="true"
          />
          <StatusPill status={status} size="xs" />
          <span style={{ color: "var(--text-muted)" }}>
            {isDeclined
              ? "Closed — not pursued; reason recorded below"
              : "Closed — withdrawn by requester; history retained"}
          </span>
        </div>
      </div>
    );
  }

  const isRequester = audience === "requester";
  const steps: string[] = isRequester ? REQUESTER_PROGRESS_STEPS : ACTIVE_STEPS;
  const activeLabel = isRequester
    ? getRequesterStage({ status, devStage })
    : status;
  const currentIdx = steps.indexOf(activeLabel);

  return (
    <div
      className="rounded-xl border px-3 py-3 sm:px-4"
      style={{
        backgroundColor: "var(--bg-subtle)",
        borderColor: "var(--border-hairline)",
      }}
      aria-label={`Request lifecycle stage: ${activeLabel}`}
    >
      <div className={`grid gap-1 ${isRequester ? "grid-cols-7" : "grid-cols-6"}`}>
        {steps.map((step, idx) => {
          const isCompleted = idx < currentIdx;
          const isCurrent = idx === currentIdx;

          return (
            <div key={step} className="relative flex flex-col items-center">
              {/* Connecting line left */}
              {idx > 0 && (
                <span
                  className="absolute right-1/2 top-2.5 h-px w-full -translate-x-0"
                  style={{
                    backgroundColor:
                      idx <= currentIdx
                        ? "var(--committed-border)"
                        : "var(--border-strong)",
                  }}
                  aria-hidden="true"
                />
              )}

              <span
                className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold"
                style={
                  isCurrent
                    ? {
                        backgroundColor: "var(--accent)",
                        borderColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }
                    : isCompleted
                      ? {
                          backgroundColor: "var(--committed-bg)",
                          borderColor: "var(--committed-border)",
                          color: "var(--committed-text)",
                        }
                      : {
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-strong)",
                          color: "var(--text-muted)",
                        }
                }
              >
                {isCompleted ? (
                  <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                ) : (
                  idx + 1
                )}
              </span>

              <span
                className={`mt-1.5 text-center text-[10px] leading-[13px] sm:text-[11px] ${
                  isCurrent ? "font-semibold" : "font-medium"
                }`}
                style={{
                  color: isCurrent
                    ? "var(--text-primary)"
                    : isCompleted
                      ? "var(--text-secondary)"
                      : "var(--text-muted)",
                }}
              >
                {step}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
