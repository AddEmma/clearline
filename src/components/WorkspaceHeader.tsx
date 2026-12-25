"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  Loader2,
  Mail,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Search,
  Sun,
  X,
} from "lucide-react";
import { canViewAllTeams, formatShortDate } from "@/lib/rules";
import type { NotificationRecord, Persona } from "@/lib/types";
import type { NavSection } from "./Sidebar";

interface WorkspaceHeaderProps {
  activeNav: NavSection;
  today: string;
  activePersona: Persona;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  notifications: NotificationRecord[];
  unreadCount: number;
  notificationWebhookConfigured?: boolean;
  emailNotificationsConfigured?: boolean;
  emailNotificationsEnabled?: boolean;
  emailProviderName?: string | null;
  savingEmailPref?: boolean;
  sendingTestEmail?: boolean;
  testEmailStatus?: { kind: "success" | "error"; message: string } | null;
  onClearTestEmailStatus?: () => void;
  onToggleEmailNotifications?: (enabled: boolean) => void;
  onSendTestEmail?: () => void;
  onOpenNotification: (n: NotificationRecord) => void;
  onMarkAllRead: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
  onStartTour?: () => void;
  onSwitchDemoRole?: (
    target: "product-benjamina" | "product-emmanuel" | "stakeholder" | "ops"
  ) => void;
  switchingDemoRole?:
    | "product-benjamina"
    | "product-emmanuel"
    | "stakeholder"
    | "ops"
    | null;
  tourNotifOpen?: boolean;
}

const BREADCRUMB_MAP: Record<NavSection, { section: string; page: string }> = {
  all: { section: "Requests", page: "All Requests" },
  mine: { section: "Workspace", page: "Requests" },
  insights: { section: "Workspace", page: "Dashboard" },
  assistant: { section: "Intake", page: "AI Assistant" },
};

