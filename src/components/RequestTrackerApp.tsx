"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  Kanban,
  List,
  Search,
  X,
} from "lucide-react";
import {
  canSubmitRequests,
  canViewAllTeams,
  computeRequestCounts,
  getRequesterStage,
  isOpenStatus,
  isRequestVisibleToPersona,
  sortRequests,
} from "@/lib/rules";
import {
  REQUESTER_STAGES,
  REQUEST_STATUSES,
  SIGNUP_TEAMS,
  TEAMS,
  type AuthUser,
  type NotificationRecord,
  type OnboardingDepartmentName,
  type RequestCounts,
  type RequestRecord,
  type RequestStatus,
  type RequestType,
  type RequesterDisplayStatus,
  type TeamName,
} from "@/lib/types";
import { BrandLogo } from "./BrandLogo";
import { FeatureChatAssistant } from "./FeatureChatAssistant";
import {
  InsightsDashboardView,
  type ScheduleStatusFilter,
} from "./InsightsDashboardView";
import { ProductTourOverlay } from "./ProductTourOverlay";
import { RequestBoardView } from "./RequestBoardView";
import { RequestDetailDrawer } from "./RequestDetailDrawer";
import { RequestListView } from "./RequestListView";
import { RequestTimelineView } from "./RequestTimelineView";
import { Sidebar, type NavSection } from "./Sidebar";
import { SubmitRequestModal } from "./SubmitRequestModal";
import { UsersManagementModal } from "./UsersManagementModal";
import { WithdrawModal } from "./WithdrawModal";
import { WorkspaceHeader } from "./WorkspaceHeader";

type ViewMode = "list" | "board" | "timeline";
type SortOption = "active" | "updated" | "newest" | "id";
type StatusFilter =
  | "All"
  | "Open"
  | "Unscheduled"
  | "NeedsAttention"
  | "FirmDate"
  | "RoughEstimate"
  | "WaitingReview"
  | "Compliance"
  | "ActiveChats"
  | RequestStatus
  | RequesterDisplayStatus;

interface RequestTrackerAppProps {
  currentUser: AuthUser;
  initialRequests: RequestRecord[];
  initialCounts: RequestCounts;
  initialToday: string;
}

const SECTION_HEADINGS: Record<
  NavSection,
  { title: string; subtitle: string }
> = {
  all: {
    title: "All Requests",
    subtitle:
      "Every submitted request across departments — see what is committed, estimated, or waiting for review.",
  },
  mine: {
    title: "Requests",
    subtitle:
      "Track your department's submitted requests, status changes, and timing updates — or withdraw your own open items.",
  },
  insights: {
    title: "Dashboard",
    subtitle:
      "A snapshot of open work, delivery dates, and recent schedule changes.",
  },
  assistant: {
    title: "AI Feature Request Assistant",
    subtitle:
      "Describe the feature you need and the assistant will draft your request form — asking only if something needs clarification. Make sure you review the form before submitting.",
  },
};

