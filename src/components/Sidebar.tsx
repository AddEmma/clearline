"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ChevronsUpDown,
  DownloadCloud,
  Inbox,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  UploadCloud,
  User,
  Users,
  X,
} from "lucide-react";
import { canViewAllTeams } from "@/lib/rules";
import {
  TEAMS,
  type AuthUser,
  type RequestCounts,
  type TeamName,
} from "@/lib/types";
import { BrandLogo } from "./BrandLogo";
import { AvatarInitials } from "./StatusBadges";

export type NavSection =
  | "all"
  | "mine"
  | "attention"
  | "compliance"
  | "insights"
  | "assistant"
  | "guide";

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  selectedTeam: "All" | TeamName;
  onSelectTeam: (team: "All" | TeamName) => void;
  counts: RequestCounts;
  myRequestsCount: number;
  teamCounts: Record<TeamName, number>;
  activePersona: AuthUser;
  onSignOut: () => void;
  onOpenManageUsers?: () => void;
  onOpenSubmit: () => void;
  onResetDemo: () => Promise<void>;
  sheetsConfigured?: boolean;
  sheetsSyncing?: "push" | "pull" | null;
  onPushToSheet?: () => void;
  onPullFromSheet?: () => void;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const TEAM_DOT_COLORS: Record<TeamName, string> = {
  Ops: "#4f46e5",
  Logistics: "#0284c7",
  Finance: "#059669",
  BD: "#d97706",
  "Not stated": "#64748b",
};

