"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Edit3, MessageSquare, Paperclip, SearchX } from "lucide-react";
import { canViewAllTeams, formatShortDate } from "@/lib/rules";
import type { Persona, RequestRecord } from "@/lib/types";
import {
  AvatarInitials,
  ComplianceBadge,
  DevStageBadge,
  RequestTypeBadge,
  RequesterStagePill,
  StatusPill,
  TeamTag,
  TimingBadge,
  UpdateNeededBadge,
} from "./StatusBadges";

interface RequestListViewProps {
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
}

export function RequestListView({
  requests,
  selectedId,
  activePersona,
  onSelectRequest,
  hasActiveFilters,
  onClearFilters,
}: RequestListViewProps) {
  const isProduct = activePersona.role === "product";
  const showFullStatuses = canViewAllTeams(activePersona.role);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 25 | 50>(10);

  const filterKey = useMemo(
    () => requests.map((r) => r.id).join(","),
    [requests]
  );

  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const totalPages = Math.max(1, Math.ceil(requests.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, requests.length);
  const pageRequests = requests.slice(startIdx, endIdx);

  const visiblePageNumbers = useMemo(() => {
    const maxButtons = 5;
    let start = Math.max(1, safePage - Math.floor(maxButtons / 2));
    let end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start + 1 < maxButtons) {
      start = Math.max(1, end - maxButtons + 1);
    }
    const nums: number[] = [];
    for (let i = start; i <= end; i++) nums.push(i);
    return nums;
  }, [safePage, totalPages]);

  if (requests.length === 0) {
    return (
      <div
        className="rounded-xl border px-6 py-16 text-center"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-hairline)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div
          className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-hairline)",
            color: "var(--text-muted)",
          }}
        >
          <SearchX className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </div>
        <h3
          className="font-display text-sm font-semibold"
          style={{ color: "var(--text-primary)" }}
        >
          No matching requests
        </h3>
        <p
          className="mx-auto mt-1 max-w-sm text-xs leading-[18px]"
          style={{ color: "var(--text-muted)" }}
        >
          Try adjusting your search keywords, department selection, or status filter
          to see more requests.
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-4 inline-flex h-8 items-center rounded-lg px-3.5 text-xs font-semibold transition hover:opacity-90"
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
    <div
      data-tour="request-list"
      className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
    >
      {/* Bounded Scroll Container with Sticky Headers */}
      <div className="board-scroll max-h-[580px] overflow-y-auto overscroll-contain">
        {/* Desktop Table Header */}
        <div className="sticky top-0 z-10 hidden grid-cols-[44px_minmax(0,1.65fr)_90px_138px_minmax(0,1fr)_minmax(0,1.15fr)_20px] items-center gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)] xl:grid">
          <div>ID</div>
          <div>Request</div>
          <div>Department</div>
          <div>Status</div>
          <div>Timing</div>
          <div>Latest update</div>
          <div aria-hidden="true" />
        </div>

        {/* Tablet Table Header (md to xl) */}
        <div className="sticky top-0 z-10 hidden grid-cols-[60px_minmax(190px,1.4fr)_148px_minmax(150px,1fr)_24px] items-center gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)] md:grid xl:hidden">
          <div>ID</div>
          <div>Request</div>
          <div>Status</div>
          <div>Timing</div>
          <div aria-hidden="true" />
        </div>

        {/* Rows */}
        <div className="divide-y divide-[var(--border-hairline)]">
          {pageRequests.map((req) => {
          const isSelected = selectedId === req.id;

          return (
            <article
              key={req.id}
              id={`request-row-${req.id}`}
              className={`border-[var(--border-hairline)] transition-colors ${
                isSelected ? "bg-[var(--bg-row-active)]" : ""
              }`}
            >
              {/* Desktop Row (xl+) */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => onSelectRequest(req, false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectRequest(req, false);
                  }
                }}
                className={`group hidden cursor-pointer grid-cols-[44px_minmax(0,1.65fr)_90px_138px_minmax(0,1fr)_minmax(0,1.15fr)_20px] items-center gap-3 px-4 py-3.5 text-left transition-colors xl:grid ${
                  isSelected
                    ? "bg-[var(--bg-row-active)]"
                    : "hover:bg-[var(--bg-row-hover)]"
                }`}
              >
                <div
                  className={`font-mono text-xs font-semibold transition-colors ${
                    isSelected
                      ? "text-[var(--accent-text)]"
                      : "text-[var(--text-secondary)] group-hover:text-[var(--accent-text)]"
                  }`}
                >
                  {req.id}
                </div>

                <div className="min-w-0">
                  <div className="line-clamp-2 text-sm font-medium leading-[19px] text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-text)]">
                    {req.title}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    {req.requestType === "data_export" && (
                      <RequestTypeBadge type="data_export" compact />
                    )}
                    <AvatarInitials name={req.requesterName} size="xs" />
                    <span className="truncate">{req.requesterName}</span>
                    <span>·</span>
                    <span className="shrink-0">
                      {formatShortDate(req.submittedAt)}
                    </span>
                    {req.attachments && req.attachments.length > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[var(--text-muted)]"
                        title={`${req.attachments.length} attachment${req.attachments.length === 1 ? "" : "s"}`}
                      >
                        <Paperclip className="h-3 w-3" aria-hidden="true" />
                        <span>{req.attachments.length}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="min-w-0">
                  <TeamTag team={req.team} />
                </div>

                <div className="flex min-w-0 flex-col items-start gap-1">
                  {showFullStatuses ? (
                    <>
                      <StatusPill status={req.status} size="xs" />
                      <DevStageBadge
                        devStage={req.devStage}
                        releasedAt={req.releasedAt}
                      />
                    </>
                  ) : (
                    <RequesterStagePill
                      status={req.status}
                      devStage={req.devStage}
                      releasedAt={req.releasedAt}
                      size="xs"
                    />
                  )}
                  <div className="flex flex-wrap items-center gap-1">
                    {(req.messageCount ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectRequest(req, false, "chat");
                        }}
                        title={
                          (req.pendingFollowUpCount ?? 0) > 0
                            ? "Open group chat — follow-up awaiting response"
                            : `Open group chat (${req.messageCount} ${req.messageCount === 1 ? "message" : "messages"})`
                        }
                        className={`inline-flex h-5 cursor-pointer items-center gap-1 rounded-full border px-2 text-[10px] font-semibold leading-none transition-colors ${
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
                        <MessageSquare className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        <span className="whitespace-nowrap">
                          {(req.pendingFollowUpCount ?? 0) > 0
                            ? `Follow-up · ${req.messageCount}`
                            : `Chat · ${req.messageCount}`}
                        </span>
                      </button>
                    )}
                    {req.needsUpdate && <UpdateNeededBadge compact />}
                    <ComplianceBadge status={req.complianceStatus} />
                  </div>
                  {isProduct && req.needsUpdate && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRequest(req, true);
                      }}
                      className="mt-0.5 inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 text-[11px] font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden="true" />
                      <span>Review</span>
                    </button>
                  )}
                </div>

                <div className="flex min-w-0 flex-col items-start gap-1">
                  <TimingBadge
                    status={req.status}
                    timingType={req.timingType}
                    timingLabel={req.timingLabel}
                    nextReviewLabel={req.nextReviewLabel}
                    variant="cell"
                  />
                  {req.displacedById && (
                    <span
                      className="inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: "var(--amber-bg)",
                        borderColor: "var(--amber-border)",
                        color: "var(--amber-text)",
                      }}
                    >
                      Scheduled after <strong className="ml-1 font-semibold">{req.displacedById}</strong>
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <p className="line-clamp-2 text-xs leading-[17px] text-[var(--text-secondary)]">
                    {req.latestUpdateSummary}
                  </p>
                  <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                    {formatShortDate(req.latestUpdateAt)}
                  </span>
                </div>

                <div className="flex justify-end">
                  <ChevronRight
                    className={`h-4 w-4 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent)] ${
                      isSelected
                        ? "text-[var(--accent)]"
                        : "text-[var(--text-muted)]"
                    }`}
                    aria-hidden="true"
                  />
                </div>
              </div>

              {/* Tablet Row (md to xl) */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => onSelectRequest(req, false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectRequest(req, false);
                  }
                }}
                className={`group hidden cursor-pointer grid-cols-[60px_minmax(190px,1.4fr)_148px_minmax(150px,1fr)_24px] items-center gap-3 px-4 py-3.5 text-left transition-colors md:grid xl:hidden ${
                  isSelected
                    ? "bg-[var(--bg-row-active)]"
                    : "hover:bg-[var(--bg-row-hover)]"
                }`}
              >
                <div
                  className={`font-mono text-xs font-semibold transition-colors ${
                    isSelected
                      ? "text-[var(--accent-text)]"
                      : "text-[var(--text-secondary)] group-hover:text-[var(--accent-text)]"
                  }`}
                >
                  {req.id}
                </div>

                <div className="min-w-0">
                  <div className="truncate text-sm font-medium leading-[20px] text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-text)]">
                    {req.title}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <TeamTag team={req.team} />
                    <span>{req.requesterName}</span>
                    <span>·</span>
                    <span>{formatShortDate(req.submittedAt)}</span>
                  </div>
                </div>

                <div className="flex flex-col items-start gap-1">
                  {showFullStatuses ? (
                    <>
                      <StatusPill status={req.status} size="xs" />
                      <DevStageBadge
                        devStage={req.devStage}
                        releasedAt={req.releasedAt}
                      />
                    </>
                  ) : (
                    <RequesterStagePill
                      status={req.status}
                      devStage={req.devStage}
                      releasedAt={req.releasedAt}
                      size="xs"
                    />
                  )}
                  {(req.messageCount ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRequest(req, false, "chat");
                      }}
                      title={
                        (req.pendingFollowUpCount ?? 0) > 0
                          ? "Open group chat — follow-up awaiting response"
                          : `Open group chat (${req.messageCount} ${req.messageCount === 1 ? "message" : "messages"})`
                      }
                      className={`inline-flex h-5 cursor-pointer items-center gap-1 rounded-full border px-2 text-[10px] font-semibold leading-none transition-colors ${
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
                      <MessageSquare className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      <span className="whitespace-nowrap">
                        {(req.pendingFollowUpCount ?? 0) > 0
                          ? `Follow-up · ${req.messageCount}`
                          : `Chat · ${req.messageCount}`}
                      </span>
                    </button>
                  )}
                  {req.needsUpdate && <UpdateNeededBadge compact />}
                  <ComplianceBadge status={req.complianceStatus} />
                </div>

                <div className="flex flex-col items-start gap-1">
                  <TimingBadge
                    status={req.status}
                    timingType={req.timingType}
                    timingLabel={req.timingLabel}
                    nextReviewLabel={req.nextReviewLabel}
                    variant="cell"
                  />
                  {req.displacedById && (
                    <span
                      className="inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: "var(--amber-bg)",
                        borderColor: "var(--amber-border)",
                        color: "var(--amber-text)",
                      }}
                    >
                      Scheduled after <strong className="ml-1 font-semibold">{req.displacedById}</strong>
                    </span>
                  )}
                  {isProduct && req.needsUpdate && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRequest(req, true);
                      }}
                      className="inline-flex h-6 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 text-[11px] font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden="true" />
                      <span>Review</span>
                    </button>
                  )}
                </div>

                <ChevronRight
                  className={`h-4 w-4 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent)] ${
                    isSelected
                      ? "text-[var(--accent)]"
                      : "text-[var(--text-muted)]"
                  }`}
                  aria-hidden="true"
                />
              </div>

              {/* Mobile Card (< md) */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => onSelectRequest(req, false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectRequest(req, false);
                  }
                }}
                className={`group flex cursor-pointer flex-col gap-2.5 p-4 text-left transition-colors md:hidden ${
                  isSelected
                    ? "bg-[var(--bg-row-active)]"
                    : "hover:bg-[var(--bg-row-hover)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--text-secondary)]">
                      {req.id}
                    </span>
                    <TeamTag team={req.team} />
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
                    aria-hidden="true"
                  />
                </div>

                <div className="text-sm font-medium leading-[20px] text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-text)]">
                  {req.title}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {showFullStatuses ? (
                    <>
                      <StatusPill status={req.status} size="xs" />
                      <DevStageBadge
                        devStage={req.devStage}
                        releasedAt={req.releasedAt}
                      />
                    </>
                  ) : (
                    <RequesterStagePill
                      status={req.status}
                      devStage={req.devStage}
                      releasedAt={req.releasedAt}
                      size="xs"
                    />
                  )}
                  {(req.messageCount ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRequest(req, false, "chat");
                      }}
                      title={
                        (req.pendingFollowUpCount ?? 0) > 0
                          ? "Open group chat — follow-up awaiting response"
                          : `Open group chat (${req.messageCount} ${req.messageCount === 1 ? "message" : "messages"})`
                      }
                      className={`inline-flex h-5 cursor-pointer items-center gap-1 rounded-full border px-2 text-[10px] font-semibold leading-none transition-colors ${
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
                      <MessageSquare className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      <span className="whitespace-nowrap">
                        {(req.pendingFollowUpCount ?? 0) > 0
                          ? `Follow-up · ${req.messageCount}`
                          : `Chat · ${req.messageCount}`}
                      </span>
                    </button>
                  )}
                  {req.needsUpdate && <UpdateNeededBadge compact />}
                  <ComplianceBadge status={req.complianceStatus} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <TimingBadge
                    status={req.status}
                    timingType={req.timingType}
                    timingLabel={req.timingLabel}
                    nextReviewLabel={req.nextReviewLabel}
                    variant="card"
                  />
                  {req.displacedById && (
                    <span
                      className="inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: "var(--amber-bg)",
                        borderColor: "var(--amber-border)",
                        color: "var(--amber-text)",
                      }}
                    >
                      Scheduled after <strong className="ml-1 font-semibold">{req.displacedById}</strong>
                    </span>
                  )}
                  {isProduct && req.needsUpdate && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRequest(req, true);
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden="true" />
                      <span>Review</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2 text-[11px] text-[var(--text-muted)]">
                  <span className="flex items-center gap-1.5">
                    <AvatarInitials name={req.requesterName} size="xs" />
                    <span>{req.requesterName}</span>
                  </span>
                  <span>Updated {formatShortDate(req.latestUpdateAt)}</span>
                </div>
              </div>
            </article>
          );
        })}
        </div>
      </div>

      {/* Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-[var(--text-muted)]">
          <span>
            Showing{" "}
            <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
              {startIdx + 1}–{endIdx}
            </strong>{" "}
            of{" "}
            <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
              {requests.length}
            </strong>
          </span>
          <label className="inline-flex items-center gap-1.5">
            <span>Rows</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value) as 10 | 25 | 50);
                setPage(1);
              }}
              aria-label="Rows per page"
              className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0 text-xs font-medium text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)]"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-45 disabled:hover:bg-[var(--bg-surface)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Previous</span>
          </button>

          {visiblePageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setPage(num)}
              aria-current={num === safePage ? "page" : undefined}
              className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-medium tabular-nums transition-colors ${
                num === safePage
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              }`}
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Next page"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-45 disabled:hover:bg-[var(--bg-surface)]"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
