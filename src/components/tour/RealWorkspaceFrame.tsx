"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { CalendarRange, Kanban, List, X } from "lucide-react";
import {
  canViewAllTeams,
  computeRequestCounts,
  getRequesterStage,
} from "@/lib/rules";
import {
  REQUESTER_STAGES,
  REQUEST_STATUSES,
  TEAMS,
  type AuthUser,
  type NotificationRecord,
  type RequestRecord,
  type RequestType,
  type TeamName,
} from "@/lib/types";
import { Sidebar, type NavSection } from "../Sidebar";
import { WorkspaceHeader } from "../WorkspaceHeader";
import { TOUR_TODAY } from "./tourFixtures";

const SECTION_HEADINGS: Record<NavSection, { title: string }> = {
  all: { title: "All Requests" },
  mine: { title: "Requests" },
  insights: { title: "Dashboard" },
  assistant: { title: "AI Feature Request Assistant" },
  guide: { title: "Status Guide" },
};

const noop = () => {};
const noopAsync = async () => {};

interface RealWorkspaceFrameProps {
  activePersona: AuthUser;
  activeNav: NavSection;
  requests: RequestRecord[];
  filteredCount?: number;
  selectedTeam?: "All" | TeamName;
  viewMode?: "list" | "board" | "timeline";
  statusFilter?: string;
  typeFilter?: "All" | RequestType;
  sortBy?: "active" | "updated" | "newest" | "id";
  searchQuery?: string;
  theme?: "light" | "dark";
  sidebarCollapsed?: boolean;
  notifOpen?: boolean;
  notifRead?: boolean;
  emailNotificationsConfigured?: boolean;
  emailNotificationsEnabled?: boolean;
  sendingTestEmail?: boolean;
  accountMenuOpen?: boolean;
  scrollTop?: number;
  notifications: NotificationRecord[];
  children: ReactNode;
  overlay?: ReactNode;
}

