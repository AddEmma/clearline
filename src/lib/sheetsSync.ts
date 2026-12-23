import { getDb, generateNextId } from "./db";
import { getAllSyncExportData } from "./queries";
import { getTodayIso } from "./rules";
import { mapDepartmentToTeam } from "./ai";
import {
  COMPLIANCE_STATUSES,
  REQUEST_STATUSES,
  TIMING_TYPES,
  type ComplianceStatus,
  type DiscoveryDetails,
  type NotificationRecord,
  type RequestRecord,
  type RequestStatus,
  type RequestUpdateRecord,
  type TimingType,
} from "./types";

export interface SheetSyncConfig {
  webhookUrl: string;
  secret: string;
  configured: boolean;
}

export function getSheetsSyncConfig(): SheetSyncConfig {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || "";
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET?.trim() || "";
  return {
    webhookUrl,
    secret,
    configured: Boolean(webhookUrl),
  };
}

export function getSheetsSyncStatus(): {
  configured: boolean;
  webhookUrlHost: string | null;
} {
  const { webhookUrl, configured } = getSheetsSyncConfig();
  if (!configured) {
    return { configured: false, webhookUrlHost: null };
  }
  try {
    return { configured: true, webhookUrlHost: new URL(webhookUrl).host };
  } catch {
    return { configured: true, webhookUrlHost: null };
  }
}

export function toSheetRequestRow(req: RequestRecord): Record<string, string> {
  const d = req.discoveryDetails ?? {};
  return {
    id: req.id,
    request_code: req.id,
    title: req.title,
    problem: req.problem,
    problem_statement: req.problem,
    team: req.team,
    department: req.team,
    requester_name: req.requesterName,
    requester_id: req.requesterId,
    source: req.source,
    status: req.status,
    priority: req.priority,
    roadmap_link: req.roadmapLink ?? "",
    timing_type: req.timingType,
    timing_label: req.timingLabel ?? "",
    timing_end_date: req.timingEndDate ?? "",
    next_review_label: req.nextReviewLabel ?? "",
    next_review_date: req.nextReviewDate ?? "",
    compliance_status: req.complianceStatus,
    compliance_note: req.complianceNote ?? "",
    compliance_screened_by: req.complianceScreenedBy ?? "",
    compliance_screened_at: req.complianceScreenedAt ?? "",
    latest_update_summary: req.latestUpdateSummary,
    latest_update_at: req.latestUpdateAt,
    proposed_solution: d.proposed_solution ?? "",
    intended_users: d.intended_users ?? "",
    current_workaround: d.current_workaround ?? "",
    business_impact: d.business_impact ?? "",
    desired_outcome: d.desired_outcome ?? "",
    urgency: d.urgency ?? "",
    target_date: d.target_date ?? "",
    platform: d.platform ?? "",
    constraints: d.constraints ?? "",
    open_questions: d.open_questions ?? "",
    conversation_id: req.conversationId ?? "",
    submission_token: req.submissionToken ?? "",
    dev_stage: req.devStage ?? "none",
    released_at: req.releasedAt ?? "",
    release_note: req.releaseNote ?? "",
    displaced_by_id: req.displacedById ?? "",
    request_type: req.requestType,
    request_details_json: req.requestDetails
      ? JSON.stringify(req.requestDetails)
      : "",
    created_at: req.submittedAt,
    submitted_at: req.submittedAt,
    updated_at: req.updatedAt,
    is_demo: "",
  };
}

export function toSheetUpdateRow(
  u: RequestUpdateRecord
): Record<string, string | number> {
  return {
    id: u.id,
    request_id: u.requestId,
    editor_name: u.editorName,
    editor_role: u.editorRole,
    action_type: u.actionType,
    changes_json: JSON.stringify(u.changes),
    reason: u.reason,
    created_at: u.createdAt,
  };
}

export function toSheetNotificationRow(
  n: NotificationRecord
): Record<string, string | number | boolean> {
  return {
    id: n.id,
    request_id: n.requestId,
    recipient_id: n.recipientId,
    title: n.title,
    message: n.message,
    is_read: n.isRead ? "TRUE" : "FALSE",
    created_at: n.createdAt,
  };
}

export async function mirrorMutationToSheets(params: {
  action: "create" | "update" | "withdraw";
  request: RequestRecord;
  updates?: RequestUpdateRecord[];
  notifications?: NotificationRecord[];
}): Promise<void> {
  const { webhookUrl, secret, configured } = getSheetsSyncConfig();
  if (!configured) return;

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: secret || undefined,
        action: "upsert_mutation",
        mutationType: params.action,
        request: toSheetRequestRow(params.request),
        updates: (params.updates ?? []).map(toSheetUpdateRow),
        notifications: (params.notifications ?? []).map(toSheetNotificationRow),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.warn(
        `Google Sheets mirror (${params.action}) returned HTTP ${res.status}`
      );
    }
  } catch (err) {
    console.warn(
      `Google Sheets mirror (${params.action}) skipped:`,
      err instanceof Error ? err.message : String(err)
    );
  }
}

