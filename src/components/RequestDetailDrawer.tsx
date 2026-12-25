"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileText,
  GitBranch,
  Loader2,
  MessageSquare,
  Paperclip,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  ATTACHMENT_ACCEPT_ATTR,
  INLINE_SAFE_MIME_TYPES,
  MAX_ATTACHMENTS_PER_REQUEST,
  MAX_ATTACHMENT_BYTES,
  formatFileSize,
  isAllowedAttachment,
} from "@/lib/attachments";
import {
  COMPLIANCE_STATUS_META,
  DEV_STAGE_LABELS,
  STATUS_META,
  canUseCommittedTiming,
  canViewAllTeams,
  formatReviewLabel,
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
  RequestTypeBadge,
  RequesterStagePill,
  StatusDescriptionPopup,
  StatusPill,
  TeamTag,
  TimingBadge,
} from "./StatusBadges";
import { TimingJourneyStrip } from "./TimingJourneyStrip";
import { RequestChatPanel } from "./RequestChatPanel";

export interface RequestDetailTourState {
  embedded?: boolean;
  mode?: "overview" | "triage";
  historyOpen?: boolean;
  status?: RequestStatus;
  priority?: string;
  devStage?: DevStage;
  timingType?: TimingType;
  estimateFromDate?: string;
  estimateToDate?: string;
  committedDate?: string;
  nextReviewLabel?: string;
  nextReviewDate?: string;
  complianceStatus?: ComplianceStatus;
  complianceScreened?: boolean;
  roadmapLink?: string;
  reason?: string;
  leftScrollTop?: number;
  rightScrollTop?: number;
}

interface RequestDetailDrawerProps {
  request: RequestRecord | null;
  allRequests: RequestRecord[];
  initialMode?: "overview" | "triage";
  initialTab?: "overview" | "chat";
  presetDecline?: boolean;
  activePersona: Persona;
  onClose: () => void;
  onUpdated: (updated: RequestRecord) => void;
  onOpenWithdraw: (req: RequestRecord) => void;
  onNavigateRequest: (requestId: string) => void;
  tourState?: RequestDetailTourState;
}

const COMPLIANCE_OPTIONS: Array<{ value: ComplianceStatus; label: string }> = [
  { value: "none", label: COMPLIANCE_STATUS_META.none.shortLabel },
  { value: "review", label: COMPLIANCE_STATUS_META.review.shortLabel },
  { value: "cleared", label: COMPLIANCE_STATUS_META.cleared.shortLabel },
  { value: "blocked", label: COMPLIANCE_STATUS_META.blocked.shortLabel },
];

