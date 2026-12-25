"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Info,
  MessageSquare,
  Paperclip,
  Rocket,
  SearchX,
} from "lucide-react";
import {
  REQUESTER_STAGE_META,
  STATUS_META,
  canViewAllTeams,
  formatShortDate,
  getRequesterStage,
} from "@/lib/rules";
import type {
  Persona,
  RequestRecord,
  RequestStatus,
  RequesterStage,
} from "@/lib/types";
import {
  AvatarInitials,
  ComplianceBadge,
  DevStageBadge,
  RequestTypeBadge,
  RequesterStagePill,
  StatusDescriptionPopup,
  StatusPill,
  TeamTag,
  TimingBadge,
  UpdateNeededBadge,
} from "./StatusBadges";

interface RequestBoardViewProps {
  requests: RequestRecord[];
  selectedId: string | null;
  activePersona: Persona;
  onSelectRequest: (
    req: RequestRecord,
    openTriage?: boolean,
    tab?: "overview" | "chat"
  ) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  tourScrollLeft?: number;
  tourClosedStripOpen?: boolean;
  tourCompactHeight?: boolean;
}

const PRODUCT_COLUMNS: Array<{
  id: string;
  label: string;
  subtitle: string;
  dotColor: string;
  statuses: RequestStatus[];
}> = [
  {
    id: "backlog",
    label: "Backlog",
    subtitle: "Saved for later — not scheduled yet",
    dotColor: "#64748b",
    statuses: ["Backlog"],
  },
  {
    id: "submitted",
    label: "Submitted",
    subtitle: "Received; not yet reviewed",
    dotColor: "#94a3b8",
    statuses: ["Submitted"],
  },
  {
    id: "review",
    label: "Under review",
    subtitle: "Being assessed or clarified",
    dotColor: "#f59e0b",
    statuses: ["Under review"],
  },
  {
    id: "planned",
    label: "Planned",
    subtitle: "Selected for upcoming period",
    dotColor: "#6366f1",
    statuses: ["Planned"],
  },
  {
    id: "progress",
    label: "In progress",
    subtitle: "Work has started",
    dotColor: "#3b82f6",
    statuses: ["In progress"],
  },
  {
    id: "closed",
    label: "Closed",
    subtitle: "Done, declined, withdrawn",
    dotColor: "#10b981",
    statuses: ["Done", "Declined", "Withdrawn"],
  },
];

// 6-column chronological order for Business Teams (combines Under review + Planned with explicit card badges)
const BUSINESS_COLUMNS: Array<{
  id: string;
  label: string;
  subtitle: string;
  dotColor: string;
  description: string;
  stages: RequesterStage[];
}> = [
  {
    id: "biz-submitted",
    label: "Submitted",
    subtitle: REQUESTER_STAGE_META.Submitted.subtitle,
    dotColor: REQUESTER_STAGE_META.Submitted.dotColor,
    description: REQUESTER_STAGE_META.Submitted.description,
    stages: ["Submitted"],
  },
  {
    id: "biz-backlog",
    label: "Backlog",
    subtitle: REQUESTER_STAGE_META.Backlog.subtitle,
    dotColor: REQUESTER_STAGE_META.Backlog.dotColor,
    description: REQUESTER_STAGE_META.Backlog.description,
    stages: ["Backlog"],
  },
  {
    id: "biz-review-planned",
    label: "Review & Planned",
    subtitle: "Under review or scheduled",
    dotColor: "#6366f1",
    description:
      "Being reviewed with your team or planned for an upcoming period — each card clearly shows Under review vs. Planned.",
    stages: ["Under review", "Planned"],
  },
  {
    id: "biz-in-development",
    label: "In Development",
    subtitle: REQUESTER_STAGE_META["In Development"].subtitle,
    dotColor: REQUESTER_STAGE_META["In Development"].dotColor,
    description: REQUESTER_STAGE_META["In Development"].description,
    stages: ["In Development"],
  },
  {
    id: "biz-testing",
    label: "Testing",
    subtitle: REQUESTER_STAGE_META.Testing.subtitle,
    dotColor: REQUESTER_STAGE_META.Testing.dotColor,
    description: REQUESTER_STAGE_META.Testing.description,
    stages: ["Testing"],
  },
  {
    id: "biz-live",
    label: "Live",
    subtitle: REQUESTER_STAGE_META.Live.subtitle,
    dotColor: REQUESTER_STAGE_META.Live.dotColor,
    description: REQUESTER_STAGE_META.Live.description,
    stages: ["Live"],
  },
];

const DEFAULT_COLUMN_LIMIT = 10;

