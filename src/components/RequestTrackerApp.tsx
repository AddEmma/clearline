"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarRange,
  CheckCircle2,
  Kanban,
  List,
  Search,
  X,
} from "lucide-react";
import {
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
  type RequestCounts,
  type RequestRecord,
  type RequestStatus,
  type RequesterDisplayStatus,
  type SignupTeamName,
  type TeamName,
} from "@/lib/types";
import { BrandLogo } from "./BrandLogo";
import { FeatureChatAssistant } from "./FeatureChatAssistant";
import { InsightsDashboardView } from "./InsightsDashboardView";
import { KpiCards } from "./KpiCards";
import {
  ProductTourOverlay,
  TourStageCursor,
  type TourCameraState,
  type TourCursorState,
} from "./ProductTourOverlay";
import { RequestBoardView } from "./RequestBoardView";
import { RequestDetailDrawer } from "./RequestDetailDrawer";
import { RequestListView } from "./RequestListView";
import { RequestTimelineView } from "./RequestTimelineView";
import { Sidebar, type NavSection } from "./Sidebar";
import { StatusGuideView } from "./StatusGuideView";
import {
  SubmitRequestModal,
  type SubmitRequestDemoDraft,
} from "./SubmitRequestModal";
import { UsersManagementModal } from "./UsersManagementModal";
import { WithdrawModal } from "./WithdrawModal";
import { WorkspaceHeader } from "./WorkspaceHeader";

