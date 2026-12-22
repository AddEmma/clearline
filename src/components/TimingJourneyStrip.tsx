"use client";

import { useMemo } from "react";
import { ArrowRight, CalendarClock, CheckCircle2, History, ShieldCheck } from "lucide-react";
import { formatShortDate } from "@/lib/rules";
import { extractTimingJourney } from "@/lib/timingJourney";
import type { RequestRecord } from "@/lib/types";

interface TimingJourneyStripProps {
  request: RequestRecord;
}

export function TimingJourneyStrip({ request }: TimingJourneyStripProps) {
  const journey = useMemo(() => extractTimingJourney(request), [request]);

  if (journey.milestones.length < 2 && !request.displacedById) {
    return null;
  }

  return (
    <section
      aria-label="Timing evolution journey"
      className="rounded-xl border p-4"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-hairline)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History
            className="h-3.5 w-3.5"
            style={{ color: "var(--text-muted)" }}
            aria-hidden="true"
          />
          <h3
            className="text-[11px] font-semibold uppercase tracking-[0.07em]"
            style={{ color: "var(--text-muted)" }}
          >
            Timing journey
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {journey.shiftCount > 0 && (
            <span
              className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor: "var(--amber-bg)",
                borderColor: "var(--amber-border)",
                color: "var(--amber-text)",
              }}
            >
              {journey.shiftCount}{" "}
              {journey.shiftCount === 1 ? "timing shift" : "timing shifts"} logged
            </span>
          )}
          {journey.hasCommitmentUpgrade && (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor: "var(--committed-bg)",
                borderColor: "var(--committed-border)",
                color: "var(--committed-text)",
              }}
            >
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>Upgraded to Committed</span>
            </span>
          )}
        </div>
      </div>

      <div
        className={
          journey.milestones.length <= 3
            ? "mt-3 flex flex-col items-stretch gap-2 sm:flex-row sm:items-stretch"
            : "board-scroll mt-3 flex items-stretch gap-2 overflow-x-auto pb-1"
        }
      >
        {journey.milestones.map((m, idx) => {
          const isLast = idx === journey.milestones.length - 1;
          const isCompactFit = journey.milestones.length <= 3;
          const isEstimate = m.kind === "estimate";
          const isCommitted = m.kind === "committed";
          const isDelivered = m.kind === "delivered";

          const boxStyle: React.CSSProperties = isCommitted
            ? {
                backgroundColor: "var(--committed-bg)",
                borderColor: "var(--committed-border)",
                borderStyle: "solid",
              }
            : isDelivered
              ? {
                  backgroundColor: "var(--status-done-bg)",
                  borderColor: "var(--status-done-border)",
                  borderStyle: "solid",
                }
              : isEstimate
                ? {
                    backgroundColor: "var(--estimate-bg)",
                    borderColor: "var(--estimate-border)",
                    borderStyle: "dashed",
                  }
                : {
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-strong)",
                    borderStyle: "solid",
                  };

          const kindLabel = isCommitted
            ? "Committed"
            : isDelivered
              ? "Delivered"
              : isEstimate
                ? "Estimate"
                : "Not estimated";

          const kindColor = isCommitted
            ? "var(--committed-text)"
            : isDelivered
              ? "var(--status-done-text)"
              : isEstimate
                ? "var(--estimate-text)"
                : "var(--text-muted)";

          return (
            <div
              key={m.id}
              className={
                isCompactFit
                  ? "flex min-w-0 flex-1 flex-col items-stretch gap-2 sm:flex-row sm:items-center"
                  : "flex shrink-0 items-center gap-2"
              }
            >
              <div
                className={`flex flex-1 flex-col justify-between rounded-lg border px-2.5 py-2 ${
                  isCompactFit
                    ? "min-w-0"
                    : "min-w-[148px] max-w-[205px]"
                } ${
                  isLast ? "ring-1 ring-[var(--accent-border)]" : "opacity-85"
                }`}
                style={boxStyle}
                title={m.reason}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span
                    className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.04em]"
                    style={{ color: kindColor }}
                  >
                    {isCommitted || isDelivered ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ) : isEstimate ? (
                      <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ) : null}
                    <span>{kindLabel}</span>
                  </span>
                  {m.isShift && (
                    <span
                      className="rounded px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                      style={{
                        backgroundColor: "var(--amber-bg)",
                        color: "var(--amber-text)",
                      }}
                    >
                      Shifted
                    </span>
                  )}
                </div>

                <div
                  className="mt-1 line-clamp-2 text-[11px] font-semibold leading-[15px]"
                  style={{ color: "var(--text-primary)" }}
                >
                  {m.label}
                </div>

                <div
                  className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span className="tabular-nums whitespace-nowrap">{formatShortDate(m.date)}</span>
                  {m.displacedById && (
                    <span
                      className="rounded px-1 font-mono font-semibold whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--amber-bg)",
                        color: "var(--amber-text)",
                      }}
                    >
                      ← {m.displacedById}
                    </span>
                  )}
                </div>
              </div>

              {!isLast && (
                <ArrowRight
                  className={`h-3.5 w-3.5 shrink-0 self-center ${
                    isCompactFit ? "rotate-90 sm:rotate-0" : ""
                  }`}
                  style={{ color: "var(--text-muted)" }}
                  aria-hidden="true"
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