export function RequestBoardView({
  requests,
  selectedId,
  activePersona,
  onSelectRequest,
  hasActiveFilters,
  onClearFilters,
  tourScrollLeft,
  tourClosedStripOpen,
  tourCompactHeight = false,
}: RequestBoardViewProps) {
  const isProduct = activePersona.role === "product";
  const showProductStatuses = canViewAllTeams(activePersona.role);
  const [columnLimits, setColumnLimits] = useState<Record<string, number>>({});
  const [closedStripOpen, setClosedStripOpen] = useState(false);
  const effectiveClosedStripOpen = tourClosedStripOpen ?? closedStripOpen;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
  }>({ active: false, startX: 0, startScrollLeft: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateScrollEdges();

    const ro = new ResizeObserver(updateScrollEdges);
    ro.observe(el);
    window.addEventListener("resize", updateScrollEdges);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateScrollEdges);
    };
  }, [updateScrollEdges, requests.length]);

  // Strict axis-locked wheel handling:
  // - Shift + wheel or primarily horizontal gesture (|deltaX| > |deltaY|) scrolls the board horizontally over any column.
  // - Primarily vertical gesture (|deltaY| >= |deltaX|) NEVER moves the board horizontally — even with slight trackpad
  //   deltaX wobble or after reaching the top/bottom end of a status column.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    function handleWheel(e: WheelEvent) {
      if (!el) return;

      // Case 1: Explicit Shift + wheel horizontal scroll
      if (e.shiftKey && e.deltaY !== 0) {
        if (el.scrollWidth <= el.clientWidth) return;
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        return;
      }

      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);

      // Case 2: Intentional horizontal gesture anywhere over the board or any column
      if (absX > absY) {
        if (el.scrollWidth <= el.clientWidth) return;
        e.preventDefault();
        el.scrollLeft += e.deltaX;
        return;
      }

      // Case 3: Primarily vertical gesture — never allow horizontal board drift
      if (e.deltaY === 0) return;
      e.preventDefault();

      const target = e.target as HTMLElement | null;
      const colScroll = target?.closest(
        "[data-board-col-scroll]"
      ) as HTMLElement | null;

      if (colScroll && colScroll.scrollHeight > colScroll.clientHeight + 1) {
        const canColScrollDown =
          e.deltaY > 0 &&
          colScroll.scrollTop + colScroll.clientHeight <
            colScroll.scrollHeight - 1;
        const canColScrollUp = e.deltaY < 0 && colScroll.scrollTop > 0;

        if (canColScrollDown || canColScrollUp) {
          colScroll.scrollTop += e.deltaY;
          return;
        }
      }

      // At column top/bottom end (or over header/gap), scroll the workspace vertically instead
      const workspaceScroll = el.closest(
        "[data-workspace-scroll]"
      ) as HTMLElement | null;
      if (workspaceScroll) {
        workspaceScroll.scrollTop += e.deltaY;
      }
    }

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [requests.length]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        "button, a, input, select, textarea, article, [role='button']"
      )
    ) {
      return;
    }
    const el = scrollRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
    setIsDragging(true);
  };

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: MouseEvent) => {
      const el = scrollRef.current;
      if (!el || !dragStateRef.current.active) return;
      const dx = e.clientX - dragStateRef.current.startX;
      el.scrollLeft = dragStateRef.current.startScrollLeft - dx;
    };
    const onUp = () => {
      dragStateRef.current.active = false;
      setIsDragging(false);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [isDragging]);

  useEffect(() => {
    if (tourScrollLeft === undefined) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = tourScrollLeft;
    updateScrollEdges();
  }, [tourScrollLeft, updateScrollEdges]);

  const scrollBoardBy = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  if (requests.length === 0) {
    return (
      <div
        className="rounded-xl border px-6 py-16 text-center"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-hairline)",
        }}
      >
        <SearchX
          className="mx-auto mb-3 h-7 w-7"
          style={{ color: "var(--text-muted)" }}
          aria-hidden="true"
        />
        <p
          className="font-display text-sm font-semibold"
          style={{ color: "var(--text-primary)" }}
        >
          No requests match these filters
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-4 inline-flex h-8 items-center rounded-lg px-3.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Reset filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Floating Left Scroll Button */}
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollBoardBy(-480)}
          aria-label="Scroll board left"
          title="Scroll board left"
          className="absolute left-2 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-md backdrop-blur transition-all hover:scale-105 hover:border-[var(--accent)] hover:text-[var(--accent)] md:inline-flex"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      {/* Floating Right Scroll Button */}
      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollBoardBy(480)}
          aria-label="Scroll board right"
          title="Scroll board right"
          className="absolute right-2 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-md backdrop-blur transition-all hover:scale-105 hover:border-[var(--accent)] hover:text-[var(--accent)] md:inline-flex"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      <div
        ref={scrollRef}
        onScroll={updateScrollEdges}
        onMouseDown={handleMouseDown}
        className={`board-scroll -mx-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 ${
          isDragging ? "cursor-grabbing select-none" : ""
        }`}
      >
        <div className="grid min-w-[1440px] grid-cols-6 gap-3.5">
        {(showProductStatuses ? PRODUCT_COLUMNS : BUSINESS_COLUMNS).map((col) => {
          const items = showProductStatuses
            ? requests.filter((r) =>
                (col as (typeof PRODUCT_COLUMNS)[number]).statuses.includes(
                  r.status
                )
              )
            : requests.filter((r) =>
                (col as (typeof BUSINESS_COLUMNS)[number]).stages.includes(
                  getRequesterStage(r) as RequesterStage
                )
              );
          const limit = columnLimits[col.id] ?? DEFAULT_COLUMN_LIMIT;
          const visibleItems = items.slice(0, limit);
          const remaining = items.length - visibleItems.length;

          return (
            <section
              key={col.id}
              aria-label={`${col.label} column`}
              className={`flex flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] ${
                tourCompactHeight
                  ? "h-[430px] min-h-[380px]"
                  : "h-[560px] max-h-[calc(100dvh-260px)] min-h-[420px]"
              }`}
            >
              {/* Sticky Column Header */}
              <div className="flex shrink-0 items-start justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2.5">
                <div className="min-w-0">
                  <StatusDescriptionPopup
                    title={col.label}
                    description={
                      showProductStatuses
                        ? col.id === "closed"
                          ? "Completed, declined, or withdrawn requests retained for searchable history."
                          : STATUS_META[
                              (col as (typeof PRODUCT_COLUMNS)[number])
                                .statuses[0]
                            ].definition
                        : (col as (typeof BUSINESS_COLUMNS)[number]).description
                    }
                    accentColor={col.dotColor}
                    category={showProductStatuses ? "Status" : "Stage"}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: col.dotColor }}
                        aria-hidden="true"
                      />
                      <h3
                        className="truncate font-display text-xs font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {col.label}
                      </h3>
                      <Info
                        className="h-3 w-3 shrink-0 text-[var(--text-muted)] opacity-70"
                        aria-hidden="true"
                      />
                    </div>
                  </StatusDescriptionPopup>
                  <p
                    className="mt-0.5 truncate pl-3.5 text-[10px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {col.subtitle}
                  </p>
                </div>
                <span
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1.5 text-[10px] font-semibold tabular-nums"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-hairline)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {items.length}
                </span>
              </div>

              {/* Independently Scrollable Cards Container (only contain Y so horizontal deltaX chains straight to the board) */}
              <div
                data-board-col-scroll
                className="board-scroll flex flex-1 flex-col gap-2.5 overflow-y-auto overflow-x-hidden overscroll-y-contain p-2.5"
              >
                {items.length === 0 ? (
                  <div
                    className="rounded-lg border border-dashed px-3 py-6 text-center text-[11px]"
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--text-muted)",
                    }}
                  >
                    No items
                  </div>
                ) : (
                  <>
                    {visibleItems.map((req) => {
                      const isSelected = selectedId === req.id;
                      return (
                        <article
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
                          className={`group flex min-h-[244px] shrink-0 cursor-pointer flex-col rounded-lg border p-3 text-left transition-all duration-150 ${
                          isSelected
                            ? "border-[var(--accent)] bg-[var(--bg-row-active)] shadow-[var(--shadow-card)]"
                            : (req.pendingFollowUpCount ?? 0) > 0
                              ? "border-[var(--amber-border)] bg-[var(--bg-surface)] ring-1 ring-[var(--amber-border)] shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-card-hover)] active:translate-y-0"
                        }`}
                      >
                        <div className="flex shrink-0 items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-[var(--text-muted)] transition-colors group-hover:text-[var(--accent-text)]">
                              {req.id}
                            </span>
                            <TeamTag team={req.team} />
                            {req.requestType === "data_export" && (
                              <RequestTypeBadge type="data_export" compact />
                            )}
                          </div>
                          {isProduct && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectRequest(req, true);
                              }}
                              aria-label={`Review ${req.id}`}
                              title={`Review ${req.id}`}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--accent-text)] opacity-70 transition-colors hover:bg-[var(--accent-soft)] hover:opacity-100"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                          )}
                        </div>

                        <h4 className="mt-2 line-clamp-2 min-h-[36px] shrink-0 text-xs font-medium leading-[18px] text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-text)]">
                          {req.title}
                        </h4>

                        <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-1.5">
                          {isProduct && req.devStage !== "none" && (
                            <DevStageBadge
                              devStage={req.devStage}
                              releasedAt={req.releasedAt}
                            />
                          )}
                          {!showProductStatuses &&
                            col.id === "biz-review-planned" && (
                              <RequesterStagePill
                                status={req.status}
                                devStage={req.devStage}
                                releasedAt={req.releasedAt}
                                size="xs"
                              />
                            )}
                          {!isProduct &&
                            getRequesterStage(req) === "Live" && (
                              <span
                                className="inline-flex w-fit items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                                style={{
                                  backgroundColor: "var(--committed-bg)",
                                  borderColor: "var(--committed-border)",
                                  color: "var(--committed-text)",
                                }}
                              >
                                <Rocket className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {req.releasedAt
                                    ? `Live · ${formatShortDate(req.releasedAt)}`
                                    : "Live in Production"}
                                </span>
                              </span>
                            )}
                          <TimingBadge
                            status={req.status}
                            timingType={req.timingType}
                            timingLabel={req.timingLabel}
                            nextReviewLabel={req.nextReviewLabel}
                            variant="card"
                          />

                          {(req.needsUpdate ||
                            req.complianceStatus !== "none") && (
                            <div className="flex flex-wrap gap-1">
                              {req.needsUpdate && <UpdateNeededBadge compact />}
                              <ComplianceBadge status={req.complianceStatus} />
                            </div>
                          )}
                        </div>

                        {(req.messageCount ?? 0) > 0 && (
                          <div className="mt-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectRequest(req, false, "chat");
                              }}
                              aria-label={
                                (req.pendingFollowUpCount ?? 0) > 0
                                  ? `Open group chat for ${req.id} — follow-up awaiting response (${req.messageCount} messages)`
                                  : `Open group chat for ${req.id} (${req.messageCount} messages)`
                              }
                              title={
                                (req.pendingFollowUpCount ?? 0) > 0
                                  ? "Open group chat — follow-up awaiting response"
                                  : `Open group chat (${req.messageCount} ${req.messageCount === 1 ? "message" : "messages"})`
                              }
                              className={`inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[10.5px] font-semibold leading-none transition-colors ${
                                (req.pendingFollowUpCount ?? 0) > 0
                                  ? "border-[var(--amber-border)] bg-[var(--amber-bg)] text-[var(--amber-text)] hover:brightness-95"
                                  : "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                              }`}
                            >
                              {(req.pendingFollowUpCount ?? 0) > 0 && (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-500"
                                  aria-hidden="true"
                                />
                              )}
                              <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="whitespace-nowrap">
                                {(req.pendingFollowUpCount ?? 0) > 0
                                  ? `Follow-up · ${req.messageCount}`
                                  : `Chat · ${req.messageCount}`}
                              </span>
                            </button>
                          </div>
                        )}

                        <div
                          className="mt-2.5 flex shrink-0 items-center justify-between gap-2 border-t pt-2.5 text-[10px]"
                          style={{
                            borderColor: "var(--border-hairline)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <AvatarInitials name={req.requesterName} size="xs" />
                            <span className="truncate">{req.requesterName}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            {req.attachments && req.attachments.length > 0 && (
                              <span
                                className="inline-flex items-center gap-0.5"
                                title={`${req.attachments.length} attachment${req.attachments.length === 1 ? "" : "s"}`}
                              >
                                <Paperclip className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>{req.attachments.length}</span>
                              </span>
                            )}
                            <span>{formatShortDate(req.latestUpdateAt)}</span>
                          </span>
                        </div>
                      </article>
                      );
                    })}
                    {remaining > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setColumnLimits((prev) => ({
                            ...prev,
                            [col.id]: limit + DEFAULT_COLUMN_LIMIT,
                          }))
                        }
                        className="shrink-0 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
                      >
                        Show {Math.min(DEFAULT_COLUMN_LIMIT, remaining)} more (
                        {remaining} remaining)
                      </button>
                    )}
                  </>
                )}
              </div>
            </section>
          );
        })}
        </div>
      </div>

      {/* Collapsible Declined / Withdrawn strip for Business Teams */}
      {!showProductStatuses && (() => {
        const closedNonLive = requests.filter(
          (r) => r.status === "Declined" || r.status === "Withdrawn"
        );
        if (closedNonLive.length === 0) return null;

        return (
          <div className="mt-4 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <button
              type="button"
              aria-expanded={effectiveClosedStripOpen}
              onClick={() => setClosedStripOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                {effectiveClosedStripOpen ? (
                  <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                )}
                <span>Declined / Withdrawn</span>
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--text-muted)]">
                  {closedNonLive.length}
                </span>
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Retained for history — click to {effectiveClosedStripOpen ? "hide" : "view"}
              </span>
            </button>

            {effectiveClosedStripOpen && (
              <div className="grid grid-cols-1 gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3 sm:grid-cols-2 lg:grid-cols-3">
                {closedNonLive.map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => onSelectRequest(req, false)}
                    className="flex flex-col gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-row-hover)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                        {req.id}
                      </span>
                      <StatusPill status={req.status} size="xs" />
                    </div>
                    <div className="line-clamp-2 text-xs font-medium text-[var(--text-primary)]">
                      {req.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {formatShortDate(req.latestUpdateAt)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
