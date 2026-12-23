"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { AuthUser } from "@/lib/types";
import { BrandLogo } from "./BrandLogo";

type TourTrack = "department" | "product";

interface TourChapter {
  id: string;
  label: string;
  caption: string;
  startMs: number;
  endMs: number;
}

const CHAPTER_MS = 6000;
const TOTAL_TOUR_MS = CHAPTER_MS * 5;

const DEPT_CHAPTERS: readonly TourChapter[] = [
  {
    id: "dept-add",
    label: "Add a Request",
    caption: "Submit a new request in seconds — your department is attached automatically",
    startMs: 0,
    endMs: 6000,
  },
  {
    id: "dept-ai",
    label: "AI Assistant",
    caption: "Describe your idea in plain words and let AI draft the structured brief",
    startMs: 6000,
    endMs: 12000,
  },
  {
    id: "dept-status",
    label: "Check Status",
    caption: "Follow every request across clear stages — click any badge for its meaning",
    startMs: 12000,
    endMs: 18000,
  },
  {
    id: "dept-details",
    label: "Timing & History",
    caption: "Inspect delivery timing, next check-in, and the full audit history drawer",
    startMs: 18000,
    endMs: 24000,
  },
  {
    id: "dept-dashboard",
    label: "Dashboard & Guide",
    caption: "See your department's live overview and Status Guide anytime",
    startMs: 24000,
    endMs: 30000,
  },
];

const PM_CHAPTERS: readonly TourChapter[] = [
  {
    id: "pm-dashboard",
    label: "Dashboard Overview",
    caption: "Start with cross-department KPIs, delivery dates, and department breakdown",
    startMs: 0,
    endMs: 6000,
  },
  {
    id: "pm-filter",
    label: "Filter Departments",
    caption: "Filter all incoming requests by department and status across every view",
    startMs: 6000,
    endMs: 12000,
  },
  {
    id: "pm-compliance",
    label: "Compliance Check",
    caption: "Complete required compliance screening before moving requests forward",
    startMs: 12000,
    endMs: 18000,
  },
  {
    id: "pm-review",
    label: "Review & Timing",
    caption: "Set status, priority, honest delivery dates, and a clear update reason",
    startMs: 18000,
    endMs: 24000,
  },
  {
    id: "pm-users",
    label: "Manage Users",
    caption: "Manage roles and department access across @vitara.ag from the account menu",
    startMs: 24000,
    endMs: 30000,
  },
];

interface Keyframe {
  t: number; // local chapter ms (0..6000)
  x: number; // % of stage width
  y: number; // % of stage height
  scale?: number;
  originX?: number;
  originY?: number;
  click?: boolean;
}

function interpolateKeyframes(frames: readonly Keyframe[], localMs: number): {
  x: number;
  y: number;
  scale: number;
  originX: number;
  originY: number;
} {
  if (localMs <= frames[0].t) {
    return {
      x: frames[0].x,
      y: frames[0].y,
      scale: frames[0].scale ?? 1,
      originX: frames[0].originX ?? 50,
      originY: frames[0].originY ?? 50,
    };
  }
  const last = frames[frames.length - 1];
  if (localMs >= last.t) {
    return {
      x: last.x,
      y: last.y,
      scale: last.scale ?? 1,
      originX: last.originX ?? 50,
      originY: last.originY ?? 50,
    };
  }
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (localMs >= a.t && localMs <= b.t) {
      const span = Math.max(1, b.t - a.t);
      const raw = (localMs - a.t) / span;
      // smoothstep easing
      const ease = raw * raw * (3 - 2 * raw);
      const lerp = (v1: number, v2: number) => v1 + (v2 - v1) * ease;
      return {
        x: lerp(a.x, b.x),
        y: lerp(a.y, b.y),
        scale: lerp(a.scale ?? 1, b.scale ?? 1),
        originX: lerp(a.originX ?? 50, b.originX ?? 50),
        originY: lerp(a.originY ?? 50, b.originY ?? 50),
      };
    }
  }
  return { x: 50, y: 50, scale: 1, originX: 50, originY: 50 };
}

function activeRipple(frames: readonly Keyframe[], localMs: number): {
  x: number;
  y: number;
  key: number;
} | null {
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (!f.click) continue;
    const diff = localMs - f.t;
    if (diff >= 0 && diff < 650) {
      return { x: f.x, y: f.y, key: f.t };
    }
  }
  return null;
}

const DEPT_KEYFRAMES: readonly (readonly Keyframe[])[] = [
  // 0: Add a Request
  [
    { t: 0, x: 58, y: 40, scale: 1, originX: 50, originY: 50 },
    { t: 750, x: 11, y: 20, scale: 1, originX: 15, originY: 20 },
    { t: 950, x: 11, y: 20, scale: 1, click: true },
    { t: 1650, x: 46, y: 36, scale: 1.07, originX: 55, originY: 44 },
    { t: 2900, x: 48, y: 53, scale: 1.07, originX: 55, originY: 48 },
    { t: 4100, x: 68, y: 74, scale: 1.05, originX: 60, originY: 60 },
    { t: 4350, x: 68, y: 74, scale: 1.05, originX: 60, originY: 60, click: true },
    { t: 5400, x: 58, y: 46, scale: 1, originX: 50, originY: 50 },
  ],
  // 1: AI Assistant
  [
    { t: 0, x: 11, y: 49, scale: 1, originX: 20, originY: 50 },
    { t: 350, x: 11, y: 49, scale: 1, click: true },
    { t: 1500, x: 46, y: 34, scale: 1.05, originX: 48, originY: 40 },
    { t: 2650, x: 38, y: 58, scale: 1.06, originX: 45, originY: 56 },
    { t: 2950, x: 38, y: 58, scale: 1.06, originX: 45, originY: 56, click: true },
    { t: 4200, x: 76, y: 42, scale: 1.06, originX: 74, originY: 44 },
    { t: 5500, x: 62, y: 46, scale: 1, originX: 50, originY: 50 },
  ],
  // 2: Check Status & Views
  [
    { t: 0, x: 11, y: 40, scale: 1, originX: 20, originY: 40 },
    { t: 300, x: 11, y: 40, click: true },
    { t: 1200, x: 82, y: 18, scale: 1.04, originX: 78, originY: 20 },
    { t: 1450, x: 82, y: 18, scale: 1.04, originX: 78, originY: 20, click: true },
    { t: 2650, x: 47, y: 35, scale: 1.07, originX: 48, originY: 36 },
    { t: 2950, x: 47, y: 35, scale: 1.07, originX: 48, originY: 36, click: true },
    { t: 5400, x: 56, y: 46, scale: 1, originX: 50, originY: 50 },
  ],
  // 3: Timing & History
  [
    { t: 0, x: 46, y: 36, scale: 1, originX: 50, originY: 40 },
    { t: 750, x: 46, y: 36, click: true },
    { t: 1850, x: 34, y: 38, scale: 1.07, originX: 38, originY: 42 },
    { t: 3150, x: 34, y: 60, scale: 1.07, originX: 38, originY: 56 },
    { t: 3400, x: 34, y: 60, scale: 1.07, originX: 38, originY: 56, click: true },
    { t: 4600, x: 64, y: 36, scale: 1.04, originX: 62, originY: 38 },
    { t: 5500, x: 55, y: 48, scale: 1, originX: 50, originY: 50 },
  ],
  // 4: Dashboard & Guide
  [
    { t: 0, x: 11, y: 31, scale: 1, originX: 20, originY: 32 },
    { t: 350, x: 11, y: 31, click: true },
    { t: 1600, x: 42, y: 34, scale: 1.05, originX: 48, originY: 36 },
    { t: 3100, x: 74, y: 34, scale: 1.05, originX: 68, originY: 36 },
    { t: 4250, x: 11, y: 58, scale: 1.02, originX: 24, originY: 58 },
    { t: 5400, x: 56, y: 46, scale: 1, originX: 50, originY: 50 },
  ],
];

