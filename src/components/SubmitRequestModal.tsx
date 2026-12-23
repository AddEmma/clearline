"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Database,
  Lightbulb,
  Lock,
  Paperclip,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  ATTACHMENT_ACCEPT_ATTR,
  MAX_ATTACHMENTS_PER_REQUEST,
  MAX_ATTACHMENT_BYTES,
  formatFileSize,
  isAllowedAttachment,
} from "@/lib/attachments";
import {
  DATA_EXPORT_FORMATS,
  DATA_EXPORT_PURPOSES,
  DATA_EXPORT_TYPES,
  PRIORITIES,
  TEAMS,
  type DataExportFormat,
  type Persona,
  type PriorityLevel,
  type RequestRecord,
  type RequestType,
  type TeamName,
} from "@/lib/types";

export interface SubmitRequestTourState {
  embedded?: boolean;
  requestType?: RequestType;
  exportStep?: 1 | 2 | 3;
  title?: string;
  problem?: string;
  expectedOutcome?: string;
  similarModel?: string;
  consequences?: string;
  requestedTimeline?: string;
  purposes?: string[];
  businessJustification?: string;
  dataTypes?: string[];
  preferredDueDate?: string;
  ultimateDueDate?: string;
  allAck?: boolean;
}

interface SubmitRequestModalProps {
  open: boolean;
  onClose: () => void;
  activePersona: Persona;
  onCreated: (created: RequestRecord) => void;
  onOpenAssistant?: () => void;
  tourState?: SubmitRequestTourState;
}

const PRIORITY_SCALE_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Very high",
  2: "High",
  3: "Medium",
  4: "Low",
  5: "Very low",
};

const CONFIDENTIALITY_ITEMS = [
  {
    key: "storedSecurely" as const,
    label: "Confidentiality Acknowledgement 1",
    text: "I understand this data is confidential and will be stored securely.",
  },
  {
    key: "deleteWhenDone" as const,
    label: "Confidentiality Acknowledgement 2",
    text: "I will delete the data when it is no longer needed.",
  },
  {
    key: "noRepurposing" as const,
    label: "Confidentiality Acknowledgement 3",
    text: "I will not attempt to manipulate or repurpose sensitive datasets.",
  },
  {
    key: "noExternalSharing" as const,
    label: "Confidentiality Acknowledgement 4",
    text: "I confirm that this data will not be shared externally without prior approval from management. If external reporting is required, only authorized and anonymized/aggregated data will be shared as per company policy.",
  },
];

