"use client";

import {
  AlertTriangle,
  CalendarClock,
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

  const committed = openItems.filter((r) => r.timingType === "committed").length;
  const estimates = openItems.filter((r) => r.timingType === "estimate").length;
  const notEstimated = openItems.filter(
    (r) => r.timingType === "not_estimated"
  ).length;
  const needsUpdate = openItems.filter((r) => r.needsUpdate).length;

  return (
    <section
      aria-label="Workspace key metrics"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* Card 1: Open Requests */}
      <button
        type="button"
        onClick={onFilterOpen}
        className="group flex h-full flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
            Open Requests
          </span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-150 group-hover:scale-105">
            <PlayCircle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
          <span className="font-display text-2xl font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
            {openItems.length}
          </span>
          <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
            of {total} ({doneCount} done · {closedCount} closed)
          </span>
        </div>
        <div className="mt-1.5 text-[11px] leading-[16px] text-[var(--text-muted)]">
          {isProduct
            ? `${inProgress} in progress · ${planned} planned · ${unscheduled} waiting`
            : `${inDevOrTesting} in dev/testing · ${plannedBiz} planned · ${waitingCount} unscheduled`}
        </div>
      </button>

      {/* Card 2: Delivery Dates */}
      <button
        type="button"
        onClick={onOpenTimeline}
        className="group flex h-full flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--committed-border)] hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
            Delivery Dates
          </span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--committed-bg)] text-[var(--committed-text)] transition-transform duration-150 group-hover:scale-105">
            <ShieldCheck className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="inline-flex items-baseline gap-1 font-display text-2xl font-bold tabular-nums tracking-tight text-[var(--committed-text)]">
            {committed}
            <span className="font-sans text-xs font-medium">committed</span>
          </span>
          <span className="text-xs text-[var(--border-strong)]" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-baseline gap-1 font-display text-xl font-bold tabular-nums tracking-tight text-[var(--estimate-text)]">
            {estimates}
            <span className="font-sans text-xs font-medium">
              {estimates === 1 ? "estimate" : "estimates"}
            </span>
          </span>
        </div>
        <div className="mt-1.5 flex items-start gap-1 text-[11px] leading-[16px] text-[var(--text-muted)]">
          <CalendarClock
            className="mt-0.5 h-3 w-3 shrink-0"
            aria-hidden="true"
          />
          <span>{notEstimated} without dates yet · Click to see timeline</span>
        </div>
      </button>

      {/* Card 3: Not Yet Scheduled */}
      <button
        type="button"
        onClick={onFilterUnscheduled}
        className="group flex h-full flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
            Not Yet Scheduled
          </span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-transform duration-150 group-hover:scale-105">
            <Inbox className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
        </div>
        <div className="mt-2 font-display text-2xl font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
          {isProduct ? unscheduled : waitingCount}
        </div>
        <div className="mt-1.5 text-[11px] leading-[16px] text-[var(--text-muted)]">
          {isProduct
            ? `${submitted} new · ${underReview} in review · ${backlog} in backlog`
            : `${submittedBiz} submitted · ${underReviewBiz} under review · ${backlogBiz} in backlog`}
        </div>
      </button>

      {/* Card 4: Needs an Update */}
      <button
        type="button"
        onClick={onFilterAttention}
        className={`group flex h-full flex-col rounded-xl border p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--amber-border)] hover:shadow-[var(--shadow-card-hover)] active:translate-y-0 ${
          needsUpdate > 0
            ? "border-[var(--amber-border)] bg-[var(--amber-bg)]"
            : "border-[var(--border-hairline)] bg-[var(--bg-surface)]"
        }`}
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span
            className={`text-xs font-medium transition-colors ${
              needsUpdate > 0
                ? "text-[var(--amber-text)]"
                : "text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
            }`}
          >
            Needs an Update
          </span>
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 group-hover:scale-105 ${
              needsUpdate > 0
                ? "bg-[var(--bg-surface)] text-[var(--amber-text)]"
                : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
            }`}
          >
            <AlertTriangle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
        </div>
        <div
          className={`mt-2 font-display text-2xl font-bold tabular-nums tracking-tight ${
            needsUpdate > 0
              ? "text-[var(--amber-text)]"
              : "text-[var(--text-primary)]"
          }`}
        >
          {needsUpdate}
        </div>
        <div
          className={`mt-1.5 text-[11px] leading-[16px] ${
            needsUpdate > 0
              ? "text-[var(--amber-text)]"
              : "text-[var(--text-muted)]"
          }`}
        >
          {needsUpdate > 0
            ? "Needs a new date or status check"
            : "All open requests are up to date"}
        </div>
      </button>
    </section>
  );
}
