import type { DatabaseSync } from "node:sqlite";
import { getDb } from "./db";
import { computeNeedsUpdate, getTodayIso } from "./rules";
import {
  DEV_STAGES,
  REQUEST_STATUSES,
  type ComplianceStatus,
  type DevStage,
  type DiscoveryDetails,
  type FieldChange,
  type NotificationRecord,
  type RequestAttachmentRecord,
  type RequestCounts,
  type RequestIntakeDetails,
  type RequestRecord,
  type RequestStatus,
  type RequestType,
  type RequestUpdateRecord,
  type TeamName,
  type TimingType,
} from "./types";

interface RawRequestRow {
  id: string;
  title: string;
  problem: string;
  team: string;
  requester_name: string;
  requester_id: string;
  source: string;
  status: string;
  priority: string;
  roadmap_link: string | null;
  timing_type: string;
  timing_label: string | null;
  timing_end_date: string | null;
  next_review_label: string | null;
  next_review_date: string | null;
  compliance_status: string;
  compliance_note: string | null;
  compliance_screened_by: string | null;
  compliance_screened_at: string | null;
  latest_update_summary: string;
  latest_update_at: string;
  submitted_at: string;
  updated_at: string;
  conversation_id: string | null;
  submission_token: string | null;
  discovery_details_json: string | null;
  dev_stage: string | null;
  released_at: string | null;
  release_note: string | null;
  displaced_by_id: string | null;
  request_type?: string | null;
  request_details_json?: string | null;
}

interface RawUpdateRow {
  id: number;
  request_id: string;
  editor_name: string;
  editor_role: string;
  action_type: string;
  changes_json: string;
  reason: string;
  created_at: string;
}

interface RawNotificationRow {
  id: number;
  request_id: string;
  recipient_id: string;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

interface RawAttachmentRow {
  id: string;
  request_id: string;
  file_name: string;
  stored_path: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
}

function mapAttachmentRow(row: RawAttachmentRow): RequestAttachmentRecord {
  return {
    id: row.id,
    requestId: row.request_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
  };
}

function mapUpdateRow(row: RawUpdateRow): RequestUpdateRecord {
  let changes: FieldChange[] = [];
  try {
    changes = JSON.parse(row.changes_json) as FieldChange[];
  } catch {
    changes = [];
  }
  return {
    id: row.id,
    requestId: row.request_id,
    editorName: row.editor_name,
    editorRole: row.editor_role,
    actionType: row.action_type as RequestUpdateRecord["actionType"],
    changes,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

export function parseDiscoveryDetails(
  raw: string | null | undefined
): DiscoveryDetails | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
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
    const out: DiscoveryDetails = {};
    let hasValue = false;
    for (const key of keys) {
      const val = parsed[key];
      const str =
        val === null || val === undefined
          ? ""
          : Array.isArray(val)
            ? val
                .map((item) => String(item ?? "").trim())
                .filter(Boolean)
                .join("\n")
            : String(val).trim();
      if (str) {
        out[key] = str;
        hasValue = true;
      }
    }
    return hasValue ? out : null;
  } catch {
    return null;
  }
}

function parseRequestDetails(
  raw: string | null | undefined
): RequestIntakeDetails | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    if (parsed.kind === "feature" || parsed.kind === "data_export") {
      return parsed as unknown as RequestIntakeDetails;
    }
    return null;
  } catch {
    return null;
  }
}

