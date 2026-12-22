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
import { canViewAllTeams } from "@/lib/rules";
import { TEAMS, type Persona, type RequestRecord, type TeamName } from "@/lib/types";

interface UpdateDigestModalProps {
  open: boolean;
  onClose: () => void;
  requests: RequestRecord[];
  today: string;
  activePersona: Persona;
  onToast: (msg: string) => void;
}

const FORMAT_TABS: Array<{ id: DigestFormat; label: string }> = [
  { id: "slack", label: "Slack / Teams" },
  { id: "email", label: "Email" },
  { id: "markdown", label: "Markdown" },
];

const WINDOW_OPTIONS: Array<{ value: DigestWindowDays; label: string }> = [
  { value: 7, label: "Last 7 days" },
  { value: 14, label: "Last 14 days" },
  { value: 30, label: "Last 30 days" },
  { value: 365, label: "All time" },
];

export function UpdateDigestModal({
  open,
  onClose,
  requests,
  today,
  activePersona,
  onToast,
}: UpdateDigestModalProps) {
  const canSeeAll = canViewAllTeams(activePersona.role);
  const [team, setTeam] = useState<"All" | TeamName>(
    canSeeAll ? "All" : (activePersona.team as TeamName)
  );
  const [windowDays, setWindowDays] = useState<DigestWindowDays>(30);
  const [format, setFormat] = useState<DigestFormat>("slack");
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<{
    configured: boolean;
    demoMode: boolean;
    host: string | null;
  } | null>(null);
  const [sendFeedback, setSendFeedback] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setTeam(canSeeAll ? "All" : (activePersona.team as TeamName));
    setCopied(false);
    setSendFeedback(null);

    fetch("/api/digest/send", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.configured === "boolean") {
          setWebhookStatus({
            configured: data.configured,
            demoMode: Boolean(data.demoMode),
            host: data.host ?? null,
          });
        }
      })
      .catch(() => {
        // non-fatal
      });
  }, [open, canSeeAll, activePersona.team]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const origin =
    typeof window !== "undefined" ? window.location.origin : undefined;

  const digest = useMemo(
    () =>
      buildUpdateDigest(requests, {
        team,
        windowDays,
        today,
        format,
        origin,
      }),
    [requests, team, windowDays, today, format, origin]
  );

  if (!open) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(digest.body);
      setCopied(true);
      onToast("Update digest copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast("Could not copy to clipboard. Please select and copy manually.");
    }
  }

  function handleDownload() {
    const md = buildUpdateDigest(requests, {
      team,
      windowDays,
      today,
      format: "markdown",
      origin,
    });
    const blob = new Blob([md.body], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const teamSlug = team.toLowerCase().replace(/\s+/g, "-");
    a.href = url;
    a.download = `clearline-digest-${teamSlug}-${today}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast("Downloaded Markdown digest.");
  }

  async function handleSendWebhook() {
    setSending(true);
    setSendFeedback(null);
    try {
      const res = await fetch("/api/digest/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: digest.subject,
          text: digest.body,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setSendFeedback({
          tone: "error",
          text: data?.error || "Webhook delivery failed.",
        });
        return;
      }
      setSendFeedback({
        tone: "ok",
        text: data.message || "Digest sent.",
      });
      onToast(
        data.simulated
          ? "Demo mode: webhook delivery simulated."
          : "Digest sent to configured webhook."
      );
    } catch {
      setSendFeedback({
        tone: "error",
        text: "Network error while sending digest.",
      });
    } finally {
      setSending(false);
    }
  }

  const canSendWebhook = Boolean(
    webhookStatus?.demoMode || webhookStatus?.configured
  );

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center p-4 overscroll-contain"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="digest-modal-title"
    >
      <div
        data-tour="digest-modal"
        className="animate-scale-in flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: "var(--bg-surface-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-4"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="digest-modal-title"
                className="font-display text-base font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Weekly Update Digest
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Share clear status updates with your team without manual follow-ups.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close digest modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls */}
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b px-5 py-3"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-hairline)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={team}
              disabled={!canSeeAll}
              onChange={(e) => setTeam(e.target.value as "All" | TeamName)}
              aria-label="Digest team scope"
              className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none disabled:opacity-70"
            >
              {canSeeAll && <option value="All">Team: All</option>}
              {TEAMS.filter((t) => canSeeAll || t === activePersona.team).map(
                (t) => (
                  <option key={t} value={t}>
                    Team: {t}
                  </option>
                )
              )}
            </select>

            <select
              value={windowDays}
              onChange={(e) =>
                setWindowDays(Number(e.target.value) as DigestWindowDays)
              }
              aria-label="Digest timeframe"
              className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none"
            >
              {WINDOW_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div
            role="tablist"
            aria-label="Digest format"
            className="inline-flex rounded-lg border p-0.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-hairline)",
            }}
          >
            {FORMAT_TABS.map((tab) => {
              const active = format === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFormat(tab.id)}
                  className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Summary Strip */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--border-hairline)] px-5 py-2.5 text-[11px]">
          <span
            className="rounded-full border px-2 py-0.5 font-semibold"
            style={{
              backgroundColor: "var(--committed-bg)",
              borderColor: "var(--committed-border)",
              color: "var(--committed-text)",
            }}
          >
            {digest.stats.shipped} shipped
          </span>
          <span
            className="rounded-full border px-2 py-0.5 font-semibold"
            style={{
              backgroundColor: "var(--amber-bg)",
              borderColor: "var(--amber-border)",
              color: "var(--amber-text)",
            }}
          >
            {digest.stats.shifted} shifted
          </span>
          <span
            className="rounded-full border px-2 py-0.5 font-semibold"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent-border)",
              color: "var(--accent-text)",
            }}
          >
            {digest.stats.active} active
          </span>
          <span
            className="rounded-full border px-2 py-0.5 font-medium"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
              color: "var(--text-secondary)",
            }}
          >
            {digest.stats.needsAttention} needs attention ·{" "}
            {digest.stats.upcomingReviews} reviews
          </span>
        </div>

        {/* Preview */}
        <div className="board-scroll flex-1 overflow-y-auto px-5 py-4">
          <pre
            className="whitespace-pre-wrap break-words rounded-xl border p-4 font-mono text-xs leading-[19px]"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-hairline)",
              color: "var(--text-primary)",
            }}
          >
            {digest.body}
          </pre>

          {sendFeedback && (
            <div
              className="mt-3 rounded-lg border px-3 py-2 text-xs font-medium"
              style={
                sendFeedback.tone === "ok"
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
              {sendFeedback.text}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t px-5 py-3.5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download .md</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSendWebhook()}
              disabled={sending || !canSendWebhook}
              title={
                webhookStatus?.demoMode
                  ? "Simulate posting this digest to a Slack/Teams webhook"
                  : webhookStatus?.configured
                    ? `Post to ${webhookStatus.host ?? "configured webhook"}`
                    : "Set DIGEST_WEBHOOK_URL in .env.local to enable webhook posting"
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {webhookStatus?.demoMode
                  ? "Send to Webhook (Demo)"
                  : "Send to Webhook"}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm transition-all hover:bg-[var(--accent-hover)]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Digest</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
