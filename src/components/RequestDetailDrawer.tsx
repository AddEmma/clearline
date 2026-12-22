"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Ban,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  GitBranch,
  History,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  COMPLIANCE_STATUS_META,
  DEV_STAGE_LABELS,
  STATUS_META,
  canUseCommittedTiming,
  formatShortDate,
  formatStatusForAudience,
  getTodayIso,
  isLiveInProduction,
  isOpenStatus,
} from "@/lib/rules";
import {
  DEV_STAGES,
  PRIORITIES,
  REQUEST_STATUSES,
  type ComplianceStatus,
  type DevStage,
  type Persona,
  type RequestRecord,
  type RequestStatus,
  type TimingType,
} from "@/lib/types";
import {
  AvatarInitials,
  DevStageBadge,
  LifecycleStepper,
  RequesterStagePill,
  StatusPill,
  TeamTag,
  TimingBadge,
} from "./StatusBadges";
import { TimingJourneyStrip } from "./TimingJourneyStrip";

interface RequestDetailDrawerProps {
  request: RequestRecord | null;
  allRequests: RequestRecord[];
  initialMode?: "overview" | "triage";
  presetDecline?: boolean;
  activePersona: Persona;
  onClose: () => void;
  onUpdated: (updated: RequestRecord) => void;
  onOpenWithdraw: (req: RequestRecord) => void;
  onNavigateRequest: (requestId: string) => void;
}

const COMPLIANCE_OPTIONS: Array<{ value: ComplianceStatus; label: string }> = [
  { value: "none", label: COMPLIANCE_STATUS_META.none.shortLabel },
  { value: "review", label: COMPLIANCE_STATUS_META.review.shortLabel },
  { value: "cleared", label: COMPLIANCE_STATUS_META.cleared.shortLabel },
  { value: "blocked", label: COMPLIANCE_STATUS_META.blocked.shortLabel },
];