function mapRequestRow(
  row: RawRequestRow,
  updates: RequestUpdateRecord[],
  todayIso: string,
  attachments: RequestAttachmentRecord[] = []
): RequestRecord {
  const status = row.status as RequestStatus;
  const timingType = row.timing_type as TimingType;
  const complianceStatus = row.compliance_status as ComplianceStatus;
  const { needsUpdate, reason } = computeNeedsUpdate(
    {
      status,
      timingType,
      timingLabel: row.timing_label,
      timingEndDate: row.timing_end_date,
      nextReviewLabel: row.next_review_label,
      nextReviewDate: row.next_review_date,
      latestUpdateAt: row.latest_update_at,
    },
    todayIso
  );

  return {
    id: row.id,
    title: row.title,
    problem: row.problem,
    requestType: (row.request_type === "data_export"
      ? "data_export"
      : "feature") as RequestType,
    requestDetails: parseRequestDetails(row.request_details_json),
    team: row.team as TeamName,
    requesterName: row.requester_name,
    requesterId: row.requester_id,
    source: row.source,
    status,
    priority: row.priority,
    roadmapLink: row.roadmap_link,
    timingType,
    timingLabel: row.timing_label,
    timingEndDate: row.timing_end_date,
    nextReviewLabel: row.next_review_label,
    nextReviewDate: row.next_review_date,
    complianceStatus,
    complianceNote: row.compliance_note,
    complianceScreenedBy: row.compliance_screened_by ?? null,
    complianceScreenedAt: row.compliance_screened_at ?? null,
    latestUpdateSummary: row.latest_update_summary,
    latestUpdateAt: row.latest_update_at,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at,
    conversationId: row.conversation_id ?? null,
    submissionToken: row.submission_token ?? null,
    discoveryDetails: parseDiscoveryDetails(row.discovery_details_json),
    devStage: (DEV_STAGES.includes(row.dev_stage as DevStage)
      ? row.dev_stage
      : "none") as DevStage,
    releasedAt: row.released_at ?? null,
    releaseNote: row.release_note ?? null,
    displacedById: row.displaced_by_id ?? null,
    needsUpdate: needsUpdate,
    needsUpdateReason: reason,
    updates,
    attachments,
  };
}

export function buildCounts(requests: RequestRecord[]): RequestCounts {
  const byStatus = Object.fromEntries(
    REQUEST_STATUSES.map((s) => [s, 0])
  ) as Record<RequestStatus, number>;

  let needsUpdate = 0;
  let compliance = 0;

  for (const r of requests) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    if (r.needsUpdate) needsUpdate += 1;
    if (r.complianceStatus === "review" || r.complianceStatus === "blocked") {
      compliance += 1;
    }
  }

  return {
    all: requests.length,
    byStatus,
    needsUpdate,
    compliance,
  };
}

export function getAllRequestsData(dbOverride?: DatabaseSync): {
  requests: RequestRecord[];
  counts: RequestCounts;
  today: string;
} {
  const db = dbOverride ?? getDb();
  const today = getTodayIso();

  const reqRows = db
    .prepare("SELECT * FROM requests ORDER BY updated_at DESC, id ASC")
    .all() as unknown as RawRequestRow[];

  const updateRows = db
    .prepare(
      "SELECT * FROM request_updates ORDER BY created_at DESC, id DESC"
    )
    .all() as unknown as RawUpdateRow[];

  const updatesByReq = new Map<string, RequestUpdateRecord[]>();
  for (const u of updateRows) {
    const mapped = mapUpdateRow(u);
    const list = updatesByReq.get(u.request_id) ?? [];
    list.push(mapped);
    updatesByReq.set(u.request_id, list);
  }

  const attachmentRows = db
    .prepare(
      "SELECT * FROM request_attachments ORDER BY created_at ASC, id ASC"
    )
    .all() as unknown as RawAttachmentRow[];

  const attachmentsByReq = new Map<string, RequestAttachmentRecord[]>();
  for (const a of attachmentRows) {
    const mapped = mapAttachmentRow(a);
    const list = attachmentsByReq.get(a.request_id) ?? [];
    list.push(mapped);
    attachmentsByReq.set(a.request_id, list);
  }

  const requests = reqRows.map((row) =>
    mapRequestRow(
      row,
      updatesByReq.get(row.id) ?? [],
      today,
      attachmentsByReq.get(row.id) ?? []
    )
  );

  return {
    requests,
    counts: buildCounts(requests),
    today,
  };
}