export function SubmitRequestModal({
  open,
  onClose,
  activePersona,
  onCreated,
  onOpenAssistant,
  tourState,
}: SubmitRequestModalProps) {
  const defaultTeam: TeamName = TEAMS.includes(activePersona.team as TeamName)
    ? (activePersona.team as TeamName)
    : "Ops";

  const isProduct = activePersona.role === "product";

  const [requestType, setRequestType] = useState<RequestType>("feature");
  const [exportStep, setExportStep] = useState<1 | 2 | 3>(1);

  // Shared identity
  const [team, setTeam] = useState<TeamName>(defaultTeam);
  const [requesterName, setRequesterName] = useState(activePersona.name);

  // Feature Request state
  const [title, setTitle] = useState("");
  const [problem, setProblem] = useState("");
  const [expectedOutcome, setExpectedOutcome] = useState("");
  const [similarModel, setSimilarModel] = useState("");
  const [consequences, setConsequences] = useState("");
  const [requestedTimeline, setRequestedTimeline] = useState("");
  const [requestedTimelineNote, setRequestedTimelineNote] = useState("");
  const [priority, setPriority] = useState<PriorityLevel>("Not yet assigned");
  const [flagCompliance, setFlagCompliance] = useState(false);
  const [complianceNote, setComplianceNote] = useState("");
  const [complianceScreened, setComplianceScreened] = useState(false);

  // Optional attachments (shared across both request types)
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Data Export state
  const [exportTitle, setExportTitle] = useState("");
  const [purposes, setPurposes] = useState<string[]>([]);
  const [purposeOtherChecked, setPurposeOtherChecked] = useState(false);
  const [purposeOtherText, setPurposeOtherText] = useState("");
  const [businessJustification, setBusinessJustification] = useState("");

  const [dataTypes, setDataTypes] = useState<string[]>([]);
  const [dataTypeOtherChecked, setDataTypeOtherChecked] = useState(false);
  const [dataTypeOtherText, setDataTypeOtherText] = useState("");
  const [priorityScale, setPriorityScale] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [preferredDueDate, setPreferredDueDate] = useState("");
  const [ultimateDueDate, setUltimateDueDate] = useState("");
  const [moreDetails, setMoreDetails] = useState("");
  const [dataFormat, setDataFormat] = useState<DataExportFormat>("Excel");
  const [dataFormatOtherText, setDataFormatOtherText] = useState("");

  const [ack, setAck] = useState({
    storedSecurely: false,
    deleteWhenDone: false,
    noRepurposing: false,
    noExternalSharing: false,
  });

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || tourState) return;
    setRequestType("feature");
    setExportStep(1);
    setTeam(
      TEAMS.includes(activePersona.team as TeamName)
        ? (activePersona.team as TeamName)
        : "Ops"
    );
    setRequesterName(activePersona.name);

    setTitle("");
    setProblem("");
    setExpectedOutcome("");
    setSimilarModel("");
    setConsequences("");
    setRequestedTimeline("");
    setRequestedTimelineNote("");
    setPriority("Not yet assigned");
    setFlagCompliance(false);
    setComplianceNote("");
    setComplianceScreened(false);
    setAttachedFiles([]);

    setExportTitle("");
    setPurposes([]);
    setPurposeOtherChecked(false);
    setPurposeOtherText("");
    setBusinessJustification("");
    setDataTypes([]);
    setDataTypeOtherChecked(false);
    setDataTypeOtherText("");
    setPriorityScale(3);
    setPreferredDueDate("");
    setUltimateDueDate("");
    setMoreDetails("");
    setDataFormat("Excel");
    setDataFormatOtherText("");
    setAck({
      storedSecurely: false,
      deleteWhenDone: false,
      noRepurposing: false,
      noExternalSharing: false,
    });
    setError(null);
  }, [open, activePersona, tourState]);

  useEffect(() => {
    if (!open || !tourState) return;
    if (tourState.requestType !== undefined) setRequestType(tourState.requestType);
    if (tourState.exportStep !== undefined) setExportStep(tourState.exportStep);
    if (tourState.title !== undefined) setTitle(tourState.title);
    if (tourState.problem !== undefined) setProblem(tourState.problem);
    if (tourState.expectedOutcome !== undefined) setExpectedOutcome(tourState.expectedOutcome);
    if (tourState.similarModel !== undefined) setSimilarModel(tourState.similarModel);
    if (tourState.consequences !== undefined) setConsequences(tourState.consequences);
    if (tourState.requestedTimeline !== undefined) setRequestedTimeline(tourState.requestedTimeline);
    if (tourState.purposes !== undefined) setPurposes(tourState.purposes);
    if (tourState.businessJustification !== undefined) setBusinessJustification(tourState.businessJustification);
    if (tourState.dataTypes !== undefined) setDataTypes(tourState.dataTypes);
    if (tourState.preferredDueDate !== undefined) setPreferredDueDate(tourState.preferredDueDate);
    if (tourState.ultimateDueDate !== undefined) setUltimateDueDate(tourState.ultimateDueDate);
    if (tourState.allAck !== undefined) {
      setAck({
        storedSecurely: tourState.allAck,
        deleteWhenDone: tourState.allAck,
        noRepurposing: tourState.allAck,
        noExternalSharing: tourState.allAck,
      });
    }
    setError(null);
  }, [open, tourState]);

  useEffect(() => {
    if (!open || tourState?.embedded) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, tourState?.embedded]);

  if (!open) return null;

  const toggleItem = (
    list: string[],
    setList: (v: string[]) => void,
    item: string
  ) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
    if (error) setError(null);
  };

  const ackCount = Object.values(ack).filter(Boolean).length;
  const allAckChecked = ackCount === 4;

  const formatPreviewLabel =
    dataFormat === "Other" ? dataFormatOtherText.trim() || "Other" : dataFormat;
  const scopePreviewLabel = [
    ...dataTypes.slice(0, 2),
    ...(dataTypes.length === 0 && dataTypeOtherChecked && dataTypeOtherText.trim()
      ? [dataTypeOtherText.trim()]
      : []),
  ].join(", ");
  const autoExportTitlePreview = `Data Export: ${scopePreviewLabel || "Requested data"} (${formatPreviewLabel})`;

  function validateExportStep(step: 1 | 2): boolean {
    if (step === 1) {
      const otherVal = purposeOtherChecked ? purposeOtherText.trim() : "";
      if (purposes.length === 0 && !otherVal) {
        setError("Please select at least one purpose for this data export.");
        return false;
      }
      if (purposeOtherChecked && !purposeOtherText.trim()) {
        setError("Please describe the 'Other' purpose.");
        return false;
      }
      if (businessJustification.trim().length < 5) {
        setError(
          "Please provide a brief business justification (at least 5 characters)."
        );
        return false;
      }
      setError(null);
      return true;
    }

    const otherTypeVal = dataTypeOtherChecked ? dataTypeOtherText.trim() : "";
    if (dataTypes.length === 0 && !otherTypeVal) {
      setError("Please select at least one type of data required.");
      return false;
    }
    if (dataTypeOtherChecked && !dataTypeOtherText.trim()) {
      setError("Please specify the 'Other' type of data.");
      return false;
    }
    if (dataFormat === "Other" && !dataFormatOtherText.trim()) {
      setError("Please specify the required data format.");
      return false;
    }
    if (!preferredDueDate) {
      setError("Please choose a preferred due date.");
      return false;
    }
    if (!ultimateDueDate) {
      setError("Please choose an ultimate due date.");
      return false;
    }
    if (ultimateDueDate < preferredDueDate) {
      setError("Ultimate due date cannot be earlier than preferred due date.");
      return false;
    }
    setError(null);
    return true;
  }

  async function handleSubmitFeature(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const t = title.trim();
    const p = problem.trim();
    const out = expectedOutcome.trim();
    const sim = similarModel.trim();
    const cons = consequences.trim();

    if (t.length < 4) {
      setError("Please enter a concise title (at least 4 characters).");
      return;
    }
    if (p.length < 10) {
      setError(
        "Please describe the problem you're facing (at least 10 characters)."
      );
      return;
    }
    if (isProduct && !flagCompliance && !complianceScreened) {
      setError(
        "Please complete the compliance screening check before submitting."
      );
      return;
    }

    const timelineNote = requestedTimelineNote.trim();
    const hasFeatureDetails = Boolean(
      out || sim || cons || requestedTimeline || timelineNote
    );

    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType: "feature",
          title: t,
          problem: p,
          team,
          requesterName: requesterName.trim() || activePersona.name,
          requesterId: activePersona.id,
          requesterRole: activePersona.roleLabel,
          priority,
          source: "Feature request form",
          flagCompliance,
          complianceNote: flagCompliance ? complianceNote.trim() : undefined,
          complianceScreened: isProduct
            ? flagCompliance || complianceScreened
            : undefined,
          ...(hasFeatureDetails
            ? {
                featureDetails: {
                  ...(out ? { expectedOutcome: out } : {}),
                  ...(sim ? { similarModel: sim } : {}),
                  ...(cons ? { consequencesIfNotImplemented: cons } : {}),
                  ...(requestedTimeline ? { requestedTimeline } : {}),
                  ...(timelineNote ? { requestedTimelineNote: timelineNote } : {}),
                },
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Could not submit feature request.");
        return;
      }
      let finalRecord = data as RequestRecord;
      if (attachedFiles.length > 0) {
        const fd = new FormData();
        for (const f of attachedFiles) {
          fd.append("files", f);
        }
        const uploadRes = await fetch(
          `/api/requests/${encodeURIComponent(finalRecord.id)}/attachments`,
          { method: "POST", body: fd }
        );
        const uploadData = await uploadRes.json().catch(() => null);
        if (uploadRes.ok && uploadData?.request) {
          finalRecord = uploadData.request as RequestRecord;
        }
      }
      onCreated(finalRecord);
      onClose();
    } catch {
      setError("Network error while submitting request.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitDataExport(e: React.FormEvent) {
    e.preventDefault();
    if (!validateExportStep(1)) {
      setExportStep(1);
      return;
    }
    if (!validateExportStep(2)) {
      setExportStep(2);
      return;
    }
    if (!allAckChecked) {
      setError(
        "Please tick all four confidentiality acknowledgements before submitting."
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType: "data_export",
          title: exportTitle.trim() || undefined,
          problem: businessJustification.trim(),
          team,
          requesterName: requesterName.trim() || activePersona.name,
          requesterId: activePersona.id,
          requesterRole: activePersona.roleLabel,
          source: "Data export request form",
          dataExportDetails: {
            purposes,
            purposeOther: purposeOtherChecked
              ? purposeOtherText.trim()
              : undefined,
            businessJustification: businessJustification.trim(),
            dataTypes,
            dataTypeOther: dataTypeOtherChecked
              ? dataTypeOtherText.trim()
              : undefined,
            priorityScale,
            preferredDueDate,
            ultimateDueDate,
            moreDetails: moreDetails.trim() || undefined,
            dataFormat,
            dataFormatOther:
              dataFormat === "Other" ? dataFormatOtherText.trim() : undefined,
            confidentialityAcknowledgements: ack,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Could not submit data export request.");
        return;
      }
      let finalRecord = data as RequestRecord;
      if (attachedFiles.length > 0) {
        const fd = new FormData();
        for (const f of attachedFiles) {
          fd.append("files", f);
        }
        const uploadRes = await fetch(
          `/api/requests/${encodeURIComponent(finalRecord.id)}/attachments`,
          { method: "POST", body: fd }
        );
        const uploadData = await uploadRes.json().catch(() => null);
        if (uploadRes.ok && uploadData?.request) {
          finalRecord = uploadData.request as RequestRecord;
        }
      }
      onCreated(finalRecord);
      onClose();
    } catch {
      setError("Network error while submitting data export request.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputStyle = {
    backgroundColor: "var(--bg-subtle)",
    borderColor: "var(--border-hairline)",
    color: "var(--text-primary)",
  };

  function handleAddFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const next = [...attachedFiles];

    for (const file of incoming) {
      if (next.length >= MAX_ATTACHMENTS_PER_REQUEST) {
        setError(`Maximum ${MAX_ATTACHMENTS_PER_REQUEST} files allowed per request.`);
        break;
      }
      if (file.size <= 0) {
        setError(`File "${file.name}" is empty.`);
        continue;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setError(`File "${file.name}" exceeds the 5 MB limit.`);
        continue;
      }
      if (!isAllowedAttachment(file.name, file.type)) {
        setError(
          `File type not allowed for "${file.name}". Allowed: PNG, JPG, WebP, PDF, Excel, CSV, Word, or TXT.`
        );
        continue;
      }
      next.push(file);
    }

    setAttachedFiles(next);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function renderAttachmentPicker() {
    return (
      <div className="space-y-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Attach file(s){" "}
            <span className="font-normal text-[var(--text-muted)]">
              (optional · max {MAX_ATTACHMENTS_PER_REQUEST} files, 5 MB each)
            </span>
          </div>
          <button
            type="button"
            disabled={attachedFiles.length >= MAX_ATTACHMENTS_PER_REQUEST}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Paperclip className="h-3 w-3" aria-hidden="true" />
            <span>Add file</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ATTACHMENT_ACCEPT_ATTR}
            className="hidden"
            onChange={(e) => handleAddFiles(e.target.files)}
          />
        </div>

        <p className="text-[10.5px] text-[var(--text-muted)]">
          PNG, JPG, WebP, PDF, Excel, CSV, Word, or TXT
        </p>

        {attachedFiles.length > 0 && (
          <ul className="space-y-1.5 pt-1">
            {attachedFiles.map((file, idx) => (
              <li
                key={`${file.name}-${file.size}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Paperclip
                    className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {file.name}
                  </span>
                  <span className="shrink-0 font-mono text-[10.5px] text-[var(--text-muted)]">
                    {formatFileSize(file.size)}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() =>
                    setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-contain p-4"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-modal-title"
    >
      <div
        className={`animate-scale-in flex w-full max-w-[660px] flex-col overflow-hidden rounded-2xl border ${
          tourState?.embedded ? "max-h-[90%]" : "max-h-[calc(100dvh-2rem)]"
        }`}
        style={{
          backgroundColor: "var(--bg-surface-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4">
          <div>
            <h2
              id="submit-modal-title"
              className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)]"
            >
              New Request
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Choose whether you are requesting a product feature or a database
              data export.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Request Type Selector + Auto-filled Identity */}
        <div className="shrink-0 space-y-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setRequestType("feature");
                setError(null);
              }}
              className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition-all ${
                requestType === "feature"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]/50"
              }`}
            >
              <Lightbulb
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  requestType === "feature"
                    ? "text-[var(--accent-text)]"
                    : "text-[var(--text-muted)]"
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div
                  className={`text-xs font-semibold ${
                    requestType === "feature"
                      ? "text-[var(--accent-text)]"
                      : "text-[var(--text-primary)]"
                  }`}
                >
                  Feature Request
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  New feature or workflow change
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setRequestType("data_export");
                setError(null);
              }}
              className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition-all ${
                requestType === "data_export"
                  ? "border-[var(--committed-text)] bg-[var(--committed-bg)] ring-1 ring-[var(--committed-text)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--committed-border)] hover:bg-[var(--committed-bg)]"
              }`}
            >
              <Database
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  requestType === "data_export"
                    ? "text-[var(--committed-text)]"
                    : "text-[var(--text-muted)]"
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div
                  className={`text-xs font-semibold ${
                    requestType === "data_export"
                      ? "text-[var(--committed-text)]"
                      : "text-[var(--text-primary)]"
                  }`}
                >
                  Data Export Request
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Approved database data extraction
                </div>
              </div>
            </button>
          </div>

          {/* Verified identity bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">
                {activePersona.name}
              </span>
              {activePersona.email && (
                <>
                  <span className="text-[var(--text-muted)]">·</span>
                  <span className="text-[var(--text-muted)]">
                    {activePersona.email}
                  </span>
                </>
              )}
            </div>
            {isProduct ? (
              <select
                value={team}
                onChange={(e) => setTeam(e.target.value as TeamName)}
                aria-label="Requesting department"
                className="h-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                {TEAMS.filter((t) => t !== "Not stated").map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]">
                <Lock className="h-2.5 w-2.5 text-[var(--text-muted)]" />
                {team} department
              </span>
            )}
          </div>
        </div>

        {/* FEATURE REQUEST FORM */}
        {requestType === "feature" ? (
          <form
            onSubmit={handleSubmitFeature}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-bg)] px-3 py-2 text-xs text-[var(--rose-text)]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {onOpenAssistant && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5">
                  <div className="text-[11.5px] text-[var(--accent-text)]">
                    Not sure how to structure it? Let the AI Assistant ask a few
                    quick follow-ups.
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAssistant}
                    className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    <Sparkles className="h-3 w-3" />
                    AI Assistant
                  </button>
                </div>
              )}

              <div data-tour="submit-modal-fields" className="space-y-3.5">
                <div>
                  <label
                    htmlFor="req-title"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Request title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="req-title"
                    type="text"
                    maxLength={180}
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Short summary (e.g. Bulk upload shipping labels)"
                    className="h-10 w-full rounded-lg border px-3 text-sm outline-none focus:border-[var(--accent)]"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label
                    htmlFor="req-problem"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    What problem are you facing that this feature/change would
                    solve? <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="req-problem"
                    rows={3}
                    maxLength={2000}
                    value={problem}
                    onChange={(e) => {
                      setProblem(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Describe the pain point and who experiences it..."
                    className="w-full resize-y rounded-lg border p-3 text-sm outline-none focus:border-[var(--accent)]"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label
                    htmlFor="req-outcome"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    What specific outcome do you expect from this
                    feature/change?{" "}
                    <span className="font-normal text-[var(--text-muted)]">
                      (optional)
                    </span>
                  </label>
                  <textarea
                    id="req-outcome"
                    rows={2}
                    maxLength={2000}
                    value={expectedOutcome}
                    onChange={(e) => {
                      setExpectedOutcome(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="What should be true once this is built?"
                    className="w-full resize-y rounded-lg border p-3 text-sm outline-none focus:border-[var(--accent)]"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label
                    htmlFor="req-similar"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Are there any similar features you&apos;ve seen or used
                    elsewhere that could serve as a model?{" "}
                    <span className="font-normal text-[var(--text-muted)]">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="req-similar"
                    type="text"
                    maxLength={1500}
                    value={similarModel}
                    onChange={(e) => {
                      setSimilarModel(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. Shopify CSV import, Excel template, or 'None'"
                    className="h-10 w-full rounded-lg border px-3 text-sm outline-none focus:border-[var(--accent)]"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label
                    htmlFor="req-consequences"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    What would be the consequences if this feature/change
                    isn&apos;t implemented?{" "}
                    <span className="font-normal text-[var(--text-muted)]">
                      (optional)
                    </span>
                  </label>
                  <textarea
                    id="req-consequences"
                    rows={2}
                    maxLength={2000}
                    value={consequences}
                    onChange={(e) => {
                      setConsequences(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. Manual workarounds continue, delays, reporting errors..."
                    className="w-full resize-y rounded-lg border p-3 text-sm outline-none focus:border-[var(--accent)]"
                    style={inputStyle}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="req-timeline"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Requested timeline{" "}
                      <span className="font-normal text-[var(--text-muted)]">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="req-timeline"
                      type="date"
                      value={requestedTimeline}
                      onChange={(e) => {
                        setRequestedTimeline(e.target.value);
                        if (error) setError(null);
                      }}
                      className="h-9 w-full rounded-lg border px-3 text-xs outline-none focus:border-[var(--accent)]"
                      style={inputStyle}
                    />
                    <p className="mt-1 text-[10.5px] text-[var(--text-muted)]">
                      Target date you need this by — helps Product prioritize
                      (not a committed date).
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="req-timeline-note"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Timeline context (optional)
                    </label>
                    <input
                      id="req-timeline-note"
                      type="text"
                      maxLength={200}
                      value={requestedTimelineNote}
                      onChange={(e) => setRequestedTimelineNote(e.target.value)}
                      placeholder="e.g. Before Q1 audit or harvest season"
                      className="h-9 w-full rounded-lg border px-3 text-xs outline-none focus:border-[var(--accent)]"
                      style={inputStyle}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="req-priority"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Priority (optional)
                    </label>
                    <select
                      id="req-priority"
                      value={priority}
                      onChange={(e) =>
                        setPriority(e.target.value as PriorityLevel)
                      }
                      className="h-9 w-full rounded-lg border px-3 text-xs outline-none focus:border-[var(--accent)]"
                      style={inputStyle}
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  {isProduct && (
                    <div>
                      <label
                        htmlFor="req-requester-name"
                        className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Requester name
                      </label>
                      <input
                        id="req-requester-name"
                        type="text"
                        value={requesterName}
                        onChange={(e) => setRequesterName(e.target.value)}
                        className="h-9 w-full rounded-lg border px-3 text-xs outline-none focus:border-[var(--accent)]"
                        style={inputStyle}
                      />
                    </div>
                  )}
                </div>

                {/* Compliance flag / PM screening */}
                <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={flagCompliance}
                      onChange={(e) => {
                        setFlagCompliance(e.target.checked);
                        if (e.target.checked) setComplianceScreened(true);
                      }}
                      className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)]"
                    />
                    <span>
                      <span className="font-medium">
                        Flag for compliance screening
                      </span>
                      <span className="block text-[11px] text-[var(--text-muted)]">
                        Tick if this involves payments, personal/farmer data, or
                        external sharing.
                      </span>
                    </span>
                  </label>
                  {flagCompliance && (
                    <input
                      type="text"
                      value={complianceNote}
                      onChange={(e) => setComplianceNote(e.target.value)}
                      placeholder="Brief note on the compliance or privacy consideration..."
                      className="h-9 w-full rounded-lg border px-3 text-xs outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-hairline)",
                        color: "var(--text-primary)",
                      }}
                    />
                  )}
                  {isProduct && !flagCompliance && (
                    <label className="flex cursor-pointer items-center gap-2.5 border-t border-[var(--border-hairline)] pt-2 text-xs text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={complianceScreened}
                        onChange={(e) =>
                          setComplianceScreened(e.target.checked)
                        }
                        className="h-4 w-4 rounded accent-[var(--accent)]"
                      />
                      <span>
                        I have screened this request — no compliance impact.
                      </span>
                    </label>
                  )}
                </div>

                {renderAttachmentPicker()}
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3">
              <button
                type="button"
                onClick={onClose}
                className="h-9 cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-tour="submit-request-btn"
                disabled={submitting}
                className="h-9 cursor-pointer rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Submit Feature Request"}
              </button>
            </div>
          </form>
        ) : (
          /* DATA EXPORT REQUEST 3-STEP WIZARD */
          <form
            onSubmit={handleSubmitDataExport}
            className="flex min-h-0 flex-1 flex-col"
          >
            {/* 3-Step Indicator */}
            <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-2.5 text-[11px]">
              {[
                { n: 1 as const, label: "1. Purpose" },
                { n: 2 as const, label: "2. Data & Dates" },
                { n: 3 as const, label: "3. Confidentiality" },
              ].map((s) => {
                const active = exportStep === s.n;
                const done = exportStep > s.n;
                return (
                  <button
                    key={s.n}
                    type="button"
                    onClick={() => {
                      if (s.n < exportStep) {
                        setExportStep(s.n);
                        setError(null);
                      } else if (s.n === 2 && validateExportStep(1)) {
                        setExportStep(2);
                      } else if (
                        s.n === 3 &&
                        validateExportStep(1) &&
                        validateExportStep(2)
                      ) {
                        setExportStep(3);
                      }
                    }}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition-colors ${
                      active
                        ? "bg-[var(--committed-text)] text-white"
                        : done
                          ? "bg-[var(--committed-bg)] text-[var(--committed-text)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {done && <Check className="h-3 w-3" />}
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-bg)] px-3 py-2 text-xs text-[var(--rose-text)]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {exportStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="export-title"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Short title (optional)
                    </label>
                    <input
                      id="export-title"
                      type="text"
                      maxLength={180}
                      value={exportTitle}
                      onChange={(e) => setExportTitle(e.target.value)}
                      placeholder={autoExportTitlePreview}
                      className="h-10 w-full rounded-lg border px-3 text-sm outline-none focus:border-teal-600"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
                      Purpose <span className="text-rose-500">*</span>
                      <span className="ml-1.5 text-[11px] font-normal text-[var(--text-muted)]">
                        Clearly explain why you need this data and how it will
                        be used.
                      </span>
                    </div>
                    <div className="space-y-2">
                      {DATA_EXPORT_PURPOSES.map((p) => (
                        <label
                          key={p}
                          className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                        >
                          <input
                            type="checkbox"
                            checked={purposes.includes(p)}
                            onChange={() =>
                              toggleItem(purposes, setPurposes, p)
                            }
                            className="h-4 w-4 rounded accent-teal-600"
                          />
                          <span>{p}</span>
                        </label>
                      ))}
                      <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2">
                        <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-primary)]">
                          <input
                            type="checkbox"
                            checked={purposeOtherChecked}
                            onChange={(e) => {
                              setPurposeOtherChecked(e.target.checked);
                              if (error) setError(null);
                            }}
                            className="h-4 w-4 rounded accent-teal-600"
                          />
                          <span>Other</span>
                        </label>
                        {purposeOtherChecked && (
                          <input
                            type="text"
                            value={purposeOtherText}
                            onChange={(e) =>
                              setPurposeOtherText(e.target.value)
                            }
                            placeholder="Specify purpose..."
                            className="mt-2 h-8 w-full rounded-md border px-2.5 text-xs outline-none focus:border-teal-600"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-hairline)",
                              color: "var(--text-primary)",
                            }}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="export-justification"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Business Justification{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      id="export-justification"
                      rows={3}
                      maxLength={2000}
                      value={businessJustification}
                      onChange={(e) => {
                        setBusinessJustification(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Explain the business need and decision this export supports..."
                      className="w-full resize-y rounded-lg border p-3 text-sm outline-none focus:border-teal-600"
                      style={inputStyle}
                    />
                  </div>
                </div>
              )}

              {exportStep === 2 && (
                <div className="space-y-4">
                  <div>
                    <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
                      Type of Data <span className="text-rose-500">*</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {DATA_EXPORT_TYPES.map((dt) => (
                        <label
                          key={dt}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                        >
                          <input
                            type="checkbox"
                            checked={dataTypes.includes(dt)}
                            onChange={() =>
                              toggleItem(dataTypes, setDataTypes, dt)
                            }
                            className="h-4 w-4 rounded accent-teal-600"
                          />
                          <span>{dt}</span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={dataTypeOtherChecked}
                          onChange={(e) => {
                            setDataTypeOtherChecked(e.target.checked);
                            if (error) setError(null);
                          }}
                          className="h-4 w-4 rounded accent-teal-600"
                        />
                        <span>Other</span>
                      </label>
                      {dataTypeOtherChecked && (
                        <input
                          type="text"
                          value={dataTypeOtherText}
                          onChange={(e) => setDataTypeOtherText(e.target.value)}
                          placeholder="Specify data type..."
                          className="mt-2 h-8 w-full rounded-md border px-2.5 text-xs outline-none focus:border-teal-600"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-hairline)",
                            color: "var(--text-primary)",
                          }}
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
                      Data Format Needed{" "}
                      <span className="text-rose-500">*</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {DATA_EXPORT_FORMATS.map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            setDataFormat(fmt);
                            if (error) setError(null);
                          }}
                          className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            dataFormat === fmt
                              ? "border-[var(--committed-text)] bg-[var(--committed-bg)] text-[var(--committed-text)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--committed-border)] hover:bg-[var(--committed-bg)]"
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                    {dataFormat === "Other" && (
                      <input
                        type="text"
                        value={dataFormatOtherText}
                        onChange={(e) => setDataFormatOtherText(e.target.value)}
                        placeholder="Specify format (e.g. GeoJSON, Parquet)..."
                        className="mt-2 h-9 w-full rounded-lg border px-3 text-xs outline-none focus:border-teal-600"
                        style={inputStyle}
                      />
                    )}
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
                      <span>
                        Priority <span className="text-rose-500">*</span>
                      </span>
                      <span className="text-[11px] font-normal text-[var(--text-muted)]">
                        1 = Very high · 5 = Very low
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      {([1, 2, 3, 4, 5] as const).map((level) => (
                        <button
                          key={level}
                          type="button"
                          onClick={() => setPriorityScale(level)}
                          className={`flex cursor-pointer flex-col items-center rounded-lg border py-2 text-center transition-colors ${
                            priorityScale === level
                              ? "border-[var(--committed-text)] bg-[var(--committed-bg)] text-[var(--committed-text)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--committed-border)] hover:bg-[var(--committed-bg)]"
                          }`}
                        >
                          <span className="font-mono text-sm font-bold">
                            {level}
                          </span>
                          <span className="text-[10px]">
                            {PRIORITY_SCALE_LABELS[level]}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="export-pref-date"
                        className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Preferred due date{" "}
                        <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="export-pref-date"
                        type="date"
                        value={preferredDueDate}
                        onChange={(e) => {
                          setPreferredDueDate(e.target.value);
                          if (error) setError(null);
                        }}
                        className="h-9 w-full rounded-lg border px-3 text-xs outline-none focus:border-teal-600"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="export-ult-date"
                        className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Ultimate due date{" "}
                        <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="export-ult-date"
                        type="date"
                        min={preferredDueDate || undefined}
                        value={ultimateDueDate}
                        onChange={(e) => {
                          setUltimateDueDate(e.target.value);
                          if (error) setError(null);
                        }}
                        className="h-9 w-full rounded-lg border px-3 text-xs outline-none focus:border-teal-600"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="export-more-details"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      More details (optional)
                    </label>
                    <textarea
                      id="export-more-details"
                      rows={2}
                      maxLength={2000}
                      value={moreDetails}
                      onChange={(e) => setMoreDetails(e.target.value)}
                      placeholder="Specific date range, columns, filters, regions, etc."
                      className="w-full resize-y rounded-lg border p-3 text-sm outline-none focus:border-teal-600"
                      style={inputStyle}
                    />
                  </div>

                  {renderAttachmentPicker()}
                </div>
              )}

              {exportStep === 3 && (
                <div className="space-y-3">
                  <div
                    className="flex items-start gap-2.5 rounded-xl border p-3 text-xs"
                    style={{
                      backgroundColor: "var(--amber-bg)",
                      borderColor: "var(--amber-border)",
                      color: "var(--amber-text)",
                    }}
                  >
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <div className="font-semibold">
                        Data Sensitivity &amp; Confidentiality ({ackCount} / 4)
                      </div>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        All four acknowledgements are required. This export
                        request will automatically be routed for PM compliance
                        screening.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {CONFIDENTIALITY_ITEMS.map((item) => (
                      <label
                        key={item.key}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-xs transition-colors ${
                          ack[item.key]
                            ? "border-[var(--committed-text)] bg-[var(--committed-bg)] text-[var(--text-primary)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--committed-border)] hover:bg-[var(--committed-bg)]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={ack[item.key]}
                          onChange={(e) => {
                            setAck((prev) => ({
                              ...prev,
                              [item.key]: e.target.checked,
                            }));
                            if (error) setError(null);
                          }}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-teal-600"
                        />
                        <div>
                          <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                            {item.label} *
                          </div>
                          <div className="mt-0.5 leading-[18px]">
                            {item.text}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3">
              <div>
                {exportStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setExportStep((s) => (s === 3 ? 2 : 1));
                      setError(null);
                    }}
                    className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-9 cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {exportStep < 3 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (exportStep !== 3 && validateExportStep(exportStep)) {
                      setExportStep((s) => (s === 1 ? 2 : 3));
                    }
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[var(--committed-text)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting || !allAckChecked}
                  className="h-9 cursor-pointer rounded-lg bg-[var(--committed-text)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Submit Data Export Request"}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