export function RequestTrackerApp({
  currentUser,
  initialRequests,
  initialCounts,
  initialToday,
}: RequestTrackerAppProps) {
  const [requests, setRequests] = useState<RequestRecord[]>(initialRequests);
  const [counts, setCounts] = useState<RequestCounts>(initialCounts);
  const [today, setToday] = useState<string>(initialToday);

  const [activePersona, setActivePersona] = useState<AuthUser>(currentUser);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [usersOpen, setUsersOpen] = useState(false);
  const [onboardingTeam, setOnboardingTeam] =
    useState<OnboardingDepartmentName>(
      currentUser.canSelectProductManager ? "Product" : "Ops"
    );
  const [onboardingDropdownOpen, setOnboardingDropdownOpen] = useState(false);
  const onboardingDropdownRef = useRef<HTMLDivElement | null>(null);
  const [savingTeam, setSavingTeam] = useState(false);

  const [activeNav, setActiveNav] = useState<NavSection>(
    currentUser.role === "requester" ? "mine" : "all"
  );
  const defaultRequestsNav: NavSection =
    activePersona.role === "requester" ? "mine" : "all";
  const [viewMode, setViewMode] = useState<ViewMode>("board");
  const [selectedTeam, setSelectedTeam] = useState<"All" | TeamName>("All");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [typeFilter, setTypeFilter] = useState<"All" | RequestType>("All");
  const [sortBy, setSortBy] = useState<SortOption>("active");
  const [searchQuery, setSearchQuery] = useState("");

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [switchingDemoRole, setSwitchingDemoRole] = useState<
    "product-benjamina" | "product-emmanuel" | "stakeholder" | "ops" | null
  >(null);

  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<"overview" | "triage">(
    "overview"
  );
  const [drawerTab, setDrawerTab] = useState<"overview" | "chat">("overview");
  const [withdrawingRequest, setWithdrawingRequest] =
    useState<RequestRecord | null>(null);

  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationWebhookConfigured, setNotificationWebhookConfigured] =
    useState(false);
  const [emailNotificationsConfigured, setEmailNotificationsConfigured] =
    useState(false);
  const [emailProviderName, setEmailProviderName] = useState<string | null>(
    null
  );
  const [emailNotificationsEnabled, setEmailNotificationsEnabled] = useState(
    currentUser.emailNotificationsEnabled !== false
  );
  const [savingEmailPref, setSavingEmailPref] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [testEmailStatus, setTestEmailStatus] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [loadedScopeKey, setLoadedScopeKey] = useState<string | null>(null);
  const requestFetchSeqRef = useRef(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!onboardingDropdownOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        onboardingDropdownRef.current &&
        !onboardingDropdownRef.current.contains(e.target as Node)
      ) {
        setOnboardingDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOnboardingDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onboardingDropdownOpen]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Hydrate theme, sidebar, persona, view, and filters from URL + localStorage on mount
  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (current === "light" || current === "dark") {
      setTheme(current);
    }
    try {
      const savedSidebar = localStorage.getItem("vi-sidebar-collapsed");
      if (savedSidebar === "1") setSidebarCollapsed(true);
    } catch {
      // ignore storage errors
    }

    const params = new URLSearchParams(window.location.search);

    const validViews: readonly ViewMode[] = ["list", "board", "timeline"];
    const viewParam = params.get("view") as ViewMode | null;
    if (viewParam && validViews.includes(viewParam)) {
      setViewMode(viewParam);
    } else {
      try {
        const savedView = localStorage.getItem("vi-view-mode-v2") as ViewMode | null;
        if (savedView && validViews.includes(savedView)) {
          setViewMode(savedView);
        }
      } catch {
        // ignore storage errors
      }
    }

    const validNavs: readonly NavSection[] = [
      "all",
      "mine",
      "insights",
      "assistant",
    ];
    const initialReqNav: NavSection =
      currentUser.role === "requester" ? "mine" : "all";
    const navParam = params.get("nav");
    if (navParam === "attention") {
      setActiveNav(initialReqNav);
      setStatusFilter("NeedsAttention");
    } else if (navParam === "compliance") {
      setActiveNav(initialReqNav);
      setStatusFilter("Compliance");
    } else if (navParam === "dashboard") {
      setActiveNav("insights");
    } else if (navParam === "all" && currentUser.role === "requester") {
      setActiveNav("mine");
    } else if (navParam && validNavs.includes(navParam as NavSection)) {
      setActiveNav(navParam as NavSection);
    }

    const statusParam = params.get("status");
    const validStatuses: readonly string[] = [
      "All",
      "Open",
      "Unscheduled",
      "NeedsAttention",
      "FirmDate",
      "RoughEstimate",
      "WaitingReview",
      "Compliance",
      "ActiveChats",
      ...REQUEST_STATUSES,
      ...REQUESTER_STAGES,
    ];
    if (
      !canViewAllTeams(currentUser.role) &&
      statusParam === "Review & Planned"
    ) {
      setStatusFilter("Planned");
    } else if (!canViewAllTeams(currentUser.role) && statusParam === "Queued") {
      setStatusFilter("Backlog");
    } else if (statusParam && validStatuses.includes(statusParam)) {
      setStatusFilter(statusParam as StatusFilter);
    }

    const teamParam = params.get("team") as ("All" | TeamName) | null;
    const validTeams: readonly string[] = ["All", ...TEAMS];
    if (teamParam && validTeams.includes(teamParam)) {
      setSelectedTeam(teamParam);
    }

    const sortParam = params.get("sort") as SortOption | null;
    const validSorts: readonly SortOption[] = [
      "active",
      "updated",
      "newest",
      "id",
    ];
    if (sortParam && validSorts.includes(sortParam)) {
      setSortBy(sortParam);
    }

    const qParam = params.get("q");
    if (qParam) {
      setSearchQuery(qParam);
    }

    const reqParam = params.get("request")?.trim();
    if (reqParam) {
      if (!navParam) {
        setActiveNav(initialReqNav);
      }
      setActiveRequestId(reqParam);
      setDrawerMode("overview");
      setDrawerTab(params.get("tab") === "chat" ? "chat" : "overview");
    }

    const themeParam = params.get("theme");
    if (themeParam === "light" || themeParam === "dark") {
      document.documentElement.dataset.theme = themeParam;
      setTheme(themeParam);
    }

    if (params.get("tour") === "1") {
      setTourOpen(true);
    }

    setHydrated(true);
  }, [currentUser.id, currentUser.role]);

  // Sync active view and filters back to URL + localStorage after hydration
  useEffect(() => {
    if (!hydrated) return;

    try {
      localStorage.setItem("vi-view-mode-v2", viewMode);
    } catch {
      // ignore storage errors
    }

    try {
      const url = new URL(window.location.href);
      const setOrDelete = (key: string, value: string | null) => {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      };

      setOrDelete("view", viewMode !== "board" ? viewMode : null);
      setOrDelete("nav", activeNav !== defaultRequestsNav ? activeNav : null);
      setOrDelete("status", statusFilter !== "All" ? statusFilter : null);
      setOrDelete("team", selectedTeam !== "All" ? selectedTeam : null);
      setOrDelete("sort", sortBy !== "active" ? sortBy : null);
      setOrDelete("q", searchQuery.trim() ? searchQuery.trim() : null);
      setOrDelete("request", activeRequestId);
      setOrDelete(
        "tab",
        activeRequestId && drawerTab === "chat" ? "chat" : null
      );

      window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore history errors
    }
  }, [
    hydrated,
    viewMode,
    activeNav,
    defaultRequestsNav,
    statusFilter,
    selectedTeam,
    sortBy,
    searchQuery,
    activeRequestId,
    drawerTab,
  ]);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("vi-sidebar-collapsed", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Global keyboard shortcuts (/, N, ?, Esc)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      const anyDialogOpen =
        submitOpen || Boolean(activeRequestId) || Boolean(withdrawingRequest);

      if (e.key === "[") {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key === "/") {
        e.preventDefault();
        e.stopPropagation();
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
        });
      } else if (
        (e.key === "n" || e.key === "N") &&
        !anyDialogOpen &&
        canSubmitRequests(activePersona.role)
      ) {
        e.preventDefault();
        setSubmitOpen(true);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    activePersona.role,
    activeRequestId,
    submitOpen,
    withdrawingRequest,
    toggleSidebar,
  ]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem("vi-theme", next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const refreshRequests = useCallback(
    async (personaOverride?: AuthUser) => {
      const target = personaOverride ?? activePersona;
      const scopeKey = `${target.role}:${target.team}:${target.id}`;
      const seq = ++requestFetchSeqRef.current;
      try {
        const res = await fetch("/api/requests", { cache: "no-store" });
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (!data || !Array.isArray(data.requests)) return;
        if (seq !== requestFetchSeqRef.current) return;
        setRequests(data.requests);
        setCounts(data.counts);
        setToday(data.today);
        setLoadedScopeKey(scopeKey);
      } catch {
        // ignore transient network abort during navigation
      }
    },
    [activePersona]
  );

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (!data || !Array.isArray(data.notifications)) return;
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
      if (typeof data.webhookConfigured === "boolean") {
        setNotificationWebhookConfigured(data.webhookConfigured);
      }
      if (typeof data.emailConfigured === "boolean") {
        setEmailNotificationsConfigured(data.emailConfigured);
      }
      if (typeof data.emailProvider === "string" || data.emailProvider === null) {
        setEmailProviderName(data.emailProvider);
      }
      if (typeof data.emailNotificationsEnabled === "boolean") {
        setEmailNotificationsEnabled(data.emailNotificationsEnabled);
      }
    } catch {
      // ignore transient network abort during navigation
    }
  }, []);

  useEffect(() => {
    setEmailNotificationsEnabled(
      activePersona.emailNotificationsEnabled !== false
    );
  }, [activePersona.id, activePersona.emailNotificationsEnabled]);

  useEffect(() => {
    if (!hydrated) return;
    void refreshRequests(activePersona);
    void refreshNotifications();

    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshNotifications();
        void refreshRequests(activePersona);
      }
    };
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);
    const interval = window.setInterval(refreshIfVisible, 45_000);
    return () => {
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.clearInterval(interval);
    };
  }, [hydrated, activePersona, refreshRequests, refreshNotifications]);

  useEffect(() => {
    if (activePersona.role !== "requester" && activeNav === "mine") {
      setActiveNav("all");
    }
    if (activePersona.role === "requester" && activeNav === "all") {
      setActiveNav("mine");
    }
    if (activePersona.role === "stakeholder" && activeNav === "assistant") {
      setActiveNav("all");
    }
    if (!canViewAllTeams(activePersona.role) && selectedTeam !== "All") {
      setSelectedTeam("All");
    }
  }, [activePersona.role, activeNav, selectedTeam]);

  const openRequest = useCallback(
    (
      req: RequestRecord,
      openTriage = false,
      tab: "overview" | "chat" = "overview"
    ) => {
      setActiveRequestId(req.id);
      setDrawerMode(
        openTriage && activePersona.role === "product" ? "triage" : "overview"
      );
      setDrawerTab(openTriage ? "overview" : tab);
    },
    [activePersona.role]
  );

  const closeRequest = useCallback(() => {
    setActiveRequestId(null);
    setDrawerMode("overview");
    setDrawerTab("overview");
  }, []);

  const clearFilters = useCallback(() => {
    setStatusFilter("All");
    setTypeFilter("All");
    setSelectedTeam("All");
    setSearchQuery("");
  }, []);

  const handleOpenNotification = useCallback(
    async (notification: NotificationRecord) => {
      if (!notification.isRead) {
        await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: notification.id }),
        });
        await refreshNotifications();
      }
      setActiveNav(defaultRequestsNav);
      setActiveRequestId(notification.requestId);
      setDrawerMode("overview");
      const isChatNotif = /follow-up|replied|group chat|document/i.test(
        notification.title
      );
      setDrawerTab(isChatNotif ? "chat" : "overview");
    },
    [defaultRequestsNav, refreshNotifications]
  );

  const handleMarkAllRead = useCallback(async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    await refreshNotifications();
  }, [refreshNotifications]);

  const handleToggleEmailNotifications = useCallback(
    async (enabled: boolean) => {
      const previous = emailNotificationsEnabled;
      setEmailNotificationsEnabled(enabled);
      setSavingEmailPref(true);
      try {
        const res = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ emailNotificationsEnabled: enabled }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setEmailNotificationsEnabled(previous);
          showToast(
            data?.error || "Could not update email notification preference."
          );
          return;
        }
        const savedEnabled =
          typeof data?.emailNotificationsEnabled === "boolean"
            ? data.emailNotificationsEnabled
            : enabled;
        setEmailNotificationsEnabled(savedEnabled);
        setActivePersona((prev) => ({
          ...prev,
          emailNotificationsEnabled: savedEnabled,
        }));
        if (typeof data?.emailConfigured === "boolean") {
          setEmailNotificationsConfigured(data.emailConfigured);
        }
        if (typeof data?.webhookConfigured === "boolean") {
          setNotificationWebhookConfigured(data.webhookConfigured);
        }
        showToast(
          savedEnabled
            ? "Email notifications turned on."
            : "Email notifications muted (in-app only)."
        );
      } catch {
        setEmailNotificationsEnabled(previous);
        showToast("Network error while updating email preference.");
      } finally {
        setSavingEmailPref(false);
      }
    },
    [emailNotificationsEnabled, showToast]
  );

  const handleSendTestEmail = useCallback(async () => {
    setSendingTestEmail(true);
    setTestEmailStatus(null);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = data?.error || "Could not send test email.";
        setTestEmailStatus({ kind: "error", message: msg });
        showToast(msg);
        return;
      }
      const providerLabel =
        data?.provider === "resend"
          ? "Resend HTTPS"
          : data?.provider === "smtp"
            ? "SMTP"
            : null;
      const msg = `Test email sent to ${activePersona.email}${providerLabel ? ` via ${providerLabel}` : ""} — check inbox/spam.`;
      setTestEmailStatus({ kind: "success", message: msg });
      showToast(msg);
    } catch {
      const msg = "Network error while sending test email.";
      setTestEmailStatus({ kind: "error", message: msg });
      showToast(msg);
    } finally {
      setSendingTestEmail(false);
    }
  }, [activePersona.email, showToast]);

  const handleCreated = useCallback(
    async (created: RequestRecord) => {
      await refreshRequests();
      setActiveNav(defaultRequestsNav);
      setStatusFilter("All");
      setSelectedTeam("All");
      setSearchQuery("");
      setActiveRequestId(created.id);
      setDrawerMode("overview");
      showToast(
        `Submitted ${created.id} — queued for the next weekly Product Team review.`
      );
    },
    [defaultRequestsNav, refreshRequests, showToast]
  );

  const handleUpdated = useCallback(
    async (updated: RequestRecord) => {
      await refreshRequests();
      await refreshNotifications();
      setActiveRequestId(updated.id);
      showToast(`Updated ${updated.id} — change logged to audit history.`);
    },
    [refreshNotifications, refreshRequests, showToast]
  );

  const handleWithdrawn = useCallback(
    async (updated: RequestRecord) => {
      await refreshRequests();
      setActiveRequestId(updated.id);
      setDrawerMode("overview");
      showToast(`Withdrew ${updated.id} — history retained.`);
    },
    [refreshRequests, showToast]
  );

  const handleResetDemo = useCallback(async () => {
    const res = await fetch("/api/reset", { method: "POST" });
    if (!res.ok) {
      showToast("Failed to reset demo data.");
      return;
    }
    setActiveNav(defaultRequestsNav);
    setStatusFilter("All");
    setSelectedTeam("All");
    setSearchQuery("");
    closeRequest();
    await refreshRequests();
    await refreshNotifications();
    showToast("Sample data restored to 15 requests.");
  }, [
    closeRequest,
    defaultRequestsNav,
    refreshNotifications,
    refreshRequests,
    showToast,
  ]);

  const handleSignOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  }, []);

  const handleSwitchDemoRole = useCallback(
    async (
      target: "product-benjamina" | "product-emmanuel" | "stakeholder" | "ops"
    ) => {
      setSwitchingDemoRole(target);
      try {
        const payload =
          target === "product-benjamina"
            ? {
                name: "Benjamina",
                email: "benjamina@vitara.ag",
                team: "Product",
                role: "product",
              }
            : target === "product-emmanuel"
              ? {
                  name: "Emmanuel",
                  email: "emmanuel@vitara.ag",
                  team: "Product",
                  role: "product",
                }
              : target === "stakeholder"
                ? {
                    name: "David Osei",
                    team: "Leadership",
                    role: "stakeholder",
                  }
                : { name: "Rashida", team: "Ops", role: "requester" };
        const res = await fetch("/api/auth/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        await res.json().catch(() => null);
        if (!res.ok) {
          showToast("Could not switch demo persona.");
          setSwitchingDemoRole(null);
          return;
        }
        window.location.assign("/");
      } catch {
        showToast("Network error while switching demo persona.");
        setSwitchingDemoRole(null);
      }
    },
    [showToast]
  );

  const handleSaveOnboardingTeam = useCallback(async () => {
    setSavingTeam(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team: onboardingTeam }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.user) {
        showToast(data?.error || "Could not save your department.");
        return;
      }
      const savedUser = data.user as AuthUser;
      setActivePersona(savedUser);
      setSelectedTeam("All");
      setActiveNav(
        savedUser.role === "product"
          ? "all"
          : savedUser.role === "requester"
            ? "mine"
            : "all"
      );
      await refreshRequests(savedUser);
      showToast(
        savedUser.role === "product"
          ? "Welcome! Signed in as Product Manager."
          : `Welcome! Your workspace is scoped to ${savedUser.team}.`
      );
    } finally {
      setSavingTeam(false);
    }
  }, [onboardingTeam, refreshRequests, showToast]);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
  }, []);

  const handleTourOpenRealSubmit = useCallback(() => {
    setSubmitOpen(true);
  }, []);

  const handleChatSubmitted = useCallback(
    async (created: RequestRecord) => {
      await refreshRequests();
      showToast(
        `Submitted ${created.id} via AI Discovery Assistant — queued for weekly review.`
      );
    },
    [refreshRequests, showToast]
  );

  const handleOpenChatRequest = useCallback(
    (requestId: string, tab: "overview" | "chat" = "overview") => {
      setActiveNav(defaultRequestsNav);
      setStatusFilter("All");
      setSelectedTeam("All");
      setSearchQuery("");
      setActiveRequestId(requestId);
      setDrawerMode("overview");
      setDrawerTab(tab);
    },
    [defaultRequestsNav]
  );

  const canSeeAllTeams = canViewAllTeams(activePersona.role);
  const currentScopeKey = `${activePersona.role}:${activePersona.team}:${activePersona.id}`;

  const scopedRequests = useMemo(
    () =>
      canSeeAllTeams
        ? requests
        : requests.filter((r) => isRequestVisibleToPersona(r, activePersona)),
    [requests, canSeeAllTeams, activePersona]
  );

  const scopedCounts = useMemo(
    () => computeRequestCounts(scopedRequests),
    [scopedRequests]
  );

  const activeChatCount = useMemo(
    () => scopedRequests.filter((r) => (r.messageCount ?? 0) > 0).length,
    [scopedRequests]
  );

  const scheduleStatusCounts = useMemo(() => {
    let committed = 0;
    let estimate = 0;
    let waiting = 0;
    for (const r of scopedRequests) {
      if (!isOpenStatus(r.status) || r.needsUpdate) continue;
      if (r.timingType === "committed") committed += 1;
      else if (r.timingType === "estimate") estimate += 1;
      else if (r.timingType === "not_estimated") waiting += 1;
    }
    return { committed, estimate, waiting };
  }, [scopedRequests]);

  const teamCounts = useMemo(() => {
    const map = {} as Record<TeamName, number>;
    for (const t of TEAMS) map[t] = 0;
    for (const r of scopedRequests) {
      map[r.team] = (map[r.team] ?? 0) + 1;
    }
    return map;
  }, [scopedRequests]);

  const businessStageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of REQUESTER_STAGES) map[s] = 0;
    map.Declined = 0;
    map.Withdrawn = 0;
    for (const r of scopedRequests) {
      const st = getRequesterStage(r);
      map[st] = (map[st] ?? 0) + 1;
    }
    return map;
  }, [scopedRequests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = scopedRequests.filter((r) => {
      if (canSeeAllTeams && selectedTeam !== "All" && r.team !== selectedTeam) {
        return false;
      }
      if (typeFilter !== "All" && r.requestType !== typeFilter) {
        return false;
      }
      if (statusFilter === "Open" && !isOpenStatus(r.status)) {
        return false;
      }
      if (statusFilter === "NeedsAttention" && !r.needsUpdate) {
        return false;
      }
      if (
        statusFilter === "FirmDate" &&
        (!isOpenStatus(r.status) || r.needsUpdate || r.timingType !== "committed")
      ) {
        return false;
      }
      if (
        statusFilter === "RoughEstimate" &&
        (!isOpenStatus(r.status) || r.needsUpdate || r.timingType !== "estimate")
      ) {
        return false;
      }
      if (
        statusFilter === "WaitingReview" &&
        (!isOpenStatus(r.status) ||
          r.needsUpdate ||
          r.timingType !== "not_estimated")
      ) {
        return false;
      }
      if (
        statusFilter === "Compliance" &&
        r.complianceStatus !== "review" &&
        r.complianceStatus !== "blocked"
      ) {
        return false;
      }
      if (statusFilter === "ActiveChats" && (r.messageCount ?? 0) === 0) {
        return false;
      }
      if (statusFilter === "Unscheduled") {
        if (canSeeAllTeams) {
          if (
            r.status !== "Submitted" &&
            r.status !== "Under review" &&
            r.status !== "Backlog"
          ) {
            return false;
          }
        } else {
          const st = getRequesterStage(r);
          if (st !== "Submitted" && st !== "Under review" && st !== "Backlog") {
            return false;
          }
        }
      }
      if (
        statusFilter !== "All" &&
        statusFilter !== "Open" &&
        statusFilter !== "Unscheduled" &&
        statusFilter !== "NeedsAttention" &&
        statusFilter !== "FirmDate" &&
        statusFilter !== "RoughEstimate" &&
        statusFilter !== "WaitingReview" &&
        statusFilter !== "Compliance" &&
        statusFilter !== "ActiveChats"
      ) {
        if (!canSeeAllTeams) {
          if (getRequesterStage(r) !== statusFilter) return false;
        } else {
          if (r.status !== statusFilter) return false;
        }
      }
      if (q) {
        const hay =
          `${r.id} ${r.title} ${r.problem} ${r.requesterName} ${r.team}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortRequests(list, sortBy);
  }, [
    scopedRequests,
    canSeeAllTeams,
    selectedTeam,
    typeFilter,
    statusFilter,
    searchQuery,
    sortBy,
  ]);

  const activeRequest = useMemo(
    () =>
      activeRequestId
        ? scopedRequests.find(
            (r) => r.id.toLowerCase() === activeRequestId.toLowerCase()
          ) ?? null
        : null,
    [activeRequestId, scopedRequests]
  );

  // Guard deep-linked request IDs that don't exist or are outside the active persona's team scope
  useEffect(() => {
    if (!hydrated || !activeRequestId) return;
    if (loadedScopeKey !== currentScopeKey) return;
    if (
      scopedRequests.some(
        (r) => r.id.toLowerCase() === activeRequestId.toLowerCase()
      )
    ) {
      return;
    }

    const blockedId = activeRequestId;
    setActiveRequestId(null);
    setDrawerMode("overview");
    showToast(
      canSeeAllTeams
        ? `Request ${blockedId} was not found.`
        : `Request ${blockedId} was not found or is outside your ${activePersona.team} department workspace.`
    );
  }, [
    hydrated,
    activeRequestId,
    loadedScopeKey,
    currentScopeKey,
    scopedRequests,
    canSeeAllTeams,
    activePersona.team,
    showToast,
  ]);

  const needsTeamOnboarding =
    activePersona.team === "Not stated" && activePersona.role !== "stakeholder";

  // Freeze dedicated workspace scroll pane while any drawer, modal, or mobile menu is open
  const hasOpenOverlay =
    Boolean(activeRequest) ||
    submitOpen ||
    usersOpen ||
    needsTeamOnboarding ||
    Boolean(withdrawingRequest) ||
    mobileMenuOpen;

  const hasActiveFilters =
    statusFilter !== "All" ||
    typeFilter !== "All" ||
    selectedTeam !== "All" ||
    searchQuery.trim().length > 0;

  const heading = SECTION_HEADINGS[activeNav];

  // Dedicated full-page department selection for first-time Google Sign-In users
  if (needsTeamOnboarding) {
    const departmentMeta: Record<
      OnboardingDepartmentName,
      { label: string; desc: string; color: string }
    > = {
      Product: {
        label: "Product Manager",
        desc: "Review, plan & manage all departments",
        color: "#7c3aed",
      },
      Ops: {
        label: "Ops",
        desc: "Operations & warehouse workflows",
        color: "#4f46e5",
      },
      Logistics: {
        label: "Logistics",
        desc: "Deliveries, transfers & fleet",
        color: "#0284c7",
      },
      Finance: {
        label: "Finance",
        desc: "Budgets, payments & audits",
        color: "#059669",
      },
      BD: {
        label: "BD",
        desc: "Buyers, pricing & growth",
        color: "#d97706",
      },
      HR: {
        label: "HR",
        desc: "People, payroll & HR operations",
        color: "#db2777",
      },
    };
    const availableOptions: OnboardingDepartmentName[] =
      activePersona.canSelectProductManager
        ? ["Product", ...SIGNUP_TEAMS]
        : [...SIGNUP_TEAMS];
    const effectiveSelection: OnboardingDepartmentName =
      availableOptions.includes(onboardingTeam)
        ? onboardingTeam
        : availableOptions[0];
    const selectedDept = departmentMeta[effectiveSelection];

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="flex flex-col items-center text-center">
            <BrandLogo size={52} className="shadow-sm" />
            <h1 className="mt-3.5 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Welcome, {activePersona.name}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {activePersona.email}
            </p>
          </div>

          <div
            className="space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
            style={{ boxShadow: "var(--shadow-popover)" }}
          >
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Select your department
              </h2>
              <p className="mt-1 text-xs leading-[18px] text-[var(--text-secondary)]">
                Vitara will show requests belonging to your department.
              </p>
            </div>

            <div ref={onboardingDropdownRef} className="relative space-y-1.5">
              <label
                htmlFor="onboarding-department-trigger"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Department
              </label>
              <button
                id="onboarding-department-trigger"
                type="button"
                aria-haspopup="listbox"
                aria-expanded={onboardingDropdownOpen}
                onClick={() => setOnboardingDropdownOpen((v) => !v)}
                className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border bg-[var(--bg-subtle)] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-surface)] ${
                  onboardingDropdownOpen
                    ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/20"
                    : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: selectedDept.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-tight text-[var(--text-primary)]">
                      {selectedDept.label}
                    </div>
                    <div className="truncate text-xs text-[var(--text-muted)]">
                      {selectedDept.desc}
                    </div>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                    onboardingDropdownOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {onboardingDropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Select your department"
                  className="animate-scale-in absolute left-0 right-0 z-20 mt-1.5 space-y-0.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-1.5"
                  style={{ boxShadow: "var(--shadow-popover)" }}
                >
                  {availableOptions.map((t) => {
                    const selected = effectiveSelection === t;
                    const meta = departmentMeta[t];
                    return (
                      <div key={t}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setOnboardingTeam(t);
                            setOnboardingDropdownOpen(false);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                            selected
                              ? "bg-[var(--accent-soft)]"
                              : "hover:bg-[var(--bg-subtle)]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: meta.color }}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--text-primary)]">
                                {meta.label}
                              </div>
                              <div className="truncate text-xs text-[var(--text-muted)]">
                                {meta.desc}
                              </div>
                            </div>
                          </div>
                          {selected && (
                            <Check
                              className="h-4 w-4 shrink-0 text-[var(--accent-text)]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        {t === "Product" &&
                          activePersona.canSelectProductManager && (
                            <div className="my-1 border-t border-[var(--border-hairline)]" />
                          )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={savingTeam}
              onClick={() => void handleSaveOnboardingTeam()}
              className="h-10 w-full cursor-pointer rounded-xl bg-[var(--accent)] text-sm font-semibold text-[var(--accent-fg)] shadow-sm transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {savingTeam
                ? "Saving..."
                : effectiveSelection === "Product"
                  ? "Continue as Product Manager"
                  : `Continue to ${selectedDept.label}`}
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full cursor-pointer text-center text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              Use a different Google account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[var(--bg-canvas)]">
      <div className="relative flex h-dvh w-screen overflow-hidden">
      {/* Persistent Left Sidebar (Desktop) + Slide-over (Mobile) */}
      <Sidebar
        activeNav={activeNav}
        onSelectNav={(nav) => {
          setActiveNav(nav);
          setStatusFilter("All");
        }}
        selectedTeam={selectedTeam}
        onSelectTeam={setSelectedTeam}
        counts={scopedCounts}
        teamCounts={teamCounts}
        activePersona={activePersona}
        onSignOut={() => void handleSignOut()}
        onOpenManageUsers={
          activePersona.role === "product" ? () => setUsersOpen(true) : undefined
        }
        onOpenSubmit={() => setSubmitOpen(true)}
        onResetDemo={handleResetDemo}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <WorkspaceHeader
          activeNav={activeNav}
          today={today}
          activePersona={activePersona}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (
              q.trim() &&
              (activeNav === "assistant" ||
                activeNav === "insights")
            ) {
              setActiveNav(defaultRequestsNav);
            }
          }}
          searchInputRef={searchInputRef}
          theme={theme}
          onToggleTheme={toggleTheme}
          notifications={notifications}
          unreadCount={unreadCount}
          notificationWebhookConfigured={notificationWebhookConfigured}
          emailNotificationsConfigured={emailNotificationsConfigured}
          emailNotificationsEnabled={emailNotificationsEnabled}
          emailProviderName={emailProviderName}
          savingEmailPref={savingEmailPref}
          sendingTestEmail={sendingTestEmail}
          testEmailStatus={testEmailStatus}
          onClearTestEmailStatus={() => setTestEmailStatus(null)}
          onToggleEmailNotifications={(enabled) =>
            void handleToggleEmailNotifications(enabled)
          }
          onSendTestEmail={() => void handleSendTestEmail()}
          onOpenNotification={handleOpenNotification}
          onMarkAllRead={handleMarkAllRead}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={toggleSidebar}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onStartTour={() => setTourOpen(true)}
          onSwitchDemoRole={(target) => void handleSwitchDemoRole(target)}
          switchingDemoRole={switchingDemoRole}
        />

        <div
          data-workspace-scroll
          className={`flex-1 [scrollbar-gutter:stable] ${
            hasOpenOverlay ? "overflow-hidden" : "overflow-y-auto"
          }`}
        >
          <main className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
          {/* Page Heading (InsightsDashboardView renders its own unified hero header) */}
          {activeNav !== "insights" && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1
              className="flex flex-wrap items-center gap-2 font-display text-2xl font-bold tracking-tight"
              style={{ color: "var(--text-primary)" }}
            >
              <span>
                {activeNav === "all" && !canSeeAllTeams
                  ? "Requests"
                  : heading.title}
              </span>
              {activeNav === "assistant" && activePersona.role === "product" && (
                <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-sans text-[11px] font-semibold text-[var(--accent-text)]">
                  PM Preview
                </span>
              )}
              {!canSeeAllTeams &&
                activeNav !== "assistant" && (
                  <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-sans text-[11px] font-medium text-[var(--text-muted)]">
                    {activePersona.team} department
                  </span>
                )}
              {canSeeAllTeams &&
                selectedTeam !== "All" &&
                activeNav !== "assistant" && (
                  <span
                    className="text-base font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    · {selectedTeam}
                  </span>
                )}
            </h1>

            {activeNav !== "assistant" && (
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
                      onClick={() => setViewMode(tab.id)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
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
          )}

          {activeNav === "insights" ? (
            <InsightsDashboardView
              requests={
                canSeeAllTeams && selectedTeam !== "All"
                  ? scopedRequests.filter((r) => r.team === selectedTeam)
                  : scopedRequests
              }
              today={today}
              activePersona={activePersona}
              selectedTeam={selectedTeam}
              onOpenRequest={(req) => openRequest(req, false, "overview")}
              onOpenRequestChat={(req) => openRequest(req, false, "chat")}
              onNavigateAttention={() => {
                setActiveNav(defaultRequestsNav);
                setStatusFilter("NeedsAttention");
              }}
              onFilterOpen={() => {
                setActiveNav(defaultRequestsNav);
                setStatusFilter("Open");
              }}
              onFilterUnscheduled={() => {
                setActiveNav(defaultRequestsNav);
                setStatusFilter("Unscheduled");
              }}
              onOpenTimeline={() => {
                setActiveNav(defaultRequestsNav);
                setStatusFilter("All");
                setViewMode("timeline");
              }}
              onSelectDepartment={(team) => setSelectedTeam(team)}
              onFilterStage={(stage) => {
                setActiveNav(defaultRequestsNav);
                setStatusFilter(stage);
              }}
              onFilterScheduleStatus={(scheduleStatus: ScheduleStatusFilter) => {
                const filterMap: Record<ScheduleStatusFilter, StatusFilter> = {
                  committed: "FirmDate",
                  estimate: "RoughEstimate",
                  waiting: "WaitingReview",
                  needs_update: "NeedsAttention",
                };
                setActiveNav(defaultRequestsNav);
                setStatusFilter(filterMap[scheduleStatus]);
                setViewMode("timeline");
              }}
            />
          ) : activeNav === "assistant" ? (
            <FeatureChatAssistant
              activePersona={activePersona}
              onSubmitted={handleChatSubmitted}
              onOpenRequest={handleOpenChatRequest}
            />
          ) : (
            <>
              {/* Mobile Search Input */}
              <div className="relative sm:hidden">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  style={{ color: "var(--text-muted)" }}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, title, requester..."
                  aria-label="Search requests"
                  className="h-10 w-full rounded-lg border pl-9 pr-9 text-sm outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-hairline)",
                    color: "var(--text-primary)",
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Compact Filter & Sort Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative inline-flex items-center">
                    <select
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value as StatusFilter);
                      }}
                      aria-label="Filter by status"
                      className="h-9 cursor-pointer appearance-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-0 pl-3 pr-8 text-xs font-medium text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] focus:border-[var(--accent)]"
                    >
                      <option value="All">Status: All</option>
                      <option value="Open">Status: Open only</option>
                      <option value="NeedsAttention">
                        Needs attention ({scopedCounts.needsUpdate})
                      </option>
                      <option value="FirmDate">
                        Schedule: Firm delivery date ({scheduleStatusCounts.committed})
                      </option>
                      <option value="RoughEstimate">
                        Schedule: Rough estimate ({scheduleStatusCounts.estimate})
                      </option>
                      <option value="WaitingReview">
                        Schedule: Waiting for next review ({scheduleStatusCounts.waiting})
                      </option>
                      <option value="Compliance">
                        Compliance check ({scopedCounts.compliance})
                      </option>
                      <option value="ActiveChats">
                        Active chats ({activeChatCount})
                      </option>
                      <option value="Unscheduled">
                        Status: Not scheduled yet
                      </option>
                      {canSeeAllTeams ? (
                        <>
                          {REQUEST_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s} ({scopedCounts.byStatus[s] ?? 0})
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
                    <ChevronDown
                      className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  </div>

                  {canSeeAllTeams && (
                    <div className="relative inline-flex items-center">
                      <select
                        value={selectedTeam}
                        onChange={(e) =>
                          setSelectedTeam(e.target.value as "All" | TeamName)
                        }
                        aria-label="Filter by department"
                        className="h-9 cursor-pointer appearance-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-0 pl-3 pr-8 text-xs font-medium text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] focus:border-[var(--accent)]"
                      >
                        <option value="All">Department: All</option>
                        {TEAMS.map((t) => (
                          <option key={t} value={t}>
                            {t} ({teamCounts[t] ?? 0})
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                    </div>
                  )}

                  <div className="relative inline-flex items-center">
                    <select
                      value={typeFilter}
                      onChange={(e) =>
                        setTypeFilter(e.target.value as "All" | RequestType)
                      }
                      aria-label="Filter by request type"
                      className="h-9 cursor-pointer appearance-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-0 pl-3 pr-8 text-xs font-medium text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] focus:border-[var(--accent)]"
                    >
                      <option value="All">Type: All</option>
                      <option value="feature">Feature</option>
                      <option value="data_export">Data Export</option>
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="relative inline-flex items-center">
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      aria-label="Sort requests"
                      className="h-9 cursor-pointer appearance-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-0 pl-3 pr-8 text-xs font-medium text-[var(--text-secondary)] outline-none transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus:border-[var(--accent)]"
                    >
                      <option value="active">Sort: Active first</option>
                      <option value="updated">Sort: Recently updated</option>
                      <option value="newest">Sort: Newest submitted</option>
                      <option value="id">Sort: Request ID</option>
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  </div>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-soft)]"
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
                    {filteredRequests.length}
                  </strong>{" "}
                  of {scopedCounts.all} requests
                </div>
              </div>

              {/* Active View */}
              {viewMode === "list" && (
                <RequestListView
                  requests={filteredRequests}
                  selectedId={activeRequestId}
                  activePersona={activePersona}
                  onSelectRequest={openRequest}
                  hasActiveFilters={hasActiveFilters}
                  onClearFilters={clearFilters}
                />
              )}

              {viewMode === "board" && (
                <RequestBoardView
                  requests={filteredRequests}
                  selectedId={activeRequestId}
                  activePersona={activePersona}
                  onSelectRequest={openRequest}
                  hasActiveFilters={hasActiveFilters}
                  onClearFilters={clearFilters}
                />
              )}

              {viewMode === "timeline" && (
                <RequestTimelineView
                  requests={filteredRequests}
                  selectedId={activeRequestId}
                  today={today}
                  activePersona={activePersona}
                  onSelectRequest={openRequest}
                />
              )}
            </>
          )}
          </main>
        </div>
      </div>

      {/* Request Detail & Triage Slide-Over Workspace */}
      <RequestDetailDrawer
        request={activeRequest}
        allRequests={scopedRequests}
        initialMode={drawerMode}
        initialTab={drawerTab}
        activePersona={activePersona}
        onClose={closeRequest}
        onUpdated={handleUpdated}
        onOpenWithdraw={(req) => setWithdrawingRequest(req)}
        onNavigateRequest={(requestId) => {
          const target = scopedRequests.find(
            (r) => r.id.toLowerCase() === requestId.toLowerCase()
          );
          if (target) {
            openRequest(target, false);
          } else {
            showToast(
              canSeeAllTeams
                ? `Request ${requestId} was not found.`
                : `Request ${requestId} was not found or is outside your ${activePersona.team} department workspace.`
            );
          }
        }}
      />

      {/* New Request Modal */}
      <SubmitRequestModal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        activePersona={activePersona}
        onCreated={handleCreated}
        onOpenAssistant={() => {
          setSubmitOpen(false);
          setActiveNav("assistant");
        }}
      />

      {/* Withdraw Confirmation Modal */}
      <WithdrawModal
        request={withdrawingRequest}
        activePersona={activePersona}
        onClose={() => setWithdrawingRequest(null)}
        onWithdrawn={handleWithdrawn}
      />

      {/* Product Team User Management Modal */}
      {activePersona.role === "product" && (
        <UsersManagementModal
          open={usersOpen}
          onClose={() => setUsersOpen(false)}
          currentUserId={activePersona.id}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-scale-in fixed bottom-5 right-5 z-[85] flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: "var(--bg-surface-elevated)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--committed-text)" }}
          />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-1 opacity-60 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      </div>

      {/* Centered Modal Animated Video Quick Tour (Production & Demo) */}
      <ProductTourOverlay
        open={tourOpen}
        activePersona={activePersona}
        onClose={handleCloseTour}
        onOpenRealSubmit={
          canSubmitRequests(activePersona.role)
            ? handleTourOpenRealSubmit
            : undefined
        }
      />
    </div>
  );
}
