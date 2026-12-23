"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  ShieldCheck,
} from "lucide-react";
import {
  REQUESTER_STAGE_META,
  STATUS_META,
  canViewAllTeams,
  formatShortDate,
  getRequesterStage,
  isOpenStatus,
} from "@/lib/rules";
import type { Persona, RequestRecord, RequesterStage } from "@/lib/types";
import {
  AvatarInitials,
  ComplianceBadge,
  RequesterStagePill,
  StatusDescriptionPopup,
  StatusPill,
  TeamTag,
  UpdateNeededBadge,
} from "./StatusBadges";

type ZoomMode = "all" | "upcoming" | "overdue";

interface RequestTimelineViewProps {
  requests: RequestRecord[];
  selectedId: string | null;
  today: string;
  activePersona: Persona;
  onSelectRequest: (req: RequestRecord, openTriage?: boolean) => void;
  tourZoom?: ZoomMode;
}

const MONTH_MAP: Record<string, number> = {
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

const MONTH_NAMES = [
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

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseIsoUtc(iso: string): Date | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseNaturalDate(text: string): string | null {
  const m = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/);
  if (!m) return null;
  const day = Number(m[1]);
  const monthIdx = MONTH_MAP[m[2].slice(0, 3).toLowerCase()];
  const year = Number(m[3]);
  if (monthIdx === undefined || day < 1 || day > 31) return null;
  return `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseTimingSpan(req: RequestRecord): {
  startDate: string | null;
  endDate: string | null;
  isRange: boolean;
} {
  if (req.timingType === "not_estimated") {
    if (req.nextReviewDate) {
      return {
        startDate: req.nextReviewDate,
        endDate: req.nextReviewDate,
        isRange: false,
      };
    }
    return { startDate: null, endDate: null, isRange: false };
  }

  const label = req.timingLabel ?? "";
  const rangeMatch = label.match(
    /(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\s*(?:to|–|-)\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i
  );
  if (rangeMatch) {
    const start = parseNaturalDate(rangeMatch[1]);
    const end = parseNaturalDate(rangeMatch[2]) ?? req.timingEndDate;
    if (start && end) {
      return { startDate: start, endDate: end, isRange: true };
    }
  }

  if (req.timingEndDate) {
    if (req.timingType === "estimate") {
      const endObj = parseIsoUtc(req.timingEndDate);
      if (endObj) {
        const startObj = new Date(endObj.getTime() - 13 * 86400000);
        return {
          startDate: toIsoDate(startObj),
          endDate: req.timingEndDate,
          isRange: true,
        };
      }
    }
    return {
      startDate: req.timingEndDate,
      endDate: req.timingEndDate,
      isRange: false,
    };
  }

  const single = parseNaturalDate(label);
  if (single) {
    return { startDate: single, endDate: single, isRange: false };
  }

  return { startDate: null, endDate: null, isRange: false };
}

function formatDayMonth(iso: string): string {
  const d = parseIsoUtc(iso);
  if (!d) return iso;
  return `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;
}

function formatWeekdayDayMonth(iso: string): string {
  const d = parseIsoUtc(iso);
  if (!d) return iso;
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;
}

function formatCompactRange(startIso: string, endIso: string): string {
  const s = parseIsoUtc(startIso);
  const e = parseIsoUtc(endIso);
  if (!s || !e) return `${startIso}–${endIso}`;
  if (
    s.getUTCMonth() === e.getUTCMonth() &&
    s.getUTCFullYear() === e.getUTCFullYear()
  ) {
    return `${s.getUTCDate()}–${e.getUTCDate()} ${MONTH_NAMES[e.getUTCMonth()]}`;
  }
  return `${s.getUTCDate()} ${MONTH_NAMES[s.getUTCMonth()]}–${e.getUTCDate()} ${MONTH_NAMES[e.getUTCMonth()]}`;
}

interface TimelineEntry {
  req: RequestRecord;
  startDate: string;
  endDate: string;
  isRange: boolean;
  kind: "committed" | "estimate" | "review" | "overdue";
}

interface AxisTick {
  key: string;
  label: string;
  pct: number;
}

const KIND_STYLES: Record<
  TimelineEntry["kind"],
  {
    bar: string;
    card: string;
    pill: string;
  }
> = {
  committed: {
    bar: "bg-emerald-500",
    card: "border-[var(--committed-border)] bg-[var(--bg-surface-elevated)] hover:border-emerald-400",
    pill: "border-[var(--committed-border)] bg-[var(--committed-bg)] text-[var(--committed-text)]",
  },
  estimate: {
    bar: "bg-indigo-500",
    card: "border-dashed border-[var(--estimate-border)] bg-[var(--bg-surface-elevated)] hover:border-[var(--accent)]",
    pill: "border-dashed border-[var(--estimate-border)] bg-[var(--estimate-bg)] text-[var(--estimate-text)]",
  },
  review: {
    bar: "bg-slate-400 dark:bg-slate-500",
    card: "border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)]",
    pill: "border-[var(--neutral-border)] bg-[var(--neutral-bg)] text-[var(--text-secondary)]",
  },
  overdue: {
    bar: "bg-amber-500",
    card: "border-dashed border-[var(--amber-border)] bg-[var(--bg-surface-elevated)] hover:border-amber-400",
    pill: "border-dashed border-[var(--amber-border)] bg-[var(--amber-bg)] text-[var(--amber-text)]",
  },
};

function getKindPillLabel(entry: TimelineEntry): string {
  if (entry.kind === "committed") {
    return `Committed · ${formatDayMonth(entry.endDate)}`;
  }
  if (entry.kind === "estimate") {
    return `Estimate · ${
      entry.isRange
        ? formatCompactRange(entry.startDate, entry.endDate)
        : formatDayMonth(entry.endDate)
    }`;
  }
  if (entry.kind === "review") {
    return `Review · ${formatDayMonth(entry.endDate)}`;
  }
  return `Passed · ${formatDayMonth(entry.endDate)}`;
}

function getKindIcon(kind: TimelineEntry["kind"]) {
  if (kind === "committed") {
    return <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  if (kind === "estimate") {
    return <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  if (kind === "review") {
    return <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  return <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />;
}

export function RequestTimelineView({
  requests,
  selectedId,
  today,
  activePersona,
  onSelectRequest,
  tourZoom,
}: RequestTimelineViewProps) {
  const [zoom, setZoom] = useState<ZoomMode>("all");
  const effectiveZoom = tourZoom ?? zoom;
  const [visibleLimit, setVisibleLimit] = useState(20);
  const [closedOpen, setClosedOpen] = useState(false);
  const isProduct = activePersona.role === "product";
  const showFullStatuses = canViewAllTeams(activePersona.role);

  const {
    visibleEntries,
    allDatedCount,
    upcomingCount,
    overdueCount,
    undated,
    closed,
    ticks,
    todayPct,
    todayInRange,
    dateToPct,
  } = useMemo(() => {
    const openItems = requests.filter((r) => isOpenStatus(r.status));
    const closedItems = requests.filter((r) => !isOpenStatus(r.status));

    const allEntries: TimelineEntry[] = [];
    const undatedList: RequestRecord[] = [];

    for (const req of openItems) {
      const span = parseTimingSpan(req);
      if (!span.endDate) {
        undatedList.push(req);
        continue;
      }

      const kind: TimelineEntry["kind"] = req.needsUpdate
        ? "overdue"
        : req.timingType === "committed"
          ? "committed"
          : req.timingType === "estimate"
            ? "estimate"
            : "review";

      allEntries.push({
        req,
        startDate: span.startDate ?? span.endDate,
        endDate: span.endDate,
        isRange: span.isRange,
        kind,
      });
    }

    // Sort chronologically so cards cascade naturally left-to-right
    allEntries.sort((a, b) => {
      const sDiff = a.startDate.localeCompare(b.startDate);
      if (sDiff !== 0) return sDiff;
      const eDiff = a.endDate.localeCompare(b.endDate);
      if (eDiff !== 0) return eDiff;
      return a.req.id.localeCompare(b.req.id, undefined, { numeric: true });
    });

    const upcomingEntries = allEntries.filter((e) => e.kind !== "overdue");
    const overdueEntries = allEntries.filter((e) => e.kind === "overdue");
    const filtered =
      effectiveZoom === "upcoming"
        ? upcomingEntries
        : effectiveZoom === "overdue"
          ? overdueEntries
          : allEntries;

    // Axis window based on zoom mode
    const todayDate = parseIsoUtc(today) ?? new Date();
    let minDate: Date;
    let maxDate: Date;
    let stepDays: number;

    if (effectiveZoom === "upcoming") {
      minDate = new Date(todayDate.getTime() - 6 * 86400000);
      maxDate = new Date(todayDate.getTime() + 48 * 86400000);
      stepDays = 7;
    } else if (effectiveZoom === "overdue") {
      const earliest = overdueEntries.reduce<Date | null>((acc, e) => {
        const d = parseIsoUtc(e.startDate);
        if (!d) return acc;
        return !acc || d < acc ? d : acc;
      }, null);
      minDate = earliest
        ? new Date(earliest.getTime() - 7 * 86400000)
        : new Date(todayDate.getTime() - 60 * 86400000);
      maxDate = new Date(todayDate.getTime() + 10 * 86400000);
      stepDays = 14;
    } else {
      minDate = new Date(
        Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - 2, 1)
      );
      maxDate = new Date(
        Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + 2, 10)
      );
      for (const e of allEntries) {
        const sd = parseIsoUtc(e.startDate);
        const ed = parseIsoUtc(e.endDate);
        if (sd && sd < minDate) {
          minDate = new Date(
            Date.UTC(sd.getUTCFullYear(), sd.getUTCMonth(), 1)
          );
        }
        if (ed && ed > maxDate) {
          maxDate = new Date(ed.getTime() + 10 * 86400000);
        }
      }
      // Keep span readable (max ~4.5 months back)
      const earliestClamp = new Date(
        Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - 3, 25)
      );
      if (minDate < earliestClamp) minDate = earliestClamp;
      stepDays = 14;
    }

    const totalMs = Math.max(maxDate.getTime() - minDate.getTime(), 86400000);
    const computePct = (iso: string): number => {
      const d = parseIsoUtc(iso);
      if (!d) return 0;
      const raw = ((d.getTime() - minDate.getTime()) / totalMs) * 100;
      return Math.max(0, Math.min(100, raw));
    };

    const rawTodayPct =
      ((todayDate.getTime() - minDate.getTime()) / totalMs) * 100;
    const isTodayVisible = rawTodayPct >= 2 && rawTodayPct <= 98;

    // Generate clean ticks
    const tickList: AxisTick[] = [];
    if (effectiveZoom === "all") {
      // First and 15th of each month for crisp calendar rhythm
      const cur = new Date(
        Date.UTC(minDate.getUTCFullYear(), minDate.getUTCMonth(), 1)
      );
      while (cur <= maxDate) {
        const d1 = new Date(cur.getTime());
        const d1Pct = ((d1.getTime() - minDate.getTime()) / totalMs) * 100;
        if (d1Pct >= 2 && d1Pct <= 97) {
          tickList.push({
            key: `1-${d1.toISOString().slice(0, 10)}`,
            label: `${d1.getUTCDate()} ${MONTH_NAMES[d1.getUTCMonth()]}`,
            pct: d1Pct,
          });
        }
        const d15 = new Date(
          Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), 15)
        );
        const d15Pct = ((d15.getTime() - minDate.getTime()) / totalMs) * 100;
        if (d15Pct >= 2 && d15Pct <= 97) {
          tickList.push({
            key: `15-${d15.toISOString().slice(0, 10)}`,
            label: `${d15.getUTCDate()} ${MONTH_NAMES[d15.getUTCMonth()]}`,
            pct: d15Pct,
          });
        }
        cur.setUTCMonth(cur.getUTCMonth() + 1);
      }
    } else {
      let cur = new Date(minDate.getTime() + 2 * 86400000);
      while (cur < maxDate) {
        const pct = ((cur.getTime() - minDate.getTime()) / totalMs) * 100;
        if (pct >= 2 && pct <= 96) {
          tickList.push({
            key: cur.toISOString().slice(0, 10),
            label:
              stepDays === 7
                ? `${WEEKDAYS[cur.getUTCDay()]}, ${cur.getUTCDate()} ${MONTH_NAMES[cur.getUTCMonth()]}`
                : `${cur.getUTCDate()} ${MONTH_NAMES[cur.getUTCMonth()]}`,
            pct,
          });
        }
        cur = new Date(cur.getTime() + stepDays * 86400000);
      }
    }

    return {
      visibleEntries: filtered,
      allDatedCount: allEntries.length,
      upcomingCount: upcomingEntries.length,
      overdueCount: overdueEntries.length,
      undated: undatedList,
      closed: closedItems,
      ticks: tickList,
      todayPct: Math.max(0, Math.min(100, rawTodayPct)),
      todayInRange: isTodayVisible,
      dateToPct: computePct,
    };
  }, [requests, today, effectiveZoom]);

  const todayLabel = formatWeekdayDayMonth(today);

  return (
    <div className="space-y-5">
      {/* Top Controls: Zoom Segmented Toggle + Compact Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 shadow-[var(--shadow-card)]"
          role="tablist"
          aria-label="Timeline range"
        >
          {(
            [
              { id: "all", label: `All (${allDatedCount})` },
              { id: "upcoming", label: `Upcoming (${upcomingCount})` },
              { id: "overdue", label: `Overdue (${overdueCount})` },
            ] as const
          ).map((item) => {
            const active = effectiveZoom === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setZoom(item.id);
                  setVisibleLimit(20);
                }}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-1 rounded-full bg-emerald-500" />
            <span>Committed</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-1 rounded-full bg-indigo-500" />
            <span>Estimate (dashed)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-1 rounded-full bg-slate-400" />
            <span>Next review</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-1 rounded-full bg-amber-500" />
            <span>Overdue</span>
          </span>
        </div>
      </div>

      {/* Desktop / Tablet: Dribbble-style Floating-Card Calendar Timeline */}
      <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] hidden md:block">
        {visibleEntries.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-[var(--text-muted)]">
            No scheduled requests in this timeline range.
          </div>
        ) : (
          <>
            <div className="board-scroll max-h-[540px] overflow-auto overscroll-contain">
              <div className="relative min-w-[980px] pb-4">
                {/* Sticky Top Date Axis Header */}
                <div className="sticky top-0 z-30 h-12 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
                {ticks.map((tick) => {
                  // Hide ticks that would collide directly with the Today pill
                  const tooCloseToToday =
                    todayInRange && Math.abs(tick.pct - todayPct) < 6.5;
                  if (tooCloseToToday) return null;
                  return (
                    <span
                      key={tick.key}
                      className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] font-medium text-[var(--text-muted)]"
                      style={{ left: `${tick.pct}%` }}
                    >
                      {tick.label}
                    </span>
                  );
                })}

                {/* Glowing Indigo Today Pill */}
                {todayInRange && (
                  <div
                    className="pointer-events-none absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${todayPct}%` }}
                  >
                    <span className="inline-flex items-center whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-fg)] shadow-sm">
                      {todayLabel}
                    </span>
                  </div>
                )}
              </div>

              {/* Calendar Grid Canvas */}
              <div className="relative px-0 pt-3">
                {/* Vertical Grid Guide Lines */}
                {ticks.map((tick) => (
                  <div
                    key={`line-${tick.key}`}
                    className="pointer-events-none absolute inset-y-0 border-l border-[var(--border-hairline)]/65"
                    style={{ left: `${tick.pct}%` }}
                    aria-hidden="true"
                  />
                ))}

                {/* Vertical Glowing Indigo Today Line */}
                {todayInRange && (
                  <div
                    className="pointer-events-none absolute inset-y-0 z-10 border-l-2 border-[var(--accent)]/60"
                    style={{ left: `${todayPct}%` }}
                    aria-hidden="true"
                  />
                )}

                {/* Floating Cards Waterfall */}
                <div className="relative flex flex-col gap-3">
                  {visibleEntries.slice(0, visibleLimit).map((entry) => {
                    const { req, kind } = entry;
                    const style = KIND_STYLES[kind];
                    const isSelected = selectedId === req.id;

                    // Compute clean card left position clamped so card never clips on the right
                    const anchorPct = dateToPct(entry.startDate);
                    const CARD_WIDTH_PCT = effectiveZoom === "upcoming" ? 44 : 42;
                    const clampedLeft = Math.max(
                      1.5,
                      Math.min(anchorPct, 98.5 - CARD_WIDTH_PCT)
                    );
                    const cardRightEdge = clampedLeft + CARD_WIDTH_PCT;
                    const showOverdueConnector =
                      kind === "overdue" &&
                      todayInRange &&
                      todayPct - cardRightEdge > 1.5;

                    return (
                      <div key={req.id} className="relative h-[74px] w-full">
                        {/* Subtle dashed connector from overdue card right edge to Today line */}
                        {showOverdueConnector && (
                          <div
                            className="pointer-events-none absolute top-1/2 z-0 -translate-y-1/2 border-t border-dashed border-[var(--amber-border)]"
                            style={{
                              left: `${cardRightEdge}%`,
                              width: `${todayPct - cardRightEdge}%`,
                            }}
                            aria-hidden="true"
                          />
                        )}

                        <article
                          role="button"
                          tabIndex={0}
                          onClick={() => onSelectRequest(req, false)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onSelectRequest(req, false);
                            }
                          }}
                          style={{
                            left: `${clampedLeft}%`,
                            width: `${CARD_WIDTH_PCT}%`,
                            minWidth: "440px",
                          }}
                          className={`group absolute top-0 z-10 flex h-[74px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)] active:translate-y-0 ${style.card} ${
                            isSelected ? "ring-2 ring-[var(--accent)]" : ""
                          }`}
                        >
                          {/* Bold Colored Left Accent Bar */}
                          <span
                            className={`w-1 shrink-0 self-stretch rounded-full ${style.bar}`}
                            aria-hidden="true"
                          />

                          {/* Requester Avatar */}
                          <AvatarInitials name={req.requesterName} size="md" />

                          {/* Title + Subtitle */}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-text)] sm:text-[13px]">
                              {req.title}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                              <span className="shrink-0 font-mono font-semibold text-[var(--text-secondary)]">
                                {req.id}
                              </span>
                              <span className="shrink-0">·</span>
                              <span className="shrink-0">{req.team}</span>
                              <span className="shrink-0">·</span>
                              <StatusDescriptionPopup
                                title={
                                  showFullStatuses ? req.status : getRequesterStage(req)
                                }
                                description={
                                  showFullStatuses
                                    ? STATUS_META[req.status].definition
                                    : (() => {
                                        const stage = getRequesterStage(req);
                                        return stage === "Declined" ||
                                          stage === "Withdrawn"
                                          ? STATUS_META[stage].definition
                                          : REQUESTER_STAGE_META[
                                              stage as RequesterStage
                                            ].description;
                                      })()
                                }
                                accentColor={
                                  showFullStatuses
                                    ? STATUS_META[req.status].color
                                    : (() => {
                                        const stage = getRequesterStage(req);
                                        return stage === "Declined" ||
                                          stage === "Withdrawn"
                                          ? STATUS_META[stage].color
                                          : REQUESTER_STAGE_META[
                                              stage as RequesterStage
                                            ].dotColor;
                                      })()
                                }
                                category={showFullStatuses ? "Status" : "Stage"}
                              >
                                <span className="shrink-0 whitespace-nowrap underline decoration-dotted decoration-[var(--border-strong)] underline-offset-2">
                                  {showFullStatuses
                                    ? req.status
                                    : getRequesterStage(req)}
                                </span>
                              </StatusDescriptionPopup>
                            </div>
                          </div>

                          {/* Right Timing Pill + Quick Action / Chevron */}
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${style.pill}`}
                            >
                              {getKindIcon(kind)}
                              <span>{getKindPillLabel(entry)}</span>
                            </span>

                            {isProduct && kind === "overdue" ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectRequest(req, true);
                                }}
                                title={`Review ${req.id}`}
                                aria-label={`Review ${req.id}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                              >
                                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            ) : (
                              <ChevronRight
                                className="h-4 w-4 text-[var(--text-muted)] transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </article>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            </div>

            {visibleEntries.length > visibleLimit && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-4 py-2.5 text-xs">
                <span className="text-[var(--text-muted)]">
                  Showing{" "}
                  <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {visibleLimit}
                  </strong>{" "}
                  of{" "}
                  <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {visibleEntries.length}
                  </strong>{" "}
                  scheduled requests
                </span>
                <button
                  type="button"
                  onClick={() => setVisibleLimit((n) => n + 20)}
                  className="inline-flex h-8 items-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                >
                  Show {Math.min(20, visibleEntries.length - visibleLimit)} more
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Mobile Vertical Floating-Card Timeline */}
      <div className="space-y-2.5 md:hidden">
        {visibleEntries.map((entry, idx) => {
          const { req, kind } = entry;
          const style = KIND_STYLES[kind];
          const prev = visibleEntries[idx - 1];
          const showTodayDivider =
            effectiveZoom === "all" &&
            kind !== "overdue" &&
            (!prev || prev.kind === "overdue");

          return (
            <div key={req.id} className="space-y-2.5">
              {showTodayDivider && (
                <div className="flex items-center gap-2 py-1">
                  <span className="inline-flex items-center rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-fg)]">
                    Today · {todayLabel}
                  </span>
                  <span
                    className="h-px flex-1 bg-[var(--accent-border)]"
                    aria-hidden="true"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => onSelectRequest(req, false)}
                className={`group flex w-full items-stretch gap-3 rounded-xl border p-3 text-left shadow-[var(--shadow-card)] transition-colors ${style.card}`}
              >
                <span
                  className={`w-1 shrink-0 rounded-full ${style.bar}`}
                  aria-hidden="true"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                      {req.id} · {req.team}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-medium ${style.pill}`}
                    >
                      {getKindIcon(kind)}
                      <span>{getKindPillLabel(entry)}</span>
                    </span>
                  </div>
                  <div className="text-xs font-semibold leading-[17px] text-[var(--text-primary)]">
                    {req.title}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <AvatarInitials name={req.requesterName} size="xs" />
                    <span>{req.requesterName}</span>
                    <span>·</span>
                    <StatusDescriptionPopup
                      title={isProduct ? req.status : getRequesterStage(req)}
                      description={
                        isProduct
                          ? STATUS_META[req.status].definition
                          : (() => {
                              const stage = getRequesterStage(req);
                              return stage === "Declined" ||
                                stage === "Withdrawn"
                                ? STATUS_META[stage].definition
                                : REQUESTER_STAGE_META[stage as RequesterStage]
                                    .description;
                            })()
                      }
                      accentColor={
                        isProduct
                          ? STATUS_META[req.status].color
                          : (() => {
                              const stage = getRequesterStage(req);
                              return stage === "Declined" ||
                                stage === "Withdrawn"
                                ? STATUS_META[stage].color
                                : REQUESTER_STAGE_META[stage as RequesterStage]
                                    .dotColor;
                            })()
                      }
                      category={isProduct ? "Status" : "Stage"}
                    >
                      <span className="underline decoration-dotted decoration-[var(--border-strong)] underline-offset-2">
                        {isProduct ? req.status : getRequesterStage(req)}
                      </span>
                    </StatusDescriptionPopup>
                  </div>
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Undated / Awaiting Review Card Strip (equal-height 3-column grid) */}
      {undated.length > 0 && (
        <section aria-label="Awaiting a review date">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Awaiting a Review Date
              </h3>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                {undated.length}
              </span>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              Not plotted on the calendar yet — no delivery window assigned.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {undated.map((req) => {
              const isSelected = selectedId === req.id;
              return (
                <div
                  key={req.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectRequest(req, false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectRequest(req, false);
                    }
                  }}
                  className={`group flex h-full cursor-pointer items-stretch gap-3 rounded-xl border p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)] active:translate-y-0 ${
                    isSelected
                      ? "border-[var(--accent)] bg-[var(--bg-row-active)]"
                      : req.needsUpdate
                        ? "border-[var(--amber-border)] bg-[var(--bg-surface-elevated)] hover:border-amber-400"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] hover:border-[var(--accent-border)]"
                  }`}
                >
                  <span
                    className={`w-1 shrink-0 rounded-full ${
                      req.needsUpdate ? "bg-amber-500" : "bg-slate-400"
                    }`}
                    aria-hidden="true"
                  />

                  <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-[var(--text-secondary)] group-hover:text-[var(--accent-text)]">
                          {req.id}
                        </span>
                        <TeamTag team={req.team} />
                        {isProduct ? (
                          <StatusPill status={req.status} size="xs" />
                        ) : (
                          <RequesterStagePill
                            status={req.status}
                            devStage={req.devStage}
                            releasedAt={req.releasedAt}
                            size="xs"
                          />
                        )}
                        <ComplianceBadge status={req.complianceStatus} />
                      </div>

                      {isProduct && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectRequest(req, true);
                          }}
                          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 text-[11px] font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          <span>Set timing</span>
                        </button>
                      )}
                    </div>

                    <div className="text-sm font-medium leading-[20px] text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-text)]">
                      {req.title}
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                      {req.needsUpdate ? (
                        <UpdateNeededBadge compact />
                      ) : (
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          Next review:{" "}
                          <strong className="font-medium text-[var(--text-primary)]">
                            {req.nextReviewLabel}
                          </strong>
                        </span>
                      )}
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {req.requesterName} · Updated{" "}
                        {formatShortDate(req.latestUpdateAt)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Collapsible Closed Archive */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
        <button
          type="button"
          onClick={() => setClosedOpen((v) => !v)}
          aria-expanded={closedOpen}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
        >
          <span className="flex items-center gap-2 text-xs font-semibold">
            {closedOpen ? (
              <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
            )}
            <Archive className="h-4 w-4 text-[var(--text-muted)]" />
            <span className="text-[var(--text-primary)]">
              {isProduct
                ? "Closed Archive (Done, Declined, Withdrawn)"
                : "Closed Archive (Live, Declined, Withdrawn)"}
            </span>
          </span>
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
            {closed.length}
          </span>
        </button>

        {closedOpen && (
          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {closed.length === 0 ? (
              <div className="px-4 py-5 text-xs text-[var(--text-muted)]">
                No closed requests match the current filter.
              </div>
            ) : (
              closed.map((req) => {
                const isSelected = selectedId === req.id;
                return (
                  <div
                    key={req.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectRequest(req, false)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectRequest(req, false);
                      }
                    }}
                    className={`group flex cursor-pointer flex-col gap-2 px-4 py-3 transition-colors md:grid md:grid-cols-[56px_minmax(220px,1.6fr)_180px_170px_20px] md:items-center md:gap-3 ${
                      isSelected
                        ? "bg-[var(--bg-row-active)]"
                        : "hover:bg-[var(--bg-row-hover)]"
                    }`}
                  >
                    <span className="font-mono text-xs font-semibold text-[var(--text-muted)] group-hover:text-[var(--accent-text)]">
                      {req.id}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                        {req.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                        <TeamTag team={req.team} />
                        <span>{req.requesterName}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {isProduct ? (
                        <StatusPill status={req.status} size="xs" />
                      ) : (
                        <RequesterStagePill
                          status={req.status}
                          devStage={req.devStage}
                          releasedAt={req.releasedAt}
                          size="xs"
                        />
                      )}
                      <ComplianceBadge status={req.complianceStatus} />
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {req.status === "Done"
                        ? `Delivered ${formatShortDate(req.latestUpdateAt)}`
                        : `${isProduct ? req.status : getRequesterStage(req)} ${formatShortDate(req.latestUpdateAt)}`}
                    </div>
                    <ChevronRight className="hidden h-4 w-4 justify-self-end text-[var(--text-muted)] transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent)] md:block" />
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
}
