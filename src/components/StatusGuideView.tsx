"use client";

import {
  CalendarClock,
  CheckCircle2,
  Clock,
  HelpCircle,
  ShieldCheck,
} from "lucide-react";
import { STATUS_META } from "@/lib/rules";
import { CLOSED_STATUSES, OPEN_STATUSES } from "@/lib/types";
import { StatusPill } from "./StatusBadges";

export function StatusGuideView() {
  return (
    <div className="space-y-6 pb-8">
      {/* Intro */}
      <div
        className="rounded-xl border p-5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-hairline)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <h2
          className="font-display text-xl font-semibold tracking-tight"
          style={{ color: "var(--text-primary)" }}
        >
          Status & Honest Timing Guide
        </h2>
        <p
          className="mt-1.5 max-w-2xl text-sm leading-[22px]"
          style={{ color: "var(--text-secondary)" }}
        >
          Clearline is designed so any requester can check progress without
          chasing the Product Team. Every open request either carries an honest
          timing label or explicitly states when it will next be reviewed.
        </p>

        {/* 3 Questions */}
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          {[
            {
              step: "01",
              q: "Was my request logged?",
              a: "Every submission receives a unique ID immediately, a submission timestamp, and an audit entry.",
            },
            {
              step: "02",
              q: "What is happening with it?",
              a: "Exactly one lifecycle status applies at a time, with a history of changes and short reasons.",
            },
            {
              step: "03",
              q: "When should I expect it?",
              a: "Provisional estimates, committed dates, and next review cycles are visibly distinct.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-lg border p-3.5"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
              }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="font-mono text-[11px] font-semibold"
                  style={{ color: "var(--accent)" }}
                >
                  {item.step}
                </span>
                <HelpCircle
                  className="h-3.5 w-3.5"
                  style={{ color: "var(--text-muted)" }}
                  aria-hidden="true"
                />
              </div>
              <h3
                className="mt-1.5 font-display text-xs font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {item.q}
              </h3>
              <p
                className="mt-1 text-xs leading-[18px]"
                style={{ color: "var(--text-secondary)" }}
              >
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Timing Rules */}
      <section aria-label="How timing is communicated">
        <h3
          className="mb-3 font-display text-sm font-semibold"
          style={{ color: "var(--text-primary)" }}
        >
          How Clearline Communicates Timing
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Committed */}
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: "var(--committed-bg)",
              borderColor: "var(--committed-border)",
            }}
          >
            <span
              className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--committed-border)",
                color: "var(--committed-text)",
              }}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Committed date
            </span>
            <p
              className="mt-3 text-xs leading-[19px]"
              style={{ color: "var(--text-primary)" }}
            >
              An agreed delivery date published only for{" "}
              <strong>Planned</strong> or <strong>In progress</strong> work.
              Never used for unscheduled backlog requests.
            </p>
          </div>

          {/* Provisional Estimate */}
          <div
            className="rounded-xl border border-dashed p-4"
            style={{
              backgroundColor: "var(--estimate-bg)",
              borderColor: "var(--estimate-border)",
            }}
          >
            <span
              className="inline-flex items-center gap-1.5 rounded-md border border-dashed px-2.5 py-1 text-xs font-medium"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--estimate-border)",
                color: "var(--estimate-text)",
              }}
            >
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              Provisional estimate
            </span>
            <p
              className="mt-3 text-xs leading-[19px]"
              style={{ color: "var(--text-primary)" }}
            >
              A working target window that helps set expectations,{" "}
              <strong>not a promise</strong>. It can shift if higher-priority
              work intervenes — with a reason logged.
            </p>
          </div>

          {/* Not estimated */}
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-hairline)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <span
              className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium"
              style={{
                backgroundColor: "var(--neutral-bg)",
                borderColor: "var(--neutral-border)",
                color: "var(--text-secondary)",
              }}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Not estimated
            </span>
            <p
              className="mt-3 text-xs leading-[19px]"
              style={{ color: "var(--text-secondary)" }}
            >
              Too early to forecast a delivery window. Instead of inventing a
              date, the tracker displays the{" "}
              <strong style={{ color: "var(--text-primary)" }}>
                next review cycle
              </strong>{" "}
              so requesters know when a decision is coming.
            </p>
          </div>
        </div>
      </section>

      {/* Status Definitions */}
      <section aria-label="Status definitions" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div
          className="overflow-hidden rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div
            className="flex items-center gap-2 border-b px-4 py-3"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
            }}
          >
            <CheckCircle2
              className="h-4 w-4"
              style={{ color: "var(--accent)" }}
              aria-hidden="true"
            />
            <h3
              className="font-display text-xs font-semibold uppercase tracking-[0.06em]"
              style={{ color: "var(--text-primary)" }}
            >
              Active Lifecycle (5)
            </h3>
          </div>
          <div
            className="divide-y"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            {OPEN_STATUSES.map((status) => (
              <div
                key={status}
                className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="w-36 shrink-0">
                  <StatusPill status={status} size="sm" />
                </div>
                <p
                  className="text-xs leading-[18px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {STATUS_META[status].definition}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div
          className="overflow-hidden rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div
            className="flex items-center gap-2 border-b px-4 py-3"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
            }}
          >
            <h3
              className="font-display text-xs font-semibold uppercase tracking-[0.06em]"
              style={{ color: "var(--text-primary)" }}
            >
              Closed Outcomes (3) — History Retained
            </h3>
          </div>
          <div
            className="divide-y"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            {CLOSED_STATUSES.map((status) => (
              <div
                key={status}
                className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="w-36 shrink-0">
                  <StatusPill status={status} size="sm" />
                </div>
                <p
                  className="text-xs leading-[18px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {STATUS_META[status].definition}
                </p>
              </div>
            ))}
          </div>
          <div
            className="border-t px-4 py-3 text-xs leading-[18px]"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
              color: "var(--text-muted)",
            }}
          >
            Declined and Withdrawn requests never silently disappear — their
            record and explanation stay searchable so the team avoids
            reconsidering closed work.
          </div>
        </div>
      </section>
    </div>
  );
}
