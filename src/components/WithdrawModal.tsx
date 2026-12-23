"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import type { Persona, RequestRecord } from "@/lib/types";

interface WithdrawModalProps {
  request: RequestRecord | null;
  activePersona: Persona;
  onClose: () => void;
  onWithdrawn: (updated: RequestRecord) => void;
  tourEmbedded?: boolean;
  tourReason?: string;
}

export function WithdrawModal({
  request,
  activePersona,
  onClose,
  onWithdrawn,
  tourEmbedded = false,
  tourReason,
}: WithdrawModalProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const requestId = request?.id ?? null;

  useEffect(() => {
    if (requestId) {
      setReason(tourReason ?? "");
      setError(null);
    }
  }, [requestId, tourReason]);

  useEffect(() => {
    if (!requestId || tourEmbedded) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestId, onClose, tourEmbedded]);

  if (!request) return null;

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!request) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch(
        `/api/requests/${encodeURIComponent(request.id)}/withdraw`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actorId: activePersona.id,
            actorName: activePersona.name,
            actorRoleLabel: activePersona.roleLabel,
            reason: reason.trim() || undefined,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Could not withdraw this request.");
        return;
      }

      onWithdrawn(data as RequestRecord);
      onClose();
    } catch {
      setError("Network error while withdrawing request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-[60] flex items-center justify-center overflow-hidden overscroll-contain p-4"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-request-title"
    >
      <div
        className={`animate-scale-in flex w-full max-w-[460px] flex-col overflow-hidden rounded-2xl border ${
          tourEmbedded ? "max-h-[90%]" : "max-h-[calc(100vh-2rem)]"
        }`}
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
          <div className="min-w-0 pr-3">
            <h2
              id="withdraw-request-title"
              className="font-display text-lg font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Withdraw {request.id}?
            </h2>
            <p
              className="mt-0.5 line-clamp-1 text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              {request.title}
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
          onSubmit={handleConfirm}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-5">
          <div
            className="flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-[18px]"
            style={{
              backgroundColor: "var(--rose-bg)",
              borderColor: "var(--rose-border)",
              color: "var(--text-primary)",
            }}
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: "var(--rose-text)" }}
              aria-hidden="true"
            />
            <p>
              This moves <strong>{request.id}</strong> to{" "}
              <strong>Withdrawn</strong> and removes it from the active queue.
              Its full update history stays visible so the team does not
              reconsider it later.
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

          <div>
            <label
              htmlFor="withdraw-reason"
              className="mb-1.5 block text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Reason{" "}
              <span style={{ color: "var(--text-muted)" }}>(optional)</span>
            </label>
            <textarea
              id="withdraw-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Found a workaround; no longer needed."
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-primary)",
              }}
            />
          </div>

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
              Keep open
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 rounded-lg px-4 text-xs font-semibold transition hover:opacity-90 disabled:opacity-60"
              style={{
                backgroundColor: "#be123c",
                color: "#ffffff",
              }}
            >
              {submitting ? "Withdrawing..." : "Withdraw request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
