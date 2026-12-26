"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Edit3,
  FileText,
  GitBranch,
  MessageSquare,
  Target,
  X,
} from "lucide-react";
import {
  DEFAULT_SUCCESS_TARGETS,
  computeWorkspaceAnalytics,
  type SuccessTargets,
} from "@/lib/analytics";
import { canViewAllTeams, formatShortDate } from "@/lib/rules";
import type {
  Persona,
  RequestRecord,
  RequesterDisplayStatus,
  TeamName,
} from "@/lib/types";
import { DigestModal } from "./DigestModal";
import { KpiCards } from "./KpiCards";
import { StatusPill, TeamTag } from "./StatusBadges";

export type ScheduleStatusFilter =
  | "committed"
  | "estimate"
  | "waiting"
  | "needs_update";

interface InsightsDashboardViewProps {
  requests: RequestRecord[];
  today: string;
  activePersona: Persona;
  selectedTeam?: "All" | TeamName;
  onOpenRequest: (req: RequestRecord) => void;
  onNavigateAttention: () => void;
  onFilterOpen: () => void;
  onFilterUnscheduled: () => void;
  onOpenTimeline: () => void;
  onOpenRequestChat?: (req: RequestRecord) => void;
  onSelectDepartment?: (team: "All" | TeamName) => void;
  onFilterStage?: (stage: RequesterDisplayStatus) => void;
  onFilterScheduleStatus?: (status: ScheduleStatusFilter) => void;
}

type StageKey =
  | "inProgress"
  | "planned"
  | "unscheduled"
  | "done"
  | "closedOther";

const TEAM_STAGE_LEGEND: ReadonlyArray<{
  key: StageKey;
  label: string;
  color: string;
}> = [
  { key: "inProgress", label: "In progress", color: "#3b82f6" },
  { key: "planned", label: "Planned", color: "#6366f1" },
  { key: "unscheduled", label: "Not scheduled", color: "#94a3b8" },
  { key: "done", label: "Done", color: "#10b981" },
  { key: "closedOther", label: "Declined / Withdrawn", color: "#f43f5e" },
];

const SHORT_MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

function parseCalendarTile(isoDate: string): { month: string; day: string } {
  const m = isoDate.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return { month: "—", day: "—" };
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  return {
    month: SHORT_MONTHS[monthIdx] ?? "—",
    day: Number.isFinite(day) ? String(day) : "—",
  };
}

function getUrgencyBadge(daysUntil: number): {
  label: string;
  urgent: boolean;
} {
  if (daysUntil <= 0) return { label: "Due today", urgent: true };
  if (daysUntil === 1) return { label: "Tomorrow", urgent: true };
  return { label: `In ${daysUntil}d`, urgent: daysUntil <= 14 };
}

function shouldShowCycleLabel(
  rawLabel: string | null | undefined,
  isoDate: string,
  formattedDate: string
): boolean {
  const label = (rawLabel ?? "").trim();
  if (!label) return false;
  const lower = label.toLowerCase();
  const fmtLower = formattedDate.trim().toLowerCase();
  const isoLower = isoDate.trim().toLowerCase();
  if (lower === fmtLower || lower === isoLower) return false;
  if (
    lower === `${fmtLower} review` ||
    lower === `review ${fmtLower}` ||
    lower === `review: ${fmtLower}`
  ) {
    return false;
  }
  return true;
}

function ProgressRing({
  pct,
  color,
  size = 48,
}: {
  pct: number;
  color: string;
  size?: number;
}) {
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="var(--bg-subtle)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className="transition-all duration-500"
      />
    </svg>
  );
}

