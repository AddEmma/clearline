"use client";

import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  BookOpen,
  ChevronsUpDown,
  CloudDownload,
  CloudUpload,
  Inbox,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { canSubmitRequests, canViewAllTeams } from "@/lib/rules";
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
  | "insights"
  | "assistant"
  | "guide";

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  selectedTeam: "All" | TeamName;
  onSelectTeam: (team: "All" | TeamName) => void;
  counts: RequestCounts;
  teamCounts: Record<TeamName, number>;
  activePersona: AuthUser;
  onSignOut: () => void;
  onOpenManageUsers?: () => void;
  onOpenSubmit: () => void;
  onResetDemo: () => Promise<void>;
  sheetsSyncConfigured?: boolean;
  onSheetsSync?: (action: "push" | "pull") => Promise<void>;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  tourAccountOpen?: boolean;
  forceDesktop?: boolean;
}

const TEAM_DOT_COLORS: Record<TeamName, string> = {
  Ops: "#4f46e5",
  Logistics: "#0284c7",
  Finance: "#059669",
  BD: "#d97706",
  HR: "#db2777",
  "Not stated": "#64748b",
};

function SidebarContent({
  activeNav,
  onSelectNav,
  selectedTeam,
  onSelectTeam,
  counts,
  teamCounts,
  activePersona,
  onSignOut,
  onOpenManageUsers,
  onOpenSubmit,
  onResetDemo,
  sheetsSyncConfigured = false,
  onSheetsSync,
  collapsed,
  onCloseMobile,
  tourAccountOpen,
}: Omit<SidebarProps, "mobileOpen" | "forceDesktop">) {
  const [accountOpen, setAccountOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [syncingSheets, setSyncingSheets] = useState<"push" | "pull" | null>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const effectiveAccountOpen = tourAccountOpen ?? accountOpen;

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

  const canSubmit = canSubmitRequests(activePersona.role);
  const canSeeAllTeams = canViewAllTeams(activePersona.role);
  const isDemoSession = activePersona.id.startsWith("demo-");

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    badge?: number | string;
    badgeTone?: "neutral" | "accent";
  }> = [
    {
      id: "insights",
      label: "Dashboard",
      icon: (
        <BarChart3
          className="h-4 w-4 shrink-0"
          strokeWidth={1.85}
          aria-hidden="true"
        />
      ),
    },
    ...(activePersona.role !== "requester"
      ? [
          {
            id: "all" as NavSection,
            label: canSeeAllTeams ? "All Requests" : "Requests",
            icon: (
              <Inbox
                className="h-4 w-4 shrink-0"
                strokeWidth={1.85}
                aria-hidden="true"
              />
            ),
            badge: counts.all,
            badgeTone: "neutral" as const,
          },
        ]
      : [
          {
            id: "mine" as NavSection,
            label: "Requests",
            icon: (
              <Inbox
                className="h-4 w-4 shrink-0"
                strokeWidth={1.85}
                aria-hidden="true"
              />
            ),
            badge: counts.all,
            badgeTone: "neutral" as const,
          },
        ]),
    ...(activePersona.role !== "stakeholder"
      ? [
          {
            id: "assistant" as NavSection,
            label: "AI Assistant",
            icon: (
              <Sparkles
                className="h-4 w-4 shrink-0"
                strokeWidth={1.85}
                aria-hidden="true"
              />
            ),
            badge: "AI",
            badgeTone: "accent" as const,
          },
        ]
      : []),
    {
      id: "guide",
      label: "Status Guide",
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
          title={collapsed ? "Vitara Requests — Request Tracker" : undefined}
        >
          <BrandLogo size={32} className="shadow-sm" />
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <div className="truncate font-display text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                Vitara Requests
              </div>
              <div className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                Request Tracker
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
      {activePersona.role !== "product" && (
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
      )}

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
              item.badgeTone === "accent"
                ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                : active
                  ? "border-[var(--accent-border)] bg-[var(--bg-surface)] text-[var(--accent-text)]"
                  : "border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)]";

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
                </button>
              </li>
            );
          })}
        </ul>

        {/* Departments Section (Product Team only) */}
        {canSeeAllTeams && (
          <>
            {collapsed ? (
              <div className="my-3 border-t border-[var(--border-hairline)]" />
            ) : (
              <div className="mb-1.5 mt-6 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Departments
              </div>
            )}
            <ul data-tour="sidebar-departments" className="space-y-0.5">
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
                  title={collapsed ? `All departments (${counts.all})` : undefined}
                  aria-label={collapsed ? `All departments (${counts.all})` : undefined}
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
                      <span>All departments</span>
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
        )}

      </nav>

      {/* Bottom Signed-in Account Menu */}
      <div
        data-tour="sidebar-account"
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

        {effectiveAccountOpen && (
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

                {!isDemoSession && sheetsSyncConfigured && onSheetsSync && (
                  <>
                    <button
                      type="button"
                      disabled={syncingSheets !== null}
                      onClick={async () => {
                        setSyncingSheets("push");
                        try {
                          await onSheetsSync("push");
                          setAccountOpen(false);
                          onCloseMobile();
                        } finally {
                          setSyncingSheets(null);
                        }
                      }}
                      className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-60"
                    >
                      <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {syncingSheets === "push"
                          ? "Pushing to Sheets..."
                          : "Push to Sheets"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={syncingSheets !== null}
                      onClick={async () => {
                        setSyncingSheets("pull");
                        try {
                          await onSheetsSync("pull");
                          setAccountOpen(false);
                          onCloseMobile();
                        } finally {
                          setSyncingSheets(null);
                        }
                      }}
                      className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-60"
                    >
                      <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {syncingSheets === "pull"
                          ? "Pulling from Sheets..."
                          : "Pull from Sheets"}
                      </span>
                    </button>
                  </>
                )}

                {isDemoSession &&
                  (!confirmReset ? (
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
                  ))}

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
  const { collapsed, mobileOpen, onCloseMobile, forceDesktop, ...contentProps } = props;

  return (
    <>
      {/* Desktop Sidebar (Expanded w-64 <-> Mini Icon Rail w-16) */}
      <aside
        className={`relative z-40 h-full shrink-0 overflow-visible transition-[width] duration-200 ease-out ${
          forceDesktop ? "block" : "hidden lg:block"
        } ${collapsed ? "w-16" : "w-64"}`}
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