const MONTH_INDEX: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function parseNaturalDatesToIso(text: string | null | undefined): string[] {
  if (!text) return [];
  const out: string[] = [];
  const re =
    /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const day = Number(m[1]);
    const month = MONTH_INDEX[m[2].slice(0, 3).toLowerCase()];
    const year = Number(m[3]);
    if (month && day >= 1 && day <= 31) {
      out.push(
        `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      );
    }
  }
  return out;
}

function initTimingDatesFromRequest(req: RequestRecord): {
  from: string;
  to: string;
  committed: string;
} {
  const dates = parseNaturalDatesToIso(req.timingLabel);
  if (req.timingType === "estimate") {
    const from = dates[0] ?? req.timingEndDate ?? "";
    const to = dates[1] ?? req.timingEndDate ?? dates[0] ?? "";
    return { from, to, committed: "" };
  }
  if (req.timingType === "committed") {
    return {
      from: "",
      to: "",
      committed: req.timingEndDate ?? dates[0] ?? "",
    };
  }
  return { from: "", to: "", committed: "" };
}

export function RequestDetailDrawer({
  request,
  allRequests,
  initialMode = "overview",
  initialTab = "overview",
  presetDecline = false,
  activePersona,
  onClose,
  onUpdated,
  onOpenWithdraw,
  onNavigateRequest,
  tourState,
}: RequestDetailDrawerProps) {
  const [mode, setMode] = useState<"overview" | "triage">("overview");
  const [activeTab, setActiveTab] = useState<"overview" | "chat">(initialTab);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const overviewFileInputRef = useRef<HTMLInputElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [discoveryOpen, setDiscoveryOpen] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(true);
  const leftScrollRef = useRef<HTMLDivElement | null>(null);
  const rightScrollRef = useRef<HTMLDivElement | null>(null);

  // Triage form state
  const [status, setStatus] = useState<RequestStatus>("Submitted");
  const [priority, setPriority] = useState("Not yet assigned");
  const [roadmapLink, setRoadmapLink] = useState("");
  const [timingType, setTimingType] = useState<TimingType>("not_estimated");
  const [estimateFromDate, setEstimateFromDate] = useState("");
  const [estimateToDate, setEstimateToDate] = useState("");
  const [committedDate, setCommittedDate] = useState("");
  const [nextReviewLabel, setNextReviewLabel] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");
  const [timingDatesTouched, setTimingDatesTouched] = useState(false);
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
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isProduct = activePersona.role === "product";
  const showFullStatuses = canViewAllTeams(activePersona.role);
  const requestId = request?.id ?? null;
  const latestRequestRef = useRef<RequestRecord | null>(request);
  latestRequestRef.current = request;

  useEffect(() => {
    const current = latestRequestRef.current;
    if (!current || !requestId) return;
    setMode(isProduct && initialMode === "triage" ? "triage" : "overview");
    setActiveTab(initialTab);
    setUploadError(null);
    setDiscoveryOpen(true);
    setHistoryOpen(true);
    const nextStatus = presetDecline ? "Declined" : current.status;
    setStatus(nextStatus);
    setPriority(current.priority);
    setRoadmapLink(current.roadmapLink ?? "");
    setTimingType(
      current.timingType === "delivered" ? "not_estimated" : current.timingType
    );
    const dates = initTimingDatesFromRequest(current);
    setEstimateFromDate(dates.from);
    setEstimateToDate(dates.to);
    setCommittedDate(dates.committed);
    setNextReviewLabel(current.nextReviewLabel ?? "");
    setNextReviewDate(current.nextReviewDate ?? "");
    setTimingDatesTouched(false);
    setComplianceStatus(current.complianceStatus);
    setComplianceNote(current.complianceNote ?? "");
    setComplianceScreened(Boolean(current.complianceScreenedAt));
    setComplianceTouched(false);
    setDevStage(
      presetDecline
        ? "none"
        : nextStatus === "Done"
          ? "live"
          : current.devStage
    );
    setReleasedAt(current.releasedAt ?? "");
    setReleaseNote(current.releaseNote ?? "");
    setDisplacedById(current.displacedById ?? "");
    setCopied(false);
    setReason("");
    setReasonTouched(false);
    setError(null);
    leftScrollRef.current?.scrollTo({ top: 0 });
    rightScrollRef.current?.scrollTo({ top: 0 });
  }, [requestId, initialMode, initialTab, presetDecline, isProduct]);

  useEffect(() => {
    if (!isProduct && mode === "triage") {
      setMode("overview");
    }
  }, [isProduct, mode]);

  useEffect(() => {
    if (!request || !tourState) return;
    if (tourState.mode !== undefined) {
      setMode(isProduct && tourState.mode === "triage" ? "triage" : "overview");
    }
    if (tourState.historyOpen !== undefined) setHistoryOpen(tourState.historyOpen);
    if (tourState.status !== undefined) setStatus(tourState.status);
    if (tourState.priority !== undefined) setPriority(tourState.priority);
    if (tourState.devStage !== undefined) setDevStage(tourState.devStage);
    if (tourState.timingType !== undefined) setTimingType(tourState.timingType);
    if (tourState.estimateFromDate !== undefined) setEstimateFromDate(tourState.estimateFromDate);
    if (tourState.estimateToDate !== undefined) setEstimateToDate(tourState.estimateToDate);
    if (tourState.committedDate !== undefined) setCommittedDate(tourState.committedDate);
    if (tourState.nextReviewLabel !== undefined) setNextReviewLabel(tourState.nextReviewLabel);
    if (tourState.nextReviewDate !== undefined) setNextReviewDate(tourState.nextReviewDate);
    if (tourState.complianceStatus !== undefined) setComplianceStatus(tourState.complianceStatus);
    if (tourState.complianceScreened !== undefined) setComplianceScreened(tourState.complianceScreened);
    if (tourState.roadmapLink !== undefined) setRoadmapLink(tourState.roadmapLink);
    if (tourState.reason !== undefined) setReason(tourState.reason);
    if (tourState.leftScrollTop !== undefined) {
      rightScrollRef.current?.scrollTo({ top: tourState.leftScrollTop });
    }
    if (tourState.rightScrollTop !== undefined) {
      leftScrollRef.current?.scrollTo({ top: tourState.rightScrollTop });
    }
  }, [request, isProduct, tourState]);

  useEffect(() => {
    if (!requestId || tourState?.embedded) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestId, onClose, tourState?.embedded]);

  if (!request) return null;

  const open = isOpenStatus(request.status);
  const isOwner = request.requesterId === activePersona.id;
  const canWithdraw = open && isOwner && activePersona.role === "requester";
  const canUploadOverview =
    open && (isProduct || (isOwner && activePersona.role === "requester"));

  async function handleOverviewFileUpload(fileList: FileList | null) {
    if (!request || !fileList || fileList.length === 0) return;
    setUploadError(null);
    const files = Array.from(fileList);
    if (request.attachments.length + files.length > MAX_ATTACHMENTS_PER_REQUEST) {
      setUploadError(`Maximum ${MAX_ATTACHMENTS_PER_REQUEST} files allowed per request.`);
      return;
    }
    for (const f of files) {
      if (f.size > MAX_ATTACHMENT_BYTES) {
        setUploadError(`"${f.name}" exceeds the 5 MB limit.`);
        return;
      }
      if (!isAllowedAttachment(f.name, f.type)) {
        setUploadError(`File type not allowed for "${f.name}".`);
        return;
      }
    }
    setUploadingFile(true);
    try {
      const fd = new FormData();
      for (const f of files) fd.append("files", f);
      const res = await fetch(
        `/api/requests/${encodeURIComponent(request.id)}/attachments`,
        { method: "POST", body: fd }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.request) {
        setUploadError(data?.error || "Could not upload file(s).");
        return;
      }
      onUpdated(data.request as RequestRecord);
    } catch {
      setUploadError("Network error while uploading file(s).");
    } finally {
      setUploadingFile(false);
      if (overviewFileInputRef.current) overviewFileInputRef.current.value = "";
    }
  }

  const isClosedTarget =
    status === "Done" || status === "Declined" || status === "Withdrawn";
  const allowCommitted = canUseCommittedTiming(status);
  const reasonTrimmed = reason.trim();
  const reasonValid = reasonTrimmed.length >= 3;

  const estimateRangeInvalid =
    !isClosedTarget &&
    timingType === "estimate" &&
    (!estimateFromDate || !estimateToDate || estimateToDate < estimateFromDate);
  const committedDateInvalid =
    !isClosedTarget && timingType === "committed" && !committedDate;
  const nextReviewInvalid =
    !isClosedTarget &&
    timingType === "not_estimated" &&
    !nextReviewLabel.trim() &&
    !nextReviewDate.trim();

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
    const dates = initTimingDatesFromRequest(request);
    setEstimateFromDate(dates.from);
    setEstimateToDate(dates.to);
    setCommittedDate(dates.committed);
    setNextReviewLabel(request.nextReviewLabel ?? "");
    setNextReviewDate(request.nextReviewDate ?? "");
    setTimingDatesTouched(false);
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
    setError(null);
    setMode("triage");
    rightScrollRef.current?.scrollTo({ top: 0 });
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
    setTimingDatesTouched(true);
    setComplianceTouched(true);
    setError(null);

    let computedTimingLabel: string | null = null;
    let computedTimingEndDate: string | null = null;
    let computedNextReviewLabel: string | null = null;
    let computedNextReviewDate: string | null = null;

    if (!isClosedTarget) {
      if (timingType === "estimate") {
        if (!estimateFromDate || !estimateToDate) {
          setError("Please select both 'From' and 'To' estimate dates.");
          return;
        }
        if (estimateToDate < estimateFromDate) {
          setError(
            "The estimate 'To' date must be on or after the 'From' date."
          );
          return;
        }
        computedTimingLabel =
          estimateFromDate === estimateToDate
            ? formatShortDate(estimateFromDate)
            : `${formatShortDate(estimateFromDate)} – ${formatShortDate(estimateToDate)}`;
        computedTimingEndDate = estimateToDate;
      } else if (timingType === "committed") {
        if (!committedDate) {
          setError("Please select a committed delivery date.");
          return;
        }
        computedTimingLabel = formatShortDate(committedDate);
        computedTimingEndDate = committedDate;
      } else {
        const trimmedLabel = nextReviewLabel.trim();
        const trimmedDate = nextReviewDate.trim();
        if (!trimmedLabel && !trimmedDate) {
          setError(
            'Please set a Next review cycle or date when timing is "Not estimated".'
          );
          return;
        }
        computedNextReviewLabel =
          trimmedLabel ||
          `${formatShortDate(trimmedDate)} review`;
        computedNextReviewDate = trimmedDate || null;
      }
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
            timingLabel: computedTimingLabel,
            timingEndDate: computedTimingEndDate,
            nextReviewLabel: computedNextReviewLabel,
            nextReviewDate: computedNextReviewDate,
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
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center overscroll-contain p-3 sm:p-5"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-drawer-title"
    >
      <div
        className={`animate-scale-in flex flex-col overflow-hidden rounded-2xl border ${
          tourState?.embedded
            ? "h-[90%] w-[92%] max-w-[1160px]"
            : "h-[90dvh] w-[90vw] max-w-[1440px]"
        }`}
        style={{
          backgroundColor: "var(--bg-surface-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <header
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-5 py-3 sm:px-6"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
              {request.id}
            </span>
            <span className="text-[var(--border-strong)]" aria-hidden="true">
              ·
            </span>
            <TeamTag team={request.team} />
            <RequestTypeBadge type={request.requestType} />
          </div>

          <div className="flex items-center gap-2">
            {isProduct && mode === "triage" && (
              <button
                type="button"
                onClick={() => setMode("overview")}
                title="Back to overview"
                aria-label="Back to overview"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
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
              aria-label="Close request modal"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Option A · Clean Split 2-Column Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
          {/* Left Column: Quiet Details (Overview) OR Update Request Form (Triage) */}
          <aside
            ref={rightScrollRef}
            className={`min-h-0 overflow-y-auto overscroll-contain border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 p-6 lg:border-b-0 lg:border-r lg:p-7 ${
              mode === "triage" ? "lg:col-span-5" : "lg:col-span-4"
            }`}
          >
            {mode === "overview" ? (
              <div className="space-y-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                  Details
                </h3>
                <dl className="divide-y divide-[var(--border-hairline)] text-xs">
                  <div className="flex items-start justify-between gap-4 py-3 first:pt-0">
                    <dt className="shrink-0 text-[var(--text-muted)]">Status</dt>
                    <dd className="flex flex-col items-end gap-1">
                      {showFullStatuses ? (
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
                    </dd>
                  </div>

                  <div
                    data-tour="timing-summary-card"
                    className="flex items-start justify-between gap-4 py-3"
                  >
                    <dt className="shrink-0 text-[var(--text-muted)]">Delivery</dt>
                    <dd className="flex flex-col items-end text-right">
                      <TimingBadge
                        status={request.status}
                        timingType={request.timingType}
                        timingLabel={request.timingLabel}
                        nextReviewLabel={request.nextReviewLabel}
                        variant="hero"
                        align="right"
                        hideNextReview
                      />
                    </dd>
                  </div>

                  {open && request.timingType === "not_estimated" && (
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="shrink-0 text-[var(--text-muted)]">
                        <StatusDescriptionPopup
                          title="Next review"
                          description="When the Product Team will next review this request to decide whether to schedule or give a delivery estimate."
                          accentColor="var(--accent)"
                          category="Timing"
                        >
                          <span className="underline decoration-dotted decoration-[var(--border-strong)] underline-offset-2">
                            Next review
                          </span>
                        </StatusDescriptionPopup>
                      </dt>
                      <dd
                        className="text-right font-medium"
                        style={{
                          color: request.nextReviewLabel
                            ? "var(--text-primary)"
                            : "var(--amber-text)",
                        }}
                      >
                        {formatReviewLabel(request.nextReviewLabel) ||
                          "Needs review date"}
                      </dd>
                    </div>
                  )}

                  {request.requestDetails?.kind === "feature" &&
                    request.requestDetails.requestedTimeline && (
                      <div className="flex items-start justify-between gap-4 py-3">
                        <dt className="shrink-0 text-[var(--text-muted)]">
                          Requester timeline
                        </dt>
                        <dd className="text-right">
                          <div className="font-medium tabular-nums text-[var(--text-primary)]">
                            {formatShortDate(
                              request.requestDetails.requestedTimeline
                            )}
                          </div>
                          {request.requestDetails.requestedTimelineNote && (
                            <div className="mt-0.5 text-[11px] leading-[15px] text-[var(--text-muted)]">
                              {request.requestDetails.requestedTimelineNote}
                            </div>
                          )}
                        </dd>
                      </div>
                    )}

                  {request.requestDetails?.kind === "data_export" && (
                    <div className="flex items-start justify-between gap-4 py-3">
                      <dt className="shrink-0 text-[var(--text-muted)]">
                        Requester timeline
                      </dt>
                      <dd className="text-right">
                        <div className="font-medium tabular-nums text-[var(--text-primary)]">
                          Preferred:{" "}
                          {formatShortDate(
                            request.requestDetails.preferredDueDate
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                          Ultimate:{" "}
                          {formatShortDate(
                            request.requestDetails.ultimateDueDate
                          )}
                        </div>
                      </dd>
                    </div>
                  )}

                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">
                      Compliance
                    </dt>
                    <dd
                      className="text-right font-medium"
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
                        ? `${COMPLIANCE_STATUS_META[request.complianceStatus].shortLabel} · ${formatShortDate(request.complianceScreenedAt)}`
                        : open
                          ? "Pending PM check"
                          : COMPLIANCE_STATUS_META[request.complianceStatus]
                              .shortLabel}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">
                      Priority
                    </dt>
                    <dd className="text-right font-medium text-[var(--text-primary)]">
                      {request.priority}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">
                      Requester
                    </dt>
                    <dd className="text-right font-medium text-[var(--text-primary)]">
                      {request.requesterName}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">
                      Submitted
                    </dt>
                    <dd className="text-right font-medium tabular-nums text-[var(--text-primary)]">
                      {formatShortDate(request.submittedAt)}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">Roadmap</dt>
                    <dd
                      className={`text-right font-medium ${
                        request.roadmapLink
                          ? "text-[var(--text-primary)]"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      {request.roadmapLink || "Not on roadmap"}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">Source</dt>
                    <dd className="text-right font-medium text-[var(--text-primary)]">
                      {request.source}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-4 py-3 last:pb-0">
                    <dt className="shrink-0 text-[var(--text-muted)]">
                      Last updated
                    </dt>
                    <dd className="text-right font-medium tabular-nums text-[var(--text-primary)]">
                      {formatShortDate(request.latestUpdateAt)}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              /* Update Request Form (Product Team) */
              <form
                id="triage-update-form"
                onSubmit={handleSaveTriage}
                className="space-y-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    {status === "Declined"
                      ? `Decline ${request.id}`
                      : "Update request"}
                  </h3>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border px-3 py-2 text-xs leading-[17px]"
                    style={{
                      backgroundColor: "var(--rose-bg)",
                      borderColor: "var(--rose-border)",
                      color: "var(--rose-text)",
                    }}
                  >
                    {error}
                  </div>
                )}

                {/* 1. Status & priority */}
                <fieldset className="space-y-3">
                  <legend className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                    1. Status &amp; priority
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="triage-status"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Status
                      </label>
                      <select
                        id="triage-status"
                        value={status}
                        onChange={(e) =>
                          handleStatusChange(e.target.value as RequestStatus)
                        }
                        className="h-9 w-full cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      >
                        {REQUEST_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-[11px] leading-[15px] text-[var(--text-muted)]">
                        {STATUS_META[status].definition}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="triage-priority"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Priority
                      </label>
                      <select
                        id="triage-priority"
                        value={priority}
                        onChange={(e) => setPriority(e.target.value)}
                        className="h-9 w-full cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      >
                        {!PRIORITIES.includes(
                          priority as (typeof PRIORITIES)[number]
                        ) && <option value={priority}>{priority}</option>}
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {status !== "Declined" && status !== "Withdrawn" && (
                    <div className="space-y-2.5 pt-1">
                      <span className="block text-xs font-medium text-[var(--text-secondary)]">
                        Developer / release stage
                      </span>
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
                        <div className="grid grid-cols-1 gap-2.5 pt-1">
                          <div>
                            <label
                              htmlFor="triage-released-at"
                              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                            >
                              Release date{" "}
                              <span className="font-normal text-[var(--text-muted)]">
                                (optional)
                              </span>
                            </label>
                            <input
                              id="triage-released-at"
                              type="date"
                              value={releasedAt}
                              onChange={(e) => setReleasedAt(e.target.value)}
                              className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="triage-release-note"
                              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                            >
                              Release note{" "}
                              <span className="font-normal text-[var(--text-muted)]">
                                (optional)
                              </span>
                            </label>
                            <textarea
                              id="triage-release-note"
                              rows={2}
                              maxLength={600}
                              value={releaseNote}
                              onChange={(e) => setReleaseNote(e.target.value)}
                              placeholder="e.g., Now available under Reports → Weekly Stock Summary."
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </fieldset>

                <hr className="border-[var(--border-hairline)]" />

                {/* 2. Delivery timing */}
                <fieldset className="space-y-3">
                  <legend className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                    2. Delivery timing
                  </legend>

                  {!isClosedTarget ? (
                    <>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setTimingType("not_estimated");
                            setTimingDatesTouched(false);
                            if (error) setError(null);
                          }}
                          className={`h-9 rounded-lg border text-xs font-medium transition-colors ${
                            timingType === "not_estimated"
                              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          Not estimated
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTimingType("estimate");
                            if (error) setError(null);
                          }}
                          className={`h-9 rounded-lg border text-xs font-medium transition-colors ${
                            timingType === "estimate"
                              ? "border-[var(--estimate-border)] bg-[var(--estimate-bg)] text-[var(--estimate-text)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--estimate-border)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          Estimate
                        </button>
                        <button
                          type="button"
                          disabled={!allowCommitted}
                          title={
                            allowCommitted
                              ? "Agreed delivery date"
                              : "Available for Planned or In progress only"
                          }
                          onClick={() => {
                            if (allowCommitted) {
                              setTimingType("committed");
                              if (error) setError(null);
                            }
                          }}
                          className={`h-9 rounded-lg border text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                            timingType === "committed"
                              ? "border-[var(--committed-border)] bg-[var(--committed-bg)] text-[var(--committed-text)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] enabled:hover:border-[var(--committed-border)] enabled:hover:text-[var(--text-primary)]"
                          }`}
                        >
                          Committed
                        </button>
                      </div>

                      {timingType === "not_estimated" && (
                        <div
                          className="space-y-2.5 rounded-lg border bg-[var(--bg-surface)] p-3"
                          style={{
                            borderColor:
                              timingDatesTouched && nextReviewInvalid
                                ? "var(--rose-border)"
                                : "var(--border-hairline)",
                          }}
                        >
                          <div className="space-y-1">
                            <label
                              htmlFor="triage-next-review-label"
                              className="block text-xs font-medium text-[var(--text-secondary)]"
                            >
                              Next review cycle / label
                            </label>
                            <input
                              id="triage-next-review-label"
                              type="text"
                              maxLength={120}
                              value={nextReviewLabel}
                              onChange={(e) => {
                                setNextReviewLabel(e.target.value);
                                if (error) setError(null);
                              }}
                              placeholder="e.g., January 2027 planning cycle"
                              className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="triage-next-review-date"
                              className="block text-xs font-medium text-[var(--text-secondary)]"
                            >
                              Next review date{" "}
                              <span className="font-normal text-[var(--text-muted)]">
                                (optional target date)
                              </span>
                            </label>
                            <input
                              id="triage-next-review-date"
                              type="date"
                              value={nextReviewDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNextReviewDate(val);
                                if (val && !nextReviewLabel.trim()) {
                                  setNextReviewLabel(
                                    `${formatShortDate(val)} review`
                                  );
                                }
                                if (error) setError(null);
                              }}
                              className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-[10.5px] font-medium text-[var(--text-muted)]">
                              Quick fill:
                            </span>
                            {(
                              [
                                { label: "Weekly intake", days: 7, text: "Next weekly product intake" },
                                { label: "Next month", days: 30, text: null },
                                { label: "Next quarter", days: 90, text: null },
                              ] as const
                            ).map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  const dt = new Date(`${getTodayIso()}T00:00:00Z`);
                                  dt.setUTCDate(dt.getUTCDate() + preset.days);
                                  const iso = dt.toISOString().slice(0, 10);
                                  setNextReviewDate(iso);
                                  setNextReviewLabel(
                                    preset.text ??
                                      `${dt.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })} planning cycle`
                                  );
                                  if (error) setError(null);
                                }}
                                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                          {timingDatesTouched && nextReviewInvalid && (
                            <p
                              className="text-[11px]"
                              style={{ color: "var(--rose-text)" }}
                            >
                              Set a next review cycle or date (or use a Quick fill preset above).
                            </p>
                          )}
                        </div>
                      )}

                      {timingType === "estimate" && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label
                                htmlFor="triage-estimate-from"
                                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                              >
                                From
                              </label>
                              <input
                                id="triage-estimate-from"
                                type="date"
                                value={estimateFromDate}
                                onChange={(e) => {
                                  const nextFrom = e.target.value;
                                  setEstimateFromDate(nextFrom);
                                  if (
                                    estimateToDate &&
                                    nextFrom &&
                                    estimateToDate < nextFrom
                                  ) {
                                    setEstimateToDate(nextFrom);
                                  }
                                  if (error) setError(null);
                                }}
                                className="h-9 w-full rounded-lg border bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                                style={{
                                  borderColor:
                                    timingDatesTouched && !estimateFromDate
                                      ? "var(--rose-border)"
                                      : "var(--border-hairline)",
                                }}
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="triage-estimate-to"
                                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                              >
                                To
                              </label>
                              <input
                                id="triage-estimate-to"
                                type="date"
                                min={estimateFromDate || undefined}
                                value={estimateToDate}
                                onChange={(e) => {
                                  setEstimateToDate(e.target.value);
                                  if (error) setError(null);
                                }}
                                className="h-9 w-full rounded-lg border bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                                style={{
                                  borderColor:
                                    timingDatesTouched &&
                                    (!estimateToDate ||
                                      (Boolean(estimateFromDate) &&
                                        estimateToDate < estimateFromDate))
                                      ? "var(--rose-border)"
                                      : "var(--border-hairline)",
                                }}
                              />
                            </div>
                          </div>
                          {timingDatesTouched && estimateRangeInvalid && (
                            <p
                              className="text-[11px]"
                              style={{ color: "var(--rose-text)" }}
                            >
                              Select a valid From and To date range.
                            </p>
                          )}
                        </div>
                      )}

                      {timingType === "committed" && (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="triage-committed-date"
                            className="block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Committed delivery date
                          </label>
                          <input
                            id="triage-committed-date"
                            type="date"
                            value={committedDate}
                            onChange={(e) => {
                              setCommittedDate(e.target.value);
                              if (error) setError(null);
                            }}
                            className="h-9 w-full rounded-lg border bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                            style={{
                              borderColor:
                                timingDatesTouched && committedDateInvalid
                                  ? "var(--rose-border)"
                                  : "var(--border-hairline)",
                            }}
                          />
                          {timingDatesTouched && committedDateInvalid && (
                            <p
                              className="text-[11px]"
                              style={{ color: "var(--rose-text)" }}
                            >
                              Please select a committed delivery date.
                            </p>
                          )}
                        </div>
                      )}

                      <div className="pt-1">
                        <label
                          htmlFor="triage-displaced-by"
                          className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Prioritized behind{" "}
                          <span className="font-normal text-[var(--text-muted)]">
                            (optional)
                          </span>
                        </label>
                        <select
                          id="triage-displaced-by"
                          value={displacedById}
                          onChange={(e) => setDisplacedById(e.target.value)}
                          className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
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
                                {r.id} · {r.title.slice(0, 48)} ({r.team})
                              </option>
                            ))}
                        </select>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs leading-[18px] text-[var(--text-secondary)]">
                      {status === "Done"
                        ? 'Status "Done" displays delivery as Delivered.'
                        : `Status "${status}" clears open estimates while keeping the record and history.`}
                    </p>
                  )}
                </fieldset>

                <hr className="border-[var(--border-hairline)]" />

                {/* 3. Compliance screening & roadmap */}
                <fieldset className="space-y-3">
                  <legend className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                    3. Compliance screening &amp; roadmap
                  </legend>

                  <div
                    role="radiogroup"
                    aria-label="Compliance check status"
                    className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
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
                          className={`h-8 rounded-lg border text-xs font-medium transition-colors ${
                            selected
                              ? activeClass
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] leading-[15px] text-[var(--text-muted)]">
                    {COMPLIANCE_STATUS_META[complianceStatus].description}
                  </p>

                  {status !== "Declined" && status !== "Withdrawn" && (
                    <div
                      className="rounded-lg border px-3 py-2.5"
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
                      <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-[17px]">
                        <input
                          type="checkbox"
                          checked={complianceScreened}
                          onChange={(e) => {
                            setComplianceScreened(e.target.checked);
                            setComplianceTouched(true);
                            if (error) setError(null);
                          }}
                          className="mt-0.5 h-4 w-4 rounded accent-[#159962]"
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
                          <span className="mt-0.5 block text-[11px] leading-4 text-[var(--text-secondary)]">
                            {request.complianceScreenedAt
                              ? `Previously screened by ${request.complianceScreenedBy || "Product Team"} on ${formatShortDate(request.complianceScreenedAt)}.`
                              : "Check for payments, financial approvals, personal/farmer data, legal rules, or external sharing."}
                          </span>
                        </span>
                      </label>
                      {complianceTouched && !complianceScreened && (
                        <p
                          className="mt-1 pl-6 text-[11px] font-medium"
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
                        className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-[17px]"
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
                          before marking Done / Live.
                        </span>
                      </div>
                    )}

                  {complianceStatus !== "none" && (
                    <div>
                      <label
                        htmlFor="triage-compliance-note"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Compliance note{" "}
                        <span className="font-normal text-[var(--text-muted)]">
                          (optional)
                        </span>
                      </label>
                      <textarea
                        id="triage-compliance-note"
                        rows={2}
                        value={complianceNote}
                        onChange={(e) => setComplianceNote(e.target.value)}
                        placeholder="Note what needs review, why it is blocked, or how it was cleared."
                        className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="triage-roadmap"
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Roadmap link{" "}
                      <span className="font-normal text-[var(--text-muted)]">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="triage-roadmap"
                      type="text"
                      value={roadmapLink}
                      onChange={(e) => setRoadmapLink(e.target.value)}
                      placeholder="e.g., Q1-12 · Bulk dispatch tools"
                      className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </fieldset>

                <hr className="border-[var(--border-hairline)]" />

                {/* 4. What changed & why */}
                <fieldset className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="triage-reason"
                      className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]"
                    >
                      4. What changed &amp; why
                    </label>
                    <span
                      className="text-[11px] font-medium"
                      style={{
                        color: reasonValid
                          ? "var(--committed-text)"
                          : "var(--text-muted)",
                      }}
                    >
                      {reasonValid
                        ? "Ready to log"
                        : reasonTrimmed.length === 0
                          ? "Required"
                          : "At least 3 characters"}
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
                        : "Brief explanation for the history log..."
                    }
                    className="w-full rounded-lg border bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    style={{
                      borderColor:
                        reasonTouched && !reasonValid
                          ? "var(--rose-border)"
                          : reasonValid
                            ? "var(--committed-border)"
                            : "var(--border-hairline)",
                    }}
                  />
                  {reasonTouched && !reasonValid && (
                    <p
                      className="text-[11px]"
                      style={{ color: "var(--rose-text)" }}
                    >
                      Add a brief explanation (at least 3 characters).
                    </p>
                  )}
                </fieldset>
              </form>
            )}

            {/* Collapsible History Down Drawer */}
            <section className="mt-6 border-t border-[var(--border-hairline)] pt-4">
              <button
                type="button"
                aria-expanded={historyOpen}
                onClick={() => setHistoryOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-2 rounded-lg py-1 text-left transition-colors hover:text-[var(--text-primary)]"
              >
                <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                  History ({request.updates.length})
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
                    historyOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {historyOpen && (
                <div className="animate-fade-in mt-3">
                  <ol className="divide-y divide-[var(--border-hairline)]">
                    {request.updates.map((entry) => (
                      <li
                        key={entry.id}
                        className="space-y-2 py-3.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <div className="flex min-w-0 items-center gap-2">
                            <AvatarInitials
                              name={entry.editorName}
                              role={entry.editorRole}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-semibold leading-tight text-[var(--text-primary)]">
                                {entry.editorName}
                              </div>
                              <div className="truncate text-[11px] leading-tight text-[var(--text-muted)]">
                                {entry.editorRole}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 pt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                            {formatShortDate(entry.createdAt)}
                          </span>
                        </div>

                        {entry.reason && (
                          <p className="text-xs leading-[18px] text-[var(--text-secondary)]">
                            {entry.reason}
                          </p>
                        )}

                        {entry.changes.length > 0 && (
                          <dl className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1">
                            {entry.changes.map((c, idx) => {
                              const rawFrom =
                                c.field === "Status"
                                  ? formatStatusForAudience(c.from, showFullStatuses)
                                  : c.from;
                              const rawTo =
                                c.field === "Status"
                                  ? formatStatusForAudience(c.to, showFullStatuses)
                                  : c.to;
                              const formatVal = (val: string) =>
                                /^\d{4}-\d{2}-\d{2}$/.test(val.trim())
                                  ? formatShortDate(val.trim())
                                  : val;
                              const fromLabel = formatVal(rawFrom);
                              const toLabel = formatVal(rawTo);
                              const showFrom =
                                Boolean(c.from) &&
                                c.from !== "—" &&
                                fromLabel !== toLabel;

                              return (
                                <div
                                  key={`${entry.id}-${idx}`}
                                  className="flex items-baseline justify-between gap-3 py-1 text-[11px]"
                                >
                                  <dt className="shrink-0 text-[var(--text-muted)]">
                                    {c.field}
                                  </dt>
                                  <dd className="flex flex-wrap items-center justify-end gap-1 text-right font-medium text-[var(--text-primary)]">
                                    {showFrom && (
                                      <>
                                        <span className="font-normal text-[var(--text-muted)] line-through">
                                          {fromLabel}
                                        </span>
                                        <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                                      </>
                                    )}
                                    <span>{toLabel}</span>
                                  </dd>
                                </div>
                              );
                            })}
                          </dl>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          </aside>

          {/* Right Narrative Column */}
          <main
            ref={leftScrollRef}
            className={`min-h-0 space-y-6 overflow-y-auto overscroll-contain bg-[var(--bg-surface)] p-6 lg:p-8 ${
              mode === "triage" ? "lg:col-span-7" : "lg:col-span-8"
            }`}
          >
            <h2
              id="detail-drawer-title"
              className="font-display text-xl font-semibold leading-tight tracking-tight text-[var(--text-primary)] sm:text-2xl"
            >
              {request.title}
            </h2>

            {/* Connected Request Link */}
            {request.relatedRequestId && (
              <div className="-mt-3 flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigateRequest(request.relatedRequestId!)}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent-text)] transition-colors hover:brightness-95"
                >
                  <GitBranch className="h-3 w-3" aria-hidden="true" />
                  <span>Connected to {request.relatedRequestId}</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Overview / Group Chat Tab Bar */}
            <div
              role="tablist"
              aria-label="Request detail tabs"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "overview"}
                onClick={() => setActiveTab("overview")}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium transition-colors ${
                  activeTab === "overview"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>Overview</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "chat"}
                onClick={() => setActiveTab("chat")}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium transition-colors ${
                  activeTab === "chat"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Group Chat</span>
                {(request.messageCount ?? 0) > 0 && (
                  <span className="rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--text-secondary)]">
                    {request.messageCount}
                  </span>
                )}
                {(request.pendingFollowUpCount ?? 0) > 0 && (
                  <span
                    className="h-2 w-2 rounded-full bg-amber-500"
                    title={`${request.pendingFollowUpCount} follow-up awaiting response`}
                    aria-label={`${request.pendingFollowUpCount} pending follow-up`}
                  />
                )}
              </button>
            </div>

            {activeTab === "chat" ? (
              <RequestChatPanel
                request={request}
                activePersona={activePersona}
                onRequestMutated={onUpdated}
              />
            ) : (
            <div className="space-y-6">

            {/* First design's numbered circle-node Lifecycle Stepper */}
            <LifecycleStepper
              status={request.status}
              devStage={request.devStage}
              audience={showFullStatuses ? "product" : "requester"}
            />

            {/* Contextual Alerts (only shown when applicable in overview) */}
            {mode === "overview" && (
              <div className="space-y-2.5 empty:hidden">
                {isLiveInProduction(request) && (
                  <div
                    className="flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5"
                    style={{
                      backgroundColor: "var(--committed-bg)",
                      borderColor: "var(--committed-border)",
                    }}
                  >
                    <Rocket
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: "var(--committed-text)" }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 text-xs leading-[18px]">
                      <span
                        className="font-semibold"
                        style={{ color: "var(--committed-text)" }}
                      >
                        Live since{" "}
                        {formatShortDate(
                          request.releasedAt ?? request.latestUpdateAt
                        )}
                      </span>
                      <span className="text-[var(--text-primary)]">
                        {" "}
                        —{" "}
                        {request.releaseNote?.trim() ||
                          "Released to production and ready to use."}
                      </span>
                    </div>
                  </div>
                )}

                {request.needsUpdate && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5"
                    style={{
                      backgroundColor: "var(--amber-bg)",
                      borderColor: "var(--amber-border)",
                    }}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2 text-xs leading-[18px]">
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: "var(--amber-text)" }}
                        aria-hidden="true"
                      />
                      <span className="text-[var(--text-primary)]">
                        <strong style={{ color: "var(--amber-text)" }}>
                          Needs update:
                        </strong>{" "}
                        {request.needsUpdateReason}
                      </span>
                    </div>
                    {isProduct && (
                      <button
                        type="button"
                        onClick={() => enterTriage(false)}
                        className="shrink-0 text-xs font-semibold hover:underline"
                        style={{ color: "var(--amber-text)" }}
                      >
                        Update →
                      </button>
                    )}
                  </div>
                )}

                {request.complianceStatus !== "none" && (
                  <div
                    className="flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs leading-[18px]"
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
                    <div className="min-w-0 flex-1">
                      <span
                        className="font-semibold"
                        style={{
                          color:
                            request.complianceStatus === "cleared"
                              ? "var(--committed-text)"
                              : "var(--rose-text)",
                        }}
                      >
                        {COMPLIANCE_STATUS_META[request.complianceStatus].label}:
                      </span>{" "}
                      <span className="text-[var(--text-primary)]">
                        {request.complianceNote ||
                          COMPLIANCE_STATUS_META[request.complianceStatus]
                            .description}
                      </span>
                      {request.complianceScreenedAt && (
                        <span className="ml-2 text-[11px] text-[var(--text-muted)]">
                          (Screened by{" "}
                          {request.complianceScreenedBy || "Product Team"} ·{" "}
                          {formatShortDate(request.complianceScreenedAt)})
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {isProduct && open && !request.complianceScreenedAt && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs"
                    style={{
                      backgroundColor: "var(--amber-bg)",
                      borderColor: "var(--amber-border)",
                    }}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <ShieldAlert
                        className="h-4 w-4 shrink-0"
                        style={{ color: "var(--amber-text)" }}
                        aria-hidden="true"
                      />
                      <span className="text-[var(--text-primary)]">
                        <strong style={{ color: "var(--amber-text)" }}>
                          Compliance screening:
                        </strong>{" "}
                        PM check required before moving this forward.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => enterTriage(false)}
                      className="shrink-0 font-semibold hover:underline"
                      style={{ color: "var(--amber-text)" }}
                    >
                      Screen →
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Prominent Latest Update / Outcome Reason */}
            {mode === "overview" && (() => {
              const latestEntry = request.updates[0];
              const isDeclined = request.status === "Declined";
              const isWithdrawn = request.status === "Withdrawn";
              const cardStyle = isDeclined
                ? {
                    backgroundColor: "var(--rose-bg)",
                    borderColor: "var(--rose-border)",
                  }
                : isWithdrawn
                  ? {
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-strong)",
                    }
                  : {
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-hairline)",
                    };
              const headingLabel = isDeclined
                ? "Declined — Reason"
                : isWithdrawn
                  ? "Withdrawn — Reason"
                  : "Latest update";
              return (
                <section
                  aria-label={headingLabel}
                  className="rounded-xl border px-4 py-3.5"
                  style={cardStyle}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3
                      className="text-[11px] font-semibold uppercase tracking-[0.07em]"
                      style={{
                        color: isDeclined
                          ? "var(--rose-text)"
                          : "var(--text-muted)",
                      }}
                    >
                      {headingLabel}
                    </h3>
                    <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                      {latestEntry ? `${latestEntry.editorName} (${latestEntry.editorRole}) · ` : ""}
                      {formatShortDate(request.latestUpdateAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-[21px] text-[var(--text-primary)]">
                    {request.latestUpdateSummary}
                  </p>
                </section>
              );
            })()}

            {/* Problem or Need — clean flat text */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                Problem or need
              </h3>
              <p className="max-w-3xl text-sm leading-[22px] text-[var(--text-primary)]">
                {request.problem}
              </p>
            </section>

            {/* Timing Journey & Displacement Links (preserves UC2 & tour selector) */}
            <div data-tour="timing-journey-group" className="space-y-3">
              <TimingJourneyStrip request={request} />

              {request.displacedById && (() => {
                const displacingReq = allRequests.find(
                  (r) => r.id === request.displacedById
                );
                return (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
                    style={{
                      backgroundColor: "var(--amber-bg)",
                      borderColor: "var(--amber-border)",
                    }}
                  >
                    <div className="flex min-w-0 items-start gap-2 text-xs leading-[18px]">
                      <GitBranch
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        style={{ color: "var(--amber-text)" }}
                        aria-hidden="true"
                      />
                      <span className="text-[var(--text-primary)]">
                        <strong style={{ color: "var(--amber-text)" }}>
                          Scheduled after {request.displacedById}
                        </strong>
                        {displacingReq ? ` — ${displacingReq.title}` : ""}
                      </span>
                    </div>
                    {displacingReq && (
                      <button
                        type="button"
                        onClick={() => onNavigateRequest(displacingReq.id)}
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold hover:underline"
                        style={{ color: "var(--amber-text)" }}
                      >
                        <span>View {displacingReq.id}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })()}

              {(() => {
                const displacedList = allRequests.filter(
                  (r) => r.displacedById === request.id
                );
                if (displacedList.length === 0) return null;
                return (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <GitBranch
                      className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]"
                      aria-hidden="true"
                    />
                    <span className="font-medium text-[var(--text-muted)]">
                      Scheduled ahead of:
                    </span>
                    {displacedList.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onNavigateRequest(d.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-text)] hover:brightness-95"
                      >
                        <span>{d.id}</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Structured Feature / Data Export Intake Details */}
            {request.requestDetails?.kind === "feature" &&
              (request.requestDetails.expectedOutcome?.trim() ||
                request.requestDetails.similarModel?.trim() ||
                request.requestDetails.consequencesIfNotImplemented?.trim()) && (
                <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Feature Request Details
                  </div>
                  <div className="space-y-2.5 text-xs leading-[18px]">
                    {request.requestDetails.expectedOutcome?.trim() && (
                      <div>
                        <div className="font-semibold text-[var(--text-primary)]">
                          Expected outcome
                        </div>
                        <p className="mt-0.5 text-[var(--text-secondary)]">
                          {request.requestDetails.expectedOutcome}
                        </p>
                      </div>
                    )}
                    {request.requestDetails.similarModel?.trim() && (
                      <div>
                        <div className="font-semibold text-[var(--text-primary)]">
                          Similar features / reference model
                        </div>
                        <p className="mt-0.5 text-[var(--text-secondary)]">
                          {request.requestDetails.similarModel}
                        </p>
                      </div>
                    )}
                    {request.requestDetails.consequencesIfNotImplemented?.trim() && (
                      <div>
                        <div className="font-semibold text-[var(--text-primary)]">
                          Consequences if not implemented
                        </div>
                        <p className="mt-0.5 text-[var(--text-secondary)]">
                          {request.requestDetails.consequencesIfNotImplemented}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

            {request.requestDetails?.kind === "data_export" && (() => {
              const ex = request.requestDetails;
              const allPurposes = [
                ...ex.purposes,
                ...(ex.purposeOther ? [`Other: ${ex.purposeOther}`] : []),
              ];
              const allTypes = [
                ...ex.dataTypes,
                ...(ex.dataTypeOther ? [`Other: ${ex.dataTypeOther}`] : []),
              ];
              const fmt =
                ex.dataFormat === "Other" && ex.dataFormatOther
                  ? `Other: ${ex.dataFormatOther}`
                  : ex.dataFormat;
              return (
                <div
                  className="space-y-3 rounded-xl border p-4"
                  style={{
                    backgroundColor: "var(--committed-bg)",
                    borderColor: "var(--committed-border)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                      style={{ color: "var(--committed-text)" }}
                    >
                      Data Export Specifications
                    </span>
                    <span
                      className="rounded-md border bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10.5px] font-semibold"
                      style={{
                        borderColor: "var(--committed-border)",
                        color: "var(--committed-text)",
                      }}
                    >
                      Format: {fmt} · Priority {ex.priorityScale}/5
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">
                        Preferred due date
                      </div>
                      <div className="mt-0.5 text-[var(--text-secondary)]">
                        {formatShortDate(ex.preferredDueDate)}
                      </div>
                    </div>
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">
                        Ultimate due date
                      </div>
                      <div className="mt-0.5 text-[var(--text-secondary)]">
                        {formatShortDate(ex.ultimateDueDate)}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs">
                    <div className="font-semibold text-[var(--text-primary)]">
                      Type of data required
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {allTypes.map((dt) => (
                        <span
                          key={dt}
                          className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                        >
                          {dt}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="text-xs">
                    <div className="font-semibold text-[var(--text-primary)]">
                      Purpose
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {allPurposes.map((p) => (
                        <span
                          key={p}
                          className="rounded-md border bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                          style={{ borderColor: "var(--committed-border)" }}
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>

                  {ex.moreDetails && (
                    <div className="text-xs">
                      <div className="font-semibold text-[var(--text-primary)]">
                        More details
                      </div>
                      <p className="mt-0.5 leading-[18px] text-[var(--text-secondary)]">
                        {ex.moreDetails}
                      </p>
                    </div>
                  )}

                  <div
                    className="rounded-lg border px-3 py-2 text-[11px]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--committed-border)",
                      color: "var(--committed-text)",
                    }}
                  >
                    <div className="font-semibold">
                      Confidentiality Acknowledgements Verified (4 / 4)
                    </div>
                    <ul className="mt-1 space-y-0.5 text-[10.5px] opacity-90">
                      <li>✓ Stored securely &amp; treated as confidential</li>
                      <li>✓ Deleted when no longer needed</li>
                      <li>✓ Will not manipulate or repurpose sensitive datasets</li>
                      <li>✓ No external sharing without prior management approval</li>
                    </ul>
                  </div>
                </div>
              );
            })()}

            {/* Attachments Section */}
            {((request.attachments && request.attachments.length > 0) || canUploadOverview) && (
              <div className="space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Attachments ({request.attachments?.length ?? 0})</span>
                  </div>
                  {canUploadOverview && (
                    <>
                      <input
                        ref={overviewFileInputRef}
                        type="file"
                        multiple
                        accept={ATTACHMENT_ACCEPT_ATTR}
                        onChange={(e) => void handleOverviewFileUpload(e.target.files)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingFile}
                        onClick={() => overviewFileInputRef.current?.click()}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)] disabled:opacity-50"
                      >
                        {uploadingFile ? (
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <Paperclip className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{uploadingFile ? "Uploading..." : "Upload file"}</span>
                      </button>
                    </>
                  )}
                </div>
                {uploadError && (
                  <p className="text-[11px]" style={{ color: "var(--rose-text)" }}>
                    {uploadError}
                  </p>
                )}
                {request.attachments && request.attachments.length > 0 ? (
                <ul className="space-y-2">
                  {request.attachments.map((att) => {
                    const baseHref = `/api/requests/${encodeURIComponent(request.id)}/attachments/${encodeURIComponent(att.id)}`;
                    const isImage = INLINE_SAFE_MIME_TYPES.has(
                      (att.mimeType || "").toLowerCase()
                    );
                    return (
                      <li
                        key={att.id}
                        className="flex flex-col gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {isImage ? (
                            <a
                              href={`${baseHref}?inline=1`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                              title={`Preview ${att.fileName}`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`${baseHref}?inline=1`}
                                alt={att.fileName}
                                className="h-full w-full object-cover"
                              />
                            </a>
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                              <FileText className="h-4 w-4" aria-hidden="true" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                              {att.fileName}
                            </div>
                            <div className="text-[10.5px] text-[var(--text-muted)]">
                              {formatFileSize(att.sizeBytes)} · Uploaded by{" "}
                              {att.uploadedBy}
                            </div>
                          </div>
                        </div>
                        <a
                          href={baseHref}
                          download={att.fileName}
                          className="inline-flex h-7 shrink-0 items-center gap-1 self-start rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)] sm:self-auto"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          <span>Download</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
                ) : (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    No files uploaded yet. Attach screenshots, PDFs, or spreadsheets here or in the Group Chat tab.
                  </p>
                )}
              </div>
            )}

            {/* Collapsible Discovery Brief (AI Assistant submissions only) */}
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
                { key: "current_workaround", label: "Current workflow / workaround", value: d.current_workaround ?? "" },
                { key: "business_impact", label: "Business impact", value: d.business_impact ?? "" },
                { key: "desired_outcome", label: "End goal / expected outcome", value: d.desired_outcome ?? "" },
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
                <section className="border-t border-[var(--border-hairline)] pt-5">
                  <button
                    type="button"
                    aria-expanded={discoveryOpen}
                    onClick={() => setDiscoveryOpen((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 text-left"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles
                        className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                        Discovery Brief ({items.length})
                      </span>
                    </span>
                    {discoveryOpen ? (
                      <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                    )}
                  </button>

                  {discoveryOpen && (
                    <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                      {items.map((item) => (
                        <div
                          key={item.key}
                          className={
                            item.value.length > 90 ||
                            item.key === "open_questions" ||
                            item.key === "proposed_solution" ||
                            item.key === "current_workaround" ||
                            item.key === "desired_outcome"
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
                    </dl>
                  )}
                </section>
              );
            })()}
            </div>
            )}

          </main>
        </div>

        {/* Sticky Bottom Footer */}
        {(mode === "triage" ||
          isProduct ||
          canWithdraw ||
          (open && activePersona.role === "requester" && !isOwner)) && (
          <footer
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-5 py-3 sm:px-6"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-hairline)",
            }}
          >
            <div className="text-xs text-[var(--text-muted)]">
              {mode === "triage"
                ? `Updating as ${activePersona.name} · Material changes notify ${request.requesterName}.`
                : !isProduct &&
                    open &&
                    activePersona.role === "requester" &&
                    !isOwner
                  ? `Only ${request.requesterName} can withdraw this request.`
                  : isProduct
                    ? `Editing as ${activePersona.name} (Product Team)`
                    : "You can withdraw this request while it's open."}
            </div>

            {mode === "triage" ? (
              <button
                type="submit"
                form="triage-update-form"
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
            ) : (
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
                    <span>Update status &amp; timing</span>
                  </button>
                )}
              </div>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
