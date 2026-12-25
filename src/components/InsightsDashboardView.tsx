"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  GitBranch,
  MessageSquare,
  ShieldCheck,
  Target,
} from "lucide-react";
import {
  DEFAULT_SUCCESS_TARGETS,
  computeWorkspaceAnalytics,
  type SuccessTargets,
} from "@/lib/analytics";
import { canViewAllTeams, formatShortDate } from "@/lib/rules";
import type { Persona, RequestRecord, TeamName } from "@/lib/types";
import { DigestModal } from "./DigestModal";
import { StatusPill, TeamTag } from "./StatusBadges";
import { KpiCards } from "./KpiCards";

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
}

const TEAM_STAGE_LEGEND = [
  { label: "In progress", color: "#3b82f6" },
  { label: "Planned", color: "#6366f1" },
  { label: "Not scheduled", color: "#94a3b8" },
  { label: "Done", color: "#10b981" },
  { label: "Declined / Withdrawn", color: "#f43f5e" },
] as const;

function ProgressRing({
  pct,
  color,
  size = 52,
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
    weeklyFollowupsBaseline: "",
    weeklyFollowupsTarget: "",
  });
  const [savingTargets, setSavingTargets] = useState(false);
  const [targetsMessage, setTargetsMessage] = useState<string | null>(null);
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

  function openTargetEditor() {
    setTargetDraft({
      timingCoverageTargetPct: String(targets.timingCoverageTargetPct),
      reasonCoverageTargetPct: String(targets.reasonCoverageTargetPct),
      medianTriageTargetDays: String(targets.medianTriageTargetDays),
      weeklyFollowupsBaseline:
        targets.weeklyFollowupsBaseline !== null
          ? String(targets.weeklyFollowupsBaseline)
          : "",
      weeklyFollowupsTarget:
        targets.weeklyFollowupsTarget !== null
          ? String(targets.weeklyFollowupsTarget)
          : "",
    });
    setTargetsMessage(null);
    setEditingTargets(true);
  }

  async function handleSaveTargets(e: React.FormEvent) {
    e.preventDefault();
    setSavingTargets(true);
    setTargetsMessage(null);
    try {
      const parseOptionalInt = (raw: string): number | null => {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const num = Number.parseInt(trimmed, 10);
        return Number.isNaN(num) ? null : num;
      };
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
          weeklyFollowupsBaseline: parseOptionalInt(
            targetDraft.weeklyFollowupsBaseline
          ),
          weeklyFollowupsTarget: parseOptionalInt(
            targetDraft.weeklyFollowupsTarget
          ),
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
  const withDateCount =
    analytics.timingBreakdown.committed + analytics.timingBreakdown.estimate;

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

  const scheduleRows = [
    {
      key: "committed",
      label: "Firm delivery date",
      sub: "Agreed target date for Planned or In Progress work",
      count: analytics.timingBreakdown.committed,
      pct: committedPct,
      color: "#10b981",
      textVar: "var(--committed-text)",
      interactive: false,
    },
    {
      key: "estimate",
      label: "Rough estimate",
      sub: "Tentative timeframe that may still move",
      count: analytics.timingBreakdown.estimate,
      pct: estimatePct,
      color: "#6366f1",
      textVar: "var(--estimate-text)",
      interactive: false,
    },
    {
      key: "waiting",
      label: "Waiting for next review",
      sub: "Too early for a date — next review date is scheduled",
      count: analytics.timingBreakdown.notEstimatedReviewed,
      pct: notEstPct,
      color: "#64748b",
      textVar: "var(--text-secondary)",
      interactive: false,
    },
    {
      key: "needs_update",
      label: "Needs an update",
      sub: "Target date passed, or no review date set yet",
      count: analytics.timingBreakdown.needsUpdate,
      pct: needsUpdPct,
      color: "#f59e0b",
      textVar: "var(--amber-text)",
      interactive: analytics.timingBreakdown.needsUpdate > 0,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Lightweight Header Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-secondary)]">
          {!isSingleDepartmentScope
            ? "A cross-department snapshot of open work, delivery dates, and recent schedule changes."
            : `A snapshot of ${scopedDepartmentLabel}'s open requests, delivery dates, and recent schedule changes.`}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {!isCrossTeamAudience && (
            <span
              className="rounded-full border px-2.5 py-1 text-xs font-medium"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-muted)",
              }}
            >
              {activePersona.team} department only
            </span>
          )}
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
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
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
            >
              <FileText className="h-3 w-3" aria-hidden="true" />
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

      {/* 4 KPI Summary Cards */}
      <KpiCards
        requests={requests}
        isProduct={canViewAllTeams(activePersona.role)}
        onFilterOpen={onFilterOpen}
        onFilterUnscheduled={onFilterUnscheduled}
        onFilterAttention={onNavigateAttention}
        onOpenTimeline={onOpenTimeline}
      />

      {/* 4 Scorecard Tiles */}
      <section
        data-tour="insights-scorecard"
        aria-label="Workspace dashboard summary"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* Tile 1: On-Track Requests */}
        <button
          type="button"
          onClick={onNavigateAttention}
          className="group flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-card-hover)]"
        >
          <div className="flex w-full items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                On-Track Requests
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {analytics.timingCoveragePct}%
              </div>
            </div>
            <ProgressRing
              pct={analytics.timingCoveragePct}
              color={
                analytics.timingCoveragePct >= 90
                  ? "#10b981"
                  : analytics.timingCoveragePct >= 65
                    ? "#f59e0b"
                    : "#f43f5e"
              }
            />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[var(--text-muted)]">
              {onTrackCount} of {analytics.openCount} open · Target ≥{" "}
              {targets.timingCoverageTargetPct}%
            </span>
            {analytics.timingCoveragePct >= targets.timingCoverageTargetPct ? (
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
        </button>

        {/* Tile 2: Changes with a Reason */}
        <div className="flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
          <div className="flex w-full items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Changes with a Reason
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {analytics.reasonCoveragePct}%
              </div>
            </div>
            <ProgressRing
              pct={analytics.reasonCoveragePct}
              color={analytics.reasonCoveragePct === 100 ? "#10b981" : "#6366f1"}
            />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
            <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0"
                style={{
                  color:
                    analytics.reasonCoveragePct >=
                    targets.reasonCoverageTargetPct
                      ? "var(--committed-text)"
                      : "var(--amber-text)",
                }}
                aria-hidden="true"
              />
              <span>
                {analytics.explainedDecisionUpdates} of{" "}
                {analytics.totalDecisionUpdates} · Target ≥{" "}
                {targets.reasonCoverageTargetPct}%
              </span>
            </span>
            <span
              className="shrink-0 font-semibold"
              style={{
                color:
                  analytics.reasonCoveragePct >= targets.reasonCoverageTargetPct
                    ? "var(--committed-text)"
                    : "var(--amber-text)",
              }}
            >
              {analytics.reasonCoveragePct >= targets.reasonCoverageTargetPct
                ? "Met"
                : "Below target"}
            </span>
          </div>
        </div>

        {/* Tile 3: Open Requests with a Date */}
        <div className="flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Open Requests with a Date
            </span>
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg"
              style={{
                backgroundColor: "var(--committed-bg)",
                color: "var(--committed-text)",
              }}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {withDateCount}
            </span>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              of {analytics.openCount} open
            </span>
          </div>
          <div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "#10b981" }}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {analytics.timingBreakdown.committed} firm
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "#6366f1" }}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {analytics.timingBreakdown.estimate} estimate
                </span>
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div className="flex h-full w-full">
                {committedPct > 0 && (
                  <div
                    style={{
                      width: `${committedPct}%`,
                      backgroundColor: "#10b981",
                    }}
                    title={`${analytics.timingBreakdown.committed} firm delivery date`}
                  />
                )}
                {estimatePct > 0 && (
                  <div
                    style={{
                      width: `${estimatePct}%`,
                      backgroundColor: "#6366f1",
                    }}
                    title={`${analytics.timingBreakdown.estimate} rough estimate`}
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Tile 4: Time to First Review */}
        <div className="flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Time to First Review
            </span>
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            {analytics.medianTriageDays === null ? (
              <>
                <span className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  —
                </span>
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  no reviews yet
                </span>
              </>
            ) : (
              <>
                <span className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  {analytics.medianTriageDays}{" "}
                  {analytics.medianTriageDays === 1 ? "day" : "days"}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  typical wait
                </span>
              </>
            )}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <span>Target ≤ {targets.medianTriageTargetDays}d</span>
            {analytics.medianTriageDays !== null && (
              <span
                className="shrink-0 font-semibold"
                style={{
                  color:
                    analytics.medianTriageDays <= targets.medianTriageTargetDays
                      ? "var(--committed-text)"
                      : "var(--amber-text)",
                }}
              >
                {analytics.medianTriageDays <= targets.medianTriageTargetDays
                  ? "Met"
                  : "Above target"}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Analytical 2-Column Grid */}
      <section
        data-tour="insights-charts"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        {/* Requests by Department (Product/Stakeholder) OR Department Requests by Stage (Requester) */}
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          {!isSingleDepartmentScope ? (
            <>
              <h3
                className="font-display text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Requests by Department
              </h3>
              <p
                className="mt-0.5 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                All {analytics.totalCount} requests grouped by department and current stage.
              </p>

              {analytics.teamBreakdown.length === 0 ? (
                <p className="mt-6 text-xs text-[var(--text-muted)]">
                  No requests available in this scope yet.
                </p>
              ) : (
                <>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-[var(--border-hairline)] pb-3 text-[11px] text-[var(--text-muted)]">
                    {TEAM_STAGE_LEGEND.map((item) => (
                      <span
                        key={item.label}
                        className="inline-flex items-center gap-1.5"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-sm"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 space-y-4">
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

                      return (
                        <div key={row.team} className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <TeamTag team={row.team} />
                              <span
                                className="tabular-nums text-[11px]"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {parts.join(" · ")}
                              </span>
                            </div>
                            <span className="shrink-0 whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                              {row.total}{" "}
                              <span className="font-sans font-normal text-[var(--text-muted)]">
                                {row.total === 1 ? "request" : "requests"}
                              </span>
                            </span>
                          </div>
                          <div className="w-full">
                            <div
                              className="flex h-3 gap-[2px] overflow-hidden rounded-full transition-all duration-300"
                              style={{
                                width: `${(row.total / maxTeamTotal) * 100}%`,
                                minWidth: "24px",
                              }}
                            >
                              {row.inProgress > 0 && (
                                <div
                                  style={{
                                    width: `${(row.inProgress / row.total) * 100}%`,
                                    backgroundColor: "#3b82f6",
                                  }}
                                  title={`In progress: ${row.inProgress}`}
                                />
                              )}
                              {row.planned > 0 && (
                                <div
                                  style={{
                                    width: `${(row.planned / row.total) * 100}%`,
                                    backgroundColor: "#6366f1",
                                  }}
                                  title={`Planned: ${row.planned}`}
                                />
                              )}
                              {row.unscheduled > 0 && (
                                <div
                                  style={{
                                    width: `${(row.unscheduled / row.total) * 100}%`,
                                    backgroundColor: "#94a3b8",
                                  }}
                                  title={`Not scheduled: ${row.unscheduled}`}
                                />
                              )}
                              {row.done > 0 && (
                                <div
                                  style={{
                                    width: `${(row.done / row.total) * 100}%`,
                                    backgroundColor: "#10b981",
                                  }}
                                  title={`Done: ${row.done}`}
                                />
                              )}
                              {row.closedOther > 0 && (
                                <div
                                  style={{
                                    width: `${(row.closedOther / row.total) * 100}%`,
                                    backgroundColor: "#f43f5e",
                                  }}
                                  title={`Declined / Withdrawn: ${row.closedOther}`}
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <h3
                className="font-display text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {scopedDepartmentLabel} Requests by Stage
              </h3>
              <p
                className="mt-0.5 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                All {analytics.totalCount} {scopedDepartmentLabel}{" "}
                {analytics.totalCount === 1 ? "request" : "requests"} grouped by current delivery stage.
              </p>

              {analytics.totalCount === 0 ? (
                <p className="mt-6 text-xs text-[var(--text-muted)]">
                  No {scopedDepartmentLabel} requests submitted yet.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {analytics.stageBreakdown.map((row) => (
                    <div key={row.stage} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: row.color }}
                            aria-hidden="true"
                          />
                          <span>{row.stage}</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                          {row.count}{" "}
                          <span className="font-sans font-normal text-[var(--text-muted)]">
                            ({row.pct}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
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
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Schedule Status of Open Requests */}
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3
              className="font-display text-sm font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Schedule Status of Open Requests
            </h3>
            <span
              className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-secondary)",
              }}
            >
              {analytics.openCount} open
            </span>
          </div>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            How clear the timeline is for every open request right now.
          </p>

          <div className="mt-4 space-y-2.5">
            {scheduleRows.map((item) => {
              const inner = (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span
                          className="text-xs font-semibold"
                          style={{ color: item.textVar }}
                        >
                          {item.label}
                        </span>
                        {item.interactive && (
                          <span
                            className="text-[11px] font-semibold group-hover:underline"
                            style={{ color: item.textVar }}
                          >
                            View →
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 pl-3.5 text-[11px] text-[var(--text-muted)]">
                        {item.sub}
                      </div>
                    </div>
                    <div className="shrink-0 whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                      {item.count}{" "}
                      <span className="font-sans font-normal text-[var(--text-muted)]">
                        ({item.pct}%)
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${item.pct}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </>
              );

              if (item.interactive) {
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={onNavigateAttention}
                    className="group -mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-row-hover)]"
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <div key={item.key} className="py-1">
                  {inner}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Actionable Feeds */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Recent Schedule Changes */}
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <GitBranch
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--amber-text)" }}
                  aria-hidden="true"
                />
                <h3
                  className="font-display text-sm font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  Recent Schedule Changes
                </h3>
              </div>
              <p
                className="mt-0.5 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Requests whose target date or priority moved, and why.
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[var(--text-muted)]">
              {analytics.recentShifts.length} logged
            </span>
          </div>

          {analytics.recentShifts.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-5 text-center text-xs text-[var(--text-muted)]">
              No date or priority changes logged yet.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
              {analytics.recentShifts.map((shift, idx) => {
                const req = reqById.get(shift.requestId);
                return (
                  <li
                    key={`${shift.requestId}-${shift.date}-${idx}`}
                    className="py-3 first:pt-1 last:pb-0"
                  >
                    <button
                      type="button"
                      onClick={() => req && onOpenRequest(req)}
                      className="group w-full rounded-lg p-1.5 text-left transition-colors hover:bg-[var(--bg-row-hover)]"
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
                      <div className="mt-1 truncate text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                        {shift.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                        <span className="line-through opacity-70">
                          {shift.from}
                        </span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                        <span className="font-medium text-[var(--text-primary)]">
                          {shift.to}
                        </span>
                      </div>
                      {shift.reason.trim().length > 0 && (
                        <p className="mt-1 line-clamp-2 text-[11px] leading-[16px] text-[var(--text-muted)]">
                          <span className="font-medium text-[var(--text-secondary)]">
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
        </div>

        {/* Upcoming Reviews */}
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <CalendarClock
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--accent)" }}
                  aria-hidden="true"
                />
                <h3
                  className="font-display text-sm font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  Upcoming Reviews
                </h3>
              </div>
              <p
                className="mt-0.5 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Unscheduled requests with a scheduled next review date.
              </p>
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
            <div className="mt-4 rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-5 text-center text-xs text-[var(--text-muted)]">
              No upcoming review cycles scheduled for unestimated requests.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
              {analytics.upcomingReviews.map((rev) => {
                const req = reqById.get(rev.requestId);
                const formattedDate = formatShortDate(rev.nextReviewDate);
                const showCycleLabel =
                  Boolean(rev.nextReviewLabel?.trim()) &&
                  rev.nextReviewLabel.trim() !== formattedDate &&
                  rev.nextReviewLabel.trim() !== rev.nextReviewDate;

                return (
                  <li
                    key={rev.requestId}
                    className="py-3 first:pt-1 last:pb-0"
                  >
                    <button
                      type="button"
                      onClick={() => req && onOpenRequest(req)}
                      className="group w-full rounded-lg p-1.5 text-left transition-colors hover:bg-[var(--bg-row-hover)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                            {rev.requestId}
                          </span>
                          <TeamTag team={rev.team} />
                          <StatusPill status={rev.status} size="xs" />
                        </div>
                        <span
                          className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                          style={{
                            backgroundColor: "var(--bg-subtle)",
                            borderColor: "var(--border-hairline)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          Review {formattedDate}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                        {rev.title}
                      </div>
                      {showCycleLabel && (
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Cycle: {rev.nextReviewLabel}
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Launch Baselines & Success Targets (PRD §8 — Product & Stakeholder only) */}
      {isCrossTeamAudience && (
      <section
        aria-label="Launch baselines and success targets"
        className="rounded-xl border p-5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-hairline)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Target
                className="h-4 w-4 shrink-0 text-[var(--accent)]"
                aria-hidden="true"
              />
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Launch Baselines &amp; Success Targets
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Pre-launch baselines and target thresholds for tracking tracker effectiveness.
            </p>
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

        {!editingTargets ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                On-track timing target
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                ≥ {targets.timingCoverageTargetPct}%
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Updates with reason target
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                ≥ {targets.reasonCoverageTargetPct}%
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                First review time target
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                ≤ {targets.medianTriageTargetDays}{" "}
                {targets.medianTriageTargetDays === 1 ? "day" : "days"}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                &ldquo;Where is my request?&rdquo; / week
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                {targets.weeklyFollowupsBaseline !== null ||
                targets.weeklyFollowupsTarget !== null
                  ? `${targets.weeklyFollowupsBaseline ?? "—"} → ≤ ${targets.weeklyFollowupsTarget ?? "—"}`
                  : "Not set yet"}
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveTargets} className="mt-4 space-y-3">
            {targetsMessage && (
              <div
                role="alert"
                className="rounded-lg border border-[var(--rose-border)] bg-[var(--rose-bg)] px-3 py-2 text-xs text-[var(--rose-text)]"
              >
                {targetsMessage}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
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
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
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
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Follow-ups baseline
                </span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  placeholder="Optional"
                  value={targetDraft.weeklyFollowupsBaseline}
                  onChange={(e) =>
                    setTargetDraft((prev) => ({
                      ...prev,
                      weeklyFollowupsBaseline: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Follow-ups target
                </span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  placeholder="Optional"
                  value={targetDraft.weeklyFollowupsTarget}
                  onChange={(e) =>
                    setTargetDraft((prev) => ({
                      ...prev,
                      weeklyFollowupsTarget: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTargets(false)}
                className="h-8 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTargets}
                className="h-8 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-fg)] hover:opacity-95 disabled:opacity-60"
              >
                {savingTargets ? "Saving..." : "Save targets"}
              </button>
            </div>
          </form>
        )}

        {targets.updatedAt && (
          <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
            Last updated {formatShortDate(targets.updatedAt)}
            {targets.updatedBy ? ` by ${targets.updatedBy}` : ""}.
          </p>
        )}
      </section>
      )}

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