export function InsightsDashboardView({
  requests,
  today,
  activePersona,
  selectedTeam = "All",
  onOpenRequest,
  onNavigateAttention,
  onFilterOpen,
  onFilterUnscheduled,
  onOpenTimeline,
  onOpenRequestChat,
  onSelectDepartment,
  onFilterStage,
  onFilterScheduleStatus,
}: InsightsDashboardViewProps) {
  const [digestOpen, setDigestOpen] = useState(false);
  const [targets, setTargets] = useState<SuccessTargets>(
    DEFAULT_SUCCESS_TARGETS
  );
  const [editingTargets, setEditingTargets] = useState(false);
  const [targetDraft, setTargetDraft] = useState({
    timingCoverageTargetPct: String(
      DEFAULT_SUCCESS_TARGETS.timingCoverageTargetPct
    ),
    reasonCoverageTargetPct: String(
      DEFAULT_SUCCESS_TARGETS.reasonCoverageTargetPct
    ),
    medianTriageTargetDays: String(
      DEFAULT_SUCCESS_TARGETS.medianTriageTargetDays
    ),
  });
  const [savingTargets, setSavingTargets] = useState(false);
  const [targetsMessage, setTargetsMessage] = useState<string | null>(null);

  // Interactive chart highlighting state
  const [pinnedStage, setPinnedStage] = useState<StageKey | null>(null);
  const [hoveredStage, setHoveredStage] = useState<StageKey | null>(null);
  const [hoveredScheduleKey, setHoveredScheduleKey] = useState<string | null>(
    null
  );
  const activeStage = hoveredStage ?? pinnedStage;

  const isProduct = activePersona.role === "product";
  const isCrossTeamAudience = canViewAllTeams(activePersona.role);
  const isSingleDepartmentScope =
    !isCrossTeamAudience || selectedTeam !== "All";
  const scopedDepartmentLabel =
    isCrossTeamAudience && selectedTeam !== "All"
      ? selectedTeam
      : activePersona.team;

  useEffect(() => {
    if (!isCrossTeamAudience) return;
    let active = true;
    fetch("/api/analytics/targets", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.targets) return;
        setTargets(data.targets as SuccessTargets);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isCrossTeamAudience]);

  // Clear pinned stage filter when switching to single-department scope
  useEffect(() => {
    if (isSingleDepartmentScope) {
      setPinnedStage(null);
      setHoveredStage(null);
    }
  }, [isSingleDepartmentScope]);

  function openTargetEditor() {
    setTargetDraft({
      timingCoverageTargetPct: String(targets.timingCoverageTargetPct),
      reasonCoverageTargetPct: String(targets.reasonCoverageTargetPct),
      medianTriageTargetDays: String(targets.medianTriageTargetDays),
    });
    setTargetsMessage(null);
    setEditingTargets(true);
  }

  async function handleSaveTargets(e: React.FormEvent) {
    e.preventDefault();
    setSavingTargets(true);
    setTargetsMessage(null);
    try {
      const res = await fetch("/api/analytics/targets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timingCoverageTargetPct: Number.parseInt(
            targetDraft.timingCoverageTargetPct,
            10
          ),
          reasonCoverageTargetPct: Number.parseInt(
            targetDraft.reasonCoverageTargetPct,
            10
          ),
          medianTriageTargetDays: Number.parseInt(
            targetDraft.medianTriageTargetDays,
            10
          ),
          weeklyFollowupsBaseline: targets.weeklyFollowupsBaseline,
          weeklyFollowupsTarget: targets.weeklyFollowupsTarget,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.targets) {
        setTargetsMessage(data?.error || "Could not save targets.");
        return;
      }
      setTargets(data.targets as SuccessTargets);
      setEditingTargets(false);
    } catch {
      setTargetsMessage("Network error while saving targets.");
    } finally {
      setSavingTargets(false);
    }
  }

  const analytics = useMemo(
    () => computeWorkspaceAnalytics(requests, today),
    [requests, today]
  );

  const reqById = useMemo(() => {
    const map = new Map<string, RequestRecord>();
    for (const r of requests) map.set(r.id, r);
    return map;
  }, [requests]);

  const onTrackCount = analytics.openCount - analytics.needsUpdateCount;

  const timingOpenTotal = Math.max(1, analytics.openCount);
  const committedPct = Math.round(
    (analytics.timingBreakdown.committed / timingOpenTotal) * 100
  );
  const estimatePct = Math.round(
    (analytics.timingBreakdown.estimate / timingOpenTotal) * 100
  );
  const notEstPct = Math.round(
    (analytics.timingBreakdown.notEstimatedReviewed / timingOpenTotal) * 100
  );
  const needsUpdPct = Math.round(
    (analytics.timingBreakdown.needsUpdate / timingOpenTotal) * 100
  );

  const maxTeamTotal = Math.max(
    1,
    ...analytics.teamBreakdown.map((t) => t.total)
  );
  const maxStageCount = Math.max(
    1,
    ...analytics.stageBreakdown.map((s) => s.count)
  );
  const firstFollowUpReq = useMemo(
    () => requests.find((r) => (r.pendingFollowUpCount ?? 0) > 0) ?? null,
    [requests]
  );

  // Target evaluations
  const timingMet =
    analytics.timingCoveragePct >= targets.timingCoverageTargetPct;
  const reasonMet =
    analytics.reasonCoveragePct >= targets.reasonCoverageTargetPct;
  const hasTriageData = analytics.medianTriageDays !== null;
  const triageMet = hasTriageData
    ? (analytics.medianTriageDays as number) <= targets.medianTriageTargetDays
    : false;
  const evaluatedTargets = hasTriageData ? 3 : 2;
  const metTargetsCount = [
    timingMet,
    reasonMet,
    ...(hasTriageData ? [triageMet] : []),
  ].filter(Boolean).length;

  const triageScaleMax = Math.max(
    analytics.medianTriageDays ?? 0,
    targets.medianTriageTargetDays,
    1
  ) * 1.25;
  const triageBarPct = hasTriageData
    ? Math.min(
        100,
        ((analytics.medianTriageDays as number) / triageScaleMax) * 100
      )
    : 0;
  const triageTargetPct = Math.min(
    100,
    (targets.medianTriageTargetDays / triageScaleMax) * 100
  );

  const scheduleRows = [
    {
      key: "committed",
      label: "Firm delivery date",
      sub: "Agreed target date for Planned or In Progress work",
      count: analytics.timingBreakdown.committed,
      pct: committedPct,
      color: "#10b981",
      textVar: "var(--committed-text)",
      onClick: onFilterScheduleStatus
        ? () => onFilterScheduleStatus("committed")
        : onOpenTimeline,
    },
    {
      key: "estimate",
      label: "Rough estimate",
      sub: "Tentative timeframe that may still move",
      count: analytics.timingBreakdown.estimate,
      pct: estimatePct,
      color: "#6366f1",
      textVar: "var(--estimate-text)",
      onClick: onFilterScheduleStatus
        ? () => onFilterScheduleStatus("estimate")
        : onOpenTimeline,
    },
    {
      key: "waiting",
      label: "Waiting for next review",
      sub: "Too early for a date — next review date is scheduled",
      count: analytics.timingBreakdown.notEstimatedReviewed,
      pct: notEstPct,
      color: "#64748b",
      textVar: "var(--text-secondary)",
      onClick: onFilterScheduleStatus
        ? () => onFilterScheduleStatus("waiting")
        : onFilterUnscheduled,
    },
    {
      key: "needs_update",
      label: "Needs an update",
      sub: "Target date passed, or no review date set yet",
      count: analytics.timingBreakdown.needsUpdate,
      pct: needsUpdPct,
      color: "#f59e0b",
      textVar: "var(--amber-text)",
      onClick: onFilterScheduleStatus
        ? () => onFilterScheduleStatus("needs_update")
        : onNavigateAttention,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Unified Hero Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Dashboard
            </h1>
            {isCrossTeamAudience && selectedTeam !== "All" && (
              <button
                type="button"
                onClick={() => onSelectDepartment?.("All")}
                aria-label={`Clear ${selectedTeam} department filter`}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-sans text-xs font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)]"
              >
                <span>{selectedTeam}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {!isCrossTeamAudience && (
              <span
                className="rounded-full border px-2.5 py-0.5 font-sans text-[11px] font-medium"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-hairline)",
                  color: "var(--text-muted)",
                }}
              >
                {activePersona.team} department
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] sm:text-sm">
            {!isSingleDepartmentScope
              ? "A cross-department snapshot of open work, delivery dates, and recent schedule changes."
              : `A snapshot of ${scopedDepartmentLabel}'s open requests, delivery dates, and recent schedule changes.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-[var(--shadow-card)]">
            <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
              {analytics.totalCount}
            </strong>{" "}
            total ·{" "}
            <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
              {analytics.openCount}
            </strong>{" "}
            open ·{" "}
            <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
              {analytics.closedCount}
            </strong>{" "}
            closed
          </span>
          {isCrossTeamAudience && (
            <button
              type="button"
              onClick={() => setDigestOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Weekly Digest</span>
            </button>
          )}
        </div>
      </div>

      {/* Requester Pending Follow-Up Banner */}
      {!isCrossTeamAudience && analytics.pendingFollowUpCount > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs"
          style={{
            backgroundColor: "var(--amber-bg)",
            borderColor: "var(--amber-border)",
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <MessageSquare
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--amber-text)" }}
              aria-hidden="true"
            />
            <span className="text-[var(--text-primary)]">
              <strong style={{ color: "var(--amber-text)" }}>
                {analytics.pendingFollowUpCount}{" "}
                {analytics.pendingFollowUpCount === 1
                  ? "follow-up needs"
                  : "follow-ups need"}{" "}
                your response
              </strong>{" "}
              — Engineering or Product requested clarification or supporting documents.
            </span>
          </div>
          {firstFollowUpReq && (
            <button
              type="button"
              onClick={() =>
                onOpenRequestChat
                  ? onOpenRequestChat(firstFollowUpReq)
                  : onOpenRequest(firstFollowUpReq)
              }
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[var(--amber-border)] bg-[var(--bg-surface)] px-3 text-[11px] font-semibold transition-colors hover:brightness-95"
              style={{ color: "var(--amber-text)" }}
            >
              <span>Reply on {firstFollowUpReq.id}</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Row 1: 4 Operational KPI Cards */}
      <KpiCards
        requests={requests}
        isProduct={isCrossTeamAudience}
        onFilterOpen={onFilterOpen}
        onFilterUnscheduled={onFilterUnscheduled}
        onFilterAttention={onNavigateAttention}
        onOpenTimeline={onOpenTimeline}
      />

      {/* Row 2: Unified Performance & Targets Panel */}
      <section
        data-tour="insights-scorecard"
        aria-label="Performance and targets"
        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Target
              className="h-4 w-4 shrink-0 text-[var(--accent)]"
              aria-hidden="true"
            />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {isCrossTeamAudience
                ? "Performance & Targets"
                : `${scopedDepartmentLabel} Performance & Targets`}
            </h2>
            <span
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
              style={
                metTargetsCount === evaluatedTargets
                  ? {
                      backgroundColor: "var(--committed-bg)",
                      borderColor: "var(--committed-border)",
                      color: "var(--committed-text)",
                    }
                  : {
                      backgroundColor: "var(--amber-bg)",
                      borderColor: "var(--amber-border)",
                      color: "var(--amber-text)",
                    }
              }
            >
              {metTargetsCount === evaluatedTargets
                ? `All ${evaluatedTargets} targets met`
                : `${metTargetsCount} of ${evaluatedTargets} targets met`}
            </span>
            {isCrossTeamAudience && targets.updatedAt && (
              <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
                Last updated {formatShortDate(targets.updatedAt)}
                {targets.updatedBy ? ` by ${targets.updatedBy}` : ""}
              </span>
            )}
          </div>
          {isProduct && !editingTargets && (
            <button
              type="button"
              onClick={openTargetEditor}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit targets</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] pt-4 sm:grid-cols-2 sm:gap-y-4 sm:divide-y-0 lg:grid-cols-3 lg:gap-y-0 lg:divide-x">
          {/* Metric 1: On-Track Timing */}
          <button
            type="button"
            onClick={onNavigateAttention}
            className="group flex items-center justify-between gap-3 py-3 text-left transition-colors sm:py-1 sm:pr-5"
          >
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-medium text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
                On-Track Timing
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  {analytics.timingCoveragePct}%
                </span>
                <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                  Target ≥ {targets.timingCoverageTargetPct}%
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                <span className="tabular-nums text-[var(--text-muted)]">
                  {onTrackCount} of {analytics.openCount} open
                </span>
                {timingMet ? (
                  <span
                    className="shrink-0 whitespace-nowrap font-semibold"
                    style={{ color: "var(--committed-text)" }}
                  >
                    Met
                  </span>
                ) : (
                  <span
                    className="shrink-0 whitespace-nowrap font-semibold group-hover:underline"
                    style={{ color: "var(--amber-text)" }}
                  >
                    {analytics.needsUpdateCount > 0
                      ? `${analytics.needsUpdateCount} need update →`
                      : "Below target"}
                  </span>
                )}
              </div>
            </div>
            <ProgressRing
              pct={analytics.timingCoveragePct}
              color={
                timingMet
                  ? "#10b981"
                  : analytics.timingCoveragePct >= 65
                    ? "#f59e0b"
                    : "#f43f5e"
              }
            />
          </button>

          {/* Metric 2: Changes with a Reason */}
          <div className="flex items-center justify-between gap-3 py-3 sm:py-1 lg:px-5">
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Changes with a Reason
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  {analytics.reasonCoveragePct}%
                </span>
                <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                  Target ≥ {targets.reasonCoverageTargetPct}%
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                <span className="inline-flex items-center gap-1 tabular-nums text-[var(--text-muted)]">
                  <CheckCircle2
                    className="h-3 w-3 shrink-0"
                    style={{
                      color: reasonMet
                        ? "var(--committed-text)"
                        : "var(--amber-text)",
                    }}
                    aria-hidden="true"
                  />
                  <span>
                    {analytics.explainedDecisionUpdates} of{" "}
                    {analytics.totalDecisionUpdates} logged
                  </span>
                </span>
                <span
                  className="shrink-0 font-semibold"
                  style={{
                    color: reasonMet
                      ? "var(--committed-text)"
                      : "var(--amber-text)",
                  }}
                >
                  {reasonMet ? "Met" : "Below target"}
                </span>
              </div>
            </div>
            <ProgressRing
              pct={analytics.reasonCoveragePct}
              color={reasonMet ? "#10b981" : "#6366f1"}
            />
          </div>

          {/* Metric 3: Time to First Review */}
          <div className="flex flex-col justify-center space-y-2 py-3 sm:py-1 lg:pl-5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--text-secondary)]">
                Time to First Review
              </span>
              {hasTriageData && (
                <span
                  className="shrink-0 text-[11px] font-semibold tabular-nums"
                  style={{
                    color: triageMet
                      ? "var(--committed-text)"
                      : "var(--amber-text)",
                  }}
                >
                  {triageMet
                    ? "Met"
                    : `+${(analytics.medianTriageDays as number) - targets.medianTriageTargetDays}d over`}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              {!hasTriageData ? (
                <>
                  <span className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                    —
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    no reviews yet
                  </span>
                </>
              ) : (
                <>
                  <span className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                    {analytics.medianTriageDays}{" "}
                    {analytics.medianTriageDays === 1 ? "day" : "days"}
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                    typical · Target ≤ {targets.medianTriageTargetDays}d
                  </span>
                </>
              )}
            </div>
            <div
              className="relative h-2 w-full rounded-full bg-[var(--bg-subtle)]"
              title={`Target: ≤ ${targets.medianTriageTargetDays} days`}
            >
              {hasTriageData && (
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${triageBarPct}%`,
                    backgroundColor: triageMet ? "#10b981" : "#f59e0b",
                  }}
                />
              )}
              <div
                className="absolute -bottom-1 -top-1 w-0.5 rounded-full bg-[var(--text-primary)]/70"
                style={{ left: `${triageTargetPct}%` }}
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        {/* Inline Target Editor (PM only — preserves exact E2E labels & button text) */}
        {isProduct && editingTargets && (
          <form
            onSubmit={handleSaveTargets}
            className="mt-4 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 p-4"
          >
            {targetsMessage && (
              <div
                role="alert"
                className="rounded-lg border border-[var(--rose-border)] bg-[var(--rose-bg)] px-3 py-2 text-xs text-[var(--rose-text)]"
              >
                {targetsMessage}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Timing target (%)
                </span>
                <input
                  type="number"
                  min={50}
                  max={100}
                  required
                  value={targetDraft.timingCoverageTargetPct}
                  onChange={(e) =>
                    setTargetDraft((prev) => ({
                      ...prev,
                      timingCoverageTargetPct: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Reason target (%)
                </span>
                <input
                  type="number"
                  min={50}
                  max={100}
                  required
                  value={targetDraft.reasonCoverageTargetPct}
                  onChange={(e) =>
                    setTargetDraft((prev) => ({
                      ...prev,
                      reasonCoverageTargetPct: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  First review (days)
                </span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  required
                  value={targetDraft.medianTriageTargetDays}
                  onChange={(e) =>
                    setTargetDraft((prev) => ({
                      ...prev,
                      medianTriageTargetDays: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTargets(false)}
                className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-row-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTargets}
                className="h-8 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
              >
                {savingTargets ? "Saving..." : "Save targets"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Row 3: Interactive 2-Column Charts */}
      <section
        data-tour="insights-charts"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        {/* Left: Requests by Department (Cross-Dept) OR Stage Breakdown (Single-Dept) */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          {!isSingleDepartmentScope ? (
            <>
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Requests by Department
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Click a stage pill to highlight, or click a department to drill down.
              </p>

              {analytics.teamBreakdown.length === 0 ? (
                <p className="mt-6 text-xs text-[var(--text-muted)]">
                  No requests available in this scope yet.
                </p>
              ) : (
                <>
                  {/* Interactive Stage Legend */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-b border-[var(--border-hairline)] pb-3">
                    {TEAM_STAGE_LEGEND.map((item) => {
                      const isPinned = pinnedStage === item.key;
                      const isDimmed =
                        activeStage !== null && activeStage !== item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            setPinnedStage((prev) =>
                              prev === item.key ? null : item.key
                            )
                          }
                          onMouseEnter={() => setHoveredStage(item.key)}
                          onMouseLeave={() => setHoveredStage(null)}
                          aria-pressed={isPinned}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all ${
                            isPinned
                              ? "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                              : "border-[var(--border-hairline)] bg-transparent text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          }`}
                          style={{ opacity: isDimmed ? 0.45 : 1 }}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                    {pinnedStage && (
                      <button
                        type="button"
                        onClick={() => {
                          setPinnedStage(null);
                          setHoveredStage(null);
                        }}
                        className="px-1.5 text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Interactive Department Bars */}
                  <div className="mt-3 space-y-1.5">
                    {analytics.teamBreakdown.map((row) => {
                      const parts: string[] = [];
                      if (row.inProgress > 0)
                        parts.push(`${row.inProgress} in progress`);
                      if (row.planned > 0) parts.push(`${row.planned} planned`);
                      if (row.unscheduled > 0)
                        parts.push(`${row.unscheduled} not scheduled`);
                      if (row.done > 0) parts.push(`${row.done} done`);
                      if (row.closedOther > 0)
                        parts.push(`${row.closedOther} declined/withdrawn`);

                      const activeCount = activeStage ? row[activeStage] : row.total;
                      const barContent = (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <TeamTag team={row.team} />
                              <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                                {parts.join(" · ")}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                                {activeStage ? (
                                  <>
                                    {activeCount}{" "}
                                    <span className="font-sans font-normal text-[var(--text-muted)]">
                                      of {row.total}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    {row.total}{" "}
                                    <span className="font-sans font-normal text-[var(--text-muted)]">
                                      {row.total === 1 ? "request" : "requests"}
                                    </span>
                                  </>
                                )}
                              </span>
                              {onSelectDepartment && (
                                <ArrowRight
                                  className="h-3.5 w-3.5 text-[var(--accent-text)] opacity-0 transition-opacity group-hover:opacity-100"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          </div>
                          {/* Full-width background scale track */}
                          <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                            <div
                              className="flex h-full gap-[2px] overflow-hidden rounded-full transition-all duration-300"
                              style={{
                                width: `${(row.total / maxTeamTotal) * 100}%`,
                                minWidth: "24px",
                              }}
                            >
                              {TEAM_STAGE_LEGEND.map((seg) => {
                                const segCount = row[seg.key];
                                if (segCount <= 0) return null;
                                const dimSeg =
                                  activeStage !== null &&
                                  activeStage !== seg.key;
                                return (
                                  <div
                                    key={seg.key}
                                    className="transition-opacity duration-150"
                                    style={{
                                      width: `${(segCount / row.total) * 100}%`,
                                      backgroundColor: seg.color,
                                      opacity: dimSeg ? 0.18 : 1,
                                    }}
                                    title={`${seg.label}: ${segCount}`}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        </>
                      );

                      if (onSelectDepartment) {
                        return (
                          <button
                            key={row.team}
                            type="button"
                            onClick={() => onSelectDepartment(row.team)}
                            className="group -mx-2.5 block w-[calc(100%+1.25rem)] rounded-xl p-2.5 text-left transition-colors hover:bg-[var(--bg-row-hover)]"
                          >
                            {barContent}
                          </button>
                        );
                      }

                      return (
                        <div key={row.team} className="py-1.5">
                          {barContent}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {scopedDepartmentLabel} Requests by Stage
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                All {analytics.totalCount} {scopedDepartmentLabel}{" "}
                {analytics.totalCount === 1 ? "request" : "requests"} — click any stage to filter.
              </p>

              {analytics.totalCount === 0 ? (
                <p className="mt-6 text-xs text-[var(--text-muted)]">
                  No {scopedDepartmentLabel} requests submitted yet.
                </p>
              ) : (
                <div className="mt-4 space-y-1.5">
                  {analytics.stageBreakdown.map((row) => {
                    const inner = (
                      <>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: row.color }}
                              aria-hidden="true"
                            />
                            <span>{row.stage}</span>
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                              {row.count}{" "}
                              <span className="font-sans font-normal text-[var(--text-muted)]">
                                ({row.pct}%)
                              </span>
                            </span>
                            {onFilterStage && (
                              <ArrowRight
                                className="h-3.5 w-3.5 text-[var(--accent-text)] opacity-0 transition-opacity group-hover:opacity-100"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </div>
                        <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width:
                                row.count > 0
                                  ? `${Math.max(6, (row.count / maxStageCount) * 100)}%`
                                  : "0%",
                              backgroundColor: row.color,
                            }}
                          />
                        </div>
                      </>
                    );

                    if (onFilterStage) {
                      return (
                        <button
                          key={row.stage}
                          type="button"
                          onClick={() => onFilterStage(row.stage)}
                          className="group -mx-2 block w-[calc(100%+1rem)] rounded-xl p-2 text-left transition-colors hover:bg-[var(--bg-row-hover)]"
                        >
                          {inner}
                        </button>
                      );
                    }

                    return (
                      <div key={row.stage} className="py-1.5">
                        {inner}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Right: Schedule Status of Open Requests */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Schedule Status of Open Requests
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                How clear the timeline is right now — click any row to inspect.
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
              {analytics.openCount} open
            </span>
          </div>

          {/* Unified 100% Segmented Composition Bar */}
          <div
            className="mt-3.5 flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-[var(--bg-subtle)]"
            aria-hidden="true"
          >
            {scheduleRows.map((item) => {
              if (item.count <= 0) return null;
              const isDimmed =
                hoveredScheduleKey !== null && hoveredScheduleKey !== item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setHoveredScheduleKey(item.key)}
                  onMouseLeave={() => setHoveredScheduleKey(null)}
                  onClick={item.onClick}
                  title={`${item.label}: ${item.count} (${item.pct}%)`}
                  className="h-full transition-opacity duration-150"
                  style={{
                    width: `${item.pct}%`,
                    backgroundColor: item.color,
                    opacity: isDimmed ? 0.25 : 1,
                  }}
                />
              );
            })}
          </div>

          {/* Interactive Breakdown Rows */}
          <div className="mt-4 space-y-1.5">
            {scheduleRows.map((item) => {
              const isDimmed =
                hoveredScheduleKey !== null && hoveredScheduleKey !== item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onMouseEnter={() => setHoveredScheduleKey(item.key)}
                  onMouseLeave={() => setHoveredScheduleKey(null)}
                  onClick={item.onClick}
                  className="group -mx-2.5 block w-[calc(100%+1.25rem)] rounded-xl p-2.5 text-left transition-all hover:bg-[var(--bg-row-hover)]"
                  style={{ opacity: isDimmed ? 0.55 : 1 }}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span
                          className="text-xs font-semibold"
                          style={{ color: item.textVar }}
                        >
                          {item.label}
                        </span>
                      </div>
                      <div className="mt-0.5 pl-[18px] text-[11px] text-[var(--text-muted)]">
                        {item.sub}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                      <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                        {item.count}{" "}
                        <span className="font-sans font-normal text-[var(--text-muted)]">
                          ({item.pct}%)
                        </span>
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                        style={{ color: item.textVar }}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${item.pct}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Row 4: Balanced Actionable Feeds (items-start prevents blank void) */}
      <section className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Left: Recent Schedule Changes */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <GitBranch
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: "var(--amber-text)" }}
                aria-hidden="true"
              />
              <div>
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Recent Schedule Changes
                </h3>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Requests whose target date or priority moved, and why.
                </p>
              </div>
            </div>
            <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[var(--text-muted)]">
              {analytics.recentShifts.length} logged
            </span>
          </div>

          {analytics.recentShifts.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-5 text-center text-xs text-[var(--text-muted)]">
              No date or priority changes logged yet.
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {analytics.recentShifts.map((shift, idx) => {
                const req = reqById.get(shift.requestId);
                return (
                  <li key={`${shift.requestId}-${shift.date}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => req && onOpenRequest(req)}
                      className="group block w-full rounded-xl border border-l-4 border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-left transition-colors hover:bg-[var(--bg-row-hover)]"
                      style={{ borderLeftColor: "var(--amber-border)" }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                            {shift.requestId}
                          </span>
                          <TeamTag team={shift.team} />
                          {shift.displacedById && (
                            <span
                              className="inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                              style={{
                                backgroundColor: "var(--amber-bg)",
                                borderColor: "var(--amber-border)",
                                color: "var(--amber-text)",
                              }}
                            >
                              Bumped by {shift.displacedById}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                          {formatShortDate(shift.date)}
                        </span>
                      </div>
                      <div className="mt-2 truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                        {shift.title}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-1 text-[var(--text-secondary)] line-through opacity-80">
                          {shift.from}
                        </span>
                        <ArrowRight
                          className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                        <span
                          className="rounded-md border px-2 py-1 font-semibold"
                          style={{
                            backgroundColor: "var(--estimate-bg)",
                            borderColor: "var(--estimate-border)",
                            color: "var(--estimate-text)",
                          }}
                        >
                          {shift.to}
                        </span>
                      </div>
                      {shift.reason.trim().length > 0 && (
                        <p className="mt-2.5 rounded-lg bg-[var(--bg-subtle)]/75 px-3 py-2 text-[11px] leading-[16px] text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--text-primary)]">
                            Why:
                          </span>{" "}
                          {shift.reason}
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Transparency Footer */}
          <div
            className="mt-4 flex items-center gap-1.5 border-t border-[var(--border-hairline)] pt-3 text-[11px] font-medium"
            style={{
              color: reasonMet ? "var(--committed-text)" : "var(--amber-text)",
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              <strong className="tabular-nums">
                {analytics.reasonCoveragePct}%
              </strong>{" "}
              of schedule updates include a documented reason
            </span>
          </div>
        </div>

        {/* Right: Upcoming Reviews (with Design 2 mini calendar date tiles) */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <CalendarClock
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
                aria-hidden="true"
              />
              <div>
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Upcoming Reviews
                </h3>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Unscheduled requests with a scheduled next review date.
                </p>
              </div>
            </div>
            {analytics.needsUpdateCount > 0 && (
              <button
                type="button"
                onClick={onNavigateAttention}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-semibold hover:underline"
                style={{ color: "var(--amber-text)" }}
              >
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                <span>{analytics.needsUpdateCount} need update →</span>
              </button>
            )}
          </div>

          {analytics.upcomingReviews.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-5 text-center text-xs text-[var(--text-muted)]">
              No upcoming review cycles scheduled for unestimated requests.
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {analytics.upcomingReviews.map((rev) => {
                const req = reqById.get(rev.requestId);
                const formattedDate = formatShortDate(rev.nextReviewDate);
                const tile = parseCalendarTile(rev.nextReviewDate);
                const urgency = getUrgencyBadge(rev.daysUntilReview);
                const showCycleLabel = shouldShowCycleLabel(
                  rev.nextReviewLabel,
                  rev.nextReviewDate,
                  formattedDate
                );

                return (
                  <li key={rev.requestId}>
                    <button
                      type="button"
                      onClick={() => req && onOpenRequest(req)}
                      className="group flex w-full items-center gap-3.5 rounded-xl border border-[var(--border-hairline)] p-3 text-left transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--bg-row-hover)]"
                    >
                      {/* Mini Calendar Date Tile */}
                      <div
                        className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-center"
                        aria-hidden="true"
                      >
                        <span className="text-[10px] font-bold leading-none tracking-wide text-[var(--accent-text)]">
                          {tile.month}
                        </span>
                        <span className="mt-0.5 font-display text-base font-bold leading-none tabular-nums text-[var(--text-primary)]">
                          {tile.day}
                        </span>
                      </div>

                      {/* Review Metadata */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                            {rev.requestId}
                          </span>
                          <TeamTag team={rev.team} />
                          <StatusPill status={rev.status} size="xs" />
                        </div>
                        <div className="mt-1 truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                          {rev.title}
                        </div>
                        {showCycleLabel && (
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            Cycle: {rev.nextReviewLabel}
                          </div>
                        )}
                      </div>

                      {/* Relative Urgency Badge */}
                      <div className="shrink-0">
                        <span
                          className="inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                          style={
                            urgency.urgent
                              ? {
                                  backgroundColor: "var(--amber-bg)",
                                  borderColor: "var(--amber-border)",
                                  color: "var(--amber-text)",
                                }
                              : {
                                  backgroundColor: "var(--bg-subtle)",
                                  borderColor: "var(--border-hairline)",
                                  color: "var(--text-secondary)",
                                }
                          }
                        >
                          {urgency.label}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <DigestModal
        open={digestOpen}
        onClose={() => setDigestOpen(false)}
        requests={requests}
        today={today}
        activePersona={activePersona}
      />
    </div>
  );
}