const PM_KEYFRAMES: readonly (readonly Keyframe[])[] = [
  // 0: Dashboard Overview
  [
    { t: 0, x: 11, y: 20, scale: 1, originX: 20, originY: 22 },
    { t: 400, x: 11, y: 20, click: true },
    { t: 1600, x: 38, y: 32, scale: 1.05, originX: 45, originY: 34 },
    { t: 3200, x: 58, y: 63, scale: 1.06, originX: 56, originY: 60 },
    { t: 5400, x: 56, y: 48, scale: 1, originX: 50, originY: 50 },
  ],
  // 1: Filter Across Departments
  [
    { t: 0, x: 11, y: 29, scale: 1, originX: 20, originY: 30 },
    { t: 350, x: 11, y: 29, click: true },
    { t: 1600, x: 11, y: 66, scale: 1.05, originX: 16, originY: 66 },
    { t: 1850, x: 11, y: 66, scale: 1.05, originX: 16, originY: 66, click: true },
    { t: 3300, x: 34, y: 24, scale: 1.05, originX: 42, originY: 26 },
    { t: 3550, x: 34, y: 24, scale: 1.05, originX: 42, originY: 26, click: true },
    { t: 5400, x: 54, y: 44, scale: 1, originX: 50, originY: 50 },
  ],
  // 2: Compliance Screening
  [
    { t: 0, x: 46, y: 36, scale: 1, originX: 50, originY: 40 },
    { t: 750, x: 46, y: 36, click: true },
    { t: 1950, x: 64, y: 50, scale: 1.06, originX: 60, originY: 50 },
    { t: 2200, x: 64, y: 50, scale: 1.06, originX: 60, originY: 50, click: true },
    { t: 3650, x: 36, y: 62, scale: 1.08, originX: 38, originY: 58 },
    { t: 3900, x: 36, y: 62, scale: 1.08, originX: 38, originY: 58, click: true },
    { t: 5400, x: 52, y: 48, scale: 1, originX: 50, originY: 50 },
  ],
  // 3: Review & Set Timing
  [
    { t: 0, x: 35, y: 33, scale: 1.06, originX: 38, originY: 42 },
    { t: 900, x: 35, y: 33, scale: 1.06, originX: 38, originY: 42, click: true },
    { t: 2200, x: 35, y: 52, scale: 1.07, originX: 38, originY: 50 },
    { t: 2450, x: 35, y: 52, scale: 1.07, originX: 38, originY: 50, click: true },
    { t: 4050, x: 35, y: 74, scale: 1.06, originX: 40, originY: 66 },
    { t: 4300, x: 35, y: 74, scale: 1.06, originX: 40, originY: 66, click: true },
    { t: 5450, x: 68, y: 38, scale: 1, originX: 55, originY: 44 },
  ],
  // 4: Manage Users & Roles
  [
    { t: 0, x: 11, y: 90, scale: 1, originX: 16, originY: 88 },
    { t: 650, x: 11, y: 90, click: true },
    { t: 1800, x: 58, y: 44, scale: 1.05, originX: 56, originY: 46 },
    { t: 3100, x: 66, y: 44, scale: 1.06, originX: 60, originY: 46 },
    { t: 3350, x: 66, y: 44, scale: 1.06, originX: 60, originY: 46, click: true },
    { t: 5400, x: 55, y: 48, scale: 1, originX: 50, originY: 50 },
  ],
];

function formatTime(ms: number): string {
  const sec = Math.max(0, Math.min(30, Math.floor(ms / 1000)));
  return `0:${String(sec).padStart(2, "0")}`;
}

function typingSlice(full: string, localMs: number, start: number, end: number): string {
  if (localMs < start) return "";
  if (localMs >= end) return full;
  const frac = (localMs - start) / Math.max(1, end - start);
  return full.slice(0, Math.ceil(frac * full.length));
}

