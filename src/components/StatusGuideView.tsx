"use client";

import {
  CalendarClock,
  CheckCircle2,
  Clock,
  HelpCircle,
  ShieldCheck,
} from "lucide-react";
import { REQUESTER_STAGE_META, STATUS_META } from "@/lib/rules";
import {
  CLOSED_STATUSES,
  OPEN_STATUSES,
  REQUESTER_STAGES,
} from "@/lib/types";
import { RequesterStageIcon, StatusPill } from "./StatusBadges";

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
          Status & Timing Guide
        </h2>
        <p
          className="mt-1.5 max-w-2xl text-sm leading-[22px]"
          style={{ color: "var(--text-secondary)" }}
        >
          Vitara Requests is designed so any requester can check progress without
          chasing the Product Team. Every open request either carries an honest
          timing label or explicitly states when it will next be reviewed.
        </p>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs leading-[18px] text-[var(--accent-text)]">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            <strong>Visibility &amp; roles:</strong> Department requesters see
            and manage requests belonging to their own team (e.g., Finance sees
            only Finance; Ops sees only Ops). Stakeholders / Team Leads have
            read-only visibility across all teams to compare planned vs.
            under-review work. The Product Team manages prioritization, timing,
            and decisions across all departments.
          </span>
        </div>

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
          How Vitara Requests Communicates Timing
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
              Estimate (may change)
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
        {/* Business Team 6-Stage View */}
        <div
          className="overflow-hidden rounded-xl border lg:col-span-2"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
            }}
          >
            <h3
              className="font-display text-xs font-semibold uppercase tracking-[0.06em]"
              style={{ color: "var(--text-primary)" }}
            >
              How Requests Move Forward
            </h3>
            <span
              className="text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              Derived automatically from Product Team &amp; Developer progress
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {REQUESTER_STAGES.map((stage) => (
              <div
                key={stage}
                className="rounded-lg border p-3"
                style={{
                  backgroundColor:
                    stage === "Live"
                      ? "var(--committed-bg)"
                      : "var(--bg-subtle)",
                  borderColor:
                    stage === "Live"
                      ? "var(--committed-border)"
                      : "var(--border-hairline)",
                }}
              >
                <div className="flex items-center gap-2">
                  <RequesterStageIcon
                    stage={stage}
                    color={
                      stage === "Live"
                        ? "var(--committed-text)"
                        : REQUESTER_STAGE_META[stage].dotColor
                    }
                    className="h-3.5 w-3.5 shrink-0"
                  />
                  <span
                    className="text-xs font-semibold"
                    style={{
                      color:
                        stage === "Live"
                          ? "var(--committed-text)"
                          : "var(--text-primary)",
                    }}
                  >
                    {stage}
                  </span>
                </div>
                <p
                  className="mt-1 text-xs leading-[17px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {REQUESTER_STAGE_META[stage].description}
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
            <CheckCircle2
              className="h-4 w-4"
              style={{ color: "var(--accent)" }}
              aria-hidden="true"
            />
            <h3
              className="font-display text-xs font-semibold uppercase tracking-[0.06em]"
              style={{ color: "var(--text-primary)" }}
            >
              Product Team Lifecycle (5 Active)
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
                  <StatusPill status={status} size="sm" disablePopup />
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
                  <StatusPill status={status} size="sm" disablePopup />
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
