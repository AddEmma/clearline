"use client";

import { FeatureChatAssistant } from "../FeatureChatAssistant";
import { InsightsDashboardView } from "../InsightsDashboardView";
import { RequestBoardView } from "../RequestBoardView";
import { RequestDetailDrawer } from "../RequestDetailDrawer";
import { RequestListView } from "../RequestListView";
import { RequestTimelineView } from "../RequestTimelineView";
import { StatusGuideView } from "../StatusGuideView";
import { UsersManagementModal } from "../UsersManagementModal";
import { RealWorkspaceFrame } from "./RealWorkspaceFrame";
import {
  TOUR_NOTIFICATIONS_PM,
  TOUR_PM_USER,
  TOUR_REQUESTS,
  TOUR_TODAY,
  TOUR_USERS_INITIAL,
  TOUR_USERS_UPDATED,
} from "./tourFixtures";
import { typingSlice } from "./tourTypes";

const noop = () => {};
const REQ_F5 = TOUR_REQUESTS.find((r) => r.id === "F5")!;
const REQ_O8 = TOUR_REQUESTS.find((r) => r.id === "O8")!;

export function ProductManagerScene({
  chapterIdx,
  localMs,
}: {
  chapterIdx: number;
  localMs: number;
}) {
  // 0: Real Cross-Department Dashboard (InsightsDashboardView)
  if (chapterIdx === 0) {
    const scrollTop = localMs < 2400 ? 0 : localMs < 4700 ? 420 : 880;
    return (
      <RealWorkspaceFrame
        activePersona={TOUR_PM_USER}
        activeNav="insights"
        requests={TOUR_REQUESTS}
        notifications={TOUR_NOTIFICATIONS_PM}
        scrollTop={scrollTop}
      >
        <InsightsDashboardView
          requests={TOUR_REQUESTS}
          today={TOUR_TODAY}
          activePersona={TOUR_PM_USER}
          onOpenRequest={noop}
          onNavigateAttention={noop}
          onFilterOpen={noop}
          onFilterUnscheduled={noop}
          onOpenTimeline={noop}
        />
      </RealWorkspaceFrame>
    );
  }

  // 1: Real All Requests & Filters + RequestListView + Pagination
  if (chapterIdx === 1) {
    const selectedTeam =
      localMs >= 1650 && localMs < 3500 ? ("Ops" as const) : ("All" as const);
    const statusFilter =
      localMs >= 3500 && localMs < 5300 ? "NeedsAttention" : "All";
    const scrollTop = localMs >= 5400 ? 320 : 0;

    const filtered = TOUR_REQUESTS.filter((r) => {
      if (selectedTeam !== "All" && r.team !== selectedTeam) return false;
      if (statusFilter === "NeedsAttention" && !r.needsUpdate) return false;
      return true;
    });

    return (
      <RealWorkspaceFrame
        activePersona={TOUR_PM_USER}
        activeNav="all"
        requests={TOUR_REQUESTS}
        filteredCount={filtered.length}
        selectedTeam={selectedTeam}
        statusFilter={statusFilter}
        viewMode="list"
        notifications={TOUR_NOTIFICATIONS_PM}
        scrollTop={scrollTop}
      >
        <RequestListView
          requests={filtered}
          selectedId={null}
          activePersona={TOUR_PM_USER}
          onSelectRequest={noop}
          hasActiveFilters={selectedTeam !== "All" || statusFilter !== "All"}
          onClearFilters={noop}
        />
      </RealWorkspaceFrame>
    );
  }

  // 2: Real Board View (6 PM Columns: Backlog -> Closed)
  if (chapterIdx === 2) {
    const scrollLeft = localMs < 3300 ? 0 : 480;
    return (
      <RealWorkspaceFrame
        activePersona={TOUR_PM_USER}
        activeNav="all"
        requests={TOUR_REQUESTS}
        viewMode="board"
        notifications={TOUR_NOTIFICATIONS_PM}
      >
        <RequestBoardView
          requests={TOUR_REQUESTS}
          selectedId={null}
          activePersona={TOUR_PM_USER}
          onSelectRequest={noop}
          hasActiveFilters={false}
          onClearFilters={noop}
          tourScrollLeft={scrollLeft}
          tourCompactHeight
        />
      </RealWorkspaceFrame>
    );
  }

  // 3: Real Timeline View (All -> Overdue)
  if (chapterIdx === 3) {
    const zoom = localMs >= 3500 ? "overdue" : "all";
    return (
      <RealWorkspaceFrame
        activePersona={TOUR_PM_USER}
        activeNav="all"
        requests={TOUR_REQUESTS}
        viewMode="timeline"
        notifications={TOUR_NOTIFICATIONS_PM}
      >
        <RequestTimelineView
          requests={TOUR_REQUESTS}
          selectedId={null}
          today={TOUR_TODAY}
          activePersona={TOUR_PM_USER}
          onSelectRequest={noop}
          tourZoom={zoom}
        />
      </RealWorkspaceFrame>
    );
  }

  // 4: Real Request Detail Overview & Compliance Screening (F5 Finance Data Export)
  if (chapterIdx === 4) {
    const triageMode = localMs >= 2200;
    const cleared = localMs >= 3600;
    const screened = localMs >= 4700;

    return (
      <RealWorkspaceFrame
        activePersona={TOUR_PM_USER}
        activeNav="all"
        requests={TOUR_REQUESTS}
        viewMode="list"
        notifications={TOUR_NOTIFICATIONS_PM}
        overlay={
          <RequestDetailDrawer
            request={REQ_F5}
            allRequests={TOUR_REQUESTS}
            activePersona={TOUR_PM_USER}
            onClose={noop}
            onUpdated={noop}
            onOpenWithdraw={noop}
            onNavigateRequest={noop}
            tourState={{
              embedded: true,
              mode: triageMode ? "triage" : "overview",
              complianceStatus: cleared ? "cleared" : "review",
              complianceScreened: screened,
              roadmapLink: screened ? "Q1-14 · Finance Exports" : "",
              leftScrollTop: triageMode ? 520 : 0,
              rightScrollTop: triageMode ? 120 : 180,
            }}
          />
        }
      >
        <RequestListView
          requests={TOUR_REQUESTS}
          selectedId="F5"
          activePersona={TOUR_PM_USER}
          onSelectRequest={noop}
          hasActiveFilters={false}
          onClearFilters={noop}
        />
      </RealWorkspaceFrame>
    );
  }

  // 5: Real Request Detail Triage (Status, Dev Stage, Timing, Displacement & Reason)
  if (chapterIdx === 5) {
    const isCommitted = localMs >= 3400;
    const leftScrollTop = localMs < 2200 ? 0 : localMs < 4600 ? 310 : 780;

    return (
      <RealWorkspaceFrame
        activePersona={TOUR_PM_USER}
        activeNav="all"
        requests={TOUR_REQUESTS}
        viewMode="list"
        notifications={TOUR_NOTIFICATIONS_PM}
        overlay={
          <RequestDetailDrawer
            request={REQ_O8}
            allRequests={TOUR_REQUESTS}
            activePersona={TOUR_PM_USER}
            onClose={noop}
            onUpdated={noop}
            onOpenWithdraw={noop}
            onNavigateRequest={noop}
            tourState={{
              embedded: true,
              mode: "triage",
              status: "In progress",
              priority: "High",
              devStage: "in_development",
              timingType: isCommitted ? "committed" : "estimate",
              estimateFromDate: "2027-01-18",
              estimateToDate: "2027-01-29",
              committedDate: "2027-01-29",
              complianceStatus: "cleared",
              complianceScreened: true,
              reason: typingSlice(
                "Scoped into January sprint after compliance check cleared.",
                localMs,
                4750,
                6100
              ),
              leftScrollTop,
              rightScrollTop: 0,
            }}
          />
        }
      >
        <RequestListView
          requests={TOUR_REQUESTS}
          selectedId="O8"
          activePersona={TOUR_PM_USER}
          onSelectRequest={noop}
          hasActiveFilters={false}
          onClearFilters={noop}
        />
      </RealWorkspaceFrame>
    );
  }

  // 6: Real AI Assistant & Real Status Guide Mapping
  if (chapterIdx === 6) {
    const showGuide = localMs >= 3400;
    if (showGuide) {
      return (
        <RealWorkspaceFrame
          activePersona={TOUR_PM_USER}
          activeNav="guide"
          requests={TOUR_REQUESTS}
          notifications={TOUR_NOTIFICATIONS_PM}
          scrollTop={480}
        >
          <StatusGuideView />
        </RealWorkspaceFrame>
      );
    }

    return (
      <RealWorkspaceFrame
        activePersona={TOUR_PM_USER}
        activeNav="assistant"
        requests={TOUR_REQUESTS}
        notifications={TOUR_NOTIFICATIONS_PM}
      >
        <FeatureChatAssistant
          activePersona={TOUR_PM_USER}
          onSubmitted={noop}
          onOpenRequest={noop}
          tourSnapshot={{
            embedded: true,
            phase: "chatting",
            questionsAsked: 1,
            messages: [
              {
                role: "assistant",
                text: "Hi Benjamina! Describe a feature idea and I'll check Vitara Requests for related requests and draft a structured form.",
              },
              {
                role: "user",
                text: "Draft a feature request for automated supplier invoice-to-PO matching.",
              },
              {
                role: "assistant",
                text: "I found a **related request** already under review in Vitara Requests. Should this replace manual CSV exports or run alongside them?",
                similarRequests: [
                  {
                    id: "F5",
                    title: "Link supplier invoices to POs — Quarterly Audit Export",
                    stage: "Review & Planned",
                    status: "Under review",
                  },
                ],
              },
            ],
          }}
        />
      </RealWorkspaceFrame>
    );
  }

  // 7: Real All Requests — Search, Notifications, Dark Mode & Collapse Sidebar
  if (chapterIdx === 7) {
    const searchQuery =
      localMs >= 500 && localMs < 2400
        ? typingSlice("invoice", localMs, 550, 1500)
        : "";
    const notifOpen = localMs >= 2500 && localMs < 4400;
    const notifRead = localMs >= 3650;
    const theme = localMs >= 4500 ? "dark" : "light";
    const collapsed = localMs >= 5750;

    const filtered = TOUR_REQUESTS.filter((r) => {
      if (!searchQuery) return true;
      return `${r.id} ${r.title} ${r.team}`.toLowerCase().includes(searchQuery.toLowerCase());
    });

    return (
      <RealWorkspaceFrame
        activePersona={TOUR_PM_USER}
        activeNav="all"
        requests={TOUR_REQUESTS}
        filteredCount={filtered.length}
        viewMode="list"
        searchQuery={searchQuery}
        theme={theme}
        sidebarCollapsed={collapsed}
        notifOpen={notifOpen}
        notifRead={notifRead}
        notifications={TOUR_NOTIFICATIONS_PM}
      >
        <RequestListView
          requests={filtered}
          selectedId={null}
          activePersona={TOUR_PM_USER}
          onSelectRequest={noop}
          hasActiveFilters={Boolean(searchQuery)}
          onClearFilters={noop}
        />
      </RealWorkspaceFrame>
    );
  }

  // 8: Real Account Menu & Manage Users Modal (Product Team & Requester accounts only)
  const accountMenuOpen = localMs < 2000;
  const usersModalOpen = localMs >= 2000;
  const users = localMs >= 4300 ? TOUR_USERS_UPDATED : TOUR_USERS_INITIAL;

  return (
    <RealWorkspaceFrame
      activePersona={TOUR_PM_USER}
      activeNav="all"
      requests={TOUR_REQUESTS}
      viewMode="list"
      accountMenuOpen={accountMenuOpen}
      notifications={TOUR_NOTIFICATIONS_PM}
      overlay={
        <UsersManagementModal
          open={usersModalOpen}
          onClose={noop}
          currentUserId={TOUR_PM_USER.id}
          tourEmbedded
          tourUsers={users}
        />
      }
    >
      <RequestListView
        requests={TOUR_REQUESTS}
        selectedId={null}
        activePersona={TOUR_PM_USER}
        onSelectRequest={noop}
        hasActiveFilters={false}
        onClearFilters={noop}
      />
    </RealWorkspaceFrame>
  );
}
