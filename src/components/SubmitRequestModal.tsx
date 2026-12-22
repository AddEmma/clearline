"use client";

import { useEffect, useState } from "react";
import { Check, Info, Lock, Sparkles, X } from "lucide-react";
import {
  PRIORITIES,
  TEAMS,
  type Persona,
  type PriorityLevel,
  type RequestRecord,
  type TeamName,
} from "@/lib/types";

export interface SubmitRequestDemoDraft {
  title: string;
  problem: string;
  activeField?: "title" | "problem" | "submit" | null;
  submittedPreview?: boolean;
}

interface SubmitRequestModalProps {
  open: boolean;
  onClose: () => void;
  activePersona: Persona;
  onCreated: (created: RequestRecord) => void;
  onOpenAssistant?: () => void;
  demoDraft?: SubmitRequestDemoDraft | null;
}

export function SubmitRequestModal({
  open,
  onClose,
  activePersona,
  onCreated,
  onOpenAssistant,
  demoDraft = null,
}: SubmitRequestModalProps) {
  const defaultTeam: TeamName = TEAMS.includes(activePersona.team as TeamName)
    ? (activePersona.team as TeamName)
    : "Ops";

  const isProduct = activePersona.role === "product";
  const [title, setTitle] = useState("");
  const [problem, setProblem] = useState("");
  const [team, setTeam] = useState<TeamName>(defaultTeam);
  const [requesterName, setRequesterName] = useState(activePersona.name);
  const [priority, setPriority] = useState<PriorityLevel>("Not yet assigned");
  const [flagCompliance, setFlagCompliance] = useState(false);
  const [complianceNote, setComplianceNote] = useState("");
  const [complianceScreened, setComplianceScreened] = useState(false);
  const [complianceTouched, setComplianceTouched] = useState(false);
  const [titleTouched, setTitleTouched] = useState(false);
  const [problemTouched, setProblemTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle("");
      setProblem("");
      setTeam(
        TEAMS.includes(activePersona.team as TeamName)
          ? (activePersona.team as TeamName)
          : "Ops"
      );
      setRequesterName(activePersona.name);
      setPriority("Not yet assigned");
      setFlagCompliance(false);
      setComplianceNote("");
      setComplianceScreened(false);
      setComplianceTouched(false);
      setTitleTouched(false);
      setProblemTouched(false);
      setError(null);
    }
  }, [open, activePersona]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const displayTitle = demoDraft ? demoDraft.title : title;
  const displayProblem = demoDraft ? demoDraft.problem : problem;
  const titleTrimmed = displayTitle.trim();
  const problemTrimmed = displayProblem.trim();
  const titleValid = titleTrimmed.length >= 4;
  const problemValid = problemTrimmed.length >= 10;
  const pmComplianceValid = !isProduct || flagCompliance || complianceScreened;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (demoDraft) return;
    setTitleTouched(true);
    setProblemTouched(true);
    setComplianceTouched(true);
    setError(null);

    if (!titleValid) {
      setError("Please enter a concise title (at least 4 characters).");
      return;
    }
    if (!problemValid) {
      setError(
        "Please describe the problem or need in at least 10 characters."
      );
      return;
    }
    if (!pmComplianceValid) {
      setError(
        "Please complete the compliance screening check before submitting."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: titleTrimmed,
          problem: problemTrimmed,
          team,
          requesterName: requesterName.trim() || activePersona.name,
          requesterId: activePersona.id,
          requesterRole: activePersona.roleLabel,
          priority,
          flagCompliance,
          complianceNote: flagCompliance ? complianceNote.trim() : undefined,
          complianceScreened: isProduct
            ? flagCompliance || complianceScreened
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Could not submit request. Please try again.");
        return;
      }
      onCreated(data as RequestRecord);
      onClose();
    } catch {
      setError("Network error while submitting request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-contain p-4"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-request-title"
    >
      <div
        className="animate-scale-in flex max-h-[calc(100vh-2rem)] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: "var(--bg-surface-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex shrink-0 items-start justify-between border-b px-6 py-4"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
          }}
        >
          <div>
            <h2
              id="submit-request-title"
              className="font-display text-lg font-semibold tracking-tight"
              style={{ color: "var(--text-primary)" }}
            >
              New Request
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              Log a business need for Product Team review and tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition hover:bg-[var(--bg-subtle)]"
            style={{
              borderColor: "var(--border-hairline)",
              color: "var(--text-muted)",
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-5">
          <div
            className="flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs leading-[18px]"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent-border)",
              color: "var(--accent-text)",
            }}
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Your request will enter <strong>Submitted</strong> for the next
              weekly Product Team review. Timing is added once the request has
              been assessed.
            </span>
          </div>

          {onOpenAssistant && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span>Not sure how to frame it?</span>
              </div>
              <button
                type="button"
                onClick={onOpenAssistant}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--accent-border)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-soft)]"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Use AI Assistant</span>
              </button>
            </div>
          )}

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

          {/* What do you need? */}
          <fieldset data-tour="submit-modal-fields" className="space-y-3">
            <legend
              className="text-[11px] font-semibold uppercase tracking-[0.07em]"
              style={{ color: "var(--text-muted)" }}
            >
              What do you need?
            </legend>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="req-title"
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Title
                </label>
                <span
                  className="text-[11px] tabular-nums"
                  style={{
                    color: titleValid
                      ? "var(--committed-text)"
                      : "var(--text-muted)",
                  }}
                >
                  {titleTrimmed.length}/180
                </span>
              </div>
              <input
                id="req-title"
                type="text"
                maxLength={180}
                value={displayTitle}
                readOnly={Boolean(demoDraft)}
                onBlur={() => setTitleTouched(true)}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g., Download monthly delivery summary as a spreadsheet"
                className={`h-10 w-full rounded-lg border px-3 text-sm outline-none transition-shadow ${
                  demoDraft?.activeField === "title"
                    ? "ring-2 ring-[var(--accent)]/40"
                    : ""
                }`}
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor:
                    demoDraft?.activeField === "title"
                      ? "var(--accent)"
                      : titleTouched && !titleValid
                        ? "var(--rose-border)"
                        : titleValid
                          ? "var(--committed-border)"
                          : "var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              />
              {titleTouched && !titleValid && (
                <p
                  className="mt-1 text-xs"
                  style={{ color: "var(--rose-text)" }}
                >
                  Enter at least 4 characters for the title.
                </p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="req-problem"
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Problem or need
                </label>
                <span
                  className="text-[11px] tabular-nums"
                  style={{
                    color: problemValid
                      ? "var(--committed-text)"
                      : "var(--text-muted)",
                  }}
                >
                  {problemValid
                    ? `${problemTrimmed.length} chars`
                    : `${problemTrimmed.length}/10 min`}
                </span>
              </div>
              <textarea
                id="req-problem"
                rows={3}
                value={displayProblem}
                readOnly={Boolean(demoDraft)}
                onBlur={() => setProblemTouched(true)}
                onChange={(e) => {
                  setProblem(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Explain what happens today, who it affects, and why it matters."
                className={`w-full rounded-lg border px-3 py-2 text-sm outline-none transition-shadow ${
                  demoDraft?.activeField === "problem"
                    ? "ring-2 ring-[var(--accent)]/40"
                    : ""
                }`}
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor:
                    demoDraft?.activeField === "problem"
                      ? "var(--accent)"
                      : problemTouched && !problemValid
                        ? "var(--rose-border)"
                        : problemValid
                          ? "var(--committed-border)"
                          : "var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              />
              {problemTouched && !problemValid && (
                <p
                  className="mt-1 text-xs"
                  style={{ color: "var(--rose-text)" }}
                >
                  Add a brief description (at least 10 characters).
                </p>
              )}
            </div>
          </fieldset>

          {/* Department & ownership */}
          <fieldset className="space-y-3">
            <legend
              className="text-[11px] font-semibold uppercase tracking-[0.07em]"
              style={{ color: "var(--text-muted)" }}
            >
              Department & ownership
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="req-team"
                  className="mb-1.5 block text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Requesting department
                </label>
                {activePersona.role !== "product" &&
                TEAMS.includes(activePersona.team as TeamName) ? (
                  <div
                    id="req-team"
                    className="flex h-10 w-full items-center justify-between rounded-lg border px-3 text-sm"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-hairline)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Lock
                        className="h-3.5 w-3.5 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                      <span>{team}</span>
                    </span>
                    <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                      Your department
                    </span>
                  </div>
                ) : (
                  <select
                    id="req-team"
                    value={team}
                    onChange={(e) => setTeam(e.target.value as TeamName)}
                    className="h-10 w-full cursor-pointer rounded-lg border px-3 py-0 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-hairline)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {TEAMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label
                  htmlFor="req-requester"
                  className="mb-1.5 block text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Requester name
                </label>
                <input
                  id="req-requester"
                  type="text"
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  className="h-10 w-full rounded-lg border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-hairline)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="req-priority"
                className="mb-1.5 block text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Suggested priority{" "}
                <span style={{ color: "var(--text-muted)" }}>(optional)</span>
              </label>
              <select
                id="req-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="h-10 w-full cursor-pointer rounded-lg border px-3 py-0 text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>

          {/* Compliance screening */}
          <fieldset
            className="rounded-xl border p-3.5"
            style={{
              backgroundColor:
                isProduct && complianceTouched && !pmComplianceValid
                  ? "var(--rose-bg)"
                  : "var(--bg-subtle)",
              borderColor:
                isProduct && complianceTouched && !pmComplianceValid
                  ? "var(--rose-border)"
                  : "var(--border-hairline)",
            }}
          >
            <legend
              className="px-1 text-[11px] font-semibold uppercase tracking-[0.07em]"
              style={{ color: "var(--text-muted)" }}
            >
              {isProduct
                ? "Compliance screening (required for PM)"
                : "Compliance & policy check (optional)"}
            </legend>
            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-[18px]">
              <input
                type="checkbox"
                checked={flagCompliance}
                onChange={(e) => {
                  setFlagCompliance(e.target.checked);
                  if (e.target.checked) {
                    setComplianceScreened(true);
                    if (error) setError(null);
                  }
                }}
                className="mt-0.5 h-4 w-4 rounded accent-[#4f46e5]"
              />
              <span className="block">
                <span
                  className="block font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Needs a compliance or policy check before release
                </span>
                <span
                  className="mt-0.5 block text-[11px] leading-4"
                  style={{ color: "var(--text-muted)" }}
                >
                  Tick this if it involves payments, financial approvals,
                  personal/farmer data, legal rules, or sharing data outside
                  Vitara.
                </span>
              </span>
            </label>
            {isProduct && !flagCompliance && (
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 border-t border-[var(--border-hairline)] pt-3 text-xs leading-[18px]">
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
                    className="block font-medium"
                    style={{
                      color:
                        complianceTouched && !pmComplianceValid
                          ? "var(--rose-text)"
                          : "var(--text-primary)",
                    }}
                  >
                    I have screened this request and confirmed it has no
                    compliance or policy impact
                  </span>
                </span>
              </label>
            )}
            {isProduct && complianceTouched && !pmComplianceValid && (
              <p
                className="mt-1.5 pl-6 text-[11px] font-medium"
                style={{ color: "var(--rose-text)" }}
              >
                Please confirm compliance screening or flag it for review before
                submitting.
              </p>
            )}
            {flagCompliance && (
              <textarea
                rows={2}
                value={complianceNote}
                onChange={(e) => setComplianceNote(e.target.value)}
                placeholder="Briefly mention what needs review — e.g. payment rules, sensitive data, or external sharing (optional)..."
                className="mt-2.5 w-full rounded-lg border px-3 py-2 text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              />
            )}
          </fieldset>

          </div>

          <div
            className="flex shrink-0 items-center justify-end gap-2.5 border-t px-6 py-4"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-hairline)",
            }}
          >
            <button
              type="button"
              onClick={onClose}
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
              data-tour="submit-request-btn"
              disabled={submitting}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-5 text-xs font-semibold transition-all hover:opacity-95 disabled:opacity-60 ${
                demoDraft?.activeField === "submit" && !demoDraft?.submittedPreview
                  ? "ring-2 ring-[var(--accent)]/45 ring-offset-2 ring-offset-[var(--bg-surface)]"
                  : ""
              }`}
              style={
                demoDraft?.submittedPreview
                  ? {
                      backgroundColor: "#059669",
                      color: "#ffffff",
                    }
                  : {
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }
              }
            >
              {demoDraft?.submittedPreview ? (
                <>
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                  <span>Logged as Submitted</span>
                </>
              ) : submitting ? (
                "Submitting..."
              ) : (
                "Submit request"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
