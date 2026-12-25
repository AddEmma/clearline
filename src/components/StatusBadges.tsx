"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Briefcase,
  CalendarClock,
  CalendarRange,
  Check,
  CheckCircle2,
  CircleHelp,
  Clock,
  Cog,
  FlaskConical,
  Inbox,
  Landmark,
  Layers,
  LayoutGrid,
  MessageSquare,
  PlayCircle,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Undo2,
  Users,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  COMPLIANCE_STATUS_META,
  DEV_STAGE_DESCRIPTIONS,
  DEV_STAGE_LABELS,
  REQUESTER_STAGE_META,
  STATUS_META,
  UPDATE_NEEDED_DESCRIPTION,
  formatReviewLabel,
  formatShortDate,
  getRequesterStage,
} from "@/lib/rules";
import type {
  ComplianceStatus,
  DevStage,
  RequestStatus,
  RequestType,
  RequesterStage,
  TeamName,
  TimingType,
} from "@/lib/types";

export function StatusDescriptionPopup({
  title,
  description,
  accentColor,
  category = "Status",
  disabled = false,
  children,
}: {
  title: string;
  description: string;
  accentColor?: string;
  category?: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    placement: "top" | "bottom";
  } | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const isOpen = !disabled && (hovered || focused || pinned);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popoverWidth = 256;
    const placement: "top" | "bottom" = rect.top < 120 ? "bottom" : "top";
    const rawLeft = rect.left + rect.width / 2 - popoverWidth / 2;
    const left = Math.max(
      12,
      Math.min(rawLeft, window.innerWidth - popoverWidth - 12)
    );
    const top = placement === "top" ? rect.top - 8 : rect.bottom + 8;
    setCoords({ left, top, placement });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    function handleCloseOnScroll() {
      setHovered(false);
      setFocused(false);
      setPinned(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setHovered(false);
        setFocused(false);
        setPinned(false);
      }
    }
    function handleOutsideMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setPinned(false);
      setHovered(false);
      setFocused(false);
    }

    window.addEventListener("scroll", handleCloseOnScroll, true);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideMouseDown);
    return () => {
      window.removeEventListener("scroll", handleCloseOnScroll, true);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideMouseDown);
    };
  }, [isOpen, updatePosition]);

  if (disabled) {
    return <>{children}</>;
  }

  const handleMouseEnter = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setHovered(true);
  };

  const handleMouseLeave = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setHovered(false);
      closeTimerRef.current = null;
    }, 90);
  };

  return (
    <>
      <span
        ref={triggerRef}
        role="button"
        tabIndex={0}
        aria-describedby={isOpen ? tooltipId : undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.stopPropagation();
            e.preventDefault();
            setPinned((prev) => !prev);
          }
        }}
        className="inline-flex w-fit max-w-full cursor-help items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        {children}
      </span>

      {mounted &&
        isOpen &&
        coords &&
        createPortal(
          <div
            ref={popoverRef}
            id={tooltipId}
            role="tooltip"
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className="animate-scale-in pointer-events-auto fixed z-[80] w-64 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-3 text-left"
            style={{
              left: coords.left,
              top: coords.top,
              transform:
                coords.placement === "top" ? "translateY(-100%)" : undefined,
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                {accentColor && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: accentColor }}
                    aria-hidden="true"
                  />
                )}
                <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {title}
                </span>
              </span>
              <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                {category}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-[17px] text-[var(--text-secondary)]">
              {description}
            </p>
          </div>,
          document.body
        )}
    </>
  );
}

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
  disablePopup = false,
}: {
  status: RequestStatus;
  size?: "xs" | "sm";
  disablePopup?: boolean;
}) {
  const style = STATUS_STYLE_MAP[status];
  return (
    <StatusDescriptionPopup
      title={status}
      description={STATUS_META[status].definition}
      accentColor={style.text}
      category="Status"
      disabled={disablePopup}
    >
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
    </StatusDescriptionPopup>
  );
}

