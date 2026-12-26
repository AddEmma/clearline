"use client";

import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Inbox,
  PlayCircle,
  ShieldCheck,
} from "lucide-react";
import { getRequesterStage, isOpenStatus } from "@/lib/rules";
import type { RequestRecord } from "@/lib/types";

interface KpiCardsProps {
  requests: RequestRecord[];
  isProduct?: boolean;
  onFilterOpen: () => void;
  onFilterAttention: () => void;
  onFilterUnscheduled: () => void;
  onOpenTimeline: () => void;
}

export function KpiCards({
  requests,
  isProduct = true,
  onFilterOpen,
  onFilterAttention,
  onFilterUnscheduled,
  onOpenTimeline,
}: KpiCardsProps) {
  const total = requests.length;
  const openItems = requests.filter((r) => isOpenStatus(r.status));
  const doneCount = requests.filter((r) => r.status === "Done").length;
  const closedCount = total - openItems.length;
  const donePct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const inProgress = openItems.filter((r) => r.status === "In progress").length;
  const planned = openItems.filter((r) => r.status === "Planned").length;
  const submitted = openItems.filter((r) => r.status === "Submitted").length;
  const underReview = openItems.filter((r) => r.status === "Under review").length;
  const backlog = openItems.filter((r) => r.status === "Backlog").length;
  const unscheduled = submitted + underReview + backlog;

  const bizStages = openItems.map((r) => getRequesterStage(r));
  const inDevOrTesting = bizStages.filter(
    (s) => s === "In Development" || s === "Testing"
  ).length;
  const plannedBiz = bizStages.filter((s) => s === "Planned").length;
  const underReviewBiz = bizStages.filter((s) => s === "Under review").length;
  const submittedBiz = bizStages.filter((s) => s === "Submitted").length;
  const backlogBiz = bizStages.filter((s) => s === "Backlog").length;
  const waitingCount = submittedBiz + underReviewBiz + backlogBiz;

  const onTrackCommitted = openItems.filter(
    (r) => !r.needsUpdate && r.timingType === "committed"
  ).length;
  const onTrackEstimates = openItems.filter(
    (r) => !r.needsUpdate && r.timingType === "estimate"
  ).length;
  const overdueDated = openItems.filter(
    (r) =>
      r.needsUpdate &&
      (r.timingType === "committed" || r.timingType === "estimate")
  ).length;
  const missingReview = openItems.filter(
    (r) => r.needsUpdate && r.timingType === "not_estimated"
  ).length;
  const notEstimated = openItems.filter(
    (r) => r.timingType === "not_estimated"
  ).length;
  const needsUpdate = openItems.filter((r) => r.needsUpdate).length;

  const needsUpdateParts: string[] = [];
  if (overdueDated > 0) needsUpdateParts.push(`${overdueDated} overdue`);
  if (missingReview > 0) needsUpdateParts.push(`${missingReview} no review`);

  return (
    <section
      aria-label="Workspace key metrics"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* Card 1: Open Requests */}
      <button
        type="button"
        onClick={onFilterOpen}
        className="group flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
      >
        <div>
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
              Open Requests
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-150 group-hover:scale-105">
              <PlayCircle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-baseline gap-1.5">
            <span className="font-display text-2xl font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
              {openItems.length}
            </span>
            <span className="text-xs tabular-nums text-[var(--text-muted)]">
              of {total} ({doneCount} done · {closedCount} closed)
            </span>
          </div>
          <div
            className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
            title={`${donePct}% completed`}
          >
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${donePct}%` }}
            />
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] leading-[16px] text-[var(--text-muted)]">
          <span>
            {isProduct
              ? `${inProgress} in progress · ${planned} planned · ${unscheduled} waiting`
              : `${inDevOrTesting} in dev/testing · ${plannedBiz} planned · ${waitingCount} unscheduled`}
          </span>
          <ArrowUpRight
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)] opacity-0 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </div>
      </button>

      {/* Card 2: Scheduled Delivery */}
      <button
        type="button"
        onClick={onOpenTimeline}
        className="group flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--committed-border)] hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
      >
        <div>
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
              Scheduled Delivery
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--committed-bg)] text-[var(--committed-text)] transition-transform duration-150 group-hover:scale-105">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="inline-flex items-baseline gap-1 font-display text-2xl font-bold tabular-nums tracking-tight text-[var(--committed-text)]">
              {onTrackCommitted}
              <span className="font-sans text-xs font-semibold">firm</span>
            </span>
            <span className="text-xs text-[var(--border-strong)]" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-baseline gap-1 font-display text-xl font-bold tabular-nums tracking-tight text-[var(--estimate-text)]">
              {onTrackEstimates}
              <span className="font-sans text-xs font-semibold">
                {onTrackEstimates === 1 ? "estimate" : "estimates"}
              </span>
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {overdueDated > 0 && (
              <span
                className="inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-tight"
                style={{
                  backgroundColor: "var(--amber-bg)",
                  borderColor: "var(--amber-border)",
                  color: "var(--amber-text)",
                }}
              >
                +{overdueDated} overdue
              </span>
            )}
            <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
              {notEstimated} without dates
            </span>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] leading-[16px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>View delivery timeline</span>
          </span>
          <ArrowUpRight
            className="h-3.5 w-3.5 shrink-0 text-[var(--committed-text)] opacity-0 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </div>
      </button>

      {/* Card 3: Not Yet Scheduled */}
      <button
        type="button"
        onClick={onFilterUnscheduled}
        className="group flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
      >
        <div>
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
              Not Yet Scheduled
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-transform duration-150 group-hover:scale-105">
              <Inbox className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-baseline gap-1.5">
            <span className="font-display text-2xl font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
              {isProduct ? unscheduled : waitingCount}
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              awaiting schedule
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 font-medium tabular-nums text-[var(--text-secondary)]">
              {isProduct ? `${submitted} new` : `${submittedBiz} submitted`}
            </span>
            <span
              className="rounded-md px-1.5 py-0.5 font-medium tabular-nums"
              style={{
                backgroundColor: "var(--amber-bg)",
                color: "var(--amber-text)",
              }}
            >
              {isProduct
                ? `${underReview} in review`
                : `${underReviewBiz} under review`}
            </span>
            <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 font-medium tabular-nums text-[var(--text-secondary)]">
              {isProduct ? `${backlog} backlog` : `${backlogBiz} backlog`}
            </span>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-end">
          <ArrowUpRight
            className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] opacity-0 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </div>
      </button>

      {/* Card 4: Needs an Update */}
      {needsUpdate > 0 ? (
        <button
          type="button"
          onClick={onFilterAttention}
          className="group flex h-full flex-col justify-between rounded-xl border border-l-4 border-[var(--amber-border)] border-l-amber-500 bg-[var(--amber-bg)] p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
        >
          <div>
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--amber-text)]">
                Needs an Update
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--amber-text)] transition-transform duration-150 group-hover:scale-105">
                <AlertTriangle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
              <span className="font-display text-2xl font-bold tabular-nums tracking-tight text-[var(--amber-text)]">
                {needsUpdate}
              </span>
              {needsUpdateParts.length > 0 && (
                <span className="text-xs font-medium text-[var(--amber-text)] opacity-90">
                  {needsUpdateParts.join(" · ")}
                </span>
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-[var(--amber-text)]">
            <span className="group-hover:underline">
              Review {needsUpdate} {needsUpdate === 1 ? "request" : "requests"}
            </span>
            <ArrowRight
              className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={onFilterAttention}
          className="group flex h-full flex-col justify-between rounded-xl border border-[var(--committed-border)] bg-[var(--committed-bg)] p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
        >
          <div>
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--committed-text)]">
                Needs an Update
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--committed-text)] transition-transform duration-150 group-hover:scale-105">
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold tabular-nums tracking-tight text-[var(--committed-text)]">
                0
              </span>
            </div>
          </div>
          <div className="mt-3 text-xs font-medium text-[var(--committed-text)]">
            All open requests are on track
          </div>
        </button>
      )}
    </section>
  );
}
