import { getDb, getDemoDb, type DbClient } from "./db";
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
  type RequestMessageRecord,
  type RequestMessageSenderRole,
  type RequestMessageType,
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
  related_request_id?: string | null;
  request_type?: string | null;
  request_details_json?: string | null;
}

interface RawMessageRow {
  id: string;
  request_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  sender_label: string;
  body: string;
  message_type: string;
  action_required: number;
  resolved_at: string | null;
  attachment_ids_json: string;
  created_at: string;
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
  attachments: RequestAttachmentRecord[] = [],
  messageStats: { count: number; pendingFollowUp: number } = {
    count: 0,
    pendingFollowUp: 0,
  }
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
    relatedRequestId: row.related_request_id ?? null,
    messageCount: messageStats.count,
    pendingFollowUpCount: messageStats.pendingFollowUp,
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

export async function getAllRequestsData(dbOverride?: DbClient): Promise<{
  requests: RequestRecord[];
  counts: RequestCounts;
  today: string;
}> {
  const db = dbOverride ?? (await getDb());
  const today = getTodayIso();

  const reqRows = await db.queryAll<RawRequestRow>(
    "SELECT * FROM requests ORDER BY updated_at DESC, id ASC"
  );

  const updateRows = await db.queryAll<RawUpdateRow>(
    "SELECT * FROM request_updates ORDER BY created_at DESC, id DESC"
  );

  const updatesByReq = new Map<string, RequestUpdateRecord[]>();
  for (const u of updateRows) {
    const mapped = mapUpdateRow(u);
    const list = updatesByReq.get(u.request_id) ?? [];
    list.push(mapped);
    updatesByReq.set(u.request_id, list);
  }

  const attachmentRows = await db.queryAll<RawAttachmentRow>(
    `SELECT id, request_id, file_name, stored_path, mime_type, size_bytes, uploaded_by, created_at
     FROM request_attachments
     ORDER BY created_at ASC, id ASC`
  );

  const attachmentsByReq = new Map<string, RequestAttachmentRecord[]>();
  for (const a of attachmentRows) {
    const mapped = mapAttachmentRow(a);
    const list = attachmentsByReq.get(a.request_id) ?? [];
    list.push(mapped);
    attachmentsByReq.set(a.request_id, list);
  }

  const msgCountRows = await db.queryAll<{
    request_id: string;
    total: number | string;
    pending: number | string;
  }>(
    `SELECT request_id,
            COUNT(*) AS total,
            SUM(CASE WHEN action_required = 1 AND resolved_at IS NULL THEN 1 ELSE 0 END) AS pending
     FROM request_messages
     GROUP BY request_id`
  );
  const msgStatsByReq = new Map<string, { count: number; pendingFollowUp: number }>();
  for (const m of msgCountRows) {
    msgStatsByReq.set(m.request_id, {
      count: Number(m.total ?? 0),
      pendingFollowUp: Number(m.pending ?? 0),
    });
  }

  const requests = reqRows.map((row) =>
    mapRequestRow(
      row,
      updatesByReq.get(row.id) ?? [],
      today,
      attachmentsByReq.get(row.id) ?? [],
      msgStatsByReq.get(row.id) ?? { count: 0, pendingFollowUp: 0 }
    )
  );

  return {
    requests,
    counts: buildCounts(requests),
    today,
  };
}

export async function getRequestById(
  id: string,
  dbOverride?: DbClient
): Promise<RequestRecord | null> {
  const db = dbOverride ?? (await getDb());
  const today = getTodayIso();

  const row = await db.queryOne<RawRequestRow>(
    "SELECT * FROM requests WHERE id = ?",
    [id]
  );

  if (!row) return null;

  const updateRows = await db.queryAll<RawUpdateRow>(
    "SELECT * FROM request_updates WHERE request_id = ? ORDER BY created_at DESC, id DESC",
    [id]
  );

  const attachmentRows = await db.queryAll<RawAttachmentRow>(
    `SELECT id, request_id, file_name, stored_path, mime_type, size_bytes, uploaded_by, created_at
     FROM request_attachments
     WHERE request_id = ?
     ORDER BY created_at ASC, id ASC`,
    [id]
  );

  const msgStatsRow = await db.queryOne<{
    total: number | string;
    pending: number | string;
  }>(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN action_required = 1 AND resolved_at IS NULL THEN 1 ELSE 0 END) AS pending
     FROM request_messages
     WHERE request_id = ?`,
    [id]
  );

  return mapRequestRow(
    row,
    updateRows.map(mapUpdateRow),
    today,
    attachmentRows.map(mapAttachmentRow),
    {
      count: Number(msgStatsRow?.total ?? 0),
      pendingFollowUp: Number(msgStatsRow?.pending ?? 0),
    }
  );
}

export async function getRequestMessages(
  requestId: string,
  dbOverride?: DbClient
): Promise<RequestMessageRecord[]> {
  const db = dbOverride ?? (await getDb());
  const rows = await db.queryAll<RawMessageRow>(
    `SELECT * FROM request_messages
     WHERE request_id = ?
     ORDER BY created_at ASC, id ASC`,
    [requestId]
  );
  if (rows.length === 0) return [];

  const attachmentRows = await db.queryAll<RawAttachmentRow>(
    `SELECT id, request_id, file_name, stored_path, mime_type, size_bytes, uploaded_by, created_at
     FROM request_attachments
     WHERE request_id = ?`,
    [requestId]
  );
  const attMap = new Map<string, RequestAttachmentRecord>();
  for (const a of attachmentRows) {
    attMap.set(a.id, mapAttachmentRow(a));
  }

  return rows.map((row) => {
    let attIds: string[] = [];
    try {
      const parsed = JSON.parse(row.attachment_ids_json || "[]");
      if (Array.isArray(parsed)) {
        attIds = parsed.map((x) => String(x));
      }
    } catch {
      attIds = [];
    }
    const attachments = attIds
      .map((aid) => attMap.get(aid))
      .filter((a): a is RequestAttachmentRecord => Boolean(a));
    const senderRole: RequestMessageSenderRole =
      row.sender_role === "engineering" || row.sender_role === "ai"
        ? row.sender_role
        : "requester";
    const messageType: RequestMessageType =
      row.message_type === "follow_up_request" ||
      row.message_type === "follow_up_response" ||
      row.message_type === "ai_summary"
        ? row.message_type
        : "message";
    return {
      id: row.id,
      requestId: row.request_id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      senderRole,
      senderLabel: row.sender_label,
      body: row.body,
      messageType,
      actionRequired: row.action_required === 1,
      resolvedAt: row.resolved_at ?? null,
      attachments,
      createdAt: row.created_at,
    };
  });
}

export async function getNotificationsForRecipient(
  recipientId: string,
  dbOverride?: DbClient
): Promise<{ notifications: NotificationRecord[]; unreadCount: number }> {
  const db = dbOverride ?? (await getDb());

  const rows = await db.queryAll<RawNotificationRow>(
    "SELECT * FROM notifications WHERE recipient_id = ? ORDER BY created_at DESC, id DESC LIMIT 30",
    [recipientId]
  );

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

export async function notifyProductTeam(
  db: DbClient,
  isDemo: boolean,
  params: {
    requestId: string;
    title: string;
    message: string;
    createdAt: string;
    excludeUserId?: string | null;
  }
): Promise<void> {
  try {
    const authDb = isDemo ? await getDemoDb() : await getDb();
    const productUsers = await authDb.queryAll<{ id: string }>(
      isDemo
        ? "SELECT id FROM users WHERE role = 'product' AND is_active = 1 AND id LIKE 'demo-%'"
        : "SELECT id FROM users WHERE role = 'product' AND is_active = 1 AND id NOT LIKE 'demo-%'"
    );

    for (const u of productUsers) {
      if (params.excludeUserId && u.id === params.excludeUserId) continue;
      await db.execute(
        `INSERT INTO notifications (
          request_id, recipient_id, title, message, is_read, created_at
        ) VALUES (?, ?, ?, ?, 0, ?)`,
        [
          params.requestId,
          u.id,
          params.title,
          params.message,
          params.createdAt,
        ]
      );
    }
  } catch (err) {
    console.warn(
      "notifyProductTeam skipped:",
      err instanceof Error ? err.message : String(err)
    );
  }
}