export async function pushAllToSheets(): Promise<{
  pushedRequests: number;
  pushedUpdates: number;
  pushedNotifications: number;
  syncedAt: string;
}> {
  const { webhookUrl, secret, configured } = getSheetsSyncConfig();
  if (!configured) {
    throw new Error(
      "GOOGLE_SHEETS_WEBHOOK_URL is not configured in .env.local."
    );
  }

  const { requests, updates, notifications } = getAllSyncExportData();
  const payload = {
    secret: secret || undefined,
    action: "push_all",
    requests: requests.map(toSheetRequestRow),
    updates: updates.map(toSheetUpdateRow),
    notifications: notifications.map(toSheetNotificationRow),
  };

  const res = await fetch(webhookUrl, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25000),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `Google Sheets webhook returned HTTP ${res.status}: ${text.slice(0, 180)}`
    );
  }

  let data: { ok?: boolean; error?: string } = {};
  try {
    data = JSON.parse(text) as { ok?: boolean; error?: string };
  } catch {
    throw new Error(
      "Google Sheets webhook returned a non-JSON response. Check your Apps Script deployment."
    );
  }

  if (data.ok === false) {
    throw new Error(data.error || "Google Sheets rejected the push request.");
  }

  return {
    pushedRequests: requests.length,
    pushedUpdates: updates.length,
    pushedNotifications: notifications.length,
    syncedAt: new Date().toISOString(),
  };
}

function mapIncomingStatus(raw: string): RequestStatus {
  const val = String(raw || "").trim();
  if (REQUEST_STATUSES.includes(val as RequestStatus)) {
    return val as RequestStatus;
  }
  const lower = val.toLowerCase();
  if (lower === "under review" || lower === "needs information") {
    return "Under review";
  }
  if (lower === "accepted" || lower === "on hold" || lower === "deferred") {
    return "Backlog";
  }
  if (lower === "in progress") return "In progress";
  if (lower === "completed") return "Done";
  if (lower === "rejected") return "Declined";
  return "Submitted";
}

function toIsoDateOnly(raw: unknown, fallback: string): string {
  const s = String(raw ?? "").trim();
  if (!s) return fallback;
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return fallback;
}

function extractIncomingDiscovery(
  row: Record<string, unknown>
): string | null {
  const keys: Array<keyof DiscoveryDetails> = [
    "proposed_solution",
    "intended_users",
    "current_workaround",
    "business_impact",
    "desired_outcome",
    "urgency",
    "target_date",
    "platform",
    "constraints",
    "open_questions",
  ];
  const details: DiscoveryDetails = {};
  let hasAny = false;
  for (const key of keys) {
    const val = String(row[key] ?? "").trim();
    if (val) {
      details[key] = val;
      hasAny = true;
    }
  }
  return hasAny ? JSON.stringify(details) : null;
}

