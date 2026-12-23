"use client";

import { isOpenStatus } from "@/lib/rules";
import { FeatureChatAssistant } from "../FeatureChatAssistant";
import { InsightsDashboardView } from "../InsightsDashboardView";
import { RequestBoardView } from "../RequestBoardView";
import { RequestDetailDrawer } from "../RequestDetailDrawer";
import { RequestListView } from "../RequestListView";
import { RequestTimelineView } from "../RequestTimelineView";
import { StatusGuideView } from "../StatusGuideView";
import { SubmitRequestModal } from "../SubmitRequestModal";
import { WithdrawModal } from "../WithdrawModal";
import { RealWorkspaceFrame } from "./RealWorkspaceFrame";
import {
  TOUR_DEPT_USER,
  TOUR_NOTIFICATIONS_DEPT,
  TOUR_REQUESTS,
  TOUR_TODAY,
} from "./tourFixtures";
import { typingSlice } from "./tourTypes";

const noop = () => {};
const OPS_REQUESTS = TOUR_REQUESTS.filter((r) => r.team === "Ops");
const REQ_O5 = OPS_REQUESTS.find((r) => r.id === "O5")!;

export function DepartmentScene({
  chapterIdx,
  localMs,
}: {
  chapterIdx: number;
  localMs: number;
}) {
  // 0: Real Dashboard (InsightsDashboardView) — smoothly scrolls KPIs -> Scorecards -> Charts -> Feeds
  if (chapterIdx === 0) {
    const scrollTop = localMs < 2400 ? 0 : localMs < 4700 ? 390 : 780;
    return (
      <RealWorkspaceFrame
        activePersona={TOUR_DEPT_USER}
        activeNav="insights"
        requests={OPS_REQUESTS}
        notifications={TOUR_NOTIFICATIONS_DEPT}
        scrollTop={scrollTop}
      >
        <InsightsDashboardView
          requests={OPS_REQUESTS}
          today={TOUR_TODAY}
          activePersona={TOUR_DEPT_USER}
          onOpenRequest={noop}
          onNavigateAttention={noop}
          onFilterOpen={noop}
          onFilterUnscheduled={noop}
          onOpenTimeline={noop}
        />
      </RealWorkspaceFrame>
    );
  }

  // 1: Real New Request (SubmitRequestModal — Feature & 3-step Data Export)
  if (chapterIdx === 1) {
    const modalOpen = localMs >= 750 && localMs < 6100;
    const isDataExport = localMs >= 3600;
    const exportStep = (localMs >= 4850 ? 3 : 1) as 1 | 2 | 3;

    return (
      <RealWorkspaceFrame
        activePersona={TOUR_DEPT_USER}
        activeNav="mine"
        requests={OPS_REQUESTS}
        viewMode="list"
        notifications={TOUR_NOTIFICATIONS_DEPT}
        overlay={
          <SubmitRequestModal
            open={modalOpen}
            onClose={noop}
            activePersona={TOUR_DEPT_USER}
            onCreated={noop}
            onOpenAssistant={noop}
            tourState={{
              embedded: true,
              requestType: isDataExport ? "data_export" : "feature",
              exportStep,
              title: typingSlice("Bulk upload shipping labels", localMs, 1100, 2200),
              problem: typingSlice(
                "Warehouse staff create labels one by one during peak weeks, causing delays.",
                localMs,
                2250,
                3250
              ),
              expectedOutcome: "Upload up to 250 labels in one CSV batch.",
              similarModel: "Shopify CSV import",
              consequences: "4+ hours wasted per week on manual entry.",
              requestedTimeline: "2027-01-25",
              purposes: ["Operational Reporting", "Internal Data Audit"],
              businessJustification:
                "Reconcile monthly dispatch totals across regional warehouses.",
              dataTypes: ["Commodity transactions", "Supply chain logistics"],
              preferredDueDate: "2027-01-12",
              ultimateDueDate: "2027-01-18",
              allAck: localMs >= 5300,
            }}
          />
        }
      >
        <RequestListView
          requests={OPS_REQUESTS}
          selectedId={null}
          activePersona={TOUR_DEPT_USER}
          onSelectRequest={noop}
          hasActiveFilters={false}
          onClearFilters={noop}
        />
      </RealWorkspaceFrame>
    );
  }

  // 2: Real AI Assistant (FeatureChatAssistant)
  if (chapterIdx === 2) {
    const isReview = localMs >= 3300;
    return (
      <RealWorkspaceFrame
        activePersona={TOUR_DEPT_USER}
        activeNav="assistant"
        requests={OPS_REQUESTS}
        notifications={TOUR_NOTIFICATIONS_DEPT}
      >
        <FeatureChatAssistant
          activePersona={TOUR_DEPT_USER}
          onSubmitted={noop}
          onOpenRequest={noop}
          tourSnapshot={{
            embedded: true,
            phase: isReview ? "review" : "chatting",
            questionsAsked: 1,
            scrollTop: isReview ? 260 : 0,
            messages: [
              {
                role: "assistant",
                text: "Hi Rashida! Describe the feature you need and I'll draft your request form — checking Vitara for similar requests first.",
              },
              {
                role: "user",
                text: "We need faster weekly warehouse stock reconciliation across our regional hubs.",
              },
              {
                role: "assistant",
                text: "I found a **related request** already in Vitara. Before I draft your form, which team handles weekly stock counts?",
                similarRequests: [
                  {
                    id: "O4",
                    title: "Warehouse inventory audit CSV export",
                    stage: "Live",
                    status: "Done",
                  },
                ],
              },
              ...(isReview
                ? [
                    {
                      role: "user" as const,
                      text: "Ops warehouse team handles it every Friday. Target end of January.",
                    },
                  ]
                : []),
            ],
            draft: isReview
              ? {
                  title: "Automated weekly warehouse stock reconciliation",
                  requester_name: "Rashida",
                  department: "Ops",
                  problem_statement:
                    "Ops warehouse teams manually reconcile stock sheets every Friday, taking 4+ hours and introducing copy errors.",
                  proposed_solution:
                    "Auto-match incoming receipts against dispatch records with a clear variance summary.",
                  intended_users: "Ops warehouse leads",
                  desired_outcome: "Reduce Friday reconciliation to under 30 minutes.",
                  urgency: "High",
                  target_date: "2027-01-31",
                  platform: "Warehouse Portal",
                }
              : undefined,
          }}
        />
      </RealWorkspaceFrame>
    );
  }

  // 3: Real Requests & Filters + RequestListView + Pagination
  if (chapterIdx === 3) {
    const statusFilter = localMs >= 1800 && localMs < 5400 ? "Open" : "All";
    const typeFilter = localMs >= 3600 && localMs < 5400 ? "data_export" : "All";
    const scrollTop = localMs >= 5600 ? 220 : 0;

    const filtered = OPS_REQUESTS.filter((r) => {
      if (statusFilter === "Open" && !isOpenStatus(r.status)) return false;
      if (typeFilter !== "All" && r.requestType !== typeFilter) return false;
      return true;
    });

    return (
      <RealWorkspaceFrame
        activePersona={TOUR_DEPT_USER}
        activeNav="mine"
        requests={OPS_REQUESTS}
        filteredCount={filtered.length}
        viewMode="list"
        statusFilter={statusFilter}
        typeFilter={typeFilter}
        notifications={TOUR_NOTIFICATIONS_DEPT}
        scrollTop={scrollTop}
      >
        <RequestListView
          requests={filtered}
          selectedId={null}
          activePersona={TOUR_DEPT_USER}
          onSelectRequest={noop}
          hasActiveFilters={statusFilter !== "All" || typeFilter !== "All"}
          onClearFilters={noop}
        />
      </RealWorkspaceFrame>
    );
  }

  // 4: Real Board View (6 Business Stages + Declined / Withdrawn strip)
  if (chapterIdx === 4) {
    const scrollLeft = localMs < 2400 ? 0 : 480;
    const closedOpen = localMs >= 4700;
    const scrollTop = closedOpen ? 220 : 0;

    return (
      <RealWorkspaceFrame
        activePersona={TOUR_DEPT_USER}
        activeNav="mine"
        requests={OPS_REQUESTS}
        viewMode="board"
        notifications={TOUR_NOTIFICATIONS_DEPT}
        scrollTop={scrollTop}
      >
        <RequestBoardView
          requests={OPS_REQUESTS}
          selectedId={null}
          activePersona={TOUR_DEPT_USER}
          onSelectRequest={noop}
          hasActiveFilters={false}
          onClearFilters={noop}
          tourScrollLeft={scrollLeft}
          tourClosedStripOpen={closedOpen}
          tourCompactHeight
        />
      </RealWorkspaceFrame>
    );
  }

  // 5: Real Timeline View (All -> Upcoming)
  if (chapterIdx === 5) {
    const zoom = localMs >= 3600 ? "upcoming" : "all";
    return (
      <RealWorkspaceFrame
        activePersona={TOUR_DEPT_USER}
        activeNav="mine"
        requests={OPS_REQUESTS}
        viewMode="timeline"
        notifications={TOUR_NOTIFICATIONS_DEPT}
      >
        <RequestTimelineView
          requests={OPS_REQUESTS}
          selectedId={null}
          today={TOUR_TODAY}
          activePersona={TOUR_DEPT_USER}
          onSelectRequest={noop}
          tourZoom={zoom}
        />
      </RealWorkspaceFrame>
    );
  }

  // 6: Real Request Detail Drawer (Timing Journey + History + WithdrawModal)
  if (chapterIdx === 6) {
    const historyOpen = localMs >= 2500;
    const withdrawOpen = localMs >= 4800;

    return (
      <RealWorkspaceFrame
        activePersona={TOUR_DEPT_USER}
        activeNav="mine"
        requests={OPS_REQUESTS}
        viewMode="list"
        notifications={TOUR_NOTIFICATIONS_DEPT}
        overlay={
          <>
            <RequestDetailDrawer
              request={REQ_O5}
              allRequests={OPS_REQUESTS}
              activePersona={TOUR_DEPT_USER}
              onClose={noop}
              onUpdated={noop}
              onOpenWithdraw={noop}
              onNavigateRequest={noop}
              tourState={{
                embedded: true,
                mode: "overview",
                historyOpen,
                leftScrollTop: historyOpen ? 280 : 0,
                rightScrollTop: 60,
              }}
            />
            <WithdrawModal
              request={withdrawOpen ? REQ_O5 : null}
              activePersona={TOUR_DEPT_USER}
              onClose={noop}
              onWithdrawn={noop}
              tourEmbedded
              tourReason="Consolidated into Q1 procurement workflow rollout."
            />
          </>
        }
      >
        <RequestListView
          requests={OPS_REQUESTS}
          selectedId="O5"
          activePersona={TOUR_DEPT_USER}
          onSelectRequest={noop}
          hasActiveFilters={false}
          onClearFilters={noop}
        />
      </RealWorkspaceFrame>
    );
  }

  // 7: Real Status Guide (StatusGuideView)
  if (chapterIdx === 7) {
    const scrollTop = localMs < 2400 ? 0 : localMs < 4800 ? 440 : 880;
    return (
      <RealWorkspaceFrame
        activePersona={TOUR_DEPT_USER}
        activeNav="guide"
        requests={OPS_REQUESTS}
        notifications={TOUR_NOTIFICATIONS_DEPT}
        scrollTop={scrollTop}
      >
        <StatusGuideView />
      </RealWorkspaceFrame>
    );
  }

  // 8: Real Requests Page — In-app & Email Notifications, Global Search, Dark Mode & Collapse Sidebar
  const notifOpen = localMs >= 400 && localMs < 3500;
  const emailEnabled = !(localMs >= 1350 && localMs < 2050);
  const notifRead = localMs >= 2750;
  const searchQuery =
    localMs >= 3600 && localMs < 4950
      ? typingSlice("approval", localMs, 3650, 4450)
      : "";
  const theme = localMs >= 5000 ? "dark" : "light";
  const collapsed = localMs >= 5950;

  const filtered = OPS_REQUESTS.filter((r) => {
    if (!searchQuery) return true;
    return `${r.id} ${r.title} ${r.problem}`.toLowerCase().includes(searchQuery.toLowerCase());
  });

  return (
    <RealWorkspaceFrame
      activePersona={TOUR_DEPT_USER}
      activeNav="mine"
      requests={OPS_REQUESTS}
      filteredCount={filtered.length}
      viewMode="list"
      searchQuery={searchQuery}
      theme={theme}
      sidebarCollapsed={collapsed}
      notifOpen={notifOpen}
      notifRead={notifRead}
      emailNotificationsConfigured
      emailNotificationsEnabled={emailEnabled}
      notifications={TOUR_NOTIFICATIONS_DEPT}
    >
      <RequestListView
        requests={filtered}
        selectedId={null}
        activePersona={TOUR_DEPT_USER}
        onSelectRequest={noop}
        hasActiveFilters={Boolean(searchQuery)}
        onClearFilters={noop}
      />
    </RealWorkspaceFrame>
  );
}
