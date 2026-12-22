"use client";

import { useMemo } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  ShieldCheck,
} from "lucide-react";
import { computeWorkspaceAnalytics } from "@/lib/analytics";
import { formatShortDate } from "@/lib/rules";
import type { Persona, RequestRecord } from "@/lib/types";
import { StatusPill, TeamTag } from "./StatusBadges";

interface InsightsDashboardViewProps {
  requests: RequestRecord[];
  today: string;
  activePersona: Persona;
  onOpenRequest: (req: RequestRecord) => void;
  onNavigateAttention: () => void;
  onOpenDigest: () => void;
}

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
  onOpenRequest,
  onNavigateAttention,
  onOpenDigest,
}: InsightsDashboardViewProps) {
  const analytics = useMemo(
    () => computeWorkspaceAnalytics(requests, today),
    [requests, today]
  );

  const reqById = useMemo(() => {
    const map = new Map<string, RequestRecord>();
    for (const r of requests) map.set(r.id, r);
    return map;
  }, [requests]);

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

  return (
    <div className="space-y-5">
      {/* Banner Header */}
      <section
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-hairline)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent-border)",
                color: "var(--accent-text)",
              }}
            >
              Overview
            </span>
            {activePersona.role !== "product" && (
              <span
                className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-hairline)",
                  color: "var(--text-muted)",
                }}
              >
                {activePersona.team} team scope
              </span>
            )}
          </div>
          <h2
            className="mt-2 font-display text-lg font-semibold tracking-tight"
            style={{ color: "var(--text-primary)" }}
          >
            How requests are moving
          </h2>
          <p
            className="mt-1 text-xs leading-[18px]"
            style={{ color: "var(--text-secondary)" }}
          >
            See which requests are on track, which dates moved, and what&apos;s
            coming up next.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenDigest}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm transition-all hover:bg-[var(--accent-hover)] active:scale-[0.98]"
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Create Update Digest</span>
        </button>
      </section>

      {/* 4 Scorecard Tiles */}
      <section
        data-tour="insights-scorecard"
        aria-label="Workspace insights summary"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* Tile 1: Up-to-Date Requests */}
        <button
          type="button"
          onClick={onNavigateAttention}
          className="group flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-card-hover)]"
        >
          <div className="flex w-full items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Up-to-Date Requests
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
          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <span>
              {analytics.openCount - analytics.needsUpdateCount} of{" "}
              {analytics.openCount} open have a date or review
            </span>
            {analytics.needsUpdateCount > 0 && (
              <span
                className="font-semibold group-hover:underline"
                style={{ color: "var(--amber-text)" }}
              >
                {analytics.needsUpdateCount} overdue →
              </span>
            )}
          </div>
        </button>

        {/* Tile 2: Updates Explained */}
        <div
          className="flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]"
        >
          <div className="flex w-full items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Updates Explained
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {analytics.reasonCoveragePct}%
              </div>
            </div>
            <ProgressRing pct={analytics.reasonCoveragePct} color="#4f46e5" />
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <CheckCircle2
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--committed-text)" }}
              aria-hidden="true"
            />
            <span>
              {analytics.explainedDecisionUpdates} of{" "}
              {analytics.totalDecisionUpdates} changes include a reason
            </span>
          </div>
        </div>

        {/* Tile 3: Dates Set */}
        <div
          className="flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Dates Set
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
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className="font-display text-2xl font-bold tabular-nums"
              style={{ color: "var(--committed-text)" }}
            >
              {analytics.timingBreakdown.committed}
            </span>
            <span className="text-xs text-[var(--text-muted)]">committed</span>
            <span className="text-xs text-[var(--border-strong)]">/</span>
            <span
              className="font-display text-xl font-bold tabular-nums"
              style={{ color: "var(--estimate-text)" }}
            >
              {analytics.timingBreakdown.estimate}
            </span>
            <span className="text-xs text-[var(--text-muted)]">estimated</span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div className="flex h-full w-full">
              {committedPct > 0 && (
                <div
                  style={{ width: `${committedPct}%`, backgroundColor: "#10b981" }}
                  title={`${analytics.timingBreakdown.committed} committed`}
                />
              )}
              {estimatePct > 0 && (
                <div
                  style={{ width: `${estimatePct}%`, backgroundColor: "#6366f1" }}
                  title={`${analytics.timingBreakdown.estimate} estimated`}
                />
              )}
              {notEstPct > 0 && (
                <div
                  style={{ width: `${notEstPct}%`, backgroundColor: "#94a3b8" }}
                  title={`${analytics.timingBreakdown.notEstimatedReviewed} not estimated with review`}
                />
              )}
              {needsUpdPct > 0 && (
                <div
                  style={{ width: `${needsUpdPct}%`, backgroundColor: "#f59e0b" }}
                  title={`${analytics.timingBreakdown.needsUpdate} needs update`}
                />
              )}
            </div>
          </div>
        </div>

        {/* Tile 4: Time to First Review */}
        <div
          className="flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]"
        >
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
            <span className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {analytics.medianTriageDays === null
                ? "—"
                : analytics.medianTriageDays}
            </span>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {analytics.medianTriageDays === null
                ? "no triaged items yet"
                : analytics.medianTriageDays === 1
                  ? "day median"
                  : "days median"}
            </span>
          </div>
          <div className="mt-2.5 text-[11px] text-[var(--text-muted)]">
            {analytics.totalCount} total requests ({analytics.closedCount} closed)
          </div>
        </div>
      </section>

      {/* Analytical 2-Column Grid */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Team Demand vs Delivery Mix */}
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <h3
            className="font-display text-sm font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Requests by Team
          </h3>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            Status breakdown across teams.
          </p>

          {analytics.teamBreakdown.length === 0 ? (
            <p className="mt-6 text-xs text-[var(--text-muted)]">
              No requests available in this scope yet.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {analytics.teamBreakdown.map((row) => (
                <div key={row.team} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <TeamTag team={row.team} />
                      <span
                        className="tabular-nums text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {row.done} done · {row.inProgress + row.planned} active ·{" "}
                        {row.unscheduled} unscheduled
                      </span>
                    </div>
                    <span
                      className="font-mono text-xs font-semibold tabular-nums"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {row.total}
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="flex h-full transition-all duration-300"
                      style={{ width: `${(row.total / maxTeamTotal) * 100}%` }}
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
                          title={`Submitted / Review / Backlog: ${row.unscheduled}`}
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
              ))}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-[11px] text-[var(--text-muted)]">
                {[
                  { label: "In progress", color: "#3b82f6" },
                  { label: "Planned", color: "#6366f1" },
                  { label: "Unscheduled", color: "#94a3b8" },
                  { label: "Done", color: "#10b981" },
                  { label: "Declined / Withdrawn", color: "#f43f5e" },
                ].map((item) => (
                  <span key={item.label} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Timing Honesty Breakdown */}
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <h3
            className="font-display text-sm font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            When Open Requests Are Due
          </h3>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            Confirmed dates vs. rough estimates and unscheduled items.
          </p>

          <div className="mt-4 space-y-3.5">
            {[
              {
                label: "Committed date",
                sub: "Locked in for Planned or In Progress work",
                count: analytics.timingBreakdown.committed,
                pct: committedPct,
                color: "#10b981",
                textVar: "var(--committed-text)",
              },
              {
                label: "Rough estimate",
                sub: "Provisional window that can shift",
                count: analytics.timingBreakdown.estimate,
                pct: estimatePct,
                color: "#6366f1",
                textVar: "var(--estimate-text)",
              },
              {
                label: "Waiting for review",
                sub: "Not estimated yet; next review is set",
                count: analytics.timingBreakdown.notEstimatedReviewed,
                pct: notEstPct,
                color: "#64748b",
                textVar: "var(--text-secondary)",
              },
              {
                label: "Needs an update",
                sub: "Estimate or review date has passed",
                count: analytics.timingBreakdown.needsUpdate,
                pct: needsUpdPct,
                color: "#f59e0b",
                textVar: "var(--amber-text)",
              },
            ].map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div
                      className="text-xs font-semibold"
                      style={{ color: item.textVar }}
                    >
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {item.sub}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                    {item.count}{" "}
                    <span className="font-sans font-normal text-[var(--text-muted)]">
                      ({item.pct}%)
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${item.pct}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Actionable Feeds */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Priority & Timing Shifts Feed */}
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitBranch
                className="h-4 w-4"
                style={{ color: "var(--amber-text)" }}
                aria-hidden="true"
              />
              <h3
                className="font-display text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Date Changes
              </h3>
            </div>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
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
                  <li key={`${shift.requestId}-${shift.date}-${idx}`} className="py-3 first:pt-1 last:pb-0">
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
                              Displaced by {shift.displacedById}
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
                        <span className="line-through opacity-70">{shift.from}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                        <span className="font-medium text-[var(--text-primary)]">
                          {shift.to}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-[16px] text-[var(--text-muted)]">
                        {shift.reason}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Upcoming Review Cadence */}
        <div
          className="rounded-xl border p-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock
                className="h-4 w-4"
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
            {analytics.needsUpdateCount > 0 && (
              <button
                type="button"
                onClick={onNavigateAttention}
                className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline"
                style={{ color: "var(--amber-text)" }}
              >
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                <span>{analytics.needsUpdateCount} overdue</span>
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
                return (
                  <li key={rev.requestId} className="py-3 first:pt-1 last:pb-0">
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
                          Due {formatShortDate(rev.nextReviewDate)}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                        {rev.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        Next review: {rev.nextReviewLabel}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