const REQUESTER_STAGE_STYLES: Record<
  RequesterStage,
  { bg: string; border: string; text: string }
> = {
  Backlog: {
    bg: "var(--status-backlog-bg)",
    border: "var(--status-backlog-border)",
    text: "var(--status-backlog-text)",
  },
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
  Live: {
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
    case "Backlog":
      return <Layers {...props} />;
    case "Submitted":
      return <Inbox {...props} />;
    case "Under review":
      return <Clock {...props} />;
    case "Planned":
      return <CalendarRange {...props} />;
    case "In Development":
      return <Wrench {...props} />;
    case "Testing":
      return <FlaskConical {...props} />;
    case "Live":
      return <Rocket {...props} />;
  }
}

export function RequesterStagePill({
  status,
  devStage,
  releasedAt,
  size = "sm",
  disablePopup = false,
}: {
  status: RequestStatus;
  devStage?: DevStage | null;
  releasedAt?: string | null;
  size?: "xs" | "sm";
  disablePopup?: boolean;
}) {
  const stage = getRequesterStage({ status, devStage });
  if (stage === "Declined" || stage === "Withdrawn") {
    return (
      <StatusPill status={stage} size={size} disablePopup={disablePopup} />
    );
  }
  const style = REQUESTER_STAGE_STYLES[stage];
  const label =
    stage === "Live" && releasedAt && size === "sm"
      ? `Live · ${formatShortDate(releasedAt)}`
      : stage;

  return (
    <StatusDescriptionPopup
      title={stage}
      description={REQUESTER_STAGE_META[stage].description}
      accentColor={style.text}
      category="Stage"
      disabled={disablePopup}
    >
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
    </StatusDescriptionPopup>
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
      : "Live"
    : `Stage: ${DEV_STAGE_LABELS[devStage]}`;

  return (
    <StatusDescriptionPopup
      title={DEV_STAGE_LABELS[devStage]}
      description={DEV_STAGE_DESCRIPTIONS[devStage]}
      accentColor={style.text}
      category="Dev stage"
    >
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
    </StatusDescriptionPopup>
  );
}

export function UpdateNeededBadge({ compact = false }: { compact?: boolean }) {
  return (
    <StatusDescriptionPopup
      title="Needs update"
      description={UPDATE_NEEDED_DESCRIPTION}
      accentColor="var(--amber-text)"
      category="Attention"
    >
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
    </StatusDescriptionPopup>
  );
}

export function ComplianceBadge({ status }: { status: ComplianceStatus }) {
  if (status === "none") return null;

  if (status === "cleared") {
    return (
      <StatusDescriptionPopup
        title={COMPLIANCE_STATUS_META.cleared.label}
        description={COMPLIANCE_STATUS_META.cleared.description}
        accentColor="var(--committed-text)"
        category="Compliance"
      >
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
      </StatusDescriptionPopup>
    );
  }

  return (
    <StatusDescriptionPopup
      title={COMPLIANCE_STATUS_META[status].label}
      description={COMPLIANCE_STATUS_META[status].description}
      accentColor="var(--rose-text)"
      category="Compliance"
    >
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
    </StatusDescriptionPopup>
  );
}

export const TEAM_COLORS: Record<TeamName, string> = {
  Ops: "#4f46e5",
  Logistics: "#0284c7",
  Finance: "#059669",
  BD: "#d97706",
  HR: "#db2777",
  "Not stated": "#64748b",
};

export function TeamIcon({
  team,
  color,
  className = "h-4 w-4 shrink-0",
  strokeWidth = 1.85,
}: {
  team: TeamName | "All";
  color?: string;
  className?: string;
  strokeWidth?: number;
}) {
  const iconColor =
    color ?? (team === "All" ? undefined : (TEAM_COLORS[team] ?? "#64748b"));
  const props = {
    className,
    strokeWidth,
    style: iconColor ? { color: iconColor } : undefined,
    "aria-hidden": true as const,
  };

  switch (team) {
    case "All":
      return <LayoutGrid {...props} />;
    case "Ops":
      return <Cog {...props} />;
    case "Logistics":
      return <Truck {...props} />;
    case "Finance":
      return <Landmark {...props} />;
    case "BD":
      return <Briefcase {...props} />;
    case "HR":
      return <Users {...props} />;
    case "Not stated":
      return <CircleHelp {...props} />;
  }
}

export function RequestTypeBadge({
  type,
  compact = false,
}: {
  type: RequestType;
  compact?: boolean;
}) {
  if (type === "data_export") {
    return (
      <span
        className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-md border font-semibold leading-[15px] ${
          compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
        }`}
        style={{
          backgroundColor: "var(--committed-bg)",
          borderColor: "var(--committed-border)",
          color: "var(--committed-text)",
        }}
      >
        <span>Data Export</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-md border font-medium leading-[15px] ${
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
      } border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]`}
    >
      <span>Feature</span>
    </span>
  );
}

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
      <TeamIcon team={team} className="h-3 w-3 shrink-0" strokeWidth={2} />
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
  role?: "requester" | "product" | string;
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
  align = "left",
  hideNextReview = false,
}: {
  status: RequestStatus;
  timingType: TimingType;
  timingLabel: string | null;
  nextReviewLabel: string | null;
  variant?: "cell" | "card" | "hero";
  align?: "left" | "right";
  hideNextReview?: boolean;
}) {
  const alignClass =
    align === "right" ? "items-end text-right" : "items-start text-left";

  if (status === "Done" || timingType === "delivered") {
    return (
      <div className={`flex flex-col gap-0.5 ${alignClass}`}>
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
      <div className={`flex flex-col gap-1 ${alignClass}`}>
        <StatusDescriptionPopup
          title="Committed date"
          description="An agreed delivery date that the Product Team has committed to."
          accentColor="var(--committed-text)"
          category="Timing"
        >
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
        </StatusDescriptionPopup>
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
      <div className={`flex flex-col gap-1 ${alignClass}`}>
        <StatusDescriptionPopup
          title="Estimated timeframe"
          description="A provisional target window that helps set expectations — may shift if higher-priority work comes in."
          accentColor="var(--estimate-text)"
          category="Timing"
        >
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
        </StatusDescriptionPopup>
        {variant !== "card" && (
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Estimate — may change
          </span>
        )}
      </div>
    );
  }

  const cleanedReview = formatReviewLabel(nextReviewLabel);

  return (
      <div className={`flex flex-col gap-1 ${alignClass}`}>
        <StatusDescriptionPopup
          title="Not estimated"
          description="Too early to set a delivery date. The Product Team will review this request at the next review cycle."
          accentColor="var(--text-secondary)"
          category="Timing"
        >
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
        </StatusDescriptionPopup>
        {!hideNextReview && (
          <span
            className={`text-[11px] leading-[16px] ${
              variant === "card" ? "line-clamp-1" : ""
            }`}
            style={{
              color: cleanedReview ? "var(--text-secondary)" : "var(--amber-text)",
            }}
          >
            {cleanedReview
              ? `Next review: ${cleanedReview}`
              : "Needs review date"}
          </span>
        )}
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
  "Under review",
  "Backlog",
  "Planned",
  "In Development",
  "Testing",
  "Live",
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
      <div
        className={`grid gap-1 ${
          steps.length === 7 ? "grid-cols-7" : "grid-cols-6"
        }`}
      >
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

              <StatusDescriptionPopup
                title={step}
                description={
                  isRequester
                    ? REQUESTER_STAGE_META[step as RequesterStage].description
                    : STATUS_META[step as RequestStatus].definition
                }
                accentColor={
                  isCurrent
                    ? "var(--accent)"
                    : isCompleted
                      ? "var(--committed-text)"
                      : "var(--text-muted)"
                }
                category={isRequester ? "Stage" : "Status"}
              >
                <span className="relative z-10 flex flex-col items-center">
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold"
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
                </span>
              </StatusDescriptionPopup>
            </div>
          );
        })}
      </div>
    </div>
  );
}