type ViewMode = "list" | "board" | "timeline";
type SortOption = "active" | "updated" | "newest" | "id";
type StatusFilter =
  | "All"
  | "Open"
  | "Unscheduled"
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
      "Every submitted request across teams — see what is committed, estimated, or waiting for review.",
  },
  mine: {
    title: "My Requests",
    subtitle:
      "Requests you submitted. Track status changes, timing updates, or withdraw open items.",
  },
  attention: {
    title: "Needs Attention",
    subtitle:
      "Open requests whose estimate or review date has passed, or that still need a next review cycle.",
  },
  compliance: {
    title: "Compliance Queue",
    subtitle:
      "Requests that need a policy, legal, or data-privacy check before release (including any currently on hold).",
  },
  insights: {
    title: "Insights",
    subtitle:
      "A snapshot of open work, delivery dates, and recent schedule changes.",
  },
  assistant: {
    title: "AI Feature Request Assistant",
    subtitle:
      "Describe your idea, answer up to 3 targeted follow-up questions if needed, and review & approve the structured request before submitting.",
  },
  guide: {
    title: "Status & Timing Guide",
    subtitle:
      "Reference for how lifecycle statuses and honest timing labels work.",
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
  const [onboardingTeam, setOnboardingTeam] = useState<SignupTeamName>("Ops");
  const [savingTeam, setSavingTeam] = useState(false);

  const [activeNav, setActiveNav] = useState<NavSection>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [selectedTeam, setSelectedTeam] = useState<"All" | TeamName>("All");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [hideClosed, setHideClosed] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("active");
  const [searchQuery, setSearchQuery] = useState("");

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourRecordMode, setTourRecordMode] = useState(false);
  const [tourCamera, setTourCamera] = useState<TourCameraState>({
    x: 0,
    y: 0,
    scale: 1,
    durationMs: 750,
  });
  const [tourCursor, setTourCursor] = useState<TourCursorState>({
    x: 640,
    y: 360,
    visible: false,
    pressing: false,
    clickSeq: 0,
    clickX: 0,
    clickY: 0,
  });
  const [tourDemoDraft, setTourDemoDraft] =
    useState<SubmitRequestDemoDraft | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [switchingDemoRole, setSwitchingDemoRole] = useState<
    "product" | "ops" | "stakeholder" | null
  >(null);

  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<"overview" | "triage">(
    "overview"
  );
  const [withdrawingRequest, setWithdrawingRequest] =
    useState<RequestRecord | null>(null);

  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [sheetsConfigured, setSheetsConfigured] = useState(false);
  const [sheetsSyncing, setSheetsSyncing] = useState<"push" | "pull" | null>(
    null
  );
  const [hydrated, setHydrated] = useState(false);
  const [loadedScopeKey, setLoadedScopeKey] = useState<string | null>(null);
  const requestFetchSeqRef = useRef(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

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
        const savedView = localStorage.getItem("vi-view-mode") as ViewMode | null;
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
      "attention",
      "compliance",
      "insights",
      "assistant",
      "guide",
    ];
    const navParam = params.get("nav") as NavSection | null;
    if (navParam && validNavs.includes(navParam)) {
      setActiveNav(navParam);
    }

    const statusParam = params.get("status") as StatusFilter | null;
    const validStatuses: readonly string[] = [
      "All",
      "Open",
      "Unscheduled",
      ...REQUEST_STATUSES,
      ...REQUESTER_STAGES,
    ];
    if (statusParam && validStatuses.includes(statusParam)) {
      setStatusFilter(statusParam);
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

    if (params.get("closed") === "hide") {
      setHideClosed(true);
    }

    const qParam = params.get("q");
    if (qParam) {
      setSearchQuery(qParam);
    }

    const reqParam = params.get("request");
    if (reqParam) {
      setActiveRequestId(reqParam);
      setDrawerMode("overview");
    }

    const themeParam = params.get("theme");
    if (themeParam === "light" || themeParam === "dark") {
      document.documentElement.dataset.theme = themeParam;
      setTheme(themeParam);
    }

    const tourParam = params.get("tour");
    if (
      currentUser.id.startsWith("demo-") &&
      (tourParam === "video" || tourParam === "record")
    ) {
      setTourRecordMode(tourParam === "record");
      setTourOpen(true);
    }

    setHydrated(true);
  }, [currentUser.id]);

  // Sync active view and filters back to URL + localStorage after hydration
  useEffect(() => {
    if (!hydrated) return;

    try {
      localStorage.setItem("vi-view-mode", viewMode);
    } catch {
      // ignore storage errors
    }

    try {
      const url = new URL(window.location.href);
      const setOrDelete = (key: string, value: string | null) => {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      };

      setOrDelete("view", viewMode !== "list" ? viewMode : null);
      setOrDelete("nav", activeNav !== "all" ? activeNav : null);
      setOrDelete("status", statusFilter !== "All" ? statusFilter : null);
      setOrDelete("team", selectedTeam !== "All" ? selectedTeam : null);
      setOrDelete("sort", sortBy !== "active" ? sortBy : null);
      setOrDelete("closed", hideClosed ? "hide" : null);
      setOrDelete("q", searchQuery.trim() ? searchQuery.trim() : null);
      setOrDelete("request", activeRequestId);

      window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore history errors
    }
  }, [
    hydrated,
    viewMode,
    activeNav,
    statusFilter,
    selectedTeam,
    sortBy,
    hideClosed,
    searchQuery,
    activeRequestId,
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
        activePersona.role !== "stakeholder"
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
    } catch {
      // ignore transient network abort during navigation
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void refreshRequests(activePersona);
    void refreshNotifications();
  }, [hydrated, activePersona, refreshRequests, refreshNotifications]);

  useEffect(() => {
    if (activePersona.role !== "requester" && activeNav === "mine") {
      setActiveNav("all");
    }
    if (!canViewAllTeams(activePersona.role) && selectedTeam !== "All") {
      setSelectedTeam("All");
    }
  }, [activePersona.role, activeNav, selectedTeam]);

  useEffect(() => {
    if (!hydrated) return;
    fetch("/api/sync/sheets", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.configured === "boolean") {
          setSheetsConfigured(data.configured);
        }
      })
      .catch(() => {
        // ignore status check error
      });
  }, [hydrated]);

  const openRequest = useCallback(
    (req: RequestRecord, openTriage = false) => {
      setActiveRequestId(req.id);
      setDrawerMode(
        openTriage && activePersona.role === "product" ? "triage" : "overview"
      );
    },
    [activePersona.role]
  );

  const closeRequest = useCallback(() => {
    setActiveRequestId(null);
    setDrawerMode("overview");
  }, []);

  const clearFilters = useCallback(() => {
    setStatusFilter("All");
    setSelectedTeam("All");
    setHideClosed(false);
    setSearchQuery("");
    if (activeNav === "attention" || activeNav === "compliance") {
      setActiveNav("all");
    }
  }, [activeNav]);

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
      setActiveNav("all");
      setActiveRequestId(notification.requestId);
      setDrawerMode("overview");
    },
    [refreshNotifications]
  );

  const handleMarkAllRead = useCallback(async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    await refreshNotifications();
  }, [refreshNotifications]);

  const handleCreated = useCallback(
    async (created: RequestRecord) => {
      await refreshRequests();
      setActiveNav("all");
      setStatusFilter("All");
      setSelectedTeam("All");
      setSearchQuery("");
      setActiveRequestId(created.id);
      setDrawerMode("overview");
      showToast(
        `Submitted ${created.id} — queued for the next weekly Product Team review.`
      );
    },
    [refreshRequests, showToast]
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
    setActiveNav("all");
    setStatusFilter("All");
    setSelectedTeam("All");
    setSearchQuery("");
    closeRequest();
    await refreshRequests();
    await refreshNotifications();
    showToast("Sample data restored to 15 requests.");
  }, [closeRequest, refreshNotifications, refreshRequests, showToast]);

  const handleSignOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  }, []);

  const handleSwitchDemoRole = useCallback(
    async (target: "product" | "ops" | "stakeholder") => {
      setSwitchingDemoRole(target);
      try {
        const payload =
          target === "product"
            ? { name: "Sarah Chen", team: "Product", role: "product" }
            : target === "stakeholder"
              ? { name: "David Osei", team: "Ops", role: "stakeholder" }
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
        showToast(data?.error || "Could not save your team.");
        return;
      }
      setActivePersona(data.user as AuthUser);
      await refreshRequests(data.user as AuthUser);
      showToast(`Welcome! Your workspace is scoped to ${data.user.team}.`);
    } finally {
      setSavingTeam(false);
    }
  }, [onboardingTeam, refreshRequests, showToast]);

  const handleSheetsSync = useCallback(
    async (action: "push" | "pull") => {
      if (sheetsSyncing) return;
      setSheetsSyncing(action);
      try {
        const res = await fetch("/api/sync/sheets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            actorRole: activePersona.role,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          showToast(
            data?.error ||
              "Google Sheets sync failed. Check .env.local configuration."
          );
          return;
        }
        setSheetsConfigured(true);
        if (action === "push") {
          showToast(
            `Pushed ${data.pushedRequests} requests, ${data.pushedUpdates} history entries, and ${data.pushedNotifications} notifications to Google Sheets.`
          );
        } else {
          await refreshRequests();
          showToast(
            `Pulled ${data.imported} new request${data.imported === 1 ? "" : "s"} from Google Sheets (${data.skipped} already synced or skipped).`
          );
        }
      } catch {
        showToast("Network error while syncing with Google Sheets.");
      } finally {
        setSheetsSyncing(null);
      }
    },
    [activePersona.role, refreshRequests, sheetsSyncing, showToast]
  );

  const handleChatSubmitted = useCallback(
    async (created: RequestRecord) => {
      await refreshRequests();
      showToast(
        `Submitted ${created.id} via AI Discovery Assistant — queued for weekly review.`
      );
    },
    [refreshRequests, showToast]
  );

  const handleOpenChatRequest = useCallback((requestId: string) => {
    setActiveNav("all");
    setStatusFilter("All");
    setSelectedTeam("All");
    setSearchQuery("");
    setActiveRequestId(requestId);
    setDrawerMode("overview");
  }, []);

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

  const teamCounts = useMemo(() => {
    const map = {} as Record<TeamName, number>;
    for (const t of TEAMS) map[t] = 0;
    for (const r of scopedRequests) {
      map[r.team] = (map[r.team] ?? 0) + 1;
    }
    return map;
  }, [scopedRequests]);

  const myRequestsCount = useMemo(
    () =>
      scopedRequests.filter((r) => r.requesterId === activePersona.id).length,
    [scopedRequests, activePersona.id]
  );

  const closedCount = useMemo(
    () => scopedRequests.filter((r) => !isOpenStatus(r.status)).length,
    [scopedRequests]
  );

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
    const explicitClosedStatus =
      statusFilter === "Done" ||
      statusFilter === "Declined" ||
      statusFilter === "Withdrawn" ||
      statusFilter === "Live / Production";

    const list = scopedRequests.filter((r) => {
      if (hideClosed && !explicitClosedStatus && !isOpenStatus(r.status)) {
        return false;
      }
      if (activeNav === "mine" && r.requesterId !== activePersona.id) {
        return false;
      }
      if (activeNav === "attention" && !r.needsUpdate) {
        return false;
      }
      if (
        activeNav === "compliance" &&
        r.complianceStatus !== "review" &&
        r.complianceStatus !== "blocked"
      ) {
        return false;
      }
      if (canSeeAllTeams && selectedTeam !== "All" && r.team !== selectedTeam) {
        return false;
      }
      if (statusFilter === "Open" && !isOpenStatus(r.status)) {
        return false;
      }
      if (
        statusFilter === "Unscheduled" &&
        r.status !== "Submitted" &&
        r.status !== "Under review" &&
        r.status !== "Backlog"
      ) {
        return false;
      }
      if (
        statusFilter !== "All" &&
        statusFilter !== "Open" &&
        statusFilter !== "Unscheduled"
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
    activeNav,
    activePersona.id,
    selectedTeam,
    statusFilter,
    hideClosed,
    searchQuery,
    sortBy,
  ]);

  const activeRequest = useMemo(
    () =>
      activeRequestId
        ? scopedRequests.find((r) => r.id === activeRequestId) ?? null
        : null,
    [activeRequestId, scopedRequests]
  );

  // Guard deep-linked request IDs outside the active persona's team scope
  useEffect(() => {
    if (!hydrated || !activeRequestId) return;
    if (loadedScopeKey !== currentScopeKey) return;
    if (scopedRequests.some((r) => r.id === activeRequestId)) return;

    const blockedId = activeRequestId;
    setActiveRequestId(null);
    setDrawerMode("overview");
    if (!canSeeAllTeams) {
      showToast(
        `Request ${blockedId} is outside your ${activePersona.team} team workspace.`
      );
    }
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
    activePersona.role !== "product" && activePersona.team === "Not stated";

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
    selectedTeam !== "All" ||
    hideClosed ||
    searchQuery.trim().length > 0 ||
    activeNav === "attention" ||
    activeNav === "compliance";

  const heading = SECTION_HEADINGS[activeNav];

  // Dedicated full-page team selection for first-time Google Sign-In users
  if (needsTeamOnboarding) {
    const teamDescriptions: Record<SignupTeamName, string> = {
      Ops: "Operations & warehouse workflows",
      Logistics: "Deliveries, transfers & fleet",
      Finance: "Budgets, payments & audits",
      BD: "Buyers, pricing & growth",
    };

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
        <div className="w-full max-w-[440px] space-y-6">
          <div className="flex flex-col items-center text-center">
            <BrandLogo size={42} className="shadow-sm" />
            <h1 className="mt-3.5 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Welcome, {activePersona.name}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {activePersona.email}
            </p>
          </div>

          <div
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
            style={{ boxShadow: "var(--shadow-popover)" }}
          >
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Select your team
            </h2>
            <p className="mt-1 text-xs leading-[18px] text-[var(--text-secondary)]">
              Choose the team you belong to so Clearline shows you the right
              requests and tracks them under your team.
            </p>

            <div
              role="radiogroup"
              aria-label="Select your team"
              className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
            >
              {SIGNUP_TEAMS.map((t) => {
                const selected = onboardingTeam === t;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setOnboardingTeam(t)}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-row-hover)]"
                    }`}
                  >
                    <span
                      className={`text-sm font-semibold ${
                        selected
                          ? "text-[var(--accent-text)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {t}
                    </span>
                    <span className="mt-0.5 text-[11px] leading-[15px] text-[var(--text-muted)]">
                      {teamDescriptions[t]}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={savingTeam}
              onClick={() => void handleSaveOnboardingTeam()}
              className="mt-5 h-10 w-full rounded-xl bg-[var(--accent)] text-sm font-semibold text-[var(--accent-fg)] shadow-sm transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {savingTeam ? "Saving..." : `Continue as ${onboardingTeam}`}
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="mt-3 w-full text-center text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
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
      <div
        ref={stageRef}
        className="relative flex h-dvh w-screen overflow-hidden"
        style={
          tourOpen
            ? {
                transform: `translate3d(${tourCamera.x}px, ${tourCamera.y}px, 0) scale(${tourCamera.scale})`,
                transformOrigin: "0 0",
                transition: `transform ${tourCamera.durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
                willChange: "transform",
              }
            : undefined
        }
      >
      {/* Persistent Left Sidebar (Desktop) + Slide-over (Mobile) */}
      <Sidebar
        activeNav={activeNav}
        onSelectNav={(nav) => {
          setActiveNav(nav);
          if (nav !== "guide") {
            setStatusFilter("All");
          }
        }}
        selectedTeam={selectedTeam}
        onSelectTeam={setSelectedTeam}
        counts={scopedCounts}
        myRequestsCount={myRequestsCount}
        teamCounts={teamCounts}
        activePersona={activePersona}
        onSignOut={() => void handleSignOut()}
        onOpenManageUsers={
          activePersona.role === "product" ? () => setUsersOpen(true) : undefined
        }
        onOpenSubmit={() => setSubmitOpen(true)}
        onResetDemo={handleResetDemo}
        sheetsConfigured={sheetsConfigured}
        sheetsSyncing={sheetsSyncing}
        onPushToSheet={() => void handleSheetsSync("push")}
        onPullFromSheet={() => void handleSheetsSync("pull")}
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
              (activeNav === "guide" ||
                activeNav === "assistant" ||
                activeNav === "insights")
            ) {
              setActiveNav("all");
            }
          }}
          searchInputRef={searchInputRef}
          theme={theme}
          onToggleTheme={toggleTheme}
          notifications={notifications}
          unreadCount={unreadCount}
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
          {/* Page Heading */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1
              className="flex flex-wrap items-center gap-2 font-display text-2xl font-bold tracking-tight"
              style={{ color: "var(--text-primary)" }}
            >
              <span>
                {activeNav === "all" && !canSeeAllTeams
                  ? `${activePersona.team} Requests`
                  : heading.title}
              </span>
              {!canSeeAllTeams &&
                activeNav !== "guide" &&
                activeNav !== "assistant" && (
                  <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-sans text-[11px] font-medium text-[var(--text-muted)]">
                    Team-scoped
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

            {activeNav !== "guide" &&
              activeNav !== "assistant" &&
              activeNav !== "insights" && (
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
                    { id: "list", label: "List", icon: List },
                    { id: "board", label: "Board", icon: Kanban },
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

          {activeNav === "guide" ? (
            <StatusGuideView />
          ) : activeNav === "insights" ? (
            <InsightsDashboardView
              requests={
                canSeeAllTeams && selectedTeam !== "All"
                  ? scopedRequests.filter((r) => r.team === selectedTeam)
                  : scopedRequests
              }
              today={today}
              activePersona={activePersona}
              onOpenRequest={(req) => openRequest(req, false)}
              onNavigateAttention={() => {
                setActiveNav("attention");
                setStatusFilter("All");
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

              {/* 4 KPI Summary Cards */}
              <KpiCards
                requests={scopedRequests}
                onFilterOpen={() => {
                  setActiveNav("all");
                  setStatusFilter("Open");
                }}
                onFilterUnscheduled={() => {
                  setActiveNav("all");
                  setStatusFilter("Unscheduled");
                }}
                onFilterAttention={() => {
                  setActiveNav("attention");
                  setStatusFilter("All");
                }}
                onOpenTimeline={() => {
                  setActiveNav("all");
                  setStatusFilter("All");
                  setViewMode("timeline");
                }}
              />

              {/* Compact Filter & Sort Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      const next = e.target.value as StatusFilter;
                      setStatusFilter(next);
                      if (
                        next === "Done" ||
                        next === "Declined" ||
                        next === "Withdrawn" ||
                        next === "Live / Production"
                      ) {
                        setHideClosed(false);
                      }
                    }}
                    aria-label="Filter by status"
                    className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-0 text-xs font-medium text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] focus:border-[var(--accent)]"
                  >
                    <option value="All">Status: All</option>
                    <option value="Open">Status: Open only</option>
                    {canSeeAllTeams ? (
                      <>
                        <option value="Unscheduled">
                          Status: Unscheduled (Review / Backlog)
                        </option>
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

                  {canSeeAllTeams && (
                    <select
                      value={selectedTeam}
                      onChange={(e) =>
                        setSelectedTeam(e.target.value as "All" | TeamName)
                      }
                      aria-label="Filter by team"
                      className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-0 text-xs font-medium text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] focus:border-[var(--accent)]"
                    >
                      <option value="All">Team: All</option>
                      {TEAMS.map((t) => (
                        <option key={t} value={t}>
                          {t} ({teamCounts[t] ?? 0})
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Sort requests"
                    className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-0 text-xs font-medium text-[var(--text-secondary)] outline-none transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus:border-[var(--accent)]"
                  >
                    <option value="active">Sort: Priority & active</option>
                    <option value="updated">Sort: Recently updated</option>
                    <option value="newest">Sort: Newest submitted</option>
                    <option value="id">Sort: Request ID</option>
                  </select>

                  <button
                    type="button"
                    aria-pressed={hideClosed}
                    onClick={() => setHideClosed((v) => !v)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                      hideClosed
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span>Hide closed ({closedCount})</span>
                  </button>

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
        activePersona={activePersona}
        onClose={closeRequest}
        onUpdated={handleUpdated}
        onOpenWithdraw={(req) => setWithdrawingRequest(req)}
        onNavigateRequest={(requestId) => {
          const target = scopedRequests.find((r) => r.id === requestId);
          if (target) {
            openRequest(target, false);
          } else {
            showToast(
              `Request ${requestId} is outside your ${activePersona.team} team workspace.`
            );
          }
        }}
      />

      {/* New Request Modal */}
      <SubmitRequestModal
        open={submitOpen}
        onClose={() => {
          setSubmitOpen(false);
          setTourDemoDraft(null);
        }}
        activePersona={activePersona}
        demoDraft={tourDemoDraft}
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
          className="animate-scale-in fixed bottom-5 right-5 z-[70] flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium"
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

      {/* Animated Dribbble-style Cursor inside Camera Stage */}
      {tourOpen && tourCursor.visible && <TourStageCursor cursor={tourCursor} />}
      </div>

      {/* Cinematic Tour Player HUD — OUTSIDE transformed stage so controls stay crisp at 1x */}
      {activePersona.id.startsWith("demo-") && (
        <ProductTourOverlay
          open={tourOpen}
          recordMode={tourRecordMode}
          stageRef={stageRef}
          activePersona={activePersona}
          requests={scopedRequests}
          onClose={() => {
            setTourOpen(false);
            setTourRecordMode(false);
            setTourDemoDraft(null);
            setTourCamera({ x: 0, y: 0, scale: 1, durationMs: 400 });
            setTourCursor((c) => ({ ...c, visible: false, pressing: false }));
          }}
          onCameraChange={setTourCamera}
          onCursorChange={setTourCursor}
          onDemoDraftChange={setTourDemoDraft}
          onResetWorkspaceForTour={() => {
            setActiveNav("all");
            setViewMode("list");
            setStatusFilter("All");
            setSelectedTeam("All");
            setHideClosed(false);
            setSearchQuery("");
            setSidebarCollapsed(false);
            setActiveRequestId(null);
            setSubmitOpen(false);
            setTourDemoDraft(null);
          }}
          onOpenRequestById={(id) => {
            const target = scopedRequests.find((r) => r.id === id);
            if (!target) return false;
            openRequest(target, false);
            return true;
          }}
          onCloseRequest={closeRequest}
          onSelectNav={(nav) => {
            setActiveNav(nav);
            if (nav !== "guide") {
              setStatusFilter("All");
            }
          }}
          onSetSubmitOpen={setSubmitOpen}
          onOpenRealSubmit={() => {
            setTourDemoDraft(null);
            setSubmitOpen(true);
          }}
          onSwitchDemoRole={handleSwitchDemoRole}
        />
      )}
    </div>
  );
}