export function RealWorkspaceFrame({
  activePersona,
  activeNav,
  requests,
  filteredCount,
  selectedTeam = "All",
  viewMode = "list",
  statusFilter = "All",
  typeFilter = "All",
  sortBy = "active",
  searchQuery = "",
  theme = "light",
  sidebarCollapsed = false,
  notifOpen = false,
  notifRead = false,
  emailNotificationsConfigured = true,
  emailNotificationsEnabled = true,
  sendingTestEmail = false,
  accountMenuOpen = false,
  scrollTop = 0,
  notifications,
  children,
  overlay,
}: RealWorkspaceFrameProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollTop;
    }
  }, [scrollTop, activeNav, viewMode]);

  const canSeeAllTeams = canViewAllTeams(activePersona.role);
  const counts = useMemo(() => computeRequestCounts(requests), [requests]);

  const teamCounts = useMemo(() => {
    const map = {} as Record<TeamName, number>;
    for (const t of TEAMS) map[t] = 0;
    for (const r of requests) {
      map[r.team] = (map[r.team] ?? 0) + 1;
    }
    return map;
  }, [requests]);

  const businessStageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of REQUESTER_STAGES) map[s] = 0;
    map.Declined = 0;
    map.Withdrawn = 0;
    for (const r of requests) {
      const st = getRequesterStage(r);
      map[st] = (map[st] ?? 0) + 1;
    }
    return map;
  }, [requests]);

  const displayNotifs = useMemo(
    () =>
      notifications.map((n) => (notifRead ? { ...n, isRead: true } : n)),
    [notifications, notifRead]
  );
  const unreadCount = displayNotifs.filter((n) => !n.isRead).length;

  const isRequestsView = activeNav === "all" || activeNav === "mine";
  const hasActiveFilters =
    statusFilter !== "All" ||
    typeFilter !== "All" ||
    selectedTeam !== "All" ||
    searchQuery.trim().length > 0;

  return (
    <div
      data-theme={theme}
      className="relative flex h-[720px] w-[1280px] overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      {/* Real Sidebar */}
      <Sidebar
        activeNav={activeNav}
        onSelectNav={noop}
        selectedTeam={selectedTeam}
        onSelectTeam={noop}
        counts={counts}
        teamCounts={teamCounts}
        activePersona={activePersona}
        onSignOut={noop}
        onOpenManageUsers={
          activePersona.role === "product" ? noop : undefined
        }
        onOpenSubmit={noop}
        onResetDemo={noopAsync}
        collapsed={sidebarCollapsed}
        mobileOpen={false}
        onCloseMobile={noop}
        tourAccountOpen={accountMenuOpen}
        forceDesktop
      />

      {/* Right Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <WorkspaceHeader
          activeNav={activeNav}
          today={TOUR_TODAY}
          activePersona={activePersona}
          searchQuery={searchQuery}
          onSearchChange={noop}
          searchInputRef={searchInputRef}
          theme={theme}
          onToggleTheme={noop}
          notifications={displayNotifs}
          unreadCount={unreadCount}
          emailNotificationsConfigured={emailNotificationsConfigured}
          emailNotificationsEnabled={emailNotificationsEnabled}
          sendingTestEmail={sendingTestEmail}
          onToggleEmailNotifications={noop}
          onSendTestEmail={noop}
          onOpenNotification={noop}
          onMarkAllRead={noop}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={noop}
          onOpenMobileMenu={noop}
          tourNotifOpen={notifOpen}
        />

        <div
          ref={scrollRef}
          data-workspace-scroll
          className="flex-1 overflow-y-auto [scrollbar-gutter:stable]"
        >
          <main className="mx-auto w-full max-w-[1440px] space-y-5 px-6 py-5">
            {/* Exact Real Page Heading + View Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1
                className="flex flex-wrap items-center gap-2 font-display text-2xl font-bold tracking-tight"
                style={{ color: "var(--text-primary)" }}
              >
                <span>{SECTION_HEADINGS[activeNav].title}</span>
                {!canSeeAllTeams &&
                  activeNav !== "guide" &&
                  activeNav !== "assistant" && (
                    <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-sans text-[11px] font-medium text-[var(--text-muted)]">
                      {activePersona.team} department
                    </span>
                  )}
                {canSeeAllTeams &&
                  selectedTeam !== "All" &&
                  activeNav !== "guide" &&
                  activeNav !== "assistant" && (
                    <span
                      className="text-base font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      · {selectedTeam}
                    </span>
                  )}
              </h1>

              {isRequestsView && (
                <div
                  className="inline-flex rounded-lg border p-0.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-hairline)",
                    boxShadow: "var(--shadow-card)",
                  }}
                  role="tablist"
                  aria-label="Request view mode"
                >
                  {(
                    [
                      { id: "board", label: "Board", icon: Kanban },
                      { id: "list", label: "List", icon: List },
                      { id: "timeline", label: "Timeline", icon: CalendarRange },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = viewMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                          active
                            ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Exact Real Filter & Sort Toolbar */}
            {isRequestsView && (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={statusFilter}
                    onChange={noop}
                    aria-label="Filter by status"
                    className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-0 text-xs font-medium text-[var(--text-primary)] outline-none"
                  >
                    <option value="All">Status: All</option>
                    <option value="Open">Status: Open only</option>
                    <option value="NeedsAttention">
                      Needs attention ({counts.needsUpdate})
                    </option>
                    <option value="Compliance">
                      Compliance check ({counts.compliance})
                    </option>
                    <option value="Unscheduled">
                      Status: Not scheduled yet
                    </option>
                    {canSeeAllTeams ? (
                      <>
                        {REQUEST_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s} ({counts.byStatus[s] ?? 0})
                          </option>
                        ))}
                      </>
                    ) : (
                      <>
                        {REQUESTER_STAGES.map((s) => (
                          <option key={s} value={s}>
                            {s} ({businessStageCounts[s] ?? 0})
                          </option>
                        ))}
                        <option value="Declined">
                          Declined ({businessStageCounts.Declined ?? 0})
                        </option>
                        <option value="Withdrawn">
                          Withdrawn ({businessStageCounts.Withdrawn ?? 0})
                        </option>
                      </>
                    )}
                  </select>

                  {canSeeAllTeams && (
                    <select
                      value={selectedTeam}
                      onChange={noop}
                      aria-label="Filter by department"
                      className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-0 text-xs font-medium text-[var(--text-primary)] outline-none"
                    >
                      <option value="All">Department: All</option>
                      {TEAMS.map((t) => (
                        <option key={t} value={t}>
                          {t} ({teamCounts[t] ?? 0})
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={typeFilter}
                    onChange={noop}
                    aria-label="Filter by request type"
                    className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-0 text-xs font-medium text-[var(--text-primary)] outline-none"
                  >
                    <option value="All">Type: All</option>
                    <option value="feature">Feature</option>
                    <option value="data_export">Data Export</option>
                  </select>

                  <select
                    value={sortBy}
                    onChange={noop}
                    aria-label="Sort requests"
                    className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-0 text-xs font-medium text-[var(--text-secondary)] outline-none"
                  >
                    <option value="active">Sort: Active first</option>
                    <option value="updated">Sort: Recently updated</option>
                    <option value="newest">Sort: Newest submitted</option>
                    <option value="id">Sort: Request ID</option>
                  </select>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[var(--accent-text)]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear filters</span>
                    </button>
                  )}
                </div>

                <div
                  className="text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  Showing{" "}
                  <strong
                    className="font-semibold tabular-nums"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {filteredCount ?? requests.length}
                  </strong>{" "}
                  of {counts.all} requests
                </div>
              </div>
            )}

            {children}
          </main>
        </div>
      </div>

      {/* Contained real modal/drawer overlay inside the 1280×720 stage */}
      {overlay}
    </div>
  );
}
