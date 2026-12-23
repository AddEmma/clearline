"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Send,
  X,
} from "lucide-react";
import {
  buildUpdateDigest,
  type DigestFormat,
  type DigestWindowDays,
} from "@/lib/digest";
import { TEAMS, type Persona, type RequestRecord, type TeamName } from "@/lib/types";

interface DigestModalProps {
  open: boolean;
  onClose: () => void;
  requests: RequestRecord[];
  today: string;
  activePersona: Persona;
}

type WindowPreset = "7" | "14" | "30" | "365" | "custom";

function subtractDaysIso(isoDate: string, days: number): string {
  const m = isoDate.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

export function DigestModal({
  open,
  onClose,
  requests,
  today,
  activePersona,
}: DigestModalProps) {
  const [team, setTeam] = useState<"All" | TeamName>("All");
  const [windowPreset, setWindowPreset] = useState<WindowPreset>("7");
  const [customFrom, setCustomFrom] = useState<string>(() =>
    subtractDaysIso(today, 7)
  );
  const [customTo, setCustomTo] = useState<string>(today);
  const [format, setFormat] = useState<DigestFormat>("email");
  const [copied, setCopied] = useState(false);
  const [webhookConfigured, setWebhookConfigured] = useState(false);
  const [isDemo, setIsDemo] = useState(activePersona.id.startsWith("demo-"));
  const [sending, setSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const isProduct = activePersona.role === "product";

  useEffect(() => {
    if (!open) return;
    setStatusMessage(null);
    setCopied(false);
    fetch("/api/digest", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setWebhookConfigured(Boolean(data.webhookConfigured));
        setIsDemo(Boolean(data.isDemo));
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const windowDays: DigestWindowDays =
    windowPreset === "custom" ? 7 : (Number(windowPreset) as DigestWindowDays);
  const fromDate = windowPreset === "custom" ? customFrom : undefined;
  const toDate = windowPreset === "custom" ? customTo : undefined;

  const digest = useMemo(
    () =>
      buildUpdateDigest(requests, {
        team,
        windowDays,
        fromDate,
        toDate,
        today,
        format,
        origin: typeof window !== "undefined" ? window.location.origin : undefined,
      }),
    [requests, team, windowDays, fromDate, toDate, today, format]
  );

  if (!open) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(digest.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatusMessage({
        kind: "error",
        text: "Could not copy to clipboard. Please copy the text manually.",
      });
    }
  }

  function handleDownload() {
    const mdDigest = buildUpdateDigest(requests, {
      team,
      windowDays,
      fromDate,
      toDate,
      today,
      format: "markdown",
      origin: typeof window !== "undefined" ? window.location.origin : undefined,
    });
    const blob = new Blob([mdDigest.body], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vitara-requests-digest-${team.toLowerCase()}-${today}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleSendWebhook() {
    setSending(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/digest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team,
          windowDays,
          ...(fromDate ? { fromDate } : {}),
          ...(toDate ? { toDate } : {}),
          format,
          origin: typeof window !== "undefined" ? window.location.origin : undefined,
          sendWebhook: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMessage({
          kind: "error",
          text: data?.error || "Could not send digest to webhook.",
        });
        return;
      }
      setStatusMessage({
        kind: "success",
        text:
          data?.message ||
          (data?.simulated
            ? "Demo mode: webhook delivery simulated."
            : "Weekly digest sent to webhook."),
      });
    } catch {
      setStatusMessage({
        kind: "error",
        text: "Network error while sending digest.",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-contain p-4"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="digest-modal-title"
    >
      <div
        className="animate-scale-in flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)]"
        style={{ boxShadow: "var(--shadow-popover)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="digest-modal-title"
                className="font-display text-base font-semibold text-[var(--text-primary)]"
              >
                Weekly Update Digest
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Share shipped releases, priority shifts, active commitments, and upcoming reviews.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close digest modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
          {/* Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="digest-team"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Department scope
              </label>
              <select
                id="digest-team"
                value={team}
                onChange={(e) => setTeam(e.target.value as "All" | TeamName)}
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                <option value="All">All departments</option>
                {TEAMS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="digest-window"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Timeframe
              </label>
              <select
                id="digest-window"
                value={windowPreset}
                onChange={(e) =>
                  setWindowPreset(e.target.value as WindowPreset)
                }
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                <option value="7">Last 7 days</option>
                <option value="14">Last 14 days</option>
                <option value="30">Last 30 days</option>
                <option value="365">All time</option>
                <option value="custom">Custom date range...</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="digest-format"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Format
              </label>
              <select
                id="digest-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as DigestFormat)}
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                <option value="email">Email / Plain text</option>
                <option value="markdown">Markdown / Teams</option>
              </select>
            </div>
          </div>

          {windowPreset === "custom" && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="digest-from-date"
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  From date
                </label>
                <input
                  id="digest-from-date"
                  type="date"
                  value={customFrom}
                  onChange={(e) => {
                    const nextFrom = e.target.value;
                    setCustomFrom(nextFrom);
                    if (nextFrom && customTo && customTo < nextFrom) {
                      setCustomTo(nextFrom);
                    }
                  }}
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label
                  htmlFor="digest-to-date"
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  To date
                </label>
                <input
                  id="digest-to-date"
                  type="date"
                  min={customFrom || undefined}
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
          )}

          {/* Summary chips */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              title="Requests marked Done / Live in this timeframe"
              className={`rounded-full border px-2.5 py-0.5 ${
                digest.stats.shipped > 0
                  ? "border-[var(--committed-border)] bg-[var(--committed-bg)] font-semibold text-[var(--committed-text)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] font-medium text-[var(--text-muted)]"
              }`}
            >
              {digest.stats.shipped} shipped
            </span>
            <span
              title="Requests whose delivery date or priority moved in this timeframe"
              className={`rounded-full border px-2.5 py-0.5 ${
                digest.stats.shifted > 0
                  ? "border-[var(--amber-border)] bg-[var(--amber-bg)] font-semibold text-[var(--amber-text)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] font-medium text-[var(--text-muted)]"
              }`}
            >
              {digest.stats.shifted} shifted
            </span>
            <span
              title="Planned or In progress requests right now"
              className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-medium text-[var(--text-secondary)]"
            >
              {digest.stats.active} active
            </span>
            <span
              title="Open requests missing a review date or past their target date"
              className={`rounded-full border px-2.5 py-0.5 ${
                digest.stats.needsAttention > 0
                  ? "border-[var(--amber-border)] bg-[var(--amber-bg)] font-semibold text-[var(--amber-text)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] font-medium text-[var(--text-muted)]"
              }`}
            >
              {digest.stats.needsAttention} need update
            </span>
            <span
              title="Unscheduled open requests with a future next review date"
              className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-medium text-[var(--text-secondary)]"
            >
              {digest.stats.upcomingReviews} upcoming reviews
            </span>
          </div>

          {statusMessage && (
            <div
              role="status"
              className="rounded-lg border px-3 py-2 text-xs leading-[17px]"
              style={
                statusMessage.kind === "success"
                  ? {
                      backgroundColor: "var(--committed-bg)",
                      borderColor: "var(--committed-border)",
                      color: "var(--committed-text)",
                    }
                  : {
                      backgroundColor: "var(--rose-bg)",
                      borderColor: "var(--rose-border)",
                      color: "var(--rose-text)",
                    }
              }
            >
              {statusMessage.text}
            </div>
          )}

          {/* Preview */}
          <div>
            <label
              htmlFor="digest-preview"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
            >
              Preview
            </label>
            <textarea
              id="digest-preview"
              readOnly
              rows={13}
              value={digest.body}
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 font-mono text-[11.5px] leading-[18px] text-[var(--text-primary)] outline-none"
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-3.5">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download .md</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:brightness-95"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy digest</span>
                </>
              )}
            </button>

            {isProduct && (isDemo || webhookConfigured) && (
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSendWebhook()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-95 disabled:opacity-60"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {sending
                    ? "Sending..."
                    : isDemo
                      ? "Simulate webhook"
                      : "Send to webhook"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