export function RequestDetailDrawer({
  request,
  allRequests,
  initialMode = "overview",
  presetDecline = false,
  activePersona,
  onClose,
  onUpdated,
  onOpenWithdraw,
  onNavigateRequest,
}: RequestDetailDrawerProps) {
  const [mode, setMode] = useState<"overview" | "triage">("overview");
  const [copied, setCopied] = useState(false);
  const [discoveryOpen, setDiscoveryOpen] = useState(true);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  // Triage form state
  const [status, setStatus] = useState<RequestStatus>("Submitted");
  const [priority, setPriority] = useState("Not yet assigned");
  const [roadmapLink, setRoadmapLink] = useState("");
  const [timingType, setTimingType] = useState<TimingType>("not_estimated");
  const [timingLabel, setTimingLabel] = useState("");
  const [timingEndDate, setTimingEndDate] = useState("");
  const [nextReviewLabel, setNextReviewLabel] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");
  const [complianceStatus, setComplianceStatus] =
    useState<ComplianceStatus>("none");
  const [complianceNote, setComplianceNote] = useState("");
  const [complianceScreened, setComplianceScreened] = useState(false);
  const [complianceTouched, setComplianceTouched] = useState(false);
  const [devStage, setDevStage] = useState<DevStage>("none");
  const [releasedAt, setReleasedAt] = useState("");
  const [releaseNote, setReleaseNote] = useState("");
  const [displacedById, setDisplacedById] = useState("");
  const [reason, setReason] = useState("");
  const [reasonTouched, setReasonTouched] = useState(false);
  const [timingLabelTouched, setTimingLabelTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isProduct = activePersona.role === "product";

  useEffect(() => {
    if (!request) return;
    setMode(isProduct && initialMode === "triage" ? "triage" : "overview");
    setDiscoveryOpen(true);
    const nextStatus = presetDecline ? "Declined" : request.status;
    setStatus(nextStatus);
    setPriority(request.priority);
    setRoadmapLink(request.roadmapLink ?? "");
    setTimingType(
      request.timingType === "delivered" ? "not_estimated" : request.timingType
    );
    setTimingLabel(
      request.timingType === "delivered" ? "" : request.timingLabel ?? ""
    );
    setTimingEndDate(request.timingEndDate ?? "");
    setNextReviewLabel(request.nextReviewLabel ?? "");
    setNextReviewDate(request.nextReviewDate ?? "");
    setComplianceStatus(request.complianceStatus);
    setComplianceNote(request.complianceNote ?? "");
    setComplianceScreened(Boolean(request.complianceScreenedAt));
    setComplianceTouched(false);
    setDevStage(
      presetDecline
        ? "none"
        : nextStatus === "Done"
          ? "live"
          : request.devStage
    );
    setReleasedAt(request.releasedAt ?? "");
    setReleaseNote(request.releaseNote ?? "");
    setDisplacedById(request.displacedById ?? "");
    setCopied(false);
    setReason("");
    setReasonTouched(false);
    setTimingLabelTouched(false);
    setError(null);
    bodyScrollRef.current?.scrollTo({ top: 0 });
  }, [request, initialMode, presetDecline, isProduct]);

  useEffect(() => {
    if (!isProduct && mode === "triage") {
      setMode("overview");
    }
  }, [isProduct, mode]);

  useEffect(() => {
    if (!request) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [request, onClose]);

  if (!request) return null;

  const open = isOpenStatus(request.status);
  const isOwner = request.requesterId === activePersona.id;
  const canWithdraw = open && isOwner && activePersona.role === "requester";

  const isClosedTarget =
    status === "Done" || status === "Declined" || status === "Withdrawn";
  const allowCommitted = canUseCommittedTiming(status);
  const reasonTrimmed = reason.trim();
  const reasonValid = reasonTrimmed.length >= 3;
  const needsTimingLabel =
    !isClosedTarget &&
    (timingType === "estimate" || timingType === "committed");
  const timingLabelValid = !needsTimingLabel || timingLabel.trim().length > 0;

  async function handleCopyLink() {
    if (!request) return;
    const url = `${window.location.origin}${window.location.pathname}?request=${encodeURIComponent(
      request.id
    )}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function enterTriage(decline = false) {
    if (!request) return;
    setStatus(decline ? "Declined" : request.status);
    setPriority(request.priority);
    setRoadmapLink(request.roadmapLink ?? "");
    setTimingType(
      request.timingType === "delivered" ? "not_estimated" : request.timingType
    );
    setTimingLabel(
      request.timingType === "delivered" ? "" : request.timingLabel ?? ""
    );
    setTimingEndDate(request.timingEndDate ?? "");
    setNextReviewLabel(request.nextReviewLabel ?? "");
    setNextReviewDate(request.nextReviewDate ?? "");
    setComplianceStatus(request.complianceStatus);
    setComplianceNote(request.complianceNote ?? "");
    setComplianceScreened(Boolean(request.complianceScreenedAt));
    setComplianceTouched(false);
    setDevStage(decline ? "none" : request.devStage);
    setReleasedAt(request.releasedAt ?? "");
    setReleaseNote(request.releaseNote ?? "");
    setDisplacedById(decline ? "" : request.displacedById ?? "");
    setReason("");
    setReasonTouched(false);
    setTimingLabelTouched(false);
    setError(null);
    setMode("triage");
  }

  function handleStatusChange(next: RequestStatus) {
    setStatus(next);
    if (timingType === "committed" && !canUseCommittedTiming(next)) {
      setTimingType("not_estimated");
    }
    if (next === "Done") {
      setDevStage("live");
      setReleasedAt((prev) => prev || getTodayIso());
    } else if (
      next === "Declined" ||
      next === "Withdrawn" ||
      next === "Submitted" ||
      next === "Backlog" ||
      next === "Planned"
    ) {
      setDevStage("none");
      setReleasedAt("");
      setReleaseNote("");
    } else if (next === "Under review") {
      setDevStage("user_engagement");
      setReleasedAt("");
      setReleaseNote("");
    } else if (next === "In progress") {
      if (devStage !== "in_development" && devStage !== "testing") {
        setDevStage("in_development");
      }
      setReleasedAt("");
      setReleaseNote("");
    }
  }

  function handleDevStageChange(next: DevStage) {
    setDevStage(next);
    if (next === "live") {
      setStatus("Done");
      setReleasedAt((prev) => prev || getTodayIso());
    } else if (next === "in_development" || next === "testing") {
      if (status !== "In progress") {
        setStatus("In progress");
      }
    } else if (next === "user_engagement" && status === "Submitted") {
      setStatus("Under review");
    }
  }

  async function handleSaveTriage(e: React.FormEvent) {
    e.preventDefault();
    if (!request) return;
    setReasonTouched(true);
    setTimingLabelTouched(true);
    setComplianceTouched(true);
    setError(null);

    if (!timingLabelValid) {
      setError(
        timingType === "committed"
          ? "Enter a committed delivery date label."
          : "Enter an estimated timeframe (e.g., 18 Jan 2027 – 29 Jan 2027)."
      );
      return;
    }

    if (
      status !== "Declined" &&
      status !== "Withdrawn" &&
      !complianceScreened
    ) {
      setError(
        "Please complete the Compliance Screening check before saving this update."
      );
      return;
    }

    if (
      (status === "Done" || devStage === "live") &&
      (complianceStatus === "review" || complianceStatus === "blocked")
    ) {
      setError(
        'Requests with a pending or blocked compliance check cannot be marked "Done" / Live until compliance is cleared.'
      );
      return;
    }

    if (!reasonValid) {
      setError(
        "Please provide a short explanation so requesters know what changed and why."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(
        `/api/requests/${encodeURIComponent(request.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actorRole: activePersona.role,
            actorName: activePersona.name,
            actorRoleLabel: activePersona.roleLabel,
            status,
            priority,
            roadmapLink: roadmapLink.trim() || null,
            timingType:
              status === "Done"
                ? "delivered"
                : isClosedTarget
                  ? "not_estimated"
                  : timingType,
            timingLabel: needsTimingLabel ? timingLabel.trim() : null,
            timingEndDate: needsTimingLabel ? timingEndDate || null : null,
            nextReviewLabel:
              !isClosedTarget && timingType === "not_estimated"
                ? nextReviewLabel.trim() || null
                : null,
            nextReviewDate:
              !isClosedTarget && timingType === "not_estimated"
                ? nextReviewDate || null
                : null,
            complianceStatus,
            complianceNote:
              complianceStatus === "none" ? null : complianceNote.trim() || null,
            complianceScreened,
            devStage:
              status === "Done"
                ? "live"
                : status === "Declined" || status === "Withdrawn"
                  ? "none"
                  : devStage,
            releasedAt:
              status === "Done" || devStage === "live"
                ? releasedAt || getTodayIso()
                : null,
            releaseNote:
              status === "Done" || devStage === "live"
                ? releaseNote.trim() || null
                : null,
            displacedById: isClosedTarget ? null : displacedById || null,
            reason: reasonTrimmed,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Failed to save update.");
        return;
      }

      onUpdated(data as RequestRecord);
      setMode("overview");
    } catch {
      setError("Network error while saving update.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex justify-end overscroll-contain"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-drawer-title"
    >
      <aside
        className="animate-slide-in-right flex h-full w-full max-w-[680px] flex-col border-l"
        style={{
          backgroundColor: "var(--bg-surface-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-drawer)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Workspace Header */}
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5 sm:px-6"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className="rounded-md border px-2 py-0.5 font-mono text-xs font-semibold"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              {request.id}
            </span>
            <TeamTag team={request.team} />
          </div>

          <div className="flex items-center gap-2">
            {isProduct && mode === "triage" && (
              <button
                type="button"
                onClick={() => setMode("overview")}
                className="inline-flex h-8 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                Overview
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyLink}
              title="Copy direct link"
              aria-label="Copy direct link to request"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--committed-text)]" />
                  <span className="hidden sm:inline">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Copy link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close request drawer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        {mode === "overview" ? (
          <>
            <div
              ref={bodyScrollRef}
              className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
            >
              {/* Title */}
              <div>
                <h2
                  id="detail-drawer-title"
                  className="font-display text-xl font-semibold leading-[28px] tracking-tight"
                  style={{ color: "var(--text-primary)" }}
                >
                  {request.title}
                </h2>
              </div>

              {/* 3 Questions Answered Summary Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-hairline)",
                  }}
                >
                  <div
                    className="text-[10px] font-semibold uppercase tracking-[0.07em]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Submitted
                  </div>
                  <div
                    className="mt-1.5 text-sm font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {formatShortDate(request.submittedAt)}
                  </div>
                  <div
                    className="mt-0.5 text-[11px]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    By {request.requesterName}
                  </div>
                </div>

                <div
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-hairline)",
                  }}
                >
                  <div
                    className="text-[10px] font-semibold uppercase tracking-[0.07em]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Status
                  </div>
                  <div className="mt-1.5 flex flex-col gap-1">
                    {isProduct ? (
                      <>
                        <StatusPill status={request.status} size="sm" />
                        <DevStageBadge
                          devStage={request.devStage}
                          releasedAt={request.releasedAt}
                        />
                      </>
                    ) : (
                      <RequesterStagePill
                        status={request.status}
                        devStage={request.devStage}
                        releasedAt={request.releasedAt}
                        size="sm"
                      />
                    )}
                  </div>
                  <div
                    className="mt-1 text-[11px]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {request.priority}
                  </div>
                </div>

                <div
                  data-tour="timing-summary-card"
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-hairline)",
                  }}
                >
                  <div
                    className="text-[10px] font-semibold uppercase tracking-[0.07em]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Expected delivery
                  </div>
                  <div className="mt-1.5">
                    <TimingBadge
                      status={request.status}
                      timingType={request.timingType}
                      timingLabel={request.timingLabel}
                      nextReviewLabel={request.nextReviewLabel}
                      variant="hero"
                    />
                  </div>
                </div>
              </div>

              {/* Lifecycle Stepper */}
              <LifecycleStepper
                status={request.status}
                devStage={request.devStage}
                audience={isProduct ? "product" : "requester"}
              />

              {/* Visual Timing Journey Strip & Displacement Link (UC2) */}
              <div data-tour="timing-journey-group" className="space-y-4">
                <TimingJourneyStrip request={request} />

                {/* Priority Displacement Callout (UC2) */}
                {request.displacedById && (() => {
                  const displacingReq = allRequests.find(
                    (r) => r.id === request.displacedById
                  );
                  return (
                    <div
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                      style={{
                        backgroundColor: "var(--amber-bg)",
                        borderColor: "var(--amber-border)",
                      }}
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <GitBranch
                          className="mt-0.5 h-4 w-4 shrink-0"
                          style={{ color: "var(--amber-text)" }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div
                            className="text-xs font-semibold"
                            style={{ color: "var(--amber-text)" }}
                          >
                            Why this moved
                          </div>
                          <p
                            className="mt-0.5 text-xs leading-[18px]"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {displacingReq ? (
                              <>
                                Scheduled after{" "}
                                <strong className="font-semibold">
                                  {displacingReq.id}
                                </strong>{" "}
                                — {displacingReq.title}
                              </>
                            ) : (
                              <>
                                Scheduled after a higher-priority cross-team
                                request (
                                <span className="font-semibold">
                                  {request.displacedById}
                                </span>
                                ).
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                      {displacingReq && (
                        <button
                          type="button"
                          onClick={() => onNavigateRequest(displacingReq.id)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors hover:brightness-95"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--amber-border)",
                            color: "var(--amber-text)",
                          }}
                        >
                          <span>View {displacingReq.id}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Reverse Displacement Links */}
              {(() => {
                const displacedList = allRequests.filter(
                  (r) => r.displacedById === request.id
                );
                if (displacedList.length === 0) return null;
                return (
                  <div
                    className="flex flex-wrap items-center gap-2 rounded-xl border px-4 py-2.5 text-xs"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--accent-border)",
                    }}
                  >
                    <GitBranch
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: "var(--accent-text)" }}
                      aria-hidden="true"
                    />
                    <span
                      className="font-semibold"
                      style={{ color: "var(--accent-text)" }}
                    >
                      Scheduled ahead of:
                    </span>
                    {displacedList.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onNavigateRequest(d.id)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors hover:brightness-95"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--accent-border)",
                          color: "var(--accent-text)",
                        }}
                      >
                        <span>{d.id}</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                );
              })()}

              {/* Live in Production Banner */}
              {isLiveInProduction(request) && (
                <div
                  className="flex items-start gap-3 rounded-xl border px-4 py-3.5"
                  style={{
                    backgroundColor: "var(--committed-bg)",
                    borderColor: "var(--committed-border)",
                  }}
                >
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--committed-text)",
                    }}
                  >
                    <Rocket className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: "var(--committed-text)" }}
                      >
                        Now Live in Production
                      </span>
                      <span
                        className="rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--committed-border)",
                          color: "var(--committed-text)",
                        }}
                      >
                        Live since{" "}
                        {formatShortDate(
                          request.releasedAt ?? request.latestUpdateAt
                        )}
                      </span>
                    </div>
                    <p
                      className="mt-1 text-xs leading-[18px]"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {request.releaseNote?.trim() ||
                        "This feature has been released to production and is ready to use."}
                    </p>
                  </div>
                </div>
              )}

              {/* Stale / Needs Update Banner */}
              {request.needsUpdate && (
                <div
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3"
                  style={{
                    backgroundColor: "var(--amber-bg)",
                    borderColor: "var(--amber-border)",
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: "var(--amber-text)" }}
                      aria-hidden="true"
                    />
                    <div>
                      <div
                        className="text-xs font-semibold"
                        style={{ color: "var(--amber-text)" }}
                      >
                        Needs an update
                      </div>
                      <p
                        className="mt-0.5 text-xs leading-[18px]"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {request.needsUpdateReason}
                      </p>
                    </div>
                  </div>
                  {isProduct && (
                    <button
                      type="button"
                      onClick={() => enterTriage(false)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Post update</span>
                    </button>
                  )}
                </div>
              )}

              {/* Compliance Banner */}
              {request.complianceStatus !== "none" && (
                <div
                  className="flex items-start gap-2.5 rounded-xl border px-4 py-3"
                  style={
                    request.complianceStatus === "cleared"
                      ? {
                          backgroundColor: "var(--committed-bg)",
                          borderColor: "var(--committed-border)",
                        }
                      : {
                          backgroundColor: "var(--rose-bg)",
                          borderColor: "var(--rose-border)",
                        }
                  }
                >
                  {request.complianceStatus === "cleared" ? (
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: "var(--committed-text)" }}
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: "var(--rose-text)" }}
                      aria-hidden="true"
                    />
                  )}
                  <div>
                    <div
                      className="text-xs font-semibold"
                      style={{
                        color:
                          request.complianceStatus === "cleared"
                            ? "var(--committed-text)"
                            : "var(--rose-text)",
                      }}
                    >
                      Compliance check ·{" "}
                      {request.complianceStatus === "blocked"
                        ? "Blocked"
                        : request.complianceStatus === "cleared"
                          ? "Cleared"
                          : "Review required"}
                    </div>
                    <p
                      className="mt-0.5 text-xs leading-[18px]"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {request.complianceNote ||
                        "Waiting for a policy, legal, or data-privacy check before release."}
                    </p>
                    {request.complianceScreenedAt && (
                      <p
                        className="mt-1 text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Screened by{" "}
                        {request.complianceScreenedBy || "Product Team"} ·{" "}
                        {formatShortDate(request.complianceScreenedAt)}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Pending PM Compliance Screening Banner */}
              {isProduct && open && !request.complianceScreenedAt && (
                <div
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3"
                  style={{
                    backgroundColor: "var(--amber-bg)",
                    borderColor: "var(--amber-border)",
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: "var(--amber-text)" }}
                      aria-hidden="true"
                    />
                    <div>
                      <div
                        className="text-xs font-semibold"
                        style={{ color: "var(--amber-text)" }}
                      >
                        Compliance screening · PM check required
                      </div>
                      <p
                        className="mt-0.5 text-xs leading-[18px]"
                        style={{ color: "var(--text-primary)" }}
                      >
                        Screen this request for payments, financial approvals,
                        personal/farmer data, legal rules, or external data
                        sharing before moving it forward.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => enterTriage(false)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition hover:brightness-95"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--amber-border)",
                      color: "var(--amber-text)",
                    }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Screen & triage</span>
                  </button>
                </div>
              )}

              {/* Problem Statement Card */}
              <div
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-hairline)",
                }}
              >
                <h3
                  className="text-[11px] font-semibold uppercase tracking-[0.07em]"
                  style={{ color: "var(--text-muted)" }}
                >
                  Problem or need
                </h3>
                <p
                  className="mt-2 text-sm leading-[22px]"
                  style={{ color: "var(--text-primary)" }}
                >
                  {request.problem}
                </p>

                {/* Properties Grid */}
                <dl
                  className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4 sm:grid-cols-3"
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  <div>
                    <dt
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Requested by
                    </dt>
                    <dd
                      className="mt-0.5 text-xs font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {request.requesterName}
                    </dd>
                  </div>
                  <div>
                    <dt
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Team
                    </dt>
                    <dd className="mt-0.5">
                      <TeamTag team={request.team} />
                    </dd>
                  </div>
                  <div>
                    <dt
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Priority
                    </dt>
                    <dd
                      className="mt-0.5 text-xs font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {request.priority}
                    </dd>
                  </div>
                  <div>
                    <dt
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Roadmap item
                    </dt>
                    <dd
                      className="mt-0.5 text-xs font-medium"
                      style={{
                        color: request.roadmapLink
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                      }}
                    >
                      {request.roadmapLink || "Not on roadmap yet"}
                    </dd>
                  </div>
                  <div>
                    <dt
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Source
                    </dt>
                    <dd
                      className="mt-0.5 text-xs font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {request.source}
                    </dd>
                  </div>
                  <div>
                    <dt
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Last updated
                    </dt>
                    <dd
                      className="mt-0.5 text-xs font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {formatShortDate(request.latestUpdateAt)}
                    </dd>
                  </div>
                  <div>
                    <dt
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Compliance screening
                    </dt>
                    <dd
                      className="mt-0.5 text-xs font-medium"
                      style={{
                        color:
                          open && !request.complianceScreenedAt
                            ? "var(--amber-text)"
                            : request.complianceStatus === "cleared"
                              ? "var(--committed-text)"
                              : request.complianceStatus === "review" ||
                                  request.complianceStatus === "blocked"
                                ? "var(--rose-text)"
                                : "var(--text-primary)",
                      }}
                    >
                      {request.complianceScreenedAt
                        ? `${COMPLIANCE_STATUS_META[request.complianceStatus].shortLabel} · Screened ${formatShortDate(request.complianceScreenedAt)}`
                        : open
                          ? "Pending PM check"
                          : COMPLIANCE_STATUS_META[request.complianceStatus]
                              .shortLabel}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Collapsible Discovery Brief (AI Discovery Assistant submissions) */}
              {request.discoveryDetails && (() => {
                const d = request.discoveryDetails;
                const items: Array<{
                  key: string;
                  label: string;
                  value: string;
                  isTimeframe?: boolean;
                }> = [
                  { key: "proposed_solution", label: "Proposed solution", value: d.proposed_solution ?? "" },
                  { key: "intended_users", label: "Intended users", value: d.intended_users ?? "" },
                  { key: "current_workaround", label: "Current workaround", value: d.current_workaround ?? "" },
                  { key: "business_impact", label: "Business impact", value: d.business_impact ?? "" },
                  { key: "desired_outcome", label: "Desired outcome", value: d.desired_outcome ?? "" },
                  { key: "urgency", label: "Urgency", value: d.urgency ?? "" },
                  {
                    key: "target_date",
                    label: "Requester's requested timeframe",
                    value: d.target_date ?? "",
                    isTimeframe: true,
                  },
                  { key: "platform", label: "Platform / system", value: d.platform ?? "" },
                  { key: "constraints", label: "Constraints & dependencies", value: d.constraints ?? "" },
                  { key: "open_questions", label: "Open questions", value: d.open_questions ?? "" },
                ].filter((item) => item.value.trim().length > 0);

                if (!items.length) return null;

                return (
                  <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                    <button
                      type="button"
                      aria-expanded={discoveryOpen}
                      onClick={() => setDiscoveryOpen((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                    >
                      <span className="flex items-center gap-2">
                        <Sparkles
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                          aria-hidden="true"
                        />
                        <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-primary)]">
                          Discovery Brief
                        </span>
                        <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
                          {items.length}
                        </span>
                      </span>
                      {discoveryOpen ? (
                        <ChevronDown
                          className="h-4 w-4 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronRight
                          className="h-4 w-4 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>

                    {discoveryOpen && (
                      <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] px-4 py-3.5 sm:grid-cols-2">
                        {items.map((item) => (
                          <div
                            key={item.key}
                            className={
                              item.value.length > 90 ||
                              item.key === "open_questions" ||
                              item.key === "proposed_solution"
                                ? "sm:col-span-2"
                                : ""
                            }
                          >
                            <dt className="text-[11px] font-medium text-[var(--text-muted)]">
                              {item.label}
                            </dt>
                            <dd className="mt-0.5 whitespace-pre-line text-xs leading-[18px] text-[var(--text-primary)]">
                              {item.value}
                            </dd>
                            {item.isTimeframe && (
                              <span className="mt-1 inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                                Requester preference — not a Product estimate or commitment
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Activity & Audit History */}
              <div>
                <div className="mb-3 flex items-center gap-1.5">
                  <History
                    className="h-4 w-4"
                    style={{ color: "var(--text-muted)" }}
                    aria-hidden="true"
                  />
                  <h3
                    className="font-display text-xs font-semibold uppercase tracking-[0.06em]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Update History ({request.updates.length})
                  </h3>
                </div>

                <ol
                  className="space-y-3 border-l pl-4"
                  style={{ borderColor: "var(--border-strong)" }}
                >
                  {request.updates.map((entry) => (
                    <li
                      key={entry.id}
                      className="relative rounded-xl border p-3.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-hairline)",
                      }}
                    >
                      <span
                        className="absolute -left-[22px] top-4 h-2.5 w-2.5 rounded-full border-2"
                        style={{
                          backgroundColor:
                            entry.actionType === "declined"
                              ? "#be123c"
                              : entry.actionType === "withdrawn"
                                ? "#64748b"
                                : entry.actionType === "submitted"
                                  ? "#94a3b8"
                                  : "var(--accent)",
                          borderColor: "var(--bg-surface-elevated)",
                        }}
                        aria-hidden="true"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <AvatarInitials
                            name={entry.editorName}
                            role={entry.editorRole}
                            size="xs"
                          />
                          <span
                            className="text-xs font-semibold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {entry.editorName}
                          </span>
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: "var(--bg-subtle)",
                              color: "var(--text-muted)",
                            }}
                          >
                            {entry.editorRole}
                          </span>
                        </div>
                        <span
                          className="text-[11px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {formatShortDate(entry.createdAt)}
                        </span>
                      </div>

                      {entry.changes.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {entry.changes.map((c, idx) => {
                            const fromLabel =
                              c.field === "Status"
                                ? formatStatusForAudience(c.from, isProduct)
                                : c.from;
                            const toLabel =
                              c.field === "Status"
                                ? formatStatusForAudience(c.to, isProduct)
                                : c.to;
                            const showFrom =
                              Boolean(c.from) &&
                              c.from !== "—" &&
                              fromLabel !== toLabel;

                            return (
                              <span
                                key={`${entry.id}-${idx}`}
                                className="inline-flex flex-wrap items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]"
                                style={{
                                  backgroundColor: "var(--bg-subtle)",
                                  borderColor: "var(--border-hairline)",
                                  color: "var(--text-secondary)",
                                }}
                              >
                                <span
                                  className="font-medium"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {c.field}:
                                </span>
                                {showFrom && (
                                  <>
                                    <span className="line-through opacity-75">
                                      {fromLabel}
                                    </span>
                                    <ArrowRight className="h-3 w-3 opacity-60" />
                                  </>
                                )}
                                <span
                                  className="font-semibold"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {toLabel}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      )}

                      <p
                        className="mt-2 text-xs leading-[18px]"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {entry.reason}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Sticky Footer */}
            {(isProduct || canWithdraw || (open && activePersona.role === "requester" && !isOwner)) && (
              <div
                className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-5 py-3.5 sm:px-6"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-hairline)",
                }}
              >
                <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                  {!isProduct && open && activePersona.role === "requester" && !isOwner
                    ? `Only ${request.requesterName} can withdraw this request.`
                    : isProduct
                      ? `Editing as ${activePersona.name} (Product Team)`
                      : `You can withdraw this request while it's open.`}
                </div>

                <div className="flex items-center gap-2">
                  {canWithdraw && (
                    <button
                      type="button"
                      onClick={() => onOpenWithdraw(request)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition hover:opacity-90"
                      style={{
                        backgroundColor: "var(--rose-bg)",
                        borderColor: "var(--rose-border)",
                        color: "var(--rose-text)",
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Withdraw request</span>
                    </button>
                  )}

                  {isProduct && open && (
                    <button
                      type="button"
                      onClick={() => enterTriage(true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition hover:opacity-90"
                      style={{
                        backgroundColor: "var(--rose-bg)",
                        borderColor: "var(--rose-border)",
                        color: "var(--rose-text)",
                      }}
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Decline</span>
                    </button>
                  )}

                  {isProduct && (
                    <button
                      type="button"
                      onClick={() => enterTriage(false)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition hover:opacity-95"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Update status & timing</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          /* Triage & Update Form (Product Team) */
          <form
            onSubmit={handleSaveTriage}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
              <div>
                <h2
                  id="detail-drawer-title"
                  className="font-display text-lg font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  {status === "Declined"
                    ? `Decline ${request.id}`
                    : `Triage & update ${request.id}`}
                </h2>
                <p
                  className="mt-0.5 text-xs leading-[18px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {request.title}
                </p>
              </div>

              {error && (
                <div
                  className="rounded-lg border px-3.5 py-2.5 text-xs leading-[18px]"
                  style={{
                    backgroundColor: "var(--rose-bg)",
                    borderColor: "var(--rose-border)",
                    color: "var(--rose-text)",
                  }}
                >
                  {error}
                </div>
              )}

              {/* Section 1: Decision & status */}
              <fieldset className="space-y-3">
                <legend
                  className="text-[11px] font-semibold uppercase tracking-[0.07em]"
                  style={{ color: "var(--text-muted)" }}
                >
                  1. Decision & status
                </legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="triage-status"
                      className="mb-1.5 block text-xs font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Status
                    </label>
                    <select
                      id="triage-status"
                      value={status}
                      onChange={(e) =>
                        handleStatusChange(e.target.value as RequestStatus)
                      }
                      className="h-10 w-full cursor-pointer rounded-lg border px-3 py-0 text-sm outline-none"
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        borderColor: "var(--border-hairline)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {REQUEST_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <p
                      className="mt-1 text-[11px] leading-[15px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {STATUS_META[status].definition}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="triage-priority"
                      className="mb-1.5 block text-xs font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Priority
                    </label>
                    <select
                      id="triage-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="h-10 w-full cursor-pointer rounded-lg border px-3 py-0 text-sm outline-none"
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        borderColor: "var(--border-hairline)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {!PRIORITIES.includes(priority as (typeof PRIORITIES)[number]) && (
                        <option value={priority}>{priority}</option>
                      )}
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Developer / Release Workstation Stage (Product Team only) */}
                {status !== "Declined" && status !== "Withdrawn" && (
                  <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5">
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        Developer / Release Stage
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        Tracks engineering workstation progress and automatically
                        updates what Business Teams see.
                      </p>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="Developer and release stage"
                      className="flex flex-wrap gap-1.5"
                    >
                      {DEV_STAGES.map((stage) => {
                        const selected = devStage === stage;
                        return (
                          <button
                            key={stage}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => handleDevStageChange(stage)}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                              selected
                                ? stage === "live"
                                  ? "border-[var(--committed-border)] bg-[var(--committed-bg)] text-[var(--committed-text)]"
                                  : "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {stage === "live" && (
                              <Rocket className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>{DEV_STAGE_LABELS[stage]}</span>
                          </button>
                        );
                      })}
                    </div>

                    {(devStage === "live" || status === "Done") && (
                      <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="triage-released-at"
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Production release date{" "}
                            <span className="font-normal text-[var(--text-muted)]">
                              (optional)
                            </span>
                          </label>
                          <input
                            id="triage-released-at"
                            type="date"
                            value={releasedAt}
                            onChange={(e) => setReleasedAt(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="triage-release-note"
                            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            What&apos;s live / where to find it{" "}
                            <span className="font-normal text-[var(--text-muted)]">
                              (optional — sent in Live notification)
                            </span>
                          </label>
                          <textarea
                            id="triage-release-note"
                            rows={2}
                            maxLength={600}
                            value={releaseNote}
                            onChange={(e) => setReleaseNote(e.target.value)}
                            placeholder="e.g., Now available under Reports → Weekly Stock Summary."
                            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </fieldset>

              <hr style={{ borderColor: "var(--border-hairline)" }} />

              {/* Section 2: Honest timing */}
              <fieldset className="space-y-3">
                <legend
                  className="text-[11px] font-semibold uppercase tracking-[0.07em]"
                  style={{ color: "var(--text-muted)" }}
                >
                  2. When to expect it
                </legend>

                {!isClosedTarget ? (
                  <>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => setTimingType("not_estimated")}
                        className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors ${
                          timingType === "not_estimated"
                            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-row-hover)]"
                        }`}
                      >
                        <span className="rounded-md border border-[var(--neutral-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                          Not estimated
                        </span>
                        <span className="text-[11px] leading-[15px] text-[var(--text-muted)]">
                          Show next review date instead.
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTimingType("estimate")}
                        className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors ${
                          timingType === "estimate"
                            ? "border-[var(--estimate-border)] bg-[var(--estimate-bg)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--estimate-border)] hover:bg-[var(--bg-row-hover)]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-[var(--estimate-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--estimate-text)]">
                          <CalendarClock className="h-3 w-3" />
                          Estimate
                        </span>
                        <span className="text-[11px] leading-[15px] text-[var(--text-muted)]">
                          Provisional; can shift.
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={!allowCommitted}
                        onClick={() =>
                          allowCommitted && setTimingType("committed")
                        }
                        className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                          timingType === "committed"
                            ? "border-[var(--committed-border)] bg-[var(--committed-bg)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] enabled:hover:border-[var(--committed-border)] enabled:hover:bg-[var(--bg-row-hover)]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--committed-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--committed-text)]">
                          <ShieldCheck className="h-3 w-3" />
                          Committed
                        </span>
                        <span className="text-[11px] leading-[15px] text-[var(--text-muted)]">
                          {allowCommitted
                            ? "Agreed delivery date."
                            : "Planned or In progress only."}
                        </span>
                      </button>
                    </div>

                    {timingType === "not_estimated" ? (
                      <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="triage-next-label"
                            className="mb-1.5 block text-xs font-medium"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Next review cycle{" "}
                            <span style={{ color: "var(--text-muted)" }}>
                              (optional)
                            </span>
                          </label>
                          <input
                            id="triage-next-label"
                            type="text"
                            value={nextReviewLabel}
                            onChange={(e) => setNextReviewLabel(e.target.value)}
                            placeholder="e.g., January 2027 planning"
                            className="h-10 w-full rounded-lg border px-3 text-sm outline-none"
                            style={{
                              backgroundColor: "var(--bg-subtle)",
                              borderColor: "var(--border-hairline)",
                              color: "var(--text-primary)",
                            }}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="triage-next-date"
                            className="mb-1.5 block text-xs font-medium"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Review due date{" "}
                            <span style={{ color: "var(--text-muted)" }}>
                              (optional)
                            </span>
                          </label>
                          <input
                            id="triage-next-date"
                            type="date"
                            value={nextReviewDate}
                            onChange={(e) => setNextReviewDate(e.target.value)}
                            className="h-10 w-full rounded-lg border px-3 text-sm outline-none"
                            style={{
                              backgroundColor: "var(--bg-subtle)",
                              borderColor: "var(--border-hairline)",
                              color: "var(--text-primary)",
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="triage-timing-label"
                            className="mb-1.5 block text-xs font-medium"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {timingType === "committed"
                              ? "Committed delivery date"
                              : "Provisional window label"}
                          </label>
                          <input
                            id="triage-timing-label"
                            type="text"
                            value={timingLabel}
                            onBlur={() => setTimingLabelTouched(true)}
                            onChange={(e) => setTimingLabel(e.target.value)}
                            placeholder={
                              timingType === "committed"
                                ? "e.g., 22 Jan 2027"
                                : "e.g., 18 Jan 2027 – 29 Jan 2027"
                            }
                            className="h-10 w-full rounded-lg border px-3 text-sm outline-none"
                            style={{
                              backgroundColor: "var(--bg-subtle)",
                              borderColor:
                                timingLabelTouched && !timingLabelValid
                                  ? "var(--rose-border)"
                                  : "var(--border-hairline)",
                              color: "var(--text-primary)",
                            }}
                          />
                          {timingLabelTouched && !timingLabelValid && (
                            <p
                              className="mt-1 text-xs"
                              style={{ color: "var(--rose-text)" }}
                            >
                              Please enter a window or date label.
                            </p>
                          )}
                        </div>
                        <div>
                          <label
                            htmlFor="triage-timing-end"
                            className="mb-1.5 block text-xs font-medium"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Target end date{" "}
                            <span style={{ color: "var(--text-muted)" }}>
                              (optional)
                            </span>
                          </label>
                          <input
                            id="triage-timing-end"
                            type="date"
                            value={timingEndDate}
                            onChange={(e) => setTimingEndDate(e.target.value)}
                            className="h-10 w-full rounded-lg border px-3 text-sm outline-none"
                            style={{
                              backgroundColor: "var(--bg-subtle)",
                              borderColor: "var(--border-hairline)",
                              color: "var(--text-primary)",
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div
                    className="rounded-lg border px-3.5 py-2.5 text-xs leading-[18px]"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-hairline)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {status === "Done"
                      ? 'Status "Done" displays timing as Delivered.'
                      : `Status "${status}" clears open estimates while keeping the record and full history.`}
                  </div>
                )}

                {!isClosedTarget && (
                  <div className="pt-1">
                    <label
                      htmlFor="triage-displaced-by"
                      className="mb-1.5 block text-xs font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Prioritized behind another request{" "}
                      <span style={{ color: "var(--text-muted)" }}>
                        (optional)
                      </span>
                    </label>
                    <select
                      id="triage-displaced-by"
                      value={displacedById}
                      onChange={(e) => setDisplacedById(e.target.value)}
                      className="h-10 w-full rounded-lg border px-3 text-sm outline-none"
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        borderColor: "var(--border-hairline)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <option value="">None — not displaced</option>
                      {allRequests
                        .filter(
                          (r) =>
                            r.id !== request.id &&
                            r.status !== "Declined" &&
                            r.status !== "Withdrawn"
                        )
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.id} · {r.title.slice(0, 56)} ({r.team})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </fieldset>

              <hr style={{ borderColor: "var(--border-hairline)" }} />

              {/* Section 3: Compliance screening & roadmap */}
              <fieldset className="space-y-3">
                <legend
                  className="text-[11px] font-semibold uppercase tracking-[0.07em]"
                  style={{ color: "var(--text-muted)" }}
                >
                  3. Compliance screening & roadmap
                </legend>

                <div
                  className="rounded-lg border px-3 py-2.5 text-[11px] leading-[16px]"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-hairline)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <strong style={{ color: "var(--text-primary)" }}>
                    PM screening checklist:
                  </strong>{" "}
                  Check whether this request involves payments, financial
                  approvals, personal/farmer data, legal/regulatory rules, or
                  sharing data outside Vitara.
                </div>

                <div>
                  <span
                    className="mb-1.5 block text-xs font-medium"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Compliance check
                  </span>
                  <div
                    className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                    role="radiogroup"
                    aria-label="Compliance check status"
                  >
                    {COMPLIANCE_OPTIONS.map((opt) => {
                      const selected = complianceStatus === opt.value;
                      const activeClass =
                        opt.value === "cleared"
                          ? "border-[var(--committed-border)] bg-[var(--committed-bg)] text-[var(--committed-text)]"
                          : opt.value === "review" || opt.value === "blocked"
                            ? "border-[var(--rose-border)] bg-[var(--rose-bg)] text-[var(--rose-text)]"
                            : "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]";

                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setComplianceStatus(opt.value);
                            if (opt.value !== "none") {
                              setComplianceScreened(true);
                              if (error) setError(null);
                            }
                          }}
                          className={`h-9 rounded-lg border text-xs font-medium transition-colors ${
                            selected
                              ? activeClass
                              : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p
                    className="mt-1.5 text-[11px] leading-[15px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {COMPLIANCE_STATUS_META[complianceStatus].description}
                  </p>
                </div>

                {status !== "Declined" && status !== "Withdrawn" && (
                  <div
                    className="rounded-xl border p-3"
                    style={
                      complianceTouched && !complianceScreened
                        ? {
                            backgroundColor: "var(--rose-bg)",
                            borderColor: "var(--rose-border)",
                          }
                        : complianceScreened
                          ? {
                              backgroundColor: "var(--committed-bg)",
                              borderColor: "var(--committed-border)",
                            }
                          : {
                              backgroundColor: "var(--amber-bg)",
                              borderColor: "var(--amber-border)",
                            }
                    }
                  >
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-[18px]">
                      <input
                        type="checkbox"
                        checked={complianceScreened}
                        onChange={(e) => {
                          setComplianceScreened(e.target.checked);
                          setComplianceTouched(true);
                          if (error) setError(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded accent-[#4f46e5]"
                      />
                      <span className="block">
                        <span
                          className="block font-semibold"
                          style={{
                            color:
                              complianceTouched && !complianceScreened
                                ? "var(--rose-text)"
                                : complianceScreened
                                  ? "var(--committed-text)"
                                  : "var(--text-primary)",
                          }}
                        >
                          I have checked this request for compliance screening
                        </span>
                        <span
                          className="mt-0.5 block text-[11px] leading-4"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {request.complianceScreenedAt
                            ? `Previously screened by ${request.complianceScreenedBy || "Product Team"} on ${formatShortDate(request.complianceScreenedAt)}.`
                            : "Required for Product Managers before saving updates to an open request."}
                        </span>
                      </span>
                    </label>
                    {complianceTouched && !complianceScreened && (
                      <p
                        className="mt-1.5 pl-6 text-[11px] font-medium"
                        style={{ color: "var(--rose-text)" }}
                      >
                        Please confirm compliance screening before saving.
                      </p>
                    )}
                  </div>
                )}

                {(status === "Done" || devStage === "live") &&
                  (complianceStatus === "review" ||
                    complianceStatus === "blocked") && (
                    <div
                      className="flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-[17px]"
                      style={{
                        backgroundColor: "var(--rose-bg)",
                        borderColor: "var(--rose-border)",
                        color: "var(--rose-text)",
                      }}
                    >
                      <ShieldAlert
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        Compliance must be marked <strong>Cleared</strong>{" "}
                        before this request can be marked Done / Live.
                      </span>
                    </div>
                  )}

                {complianceStatus !== "none" && (
                  <div>
                    <label
                      htmlFor="triage-compliance-note"
                      className="mb-1.5 block text-xs font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Compliance note{" "}
                      <span style={{ color: "var(--text-muted)" }}>
                        (optional)
                      </span>
                    </label>
                    <textarea
                      id="triage-compliance-note"
                      rows={2}
                      value={complianceNote}
                      onChange={(e) => setComplianceNote(e.target.value)}
                      placeholder="Note what needs review, why it is on hold, or how it was cleared."
                      className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        borderColor: "var(--border-hairline)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="triage-roadmap"
                    className="mb-1.5 block text-xs font-medium"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Roadmap link{" "}
                    <span style={{ color: "var(--text-muted)" }}>
                      (optional)
                    </span>
                  </label>
                  <input
                    id="triage-roadmap"
                    type="text"
                    value={roadmapLink}
                    onChange={(e) => setRoadmapLink(e.target.value)}
                    placeholder="e.g., Q1-12 · Inventory reconciliation"
                    className="h-10 w-full rounded-lg border px-3 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-hairline)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </fieldset>

              <hr style={{ borderColor: "var(--border-hairline)" }} />

              {/* Section 4: Change explanation */}
              <fieldset className="space-y-2">
                <legend
                  className="text-[11px] font-semibold uppercase tracking-[0.07em]"
                  style={{ color: "var(--text-muted)" }}
                >
                  4. Change explanation
                </legend>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="triage-reason"
                      className="text-xs font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Why is this changing?
                    </label>
                    <span
                      className="text-[11px] font-medium tabular-nums"
                      style={{
                        color: reasonValid
                          ? "var(--committed-text)"
                          : "var(--text-muted)",
                      }}
                    >
                      {reasonValid
                        ? "Ready to log"
                        : `${reasonTrimmed.length}/3 min`}
                    </span>
                  </div>
                  <textarea
                    id="triage-reason"
                    rows={3}
                    value={reason}
                    onBlur={() => setReasonTouched(true)}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={
                      status === "Declined"
                        ? "Explain clearly why this request cannot proceed..."
                        : "e.g., Moved to late January so an urgent request could ship first."
                    }
                    className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor:
                        reasonTouched && !reasonValid
                          ? "var(--rose-border)"
                          : reasonValid
                            ? "var(--committed-border)"
                            : "var(--border-hairline)",
                      color: "var(--text-primary)",
                    }}
                  />
                  {reasonTouched && !reasonValid && (
                    <p
                      className="mt-1 text-xs"
                      style={{ color: "var(--rose-text)" }}
                    >
                      Add a brief explanation (at least 3 characters) for the
                      audit trail.
                    </p>
                  )}
                </div>
                <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Logged under{" "}
                  <strong style={{ color: "var(--text-secondary)" }}>
                    {activePersona.name}
                  </strong>{" "}
                  · Material changes notify {request.requesterName}.
                </p>
              </fieldset>
            </div>

            {/* Sticky Triage Footer */}
            <div
              className="flex shrink-0 items-center justify-end gap-2.5 border-t px-5 py-3.5 sm:px-6"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-hairline)",
              }}
            >
              <button
                type="button"
                onClick={() => setMode("overview")}
                className="h-9 rounded-lg border px-4 text-xs font-medium"
                style={{
                  borderColor: "var(--border-hairline)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 rounded-lg px-5 text-xs font-semibold transition hover:opacity-95 disabled:opacity-60"
                style={
                  status === "Declined"
                    ? { backgroundColor: "#be123c", color: "#ffffff" }
                    : {
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }
                }
              >
                {saving
                  ? "Saving..."
                  : status === "Declined"
                    ? "Decline request"
                    : "Save update"}
              </button>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}