export async function pullFromSheets(): Promise<{
  imported: number;
  skipped: number;
  totalInSheet: number;
  syncedAt: string;
}> {
  const { webhookUrl, secret, configured } = getSheetsSyncConfig();
  if (!configured) {
    throw new Error(
      "GOOGLE_SHEETS_WEBHOOK_URL is not configured in .env.local."
    );
  }

  const url = new URL(webhookUrl);
  url.searchParams.set("action", "pull_all");
  if (secret) url.searchParams.set("secret", secret);

  const res = await fetch(url.toString(), {
    method: "GET",
    redirect: "follow",
    signal: AbortSignal.timeout(25000),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `Google Sheets webhook returned HTTP ${res.status}: ${text.slice(0, 180)}`
    );
  }

  let data: {
    ok?: boolean;
    error?: string;
    requests?: Array<Record<string, unknown>>;
  };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      "Google Sheets webhook returned a non-JSON response. Check your Apps Script deployment."
    );
  }

  if (data.ok === false) {
    throw new Error(data.error || "Google Sheets rejected the pull request.");
  }

  const incoming = Array.isArray(data.requests) ? data.requests : [];
  const db = getDb();
  const today = getTodayIso();

  const existingRows = db
    .prepare(
      "SELECT id, submission_token, conversation_id FROM requests"
    )
    .all() as Array<{
    id: string;
    submission_token: string | null;
    conversation_id: string | null;
  }>;

  const existingIds = new Set(existingRows.map((r) => r.id));
  const existingTokens = new Set(
    existingRows
      .map((r) => r.submission_token)
      .filter((x): x is string => Boolean(x))
  );
  const existingConvs = new Set(
    existingRows
      .map((r) => r.conversation_id)
      .filter((x): x is string => Boolean(x))
  );

  const insertRequest = db.prepare(`
    INSERT INTO requests (
      id, title, problem, team, requester_name, requester_id, source,
      status, priority, roadmap_link, timing_type, timing_label, timing_end_date,
      next_review_label, next_review_date, compliance_status, compliance_note,
      compliance_screened_by, compliance_screened_at,
      latest_update_summary, latest_update_at, submitted_at, updated_at,
      conversation_id, submission_token, discovery_details_json,
      displaced_by_id, request_type, request_details_json
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?
    )
  `);

  const insertUpdate = db.prepare(`
    INSERT INTO request_updates (
      request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
    ) VALUES (?, 'Google Sheets Sync', 'Sync Bridge', 'submitted', ?, 'Imported from Google Sheets sync.', ?)
  `);

  let imported = 0;
  let skipped = 0;

  db.exec("BEGIN TRANSACTION;");
  try {
    for (const row of incoming) {
      const isDemo = String(row.is_demo ?? "").toLowerCase();
      if (isDemo === "true" || row.is_demo === true) {
        skipped += 1;
        continue;
      }

      const rawId = String(row.id ?? row.request_code ?? "").trim();
      const rawToken = String(row.submission_token ?? "").trim();
      const rawConv = String(row.conversation_id ?? "").trim();
      const title = String(row.title ?? "").trim();
      const problem = String(
        row.problem ?? row.problem_statement ?? ""
      ).trim();

      if (!title || !problem) {
        skipped += 1;
        continue;
      }

      if (
        (rawId && existingIds.has(rawId)) ||
        (rawToken && existingTokens.has(rawToken)) ||
        (rawConv && existingConvs.has(rawConv))
      ) {
        skipped += 1;
        continue;
      }

      const team = mapDepartmentToTeam(
        String(row.team ?? row.department ?? "")
      );
      const id = rawId || generateNextId(db, team);
      if (existingIds.has(id)) {
        skipped += 1;
        continue;
      }

      const requesterName =
        String(row.requester_name ?? "").trim() || "Unknown requester";
      const requesterId =
        String(row.requester_id ?? row.requester_email ?? "").trim() ||
        `sheet-${requesterName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      const source = String(row.source ?? "").trim() || "Google Sheets";
      const status = mapIncomingStatus(String(row.status ?? "Submitted"));
      const priority =
        String(row.priority ?? "").trim() || "Not yet assigned";
      const roadmapLink =
        String(row.roadmap_link ?? row.prd_url ?? "").trim() || null;

      const rawTimingType = String(row.timing_type ?? "").trim();
      const timingType: TimingType = TIMING_TYPES.includes(
        rawTimingType as TimingType
      )
        ? (rawTimingType as TimingType)
        : status === "Done"
          ? "delivered"
          : "not_estimated";
      const timingLabel =
        String(row.timing_label ?? "").trim() ||
        (timingType === "delivered" ? "Delivered" : null);
      const timingEndDate = String(row.timing_end_date ?? "").trim() || null;
      const nextReviewLabel =
        String(row.next_review_label ?? "").trim() ||
        (timingType === "not_estimated" &&
        status !== "Declined" &&
        status !== "Withdrawn"
          ? "Next weekly product intake"
          : null);
      const nextReviewDate = String(row.next_review_date ?? "").trim() || null;

      const rawComp = String(row.compliance_status ?? "").trim();
      const complianceStatus: ComplianceStatus = COMPLIANCE_STATUSES.includes(
        rawComp as ComplianceStatus
      )
        ? (rawComp as ComplianceStatus)
        : "none";
      const complianceNote = String(row.compliance_note ?? "").trim() || null;
      const complianceScreenedBy =
        String(row.compliance_screened_by ?? "").trim() || null;
      const complianceScreenedAt =
        String(row.compliance_screened_at ?? "").trim() || null;
      const displacedById = String(row.displaced_by_id ?? "").trim() || null;
      const requestType =
        String(row.request_type ?? "").trim() === "data_export"
          ? "data_export"
          : "feature";
      const requestDetailsJson =
        String(row.request_details_json ?? "").trim() || null;

      const submittedAt = toIsoDateOnly(
        row.submitted_at ?? row.created_at,
        today
      );
      const updatedAt = toIsoDateOnly(row.updated_at, submittedAt);
      const latestUpdateAt = toIsoDateOnly(row.latest_update_at, updatedAt);
      const latestUpdateSummary =
        String(row.latest_update_summary ?? row.status_reason ?? "").trim() ||
        "Imported from Google Sheets sync.";
      const discoveryJson = extractIncomingDiscovery(row);

      insertRequest.run(
        id,
        title,
        problem,
        team,
        requesterName,
        requesterId,
        source,
        status,
        priority,
        roadmapLink,
        timingType,
        timingLabel,
        timingEndDate,
        nextReviewLabel,
        nextReviewDate,
        complianceStatus,
        complianceNote,
        complianceScreenedBy,
        complianceScreenedAt,
        latestUpdateSummary,
        latestUpdateAt,
        submittedAt,
        updatedAt,
        rawConv || null,
        rawToken || null,
        discoveryJson,
        displacedById,
        requestType,
        requestDetailsJson
      );

      insertUpdate.run(
        id,
        JSON.stringify([
          { field: "Status", from: "—", to: status },
          { field: "Source", from: "—", to: source },
        ]),
        submittedAt
      );

      existingIds.add(id);
      if (rawToken) existingTokens.add(rawToken);
      if (rawConv) existingConvs.add(rawConv);
      imported += 1;
    }

    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }

  return {
    imported,
    skipped,
    totalInSheet: incoming.length,
    syncedAt: new Date().toISOString(),
  };
}