export function getRequestById(
  id: string,
  dbOverride?: DatabaseSync
): RequestRecord | null {
  const db = dbOverride ?? getDb();
  const today = getTodayIso();

  const row = db
    .prepare("SELECT * FROM requests WHERE id = ?")
    .get(id) as unknown as RawRequestRow | undefined;

  if (!row) return null;

  const updateRows = db
    .prepare(
      "SELECT * FROM request_updates WHERE request_id = ? ORDER BY created_at DESC, id DESC"
    )
    .all(id) as unknown as RawUpdateRow[];

  const attachmentRows = db
    .prepare(
      "SELECT * FROM request_attachments WHERE request_id = ? ORDER BY created_at ASC, id ASC"
    )
    .all(id) as unknown as RawAttachmentRow[];

  return mapRequestRow(
    row,
    updateRows.map(mapUpdateRow),
    today,
    attachmentRows.map(mapAttachmentRow)
  );
}

export function getNotificationsForRecipient(
  recipientId: string,
  dbOverride?: DatabaseSync
): { notifications: NotificationRecord[]; unreadCount: number } {
  const db = dbOverride ?? getDb();

  const rows = db
    .prepare(
      "SELECT * FROM notifications WHERE recipient_id = ? ORDER BY created_at DESC, id DESC LIMIT 30"
    )
    .all(recipientId) as unknown as RawNotificationRow[];

  const notifications: NotificationRecord[] = rows.map((row) => ({
    id: row.id,
    requestId: row.request_id,
    recipientId: row.recipient_id,
    title: row.title,
    message: row.message,
    isRead: row.is_read === 1,
    createdAt: row.created_at,
  }));

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return { notifications, unreadCount };
}

export function notifyProductTeam(
  db: DatabaseSync,
  isDemo: boolean,
  params: {
    requestId: string;
    title: string;
    message: string;
    createdAt: string;
    excludeUserId?: string | null;
  }
): void {
  try {
    const authDb = getDb();
    const productUsers = authDb
      .prepare(
        isDemo
          ? "SELECT id FROM users WHERE role = 'product' AND is_active = 1 AND id LIKE 'demo-%'"
          : "SELECT id FROM users WHERE role = 'product' AND is_active = 1 AND id NOT LIKE 'demo-%'"
      )
      .all() as Array<{ id: string }>;

    const insertNote = db.prepare(
      `INSERT INTO notifications (
        request_id, recipient_id, title, message, is_read, created_at
      ) VALUES (?, ?, ?, ?, 0, ?)`
    );

    for (const u of productUsers) {
      if (params.excludeUserId && u.id === params.excludeUserId) continue;
      insertNote.run(
        params.requestId,
        u.id,
        params.title,
        params.message,
        params.createdAt
      );
    }
  } catch (err) {
    console.warn(
      "notifyProductTeam skipped:",
      err instanceof Error ? err.message : String(err)
    );
  }
}

export function getAllSyncExportData(dbOverride?: DatabaseSync): {
  requests: RequestRecord[];
  updates: RequestUpdateRecord[];
  notifications: NotificationRecord[];
} {
  const db = dbOverride ?? getDb();
  const { requests } = getAllRequestsData(db);

  const updateRows = db
    .prepare("SELECT * FROM request_updates ORDER BY created_at ASC, id ASC")
    .all() as unknown as RawUpdateRow[];

  const notificationRows = db
    .prepare("SELECT * FROM notifications ORDER BY created_at ASC, id ASC")
    .all() as unknown as RawNotificationRow[];

  return {
    requests,
    updates: updateRows.map(mapUpdateRow),
    notifications: notificationRows.map((row) => ({
      id: row.id,
      requestId: row.request_id,
      recipientId: row.recipient_id,
      title: row.title,
      message: row.message,
      isRead: row.is_read === 1,
      createdAt: row.created_at,
    })),
  };
}