function MiniSidebar({
  track,
  activeKey,
}: {
  track: TourTrack;
  activeKey: string;
}) {
  const navItem = (key: string, label: string, icon: ReactNode, badge?: string) => {
    const active = activeKey === key;
    return (
      <div
        className={`flex items-center justify-between rounded-md px-2 py-1.5 text-[10px] font-medium transition-colors ${
          active
            ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
            : "text-[var(--text-secondary)]"
        }`}
      >
        <span className="flex items-center gap-1.5 truncate">
          <span className="opacity-80">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
        {badge && (
          <span className="rounded bg-[var(--bg-surface)] px-1 text-[8.5px] font-semibold text-[var(--text-muted)]">
            {badge}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full w-[142px] shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
      <div className="mb-3 flex items-center gap-1.5 px-1">
        <BrandLogo size={20} />
        <div className="min-w-0">
          <div className="truncate font-display text-[11px] font-bold leading-none text-[var(--text-primary)]">
            Clearline
          </div>
          <div className="mt-0.5 text-[8.5px] text-[var(--text-muted)]">
            Product Ops
          </div>
        </div>
      </div>

      {track === "department" && (
        <div
          className={`mb-3 flex h-7 items-center justify-center gap-1 rounded-lg bg-[var(--accent)] text-[10px] font-semibold text-[var(--accent-fg)] shadow-sm transition-transform ${
            activeKey === "new-btn" ? "scale-[0.96] ring-2 ring-[var(--accent)]/40" : ""
          }`}
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          <span>New Request</span>
        </div>
      )}

      <div className="mb-1 px-1 text-[8px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        Workspace
      </div>
      <div className="space-y-0.5">
        {navItem("dashboard", "Dashboard", <BarChart3 className="h-3 w-3" />)}
        {navItem(
          "requests",
          track === "product" ? "All Requests" : "Requests",
          <Inbox className="h-3 w-3" />,
          track === "product" ? "16" : "6"
        )}
        {navItem("assistant", "AI Assistant", <Sparkles className="h-3 w-3" />, "AI")}
        {navItem("guide", "Status Guide", <BookOpen className="h-3 w-3" />)}
      </div>

      {track === "product" && (
        <div className="mt-3">
          <div className="mb-1 px-1 text-[8px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Departments
          </div>
          <div className="space-y-0.5 text-[9.5px]">
            {[
              { name: "All departments", color: "#64748b", count: 16, key: "all-dept" },
              { name: "Ops", color: "#4f46e5", count: 6, key: "ops-dept" },
              { name: "Logistics", color: "#0284c7", count: 5, key: "log-dept" },
              { name: "Finance", color: "#059669", count: 3, key: "fin-dept" },
              { name: "BD", color: "#d97706", count: 2, key: "bd-dept" },
              { name: "HR", color: "#db2777", count: 1, key: "hr-dept" },
            ].map((d) => {
              const active = activeKey === d.key;
              return (
                <div
                  key={d.name}
                  className={`flex items-center justify-between rounded-md px-1.5 py-1 ${
                    active
                      ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: d.color }}
                    />
                    <span className="truncate">{d.name}</span>
                  </span>
                  <span className="text-[8.5px] tabular-nums opacity-70">{d.count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-auto border-t border-[var(--border-hairline)] pt-2">
        <div
          className={`flex items-center gap-1.5 rounded-md px-1 py-1 ${
            activeKey === "account" ? "bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/40" : ""
          }`}
        >
          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[8px] font-bold text-[var(--accent-text)]">
            {track === "product" ? "PM" : "OP"}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[9px] font-semibold text-[var(--text-primary)]">
              {track === "product" ? "Benjamina" : "Rashida"}
            </div>
            <div className="truncate text-[8px] text-[var(--text-muted)]">
              {track === "product" ? "benjamina@vitara.ag" : "Ops department"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DepartmentScene({
  chapterIdx,
  localMs,
}: {
  chapterIdx: number;
  localMs: number;
}) {
  // Chapter 0: Add a Request
  if (chapterIdx === 0) {
    const modalOpen = localMs >= 1000 && localMs < 5100;
    const submitted = localMs >= 4350;
    const titleVal = typingSlice("Upload shipping labels in bulk", localMs, 1500, 2700);
    const problemVal = typingSlice(
      "Warehouse staff create labels one by one during busy weeks.",
      localMs,
      2750,
      3950
    );

    return (
      <div className="flex h-full w-full">
        <MiniSidebar track="department" activeKey={modalOpen ? "new-btn" : "requests"} />
        <div className="relative flex-1 overflow-hidden p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-display text-sm font-bold text-[var(--text-primary)]">
                Requests
              </div>
              <div className="text-[9.5px] text-[var(--text-muted)]">Ops department</div>
            </div>
            {submitted && (
              <span className="animate-scale-in inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Check className="h-2.5 w-2.5" />
                O9 · Submitted
              </span>
            )}
          </div>

          <div className="mt-3 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {[
              { id: "O8", title: "Bulk upload shipping labels", status: "Submitted", timing: "No date yet" },
              { id: "O6", title: "Daily mismatch alert for warehouse", status: "In Development", timing: "Committed · 15 Jan" },
              { id: "O5", title: "Manager approval for large POs", status: "Review & Planned", timing: "Estimate · 18–29 Jan" },
            ].map((row, idx) => (
              <div
                key={row.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 text-[9.5px] ${
                  idx > 0 ? "border-t border-[var(--border-hairline)]" : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-[9px] font-semibold text-[var(--text-muted)]">
                    {row.id}
                  </span>
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {row.title}
                  </span>
                </div>
                <span className="shrink-0 rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[8.5px] font-medium text-[var(--text-secondary)]">
                  {row.status}
                </span>
              </div>
            ))}
            {submitted && (
              <div className="animate-scale-in flex items-center justify-between gap-2 border-t border-[var(--accent-border)] bg-[var(--accent-soft)]/50 px-3 py-2 text-[9.5px]">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-[9px] font-semibold text-[var(--accent-text)]">
                    O9
                  </span>
                  <span className="truncate font-semibold text-[var(--text-primary)]">
                    Upload shipping labels in bulk
                  </span>
                </div>
                <span className="shrink-0 rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[8.5px] font-semibold text-[var(--accent-text)]">
                  Submitted
                </span>
              </div>
            )}
          </div>

          {modalOpen && (
            <div className="animate-scale-in absolute inset-0 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[1px]">
              <div className="w-full max-w-[330px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-3.5 shadow-xl">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
                  <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                    New Request
                  </span>
                  <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[8.5px] font-medium text-[var(--text-muted)]">
                    Ops · Auto-assigned
                  </span>
                </div>
                <div className="mt-2.5 space-y-2">
                  <div>
                    <div className="mb-0.5 text-[8.5px] font-medium text-[var(--text-muted)]">
                      Title
                    </div>
                    <div className="flex h-7 items-center rounded-md border border-[var(--accent)] bg-[var(--bg-subtle)] px-2 text-[9.5px] font-medium text-[var(--text-primary)]">
                      {titleVal}
                      {localMs >= 1500 && localMs < 2750 && (
                        <span className="ml-0.5 inline-block h-3 w-[1.5px] animate-pulse bg-[var(--accent)]" />
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="mb-0.5 text-[8.5px] font-medium text-[var(--text-muted)]">
                      Problem or need
                    </div>
                    <div className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2 text-[9px] leading-[13px] text-[var(--text-secondary)]">
                      {problemVal}
                      {localMs >= 2750 && localMs < 4050 && (
                        <span className="ml-0.5 inline-block h-3 w-[1.5px] animate-pulse bg-[var(--accent)]" />
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex justify-end">
                  <div
                    className={`rounded-md px-3 py-1 text-[9.5px] font-semibold text-white transition-transform ${
                      localMs >= 4350 ? "scale-95 bg-emerald-600" : "bg-[var(--accent)]"
                    }`}
                  >
                    {localMs >= 4350 ? "Submitted!" : "Submit request"}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Chapter 1: AI Assistant
  if (chapterIdx === 1) {
    const showAiQ = localMs >= 1100;
    const chipSelected = localMs >= 2950;
    const showBrief = localMs >= 3300;
    return (
      <div className="flex h-full w-full">
        <MiniSidebar track="department" activeKey="assistant" />
        <div className="flex flex-1 flex-col p-4">
          <div className="mb-2.5 flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span className="font-display text-sm font-bold text-[var(--text-primary)]">
              AI Feature Request Assistant
            </span>
          </div>
          <div className="grid flex-1 grid-cols-[1.2fr_1fr] gap-3">
            <div className="space-y-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
              <div className="ml-auto max-w-[85%] rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-[9px] text-white">
                We need faster warehouse stock reconciliation each week.
              </div>
              {showAiQ && (
                <div className="animate-scale-in max-w-[90%] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[9px] text-[var(--text-primary)]">
                  Which team handles stock counts today?
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {["Ops · Warehouse", "Finance", "Logistics"].map((chip) => {
                      const active = chipSelected && chip === "Ops · Warehouse";
                      return (
                        <span
                          key={chip}
                          className={`rounded-full border px-2 py-0.5 text-[8.5px] font-medium ${
                            active
                              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {chip}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
              {chipSelected && (
                <div className="animate-scale-in ml-auto max-w-[75%] rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[9px] text-white">
                  Ops · Warehouse
                </div>
              )}
            </div>

            <div
              className={`rounded-lg border p-2.5 transition-all ${
                showBrief
                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)]/35 ring-1 ring-[var(--accent)]/30"
                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)]"
              }`}
            >
              <div className="text-[8.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Structured Brief
              </div>
              <div className="mt-2 space-y-1.5 text-[9px]">
                <div className="font-semibold text-[var(--text-primary)]">
                  Auto-match weekly stock counts
                </div>
                <div className="text-[var(--text-secondary)]">
                  Dept: <span className="font-medium text-[var(--text-primary)]">{chipSelected ? "Ops" : "—"}</span>
                </div>
                <div className="text-[var(--text-secondary)]">
                  Status: <span className="font-medium text-[var(--text-primary)]">{showBrief ? "Ready to submit" : "Gathering info..."}</span>
                </div>
                {showBrief && (
                  <div className="animate-scale-in mt-3 rounded-md bg-[var(--accent)] px-2.5 py-1 text-center text-[9px] font-semibold text-white">
                    Review & Submit
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Chapter 2: Check Status & Switch Views
  if (chapterIdx === 2) {
    const isBoard = localMs >= 1450;
    const showPopup = localMs >= 2950;
    return (
      <div className="flex h-full w-full">
        <MiniSidebar track="department" activeKey="requests" />
        <div className="relative flex-1 p-4">
          <div className="flex items-center justify-between">
            <div className="font-display text-sm font-bold text-[var(--text-primary)]">
              Requests
            </div>
            <div className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[8.5px] font-medium">
              {["List", "Board", "Timeline"].map((v) => {
                const active = (isBoard && v === "Board") || (!isBoard && v === "List");
                return (
                  <span
                    key={v}
                    className={`rounded px-2 py-0.5 ${
                      active
                        ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {v}
                  </span>
                );
              })}
            </div>
          </div>

          {!isBoard ? (
            <div className="mt-3 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              {[
                { id: "O8", title: "Bulk upload shipping labels", stage: "Submitted" },
                { id: "O7", title: "Export monthly return totals", stage: "Backlog" },
                { id: "O5", title: "Manager approval for large POs", stage: "Review & Planned" },
                { id: "O6", title: "Daily mismatch alert", stage: "In Development" },
              ].map((r, i) => (
                <div
                  key={r.id}
                  className={`flex items-center justify-between px-3 py-2 text-[9.5px] ${
                    i > 0 ? "border-t border-[var(--border-hairline)]" : ""
                  }`}
                >
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    <span className="mr-2 font-mono text-[9px] text-[var(--text-muted)]">{r.id}</span>
                    {r.title}
                  </span>
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[8.5px] text-[var(--text-secondary)]">
                    {r.stage}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {[
                { label: "Submitted", items: ["O8 · Bulk labels"] },
                { label: "Backlog", items: ["O7 · Return totals"], highlight: showPopup },
                { label: "Review & Planned", items: ["O5 · PO approval"] },
                { label: "In Development", items: ["O6 · Daily alert"] },
              ].map((col) => (
                <div
                  key={col.label}
                  className={`rounded-lg border p-2 ${
                    col.highlight
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]/30"
                      : "border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                  }`}
                >
                  <div className="mb-1.5 text-[8.5px] font-semibold text-[var(--text-primary)]">
                    {col.label}
                  </div>
                  {col.items.map((item) => (
                    <div
                      key={item}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[8.5px] font-medium text-[var(--text-secondary)]"
                    >
                      {item}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {showPopup && (
            <div className="animate-scale-in absolute left-[38%] top-[44%] w-[210px] rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface-elevated)] p-2.5 shadow-lg">
              <div className="flex items-center justify-between text-[9px] font-semibold text-[var(--text-primary)]">
                <span>Backlog</span>
                <span className="rounded bg-[var(--accent-soft)] px-1 text-[7.5px] text-[var(--accent-text)]">
                  STAGE
                </span>
              </div>
              <p className="mt-1 text-[8.5px] leading-[12px] text-[var(--text-secondary)]">
                Saved for later. We&apos;ve reviewed this and agree it&apos;s useful,
                but it isn&apos;t scheduled yet — no delivery date promised.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Chapter 3: Timing & History
  if (chapterIdx === 3) {
    const modalOpen = localMs >= 750;
    const historyOpen = localMs >= 3400;
    return (
      <div className="flex h-full w-full">
        <MiniSidebar track="department" activeKey="requests" />
        <div className="relative flex-1 p-4">
          <div className="font-display text-sm font-bold text-[var(--text-primary)]">
            Requests
          </div>
          <div className="mt-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[9.5px] font-medium text-[var(--text-primary)]">
            O8 · Bulk upload shipping labels
          </div>

          {modalOpen && (
            <div className="animate-scale-in absolute inset-0 flex items-center justify-center bg-slate-950/30 p-4 backdrop-blur-[1px]">
              <div className="grid w-full max-w-[460px] grid-cols-[175px_1fr] overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] shadow-xl">
                <div className="border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-[8.5px]">
                  <div className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Details
                  </div>
                  <div className="mt-2 space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Status</span>
                      <span className="font-semibold text-[var(--text-primary)]">Review & Planned</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Delivery</span>
                      <span className="font-semibold text-[var(--accent-text)]">Estimate</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Range</span>
                      <span className="font-medium text-[var(--text-primary)]">18 – 29 Jan</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Next check-in</span>
                      <span className="font-medium text-[var(--text-primary)]">8 Jan 2027</span>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-[var(--border-hairline)] pt-2">
                    <div className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                      <span>History (2)</span>
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${historyOpen ? "rotate-180" : ""}`}
                      />
                    </div>
                    {historyOpen && (
                      <div className="animate-scale-in mt-1.5 space-y-1 text-[8px] text-[var(--text-secondary)]">
                        <div>• Planned for Jan sprint</div>
                        <div>• Submitted by Rashida</div>
                      </div>
                    )}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[9px] font-mono text-[var(--text-muted)]">O8 · Ops</div>
                  <div className="mt-0.5 font-display text-xs font-bold text-[var(--text-primary)]">
                    Upload shipping labels in bulk
                  </div>
                  <div className="mt-2.5 grid grid-cols-6 gap-1">
                    {["1", "2", "3", "4", "5", "6"].map((n, i) => (
                      <div key={n} className="flex flex-col items-center gap-0.5">
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold ${
                            i <= 2
                              ? "bg-[var(--accent)] text-white"
                              : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          {n}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 text-[8.5px] leading-[12px] text-[var(--text-secondary)]">
                    Warehouse staff currently create shipping labels one by one during busy weeks.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Chapter 4: Dashboard & Status Guide
  return (
    <div className="flex h-full w-full">
      <MiniSidebar
        track="department"
        activeKey={localMs >= 4100 ? "guide" : "dashboard"}
      />
      <div className="flex-1 p-4">
        <div className="font-display text-sm font-bold text-[var(--text-primary)]">
          Dashboard
        </div>
        <div className="text-[9.5px] text-[var(--text-muted)]">Ops department overview</div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {[
            { label: "Open Requests", val: "5", sub: "1 completed" },
            { label: "Delivery Dates", val: "2", sub: "1 committed · 1 est." },
            { label: "Unscheduled", val: "1", sub: "Waiting review" },
            { label: "Needs Update", val: "1", sub: "Check-in due" },
          ].map((c, idx) => (
            <div
              key={c.label}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5"
              style={{
                opacity: localMs >= 400 + idx * 180 ? 1 : 0.35,
                transform: localMs >= 400 + idx * 180 ? "translateY(0)" : "translateY(4px)",
                transition: "all 300ms ease-out",
              }}
            >
              <div className="text-[8px] font-medium text-[var(--text-muted)]">{c.label}</div>
              <div className="mt-1 font-display text-base font-bold text-[var(--text-primary)]">
                {c.val}
              </div>
              <div className="text-[7.5px] text-[var(--text-muted)]">{c.sub}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 px-3 py-2 text-[9.5px] text-[var(--accent-text)]">
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <span>Open Status Guide anytime for plain-English label meanings.</span>
        </div>
      </div>
    </div>
  );
}

function ProductManagerScene({
  chapterIdx,
  localMs,
}: {
  chapterIdx: number;
  localMs: number;
}) {
  // Chapter 0: Dashboard Overview
  if (chapterIdx === 0) {
    return (
      <div className="flex h-full w-full">
        <MiniSidebar track="product" activeKey="dashboard" />
        <div className="flex-1 p-4">
          <div className="font-display text-sm font-bold text-[var(--text-primary)]">
            Dashboard
          </div>
          <div className="text-[9.5px] text-[var(--text-muted)]">
            All departments snapshot
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {[
              { label: "Open Requests", val: "12" },
              { label: "Committed", val: "3" },
              { label: "Estimates", val: "5" },
              { label: "Needs Update", val: "2" },
            ].map((c) => (
              <div
                key={c.label}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2"
              >
                <div className="text-[8px] text-[var(--text-muted)]">{c.label}</div>
                <div className="mt-0.5 font-display text-base font-bold text-[var(--text-primary)]">
                  {c.val}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
            <div className="text-[9px] font-semibold text-[var(--text-primary)]">
              Requests by Department
            </div>
            <div className="mt-2 space-y-1.5">
              {[
                { name: "Ops", pct: 75, color: "#4f46e5", n: 6 },
                { name: "Logistics", pct: 62, color: "#0284c7", n: 5 },
                { name: "Finance", pct: 40, color: "#059669", n: 3 },
                { name: "BD", pct: 28, color: "#d97706", n: 2 },
                { name: "HR", pct: 18, color: "#db2777", n: 1 },
              ].map((b) => (
                <div key={b.name} className="flex items-center gap-2 text-[8.5px]">
                  <span className="w-12 text-[var(--text-secondary)]">{b.name}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: localMs >= 600 ? `${b.pct}%` : "12%",
                        backgroundColor: b.color,
                      }}
                    />
                  </div>
                  <span className="w-4 text-right font-mono text-[var(--text-muted)]">
                    {b.n}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Chapter 1: Filter Across Departments
  if (chapterIdx === 1) {
    const opsFiltered = localMs >= 1850;
    const statusFiltered = localMs >= 3550;
    const rows = [
      { id: "O8", dept: "Ops", title: "Bulk upload shipping labels", status: "Submitted" },
      { id: "O9", dept: "Ops", title: "Farmer support workflow", status: "Submitted" },
      { id: "L10", dept: "Logistics", title: "Monthly delivery report", status: "Backlog" },
      { id: "F5", dept: "Finance", title: "Link invoices to POs", status: "Backlog" },
    ].filter((r) => {
      if (opsFiltered && r.dept !== "Ops") return false;
      if (statusFiltered && r.status !== "Submitted") return false;
      return true;
    });

    return (
      <div className="flex h-full w-full">
        <MiniSidebar
          track="product"
          activeKey={opsFiltered ? "ops-dept" : "all-dept"}
        />
        <div className="flex-1 p-4">
          <div className="font-display text-sm font-bold text-[var(--text-primary)]">
            All Requests {opsFiltered ? "· Ops" : ""}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[8.5px]">
            <span
              className={`rounded-md border px-2 py-1 font-medium ${
                statusFiltered
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              }`}
            >
              Status: {statusFiltered ? "Submitted" : "All"}
            </span>
            <span
              className={`rounded-md border px-2 py-1 font-medium ${
                opsFiltered
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              }`}
            >
              Department: {opsFiltered ? "Ops" : "All"}
            </span>
          </div>
          <div className="mt-2.5 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {rows.map((r, i) => (
              <div
                key={r.id}
                className={`flex items-center justify-between px-3 py-2 text-[9.5px] ${
                  i > 0 ? "border-t border-[var(--border-hairline)]" : ""
                }`}
              >
                <span className="truncate font-medium text-[var(--text-primary)]">
                  <span className="mr-2 font-mono text-[9px] text-[var(--text-muted)]">{r.id}</span>
                  {r.title}
                </span>
                <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[8.5px] text-[var(--text-secondary)]">
                  {r.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Chapter 2: Compliance Screening
  if (chapterIdx === 2) {
    const modalOpen = localMs >= 750;
    const reviewMode = localMs >= 2200;
    const cleared = localMs >= 3900;
    return (
      <div className="flex h-full w-full">
        <MiniSidebar track="product" activeKey="requests" />
        <div className="relative flex-1 p-4">
          <div className="font-display text-sm font-bold text-[var(--text-primary)]">
            All Requests
          </div>
          <div className="mt-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[9.5px] font-medium text-[var(--text-primary)]">
            O8 · Bulk upload shipping labels
          </div>
          {modalOpen && (
            <div className="animate-scale-in absolute inset-0 flex items-center justify-center bg-slate-950/30 p-4 backdrop-blur-[1px]">
              <div className="grid w-full max-w-[465px] grid-cols-[195px_1fr] overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] shadow-xl">
                <div className="border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-[8.5px]">
                  <div className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {reviewMode ? "Update request" : "Details"}
                  </div>
                  {reviewMode ? (
                    <div className="mt-2 space-y-2">
                      <div>
                        <div className="mb-1 text-[8px] font-medium text-[var(--text-muted)]">
                          Compliance screening
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {["No impact", "Needs review", "Cleared", "Blocked"].map((opt) => {
                            const active = cleared && opt === "Cleared";
                            return (
                              <span
                                key={opt}
                                className={`rounded border px-1.5 py-1 text-center text-[8px] font-semibold ${
                                  active
                                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                                }`}
                              >
                                {opt}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 space-y-1.5 text-[var(--text-secondary)]">
                      <div>Status: Submitted</div>
                      <div>Compliance: Pending PM check</div>
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <div className="font-display text-xs font-bold text-[var(--text-primary)]">
                    Upload shipping labels in bulk
                  </div>
                  <div className="mt-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2 text-[8.5px] text-amber-800 dark:text-amber-200">
                    <div className="flex items-center gap-1 font-semibold">
                      <ShieldCheck className="h-3 w-3" />
                      {cleared
                        ? "Compliance cleared"
                        : "Compliance screening · PM check required"}
                    </div>
                    {!reviewMode && (
                      <div className="mt-1.5 inline-block rounded bg-[var(--accent)] px-2 py-0.5 text-[8px] font-semibold text-white">
                        Update status & timing
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Chapter 3: Review & Set Timing
  if (chapterIdx === 3) {
    const statusPlanned = localMs >= 900;
    const isEstimate = localMs >= 2450;
    const saved = localMs >= 4300;
    return (
      <div className="flex h-full w-full">
        <MiniSidebar track="product" activeKey="requests" />
        <div className="relative flex flex-1 items-center justify-center bg-slate-950/30 p-4 backdrop-blur-[1px]">
          <div className="grid w-full max-w-[465px] grid-cols-[205px_1fr] overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] shadow-xl">
            <div className="space-y-2 border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-[8.5px]">
              <div className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Update request
              </div>
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-[var(--text-primary)]">
                Status: <span className="text-[var(--accent-text)]">{statusPlanned ? "Planned" : "Submitted"}</span>
              </div>
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-[var(--text-primary)]">
                Priority: High
              </div>
              <div>
                <div className="mb-1 text-[8px] text-[var(--text-muted)]">Delivery timing</div>
                <div className="flex gap-1">
                  {["No date yet", "Estimate", "Committed"].map((m) => {
                    const active = (isEstimate && m === "Estimate") || (!isEstimate && m === "No date yet");
                    return (
                      <span
                        key={m}
                        className={`rounded border px-1.5 py-0.5 text-[7.5px] font-semibold ${
                          active
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
                        }`}
                      >
                        {m}
                      </span>
                    );
                  })}
                </div>
                {isEstimate && (
                  <div className="animate-scale-in mt-1.5 grid grid-cols-2 gap-1 text-[8px]">
                    <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5">
                      18 Jan 2027
                    </div>
                    <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5">
                      29 Jan 2027
                    </div>
                  </div>
                )}
              </div>
              <div
                className={`rounded-md px-2 py-1 text-center text-[9px] font-semibold text-white ${
                  saved ? "bg-emerald-600" : "bg-[var(--accent)]"
                }`}
              >
                {saved ? "Update saved!" : "Save update"}
              </div>
            </div>
            <div className="p-3">
              <div className="font-display text-xs font-bold text-[var(--text-primary)]">
                Upload shipping labels in bulk
              </div>
              <div className="mt-3 grid grid-cols-6 gap-1">
                {["Sub", "Rev", "Bkl", "Pln", "Prg", "Don"].map((s, i) => {
                  const active = saved || statusPlanned ? i <= 3 : i === 0;
                  return (
                    <div key={s} className="flex flex-col items-center gap-0.5">
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-full text-[7.5px] font-bold transition-colors ${
                          active
                            ? "bg-[var(--accent)] text-white"
                            : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span className="text-[7px] text-[var(--text-muted)]">{s}</span>
                    </div>
                  );
                })}
              </div>
              {saved && (
                <div className="animate-scale-in mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2 text-[8.5px] font-medium text-emerald-700 dark:text-emerald-300">
                  Saved! Estimate 18 Jan – 29 Jan 2027 shared with Ops.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Chapter 4: Manage Users & Roles
  const modalOpen = localMs >= 650;
  const promoted = localMs >= 3350;
  return (
    <div className="flex h-full w-full">
      <MiniSidebar track="product" activeKey="account" />
      <div className="relative flex-1 p-4">
        <div className="font-display text-sm font-bold text-[var(--text-primary)]">
          All Requests
        </div>
        {modalOpen && (
          <div className="animate-scale-in absolute inset-0 flex items-center justify-center bg-slate-950/30 p-4 backdrop-blur-[1px]">
            <div className="w-full max-w-[390px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-3.5 shadow-xl">
              <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] pb-2">
                <Users className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                  Manage users & roles
                </span>
              </div>
              <div className="mt-2.5 space-y-2 text-[9px]">
                {[
                  { name: "Benjamina", email: "benjamina@vitara.ag", role: "Product Team", dept: "Product" },
                  { name: "Emmanuel", email: "emmanuel@vitara.ag", role: "Product Team", dept: "Product" },
                  { name: "Ama Mensah", email: "ama@vitara.ag", role: promoted ? "Stakeholder" : "Requester", dept: "BD", hl: promoted },
                ].map((u) => (
                  <div
                    key={u.email}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                      u.hl
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]/40"
                        : "border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--text-primary)]">{u.name}</div>
                      <div className="truncate text-[7.5px] text-[var(--text-muted)]">{u.email}</div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[8px] font-medium">
                        {u.role}
                      </span>
                      <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[8px] font-medium">
                        {u.dept}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ProductTourOverlayProps {
  open: boolean;
  activePersona: AuthUser;
  onClose: () => void;
  onOpenRealSubmit?: () => void;
}

export function ProductTourOverlay({
  open,
  activePersona,
  onClose,
  onOpenRealSubmit,
}: ProductTourOverlayProps) {
  const defaultTrack: TourTrack =
    activePersona.role === "product" ? "product" : "department";
  const [track, setTrack] = useState<TourTrack>(defaultTrack);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const elapsedRef = useRef(0);
  const playingRef = useRef(false);
  const finishedRef = useRef(false);
  const lastFrameRef = useRef<number | null>(null);

  const chapters = track === "product" ? PM_CHAPTERS : DEPT_CHAPTERS;
  const keyframes = track === "product" ? PM_KEYFRAMES : DEPT_KEYFRAMES;

  const seekTo = useCallback((targetMs: number, keepPlaying = true) => {
    const clamped = Math.max(0, Math.min(TOTAL_TOUR_MS, targetMs));
    elapsedRef.current = clamped;
    finishedRef.current = clamped >= TOTAL_TOUR_MS;
    playingRef.current = keepPlaying && !finishedRef.current;
    lastFrameRef.current = null;
    setElapsedMs(clamped);
    setFinished(finishedRef.current);
    setPlaying(playingRef.current);
  }, []);

  const handleTrackSwitch = useCallback(
    (next: TourTrack) => {
      setTrack(next);
      seekTo(0, true);
    },
    [seekTo]
  );

  // Start playback whenever modal opens
  useEffect(() => {
    if (!open) {
      playingRef.current = false;
      lastFrameRef.current = null;
      setPlaying(false);
      return;
    }

    setReducedMotion(
      typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    );
    setTrack(activePersona.role === "product" ? "product" : "department");
    elapsedRef.current = 0;
    finishedRef.current = false;
    playingRef.current = true;
    lastFrameRef.current = null;
    setElapsedMs(0);
    setFinished(false);
    setPlaying(true);

    let rafId = 0;
    const tick = (now: number) => {
      if (!playingRef.current || finishedRef.current) {
        lastFrameRef.current = now;
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const delta = Math.min(100, Math.max(0, now - lastFrameRef.current));
      lastFrameRef.current = now;
      const nextMs = Math.min(TOTAL_TOUR_MS, elapsedRef.current + delta);
      elapsedRef.current = nextMs;
      setElapsedMs(nextMs);

      if (nextMs >= TOTAL_TOUR_MS) {
        playingRef.current = false;
        finishedRef.current = true;
        setPlaying(false);
        setFinished(true);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, activePersona.role]);

  // Keyboard shortcuts: Escape closes, Space toggles play/pause, Left/Right jumps chapters
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === " ") {
        e.preventDefault();
        if (finishedRef.current) {
          seekTo(0, true);
        } else {
          const next = !playingRef.current;
          playingRef.current = next;
          lastFrameRef.current = null;
          setPlaying(next);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        const cur = Math.min(4, Math.floor(elapsedRef.current / CHAPTER_MS));
        seekTo(Math.min(4, cur + 1) * CHAPTER_MS, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const cur = Math.min(4, Math.floor(elapsedRef.current / CHAPTER_MS));
        seekTo(Math.max(0, cur - 1) * CHAPTER_MS, true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, seekTo]);

  if (!open) return null;

  const chapterIdx = Math.min(4, Math.floor(elapsedMs / CHAPTER_MS));
  const localMs = elapsedMs >= TOTAL_TOUR_MS ? CHAPTER_MS : elapsedMs - chapterIdx * CHAPTER_MS;
  const chapter = chapters[chapterIdx];
  const frames = keyframes[chapterIdx];
  const pose = interpolateKeyframes(frames, localMs);
  const ripple = activeRipple(frames, localMs);
  const progressPct = Math.min(100, Math.max(0, (elapsedMs / TOTAL_TOUR_MS) * 100));

  function handlePlayPause() {
    if (finishedRef.current) {
      seekTo(0, true);
      return;
    }
    const next = !playingRef.current;
    playingRef.current = next;
    lastFrameRef.current = null;
    setPlaying(next);
  }

  function handleScrub(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(frac * TOTAL_TOUR_MS, playingRef.current || finishedRef.current);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-tour-title"
      className="animate-fade-in fixed inset-0 z-[80] flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
    >
      <div
        className="animate-scale-in w-full max-w-[820px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)]"
        style={{ boxShadow: "var(--shadow-popover)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-surface)] px-4 py-3">
          <div className="flex items-center gap-3">
            <h2
              id="quick-tour-title"
              className="font-display text-sm font-semibold text-[var(--text-primary)]"
            >
              Quick Tour
            </h2>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => handleTrackSwitch("department")}
                className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                  track === "department"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Department
              </button>
              <button
                type="button"
                onClick={() => handleTrackSwitch("product")}
                className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                  track === "product"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Product Manager
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--accent-text)] sm:inline-flex">
              {String(chapterIdx + 1).padStart(2, "0")} / 05 · {chapter.label}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick tour"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 16:9 Animated Video Stage */}
        <div className="relative aspect-[16/9] w-full select-none overflow-hidden border-y border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          <div
            className="relative h-full w-full"
            style={
              reducedMotion
                ? undefined
                : {
                    transform: `scale(${pose.scale})`,
                    transformOrigin: `${pose.originX}% ${pose.originY}%`,
                    transition: "transform 80ms linear",
                  }
            }
          >
            {track === "department" ? (
              <DepartmentScene chapterIdx={chapterIdx} localMs={localMs} />
            ) : (
              <ProductManagerScene chapterIdx={chapterIdx} localMs={localMs} />
            )}

            {/* Click Ripple */}
            {ripple && (
              <span
                key={`${track}-${chapterIdx}-${ripple.key}`}
                className="animate-tour-ripple pointer-events-none absolute z-30 rounded-full border-2"
                style={{
                  left: `${ripple.x}%`,
                  top: `${ripple.y}%`,
                  width: 26,
                  height: 26,
                  borderColor: "#6366f1",
                  backgroundColor: "rgba(99, 102, 241, 0.25)",
                }}
              />
            )}

            {/* Animated Vector Pointer Cursor */}
            <div
              className="pointer-events-none absolute z-40"
              style={{
                left: `${pose.x}%`,
                top: `${pose.y}%`,
                transform: `translate(-4px, -2px) scale(${ripple ? 0.86 : 1})`,
                filter: "drop-shadow(0 4px 10px rgba(2, 6, 23, 0.4))",
              }}
              aria-hidden="true"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 28 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M5 3L22.5 14.2L14.2 15.8L10.4 23.6L5 3Z"
                  fill="#0f172a"
                  stroke="#ffffff"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Caption Pill Inside Video Frame */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-50 flex justify-center">
            <div
              key={`${track}-${chapter.id}`}
              className="animate-scale-in inline-flex max-w-full items-center gap-2 rounded-full border px-3.5 py-1.5 backdrop-blur-md"
              style={{
                backgroundColor: "rgba(15, 23, 42, 0.86)",
                borderColor: "rgba(129, 140, 248, 0.35)",
                boxShadow: "0 8px 22px rgba(2, 6, 23, 0.35)",
              }}
            >
              <span
                className="shrink-0 font-mono text-[10px] font-bold"
                style={{ color: "#a5b4fc" }}
              >
                {String(chapterIdx + 1).padStart(2, "0")} / 05
              </span>
              <span
                className="truncate text-[11px] font-medium"
                style={{ color: "#f8fafc" }}
              >
                {chapter.caption}
              </span>
            </div>
          </div>
        </div>

        {/* Video Player Controls Bar */}
        <div className="flex items-center gap-2.5 bg-[var(--bg-surface)] px-4 py-3">
          <button
            type="button"
            onClick={handlePlayPause}
            aria-label={
              finished ? "Replay tour" : playing ? "Pause tour" : "Play tour"
            }
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm transition-transform hover:scale-105 active:scale-95"
          >
            {finished ? (
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            ) : playing ? (
              <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            ) : (
              <Play
                className="h-3.5 w-3.5 translate-x-[1px] fill-current"
                aria-hidden="true"
              />
            )}
          </button>

          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={() => seekTo(Math.max(0, chapterIdx - 1) * CHAPTER_MS, true)}
              disabled={chapterIdx === 0}
              aria-label="Previous chapter"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => seekTo(Math.min(4, chapterIdx + 1) * CHAPTER_MS, true)}
              disabled={chapterIdx === 4}
              aria-label="Next chapter"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Interactive Scrubber + 5 Chapter Dots */}
          <div className="relative flex min-w-0 flex-1 items-center gap-2.5">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Tour playback progress"
              aria-valuemin={0}
              aria-valuemax={30}
              aria-valuenow={Math.round(elapsedMs / 1000)}
              onClick={handleScrub}
              className="relative h-6 flex-1 cursor-pointer select-none"
            >
              <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-[var(--border-hairline)]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${progressPct}%`,
                    background: "linear-gradient(90deg, #4f46e5 0%, #818cf8 100%)",
                  }}
                />
              </div>

              {chapters.map((ch, idx) => {
                const leftPct = (ch.startMs / TOTAL_TOUR_MS) * 100;
                const active = idx === chapterIdx;
                const passed = elapsedMs >= ch.startMs;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    aria-label={`Jump to step ${idx + 1}: ${ch.label}`}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      seekTo(ch.startMs, true);
                    }}
                    className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full transition-transform hover:scale-125"
                    style={{
                      left: `${leftPct}%`,
                      width: active ? 11 : 7,
                      height: active ? 11 : 7,
                      backgroundColor: active
                        ? "#ffffff"
                        : passed
                          ? "var(--accent)"
                          : "var(--border-strong)",
                      border: active ? "2px solid var(--accent)" : "none",
                      boxShadow: active
                        ? "0 0 0 3px var(--accent-soft)"
                        : "none",
                    }}
                  />
                );
              })}

              {hoverIdx !== null && (
                <div
                  className="pointer-events-none absolute -top-7 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] shadow-sm"
                  style={{
                    left: `${Math.max(10, Math.min(90, (chapters[hoverIdx].startMs / TOTAL_TOUR_MS) * 100))}%`,
                  }}
                >
                  {hoverIdx + 1}. {chapters[hoverIdx].label}
                </div>
              )}
            </div>

            <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {formatTime(elapsedMs)} / 0:30
            </span>
          </div>

          {activePersona.role === "requester" && onOpenRealSubmit ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRealSubmit();
              }}
              className="hidden h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Request</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="hidden h-8 shrink-0 cursor-pointer items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] sm:inline-flex"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