export function WorkspaceHeader({
  activeNav,
  today,
  activePersona,
  searchQuery,
  onSearchChange,
  searchInputRef,
  theme,
  onToggleTheme,
  notifications,
  unreadCount,
  notificationWebhookConfigured = false,
  emailNotificationsConfigured = false,
  emailNotificationsEnabled = true,
  emailProviderName = null,
  savingEmailPref = false,
  sendingTestEmail = false,
  testEmailStatus = null,
  onClearTestEmailStatus,
  onToggleEmailNotifications,
  onSendTestEmail,
  onOpenNotification,
  onMarkAllRead,
  sidebarCollapsed,
  onToggleSidebar,
  onOpenMobileMenu,
  onStartTour,
  onSwitchDemoRole,
  switchingDemoRole = null,
  tourNotifOpen,
}: WorkspaceHeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const demoMenuRef = useRef<HTMLDivElement>(null);
  const effectiveNotifOpen = tourNotifOpen ?? notifOpen;
  const showEmailControls =
    activePersona.role === "requester" && Boolean(onToggleEmailNotifications);
  const emailActiveForUser =
    activePersona.role === "requester" &&
    emailNotificationsConfigured &&
    emailNotificationsEnabled;

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
        onClearTestEmailStatus?.();
      }
      if (
        demoMenuRef.current &&
        !demoMenuRef.current.contains(e.target as Node)
      ) {
        setDemoMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [onClearTestEmailStatus]);

  const crumb =
    activeNav === "all" && !canViewAllTeams(activePersona.role)
      ? { section: "Workspace", page: "Requests" }
      : BREADCRUMB_MAP[activeNav];

  return (
    <header
      className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 backdrop-blur-md sm:px-6"
      style={{
        backgroundColor:
          theme === "light"
            ? "rgba(255, 255, 255, 0.88)"
            : "rgba(15, 22, 36, 0.88)",
      }}
    >
      {/* Left: Sidebar Toggle + Mobile Menu + Breadcrumb + Date */}
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        {/* Mobile drawer trigger */}
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Desktop Mini-Rail toggle */}
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-expanded={!sidebarCollapsed}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] lg:inline-flex"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
          )}
        </button>

        <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
          <span className="hidden font-medium text-[var(--text-muted)] sm:inline">
            {crumb.section}
          </span>
          <span
            className="hidden text-[var(--border-strong)] sm:inline"
            aria-hidden="true"
          >
            /
          </span>
          <span className="truncate whitespace-nowrap font-display font-semibold text-[var(--text-primary)]">
            {crumb.page}
          </span>
        </div>

        <span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] 2xl:inline-flex">
          <Calendar className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
          <span>As of {formatShortDate(today)}</span>
        </span>

        {activePersona.id.startsWith("demo-") && (
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="relative" ref={demoMenuRef}>
              <button
                type="button"
                onClick={() => setDemoMenuOpen((v) => !v)}
                aria-expanded={demoMenuOpen}
                aria-label="Demo mode options and role switcher"
                title="Isolated demo sandbox — click to switch persona"
                className="inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--amber-border)] bg-[var(--amber-bg)] px-2.5 text-[11px] font-semibold text-[var(--amber-text)] transition-colors hover:brightness-95"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[var(--amber-text)]"
                  aria-hidden="true"
                />
                <span>Demo mode</span>
                {onSwitchDemoRole && (
                  <ChevronDown className="h-3 w-3 opacity-80" aria-hidden="true" />
                )}
              </button>

              {demoMenuOpen && onSwitchDemoRole && (
                <div
                  role="listbox"
                  aria-label="Switch demo persona"
                  className="animate-scale-in absolute left-0 z-50 mt-1.5 w-72 space-y-0.5 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-1.5"
                  style={{ boxShadow: "var(--shadow-popover)" }}
                >
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Switch demo persona
                  </div>
                  {(
                    [
                      {
                        id: "product-benjamina" as const,
                        label: "Benjamina",
                        badge: "PM",
                        color: "#7c3aed",
                        sub: "Product Manager · All departments",
                        active:
                          activePersona.role === "product" &&
                          (activePersona.email || "").toLowerCase() ===
                            "benjamina@vitara.ag",
                      },
                      {
                        id: "product-emmanuel" as const,
                        label: "Emmanuel",
                        badge: "PM",
                        color: "#7c3aed",
                        sub: "Product Manager · All departments",
                        active:
                          activePersona.role === "product" &&
                          (activePersona.email || "").toLowerCase() ===
                            "emmanuel@vitara.ag",
                      },
                      {
                        id: "stakeholder" as const,
                        label: "David Osei",
                        badge: "Read-only",
                        color: "#0ea5e9",
                        sub: "Stakeholder / Lead · All departments",
                        active: activePersona.role === "stakeholder",
                      },
                      {
                        id: "ops" as const,
                        label: "Ops Requester",
                        badge: undefined,
                        color: "#4f46e5",
                        sub: "Rashida · Ops department view",
                        active:
                          activePersona.role === "requester" &&
                          activePersona.team === "Ops",
                      },
                    ] as const
                  ).map((opt) => (
                    <div key={opt.id}>
                      {opt.id === "ops" && (
                        <div className="my-1 border-t border-[var(--border-hairline)]" />
                      )}
                      <button
                        type="button"
                        role="option"
                        aria-selected={opt.active}
                        disabled={switchingDemoRole !== null || opt.active}
                        onClick={() => {
                          setDemoMenuOpen(false);
                          onSwitchDemoRole(opt.id);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                          opt.active
                            ? "bg-[var(--accent-soft)]"
                            : "hover:bg-[var(--bg-subtle)]"
                        } disabled:cursor-default`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: opt.color }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {opt.label}
                              </span>
                              {opt.badge && (
                                <span className="shrink-0 whitespace-nowrap rounded-md border border-[var(--accent-border)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[var(--accent-text)]">
                                  {opt.badge}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-xs text-[var(--text-muted)]">
                              {opt.sub}
                            </div>
                          </div>
                        </div>
                        {switchingDemoRole === opt.id ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--accent-text)]" />
                        ) : opt.active ? (
                          <Check className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
                        ) : null}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {onStartTour && (
          <button
            type="button"
            onClick={onStartTour}
            title="Watch step-by-step video tour"
            className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
          >
            <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
            <span>Quick Tour</span>
          </button>
        )}
      </div>

      {/* Right: Search + Utility buttons */}
      <div className="flex items-center gap-2">
        {/* Global Search */}
        <div className="relative hidden w-52 sm:block md:w-60 lg:w-64 xl:w-72">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search ID, title, requester..."
            aria-label="Search requests by ID, title, problem or requester"
            className={`h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] pl-8 text-xs text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] ${
              searchQuery ? "pr-8" : "pr-3"
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-expanded={notifOpen}
            aria-label={`Notifications (${unreadCount} unread)`}
            title="Notifications"
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Bell className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold leading-none text-[var(--accent-fg)]">
                {unreadCount}
              </span>
            )}
          </button>

          {effectiveNotifOpen && (
            <div
              className="animate-scale-in absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] sm:w-96"
              style={{ boxShadow: "var(--shadow-popover)" }}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    Updates for {activePersona.name}
                  </span>
                  <span
                    className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--text-muted)]"
                    title={
                      emailActiveForUser && notificationWebhookConfigured
                        ? `In-app, email (${emailProviderName || "Resend / SMTP"}), and external webhook alerts enabled`
                        : emailActiveForUser
                          ? `In-app and email (${emailProviderName || "Resend / SMTP"}) notifications enabled`
                          : notificationWebhookConfigured
                            ? "In-app notifications plus external webhook alerts enabled"
                            : activePersona.role === "requester"
                              ? "In-app notifications active (set RESEND_API_KEY or SMTP for email alerts)"
                              : "In-app notifications active"
                    }
                  >
                    {emailActiveForUser && notificationWebhookConfigured
                      ? "In-app + Email + Webhook"
                      : emailActiveForUser
                        ? "In-app + Email"
                        : notificationWebhookConfigured
                          ? "In-app + Webhook"
                          : "In-app"}
                  </span>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-xs font-medium text-[var(--accent-text)] hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              {showEmailControls && onToggleEmailNotifications && (
                <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 px-4 py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2">
                      <Mail
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-medium text-[var(--text-primary)]">
                          Email notifications
                        </div>
                        <div className="truncate text-[10.5px] leading-[14px] text-[var(--text-muted)]">
                          {activePersona.id.startsWith("demo-")
                            ? "Simulated in demo — no external emails sent"
                            : emailNotificationsConfigured
                              ? emailNotificationsEnabled
                                ? activePersona.email
                                  ? `Sending to ${activePersona.email}`
                                  : "Enabled for your account"
                                : "Muted — in-app only"
                              : "Preference saved — set RESEND_API_KEY to activate"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={emailNotificationsEnabled}
                      aria-label="Toggle email notifications"
                      disabled={savingEmailPref}
                      onClick={() =>
                        onToggleEmailNotifications(!emailNotificationsEnabled)
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:opacity-60 ${
                        emailNotificationsEnabled
                          ? "border-[var(--accent)] bg-[var(--accent)]"
                          : "border-[var(--border-strong)] bg-[var(--bg-surface)]"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full shadow-xs transition-transform ${
                          emailNotificationsEnabled
                            ? "translate-x-[18px] bg-white"
                            : "translate-x-[2px] bg-[var(--text-muted)]"
                        }`}
                      />
                    </button>
                  </div>
                  {!activePersona.id.startsWith("demo-") &&
                    emailNotificationsConfigured &&
                    emailNotificationsEnabled &&
                    onSendTestEmail && (
                      <div className="mt-2 space-y-1.5 pl-[22px]">
                        <button
                          type="button"
                          disabled={sendingTestEmail}
                          onClick={onSendTestEmail}
                          className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {sendingTestEmail && (
                            <Loader2
                              className="h-3 w-3 animate-spin"
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            {sendingTestEmail
                              ? "Sending..."
                              : "Send test email"}
                          </span>
                        </button>
                        {testEmailStatus && (
                          <div
                            role={
                              testEmailStatus.kind === "error"
                                ? "alert"
                                : "status"
                            }
                            className="rounded-md border px-2 py-1.5 text-[10.5px] leading-[15px]"
                            style={
                              testEmailStatus.kind === "error"
                                ? {
                                    backgroundColor: "var(--rose-bg)",
                                    borderColor: "var(--rose-border)",
                                    color: "var(--rose-text)",
                                  }
                                : {
                                    backgroundColor: "var(--committed-bg)",
                                    borderColor: "var(--committed-border)",
                                    color: "var(--committed-text)",
                                  }
                            }
                          >
                            {testEmailStatus.message}
                          </div>
                        )}
                      </div>
                    )}
                </div>
              )}

              {notifications.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs leading-[18px] text-[var(--text-muted)]">
                  No notifications for {activePersona.name} yet.
                </div>
              ) : (
                <div className="max-h-80 divide-y divide-[var(--border-hairline)] overflow-y-auto overscroll-contain">
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        onOpenNotification(n);
                        setNotifOpen(false);
                      }}
                      className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors ${
                        n.isRead
                          ? "hover:bg-[var(--bg-subtle)]"
                          : "bg-[var(--accent-soft)] hover:brightness-95"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                          {!n.isRead && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                          )}
                          {n.title}
                        </span>
                        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                          {formatShortDate(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs leading-[18px] text-[var(--text-secondary)]">
                        {n.message}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Theme toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            theme === "light" ? "Switch to dark mode" : "Switch to light mode"
          }
          title={
            theme === "light" ? "Switch to dark mode" : "Switch to light mode"
          }
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          {theme === "light" ? (
            <Moon className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