function SidebarContent({
  activeNav,
  onSelectNav,
  selectedTeam,
  onSelectTeam,
  counts,
  myRequestsCount,
  teamCounts,
  activePersona,
  onSignOut,
  onOpenManageUsers,
  onOpenSubmit,
  onResetDemo,
  sheetsConfigured = false,
  sheetsSyncing = null,
  onPushToSheet,
  onPullFromSheet,
  collapsed,
  onCloseMobile,
}: Omit<SidebarProps, "mobileOpen">) {
  const [accountOpen, setAccountOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
        setConfirmReset(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const canSubmit = activePersona.role !== "stakeholder";
  const canSeeAllTeams = canViewAllTeams(activePersona.role);

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    badge?: number | string;
    badgeTone?: "neutral" | "amber" | "rose" | "accent";
  }> = [
    {
      id: "all",
      label: canSeeAllTeams
        ? "All Requests"
        : `${activePersona.team} Requests`,
      icon: (
        <Inbox className="h-4 w-4 shrink-0" strokeWidth={1.85} aria-hidden="true" />
      ),
      badge: counts.all,
      badgeTone: "neutral",
    },
    ...(activePersona.role === "requester"
      ? [
          {
            id: "mine" as NavSection,
            label: "My Requests",
            icon: (
              <User
                className="h-4 w-4 shrink-0"
                strokeWidth={1.85}
                aria-hidden="true"
              />
            ),
            badge: myRequestsCount,
            badgeTone: "neutral" as const,
          },
        ]
      : []),
    {
      id: "attention",
      label: "Needs Attention",
      icon: (
        <AlertTriangle
          className="h-4 w-4 shrink-0"
          strokeWidth={1.85}
          aria-hidden="true"
        />
      ),
      badge: counts.needsUpdate,
      badgeTone: "amber",
    },
    {
      id: "compliance",
      label: "Compliance Queue",
      icon: (
        <ShieldAlert
          className="h-4 w-4 shrink-0"
          strokeWidth={1.85}
          aria-hidden="true"
        />
      ),
      badge: counts.compliance,
      badgeTone: "rose",
    },
    {
      id: "insights",
      label: "Insights",
      icon: (
        <BarChart3
          className="h-4 w-4 shrink-0"
          strokeWidth={1.85}
          aria-hidden="true"
        />
      ),
    },
    {
      id: "assistant",
      label: "AI Assistant",
      icon: (
        <Sparkles
          className="h-4 w-4 shrink-0"
          strokeWidth={1.85}
          aria-hidden="true"
        />
      ),
      badge: "AI",
      badgeTone: "accent",
    },
    {
      id: "guide",
      label: "Status & Timing Guide",
      icon: (
        <BookOpen
          className="h-4 w-4 shrink-0"
          strokeWidth={1.85}
          aria-hidden="true"
        />
      ),
    },
  ];

  async function handleConfirmReset() {
    setResetting(true);
    try {
      await onResetDemo();
      setConfirmReset(false);
      setAccountOpen(false);
      onCloseMobile();
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="flex h-full w-full flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)]">
      {/* Brand Lockup */}
      <div
        className={`flex h-14 shrink-0 items-center border-b border-[var(--border-hairline)] ${
          collapsed ? "justify-center px-0" : "justify-between px-4"
        }`}
      >
        <div
          className={`flex items-center ${collapsed ? "justify-center" : "gap-2.5"}`}
          title={collapsed ? "Clearline — Product Ops" : undefined}
        >
          <BrandLogo size={32} className="shadow-sm" />
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <div className="truncate font-display text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                Clearline
              </div>
              <div className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                Product Ops
              </div>
            </div>
          )}
        </div>
        {!collapsed && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Primary Action */}
      <div className={`pb-2 pt-4 ${collapsed ? "px-2" : "px-3"}`}>
        {canSubmit ? (
          <button
            type="button"
            data-tour="new-request-btn"
            onClick={() => {
              onOpenSubmit();
              onCloseMobile();
            }}
            title={collapsed ? "New Request" : undefined}
            aria-label="New Request"
            className={`flex h-9 items-center justify-center rounded-lg bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)] shadow-sm transition-all hover:bg-[var(--accent-hover)] active:scale-[0.98] ${
              collapsed ? "mx-auto w-9 px-0" : "w-full gap-1.5"
            }`}
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
            {!collapsed && <span className="whitespace-nowrap">New Request</span>}
          </button>
        ) : (
          <div
            title={collapsed ? "Read-only view" : undefined}
            className={`flex h-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)] ${
              collapsed ? "mx-auto w-9 px-0" : "w-full gap-1.5"
            }`}
          >
            <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
            {!collapsed && <span className="whitespace-nowrap">Read-only view</span>}
          </div>
        )}
      </div>

      {/* Navigation Sections */}
      <nav
        className={`flex-1 overflow-y-auto overscroll-contain py-3 ${
          collapsed ? "px-2" : "px-3"
        }`}
        aria-label="Workspace navigation"
      >
        {!collapsed && (
          <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Workspace
          </div>
        )}
        <ul className="space-y-0.5">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            const tooltip =
              item.badge !== undefined ? `${item.label} (${item.badge})` : item.label;
            const badgeClass =
              item.badgeTone === "amber" && Number(item.badge ?? 0) > 0
                ? "border-[var(--amber-border)] bg-[var(--amber-bg)] text-[var(--amber-text)]"
                : item.badgeTone === "rose" && Number(item.badge ?? 0) > 0
                  ? "border-[var(--rose-border)] bg-[var(--rose-bg)] text-[var(--rose-text)]"
                  : item.badgeTone === "accent"
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                    : active
                      ? "border-[var(--accent-border)] bg-[var(--bg-surface)] text-[var(--accent-text)]"
                      : "border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)]";

            const dotClass =
              item.badgeTone === "amber" && Number(item.badge ?? 0) > 0
                ? "bg-[var(--amber-text)]"
                : item.badgeTone === "rose" && Number(item.badge ?? 0) > 0
                  ? "bg-[var(--rose-text)]"
                  : null;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  data-tour={`nav-${item.id}`}
                  onClick={() => {
                    onSelectNav(item.id);
                    onCloseMobile();
                  }}
                  title={collapsed ? tooltip : undefined}
                  aria-label={collapsed ? tooltip : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-9 items-center rounded-lg text-xs font-medium transition-colors ${
                    collapsed
                      ? "mx-auto w-9 justify-center px-0"
                      : "w-full justify-between gap-2 px-2.5"
                  } ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={
                        active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                      }
                    >
                      {item.icon}
                    </span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>

                  {!collapsed && item.badge !== undefined && (
                    <span
                      className={`inline-flex min-w-[22px] items-center justify-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none ${badgeClass}`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {collapsed && dotClass && (
                    <span
                      className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-[var(--bg-sidebar)] ${dotClass}`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {/* Teams Section */}
        {canSeeAllTeams ? (
          <>
            {collapsed ? (
              <div className="my-3 border-t border-[var(--border-hairline)]" />
            ) : (
              <div className="mb-1.5 mt-6 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Teams
              </div>
            )}
            <ul className="space-y-0.5">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onSelectTeam("All");
                    if (activeNav === "guide" || activeNav === "assistant") {
                      onSelectNav("all");
                    }
                    onCloseMobile();
                  }}
                  title={collapsed ? `All teams (${counts.all})` : undefined}
                  aria-label={collapsed ? `All teams (${counts.all})` : undefined}
                  className={`flex h-8 items-center rounded-lg text-xs font-medium transition-colors ${
                    collapsed
                      ? "mx-auto w-9 justify-center px-0"
                      : "w-full justify-between px-2.5"
                  } ${
                    selectedTeam === "All" &&
                    activeNav !== "guide" &&
                    activeNav !== "assistant"
                      ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-inset ring-[var(--border-hairline)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {collapsed ? (
                    <span
                      className="h-2.5 w-2.5 rounded-full border-2 border-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <>
                      <span>All teams</span>
                      <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                        {counts.all}
                      </span>
                    </>
                  )}
                </button>
              </li>
              {TEAMS.map((team) => {
                const active =
                  selectedTeam === team &&
                  activeNav !== "guide" &&
                  activeNav !== "assistant";
                const count = teamCounts[team] ?? 0;
                return (
                  <li key={team}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTeam(team);
                        if (activeNav === "guide" || activeNav === "assistant") {
                          onSelectNav("all");
                        }
                        onCloseMobile();
                      }}
                      title={collapsed ? `${team} (${count})` : undefined}
                      aria-label={collapsed ? `${team} (${count})` : undefined}
                      className={`flex h-8 items-center rounded-lg text-xs font-medium transition-colors ${
                        collapsed
                          ? "mx-auto w-9 justify-center px-0"
                          : "w-full justify-between px-2.5"
                      } ${
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-inset ring-[var(--accent-border)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {collapsed ? (
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: TEAM_DOT_COLORS[team] }}
                          aria-hidden="true"
                        />
                      ) : (
                        <>
                          <span className="flex items-center gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: TEAM_DOT_COLORS[team] }}
                              aria-hidden="true"
                            />
                            <span>{team}</span>
                          </span>
                          <span
                            className={`text-[11px] tabular-nums ${
                              active
                                ? "text-[var(--accent-text)]"
                                : "text-[var(--text-muted)]"
                            }`}
                          >
                            {count}
                          </span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
            {!collapsed && (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Team scope
              </div>
            )}
            <div
              title={
                collapsed
                  ? `${activePersona.team} only (${counts.all}) — Only requests for your team are visible`
                  : "Only requests for your team are visible"
              }
              className={`flex h-8 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] ${
                collapsed
                  ? "mx-auto w-9 justify-center px-0"
                  : "w-full justify-between px-2.5"
              }`}
            >
              {collapsed ? (
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor:
                      TEAM_DOT_COLORS[activePersona.team as TeamName] ??
                      "#64748b",
                  }}
                  aria-hidden="true"
                />
              ) : (
                <>
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          TEAM_DOT_COLORS[activePersona.team as TeamName] ??
                          "#64748b",
                      }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{activePersona.team}</span>
                    <Lock
                      className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                    {counts.all}
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Product Team Google Sheets Sync Controls */}
        {activePersona.role === "product" &&
          onPushToSheet &&
          onPullFromSheet && (
            <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
              {!collapsed && (
                <div className="mb-1.5 flex items-center justify-between px-2.5">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Google Sheets
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--text-muted)]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: sheetsConfigured
                          ? "var(--committed-text)"
                          : "var(--amber-text)",
                      }}
                    />
                    {sheetsConfigured ? "Synced" : "Setup"}
                  </span>
                </div>
              )}
              <div className="space-y-1">
                <button
                  type="button"
                  disabled={Boolean(sheetsSyncing)}
                  onClick={() => {
                    onPushToSheet();
                    onCloseMobile();
                  }}
                  title={collapsed ? "Push all to Sheet" : undefined}
                  aria-label="Push all to Sheet"
                  className={`flex h-8 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-60 ${
                    collapsed
                      ? "mx-auto w-9 justify-center px-0"
                      : "w-full gap-2 px-2.5"
                  }`}
                >
                  {sheetsSyncing === "push" ? (
                    <Loader2
                      className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <UploadCloud
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  )}
                  {!collapsed && (
                    <span className="truncate">
                      {sheetsSyncing === "push"
                        ? "Pushing..."
                        : "Push all to Sheet"}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  disabled={Boolean(sheetsSyncing)}
                  onClick={() => {
                    onPullFromSheet();
                    onCloseMobile();
                  }}
                  title={collapsed ? "Pull from Sheet" : undefined}
                  aria-label="Pull from Sheet"
                  className={`flex h-8 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-60 ${
                    collapsed
                      ? "mx-auto w-9 justify-center px-0"
                      : "w-full gap-2 px-2.5"
                  }`}
                >
                  {sheetsSyncing === "pull" ? (
                    <Loader2
                      className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <DownloadCloud
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  )}
                  {!collapsed && (
                    <span className="truncate">
                      {sheetsSyncing === "pull"
                        ? "Pulling..."
                        : "Pull from Sheet"}
                    </span>
                  )}
                </button>
              </div>
            </div>
          )}
      </nav>

      {/* Bottom Signed-in Account Menu */}
      <div
        className="relative shrink-0 border-t border-[var(--border-hairline)] p-2.5"
        ref={accountRef}
      >
        <button
          type="button"
          onClick={() => {
            setAccountOpen((v) => !v);
            setConfirmReset(false);
          }}
          aria-expanded={accountOpen}
          aria-label="Open account menu"
          title={
            collapsed
              ? `${activePersona.name} · ${activePersona.email}`
              : undefined
          }
          className={`flex items-center rounded-lg text-left transition-colors hover:bg-[var(--bg-subtle)] ${
            collapsed ? "mx-auto h-10 w-10 justify-center p-0" : "w-full gap-2.5 p-2"
          }`}
        >
          <AvatarInitials
            name={activePersona.name}
            role={activePersona.role}
            size="md"
          />
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {activePersona.name}
                </div>
                <div className="truncate text-[11px] text-[var(--text-muted)]">
                  {activePersona.email}
                </div>
              </div>
              <ChevronsUpDown
                className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                aria-hidden="true"
              />
            </>
          )}
        </button>

        {accountOpen && (
          <div
            className={`animate-scale-in absolute z-50 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-1.5 ${
              collapsed
                ? "bottom-2 left-full ml-2 w-64"
                : "bottom-full left-2.5 right-2.5 mb-2"
            }`}
            style={{
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="px-2.5 py-2">
              <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {activePersona.name}
              </div>
              <div className="truncate text-[11px] text-[var(--text-muted)]">
                {activePersona.email}
              </div>
              <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                {activePersona.roleLabel}
              </div>
            </div>

            <div className="my-1 border-t border-[var(--border-hairline)]" />

            {activePersona.role === "product" && (
              <>
                {onOpenManageUsers && (
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      onCloseMobile();
                      onOpenManageUsers();
                    }}
                    className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Manage users</span>
                  </button>
                )}

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset demo data</span>
                  </button>
                ) : (
                  <div className="p-2">
                    <p className="text-[11px] leading-[16px] text-[var(--text-secondary)]">
                      Restore the 15 sample requests and histories?
                    </p>
                    <div className="mt-2 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="h-7 rounded-md border border-[var(--border-hairline)] px-2 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={resetting}
                        onClick={handleConfirmReset}
                        className="h-7 rounded-md bg-[var(--accent)] px-2 text-[11px] font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
                      >
                        {resetting ? "Resetting..." : "Confirm"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="my-1 border-t border-[var(--border-hairline)]" />
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setAccountOpen(false);
                onCloseMobile();
                onSignOut();
              }}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[var(--rose-text)] transition-colors hover:bg-[var(--rose-bg)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  const { collapsed, mobileOpen, onCloseMobile, ...contentProps } = props;

  return (
    <>
      {/* Desktop Sidebar (Expanded w-64 <-> Mini Icon Rail w-16) */}
      <aside
        className={`relative z-40 hidden h-full shrink-0 overflow-visible transition-[width] duration-200 ease-out lg:block ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <SidebarContent
          {...contentProps}
          collapsed={collapsed}
          onCloseMobile={onCloseMobile}
        />
      </aside>

      {/* Mobile Slide-Over Sidebar (always expanded with labels) */}
      {mobileOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex overscroll-contain lg:hidden"
          style={{ backgroundColor: "var(--backdrop)" }}
          onClick={onCloseMobile}
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className="animate-slide-in-left h-full w-64"
            onClick={(e) => e.stopPropagation()}
          >
            <SidebarContent
              {...contentProps}
              collapsed={false}
              onCloseMobile={onCloseMobile}
            />
          </div>
        </div>
      )}
    </>
  );
}
