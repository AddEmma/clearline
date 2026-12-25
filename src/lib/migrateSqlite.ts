import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { DbClient } from "./dbClient";

export interface MigrationCounts {
  users: number;
  sessions: number;
  requests: number;
  requestUpdates: number;
  notifications: number;
  messages: number;
  attachments: number;
  appMeta: number;
}

function tableExists(sqlite: DatabaseSync, tableName: string): boolean {
  const row = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1"
    )
    .get(tableName) as { name: string } | undefined;
  return Boolean(row?.name);
}

function hasColumn(
  sqlite: DatabaseSync,
  tableName: string,
  columnName: string
): boolean {
  const cols = sqlite
    .prepare(`PRAGMA table_info(${tableName})`)
    .all() as Array<{ name: string }>;
  return cols.some((c) => c.name === columnName);
}

/**
 * Idempotently copies production (non-demo) records and legacy disk attachments
 * from a SQLite database file into a target DbClient (PostgreSQL or SQLite).
 * Records `migrated_from_sqlite_v1` inside `app_meta` within the same transaction.
 */
export async function migrateSqliteToTargetDb(options: {
  sqlitePath: string;
  uploadsRoot: string;
  targetDb: DbClient;
}): Promise<MigrationCounts> {
  const { sqlitePath, uploadsRoot, targetDb } = options;
  const resolvedUploadsRoot = path.resolve(uploadsRoot);
  const nowIso = new Date().toISOString();

  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  try {
    const users = tableExists(sqlite, "users")
      ? (sqlite
          .prepare(
            `SELECT id, email, name, password_hash, role, team, google_sub, is_active,
                    ${
                      hasColumn(sqlite, "users", "email_notifications_enabled")
                        ? "COALESCE(email_notifications_enabled, 1)"
                        : "1"
                    } AS email_notifications_enabled,
                    created_at, updated_at
             FROM users
             WHERE id NOT LIKE 'demo-%'`
          )
          .all() as Array<Record<string, unknown>>)
      : [];

    const sessions = tableExists(sqlite, "sessions")
      ? (sqlite
          .prepare(
            `SELECT token_hash, user_id, expires_at, created_at
             FROM sessions
             WHERE expires_at > ? AND user_id NOT LIKE 'demo-%'`
          )
          .all(nowIso) as Array<Record<string, unknown>>)
      : [];

    const requests = tableExists(sqlite, "requests")
      ? (sqlite
          .prepare("SELECT * FROM requests")
          .all() as Array<Record<string, unknown>>)
      : [];

    const requestUpdates = tableExists(sqlite, "request_updates")
      ? (sqlite
          .prepare("SELECT * FROM request_updates ORDER BY id ASC")
          .all() as Array<Record<string, unknown>>)
      : [];

    const notifications = tableExists(sqlite, "notifications")
      ? (sqlite
          .prepare(
            "SELECT * FROM notifications WHERE recipient_id NOT LIKE 'demo-%' ORDER BY id ASC"
          )
          .all() as Array<Record<string, unknown>>)
      : [];

    const messages = tableExists(sqlite, "conversation_messages")
      ? (sqlite
          .prepare(
            hasColumn(sqlite, "conversation_messages", "seq")
              ? "SELECT * FROM conversation_messages ORDER BY seq ASC, created_at ASC"
              : "SELECT *, rowid AS seq FROM conversation_messages ORDER BY rowid ASC"
          )
          .all() as Array<Record<string, unknown>>)
      : [];

    const attHasFileData =
      tableExists(sqlite, "request_attachments") &&
      hasColumn(sqlite, "request_attachments", "file_data");
    const attachments = tableExists(sqlite, "request_attachments")
      ? (sqlite
          .prepare("SELECT * FROM request_attachments ORDER BY created_at ASC, id ASC")
          .all() as Array<Record<string, unknown>>)
      : [];

    const appMeta = tableExists(sqlite, "app_meta")
      ? (sqlite
          .prepare("SELECT key, value FROM app_meta")
          .all() as Array<{ key: string; value: string }>)
      : [];

    const counts: MigrationCounts = {
      users: users.length,
      sessions: sessions.length,
      requests: requests.length,
      requestUpdates: requestUpdates.length,
      notifications: notifications.length,
      messages: messages.length,
      attachments: attachments.length,
      appMeta: appMeta.length,
    };

    const userIdSet = new Set(users.map((u) => String(u.id)));
    const requestIdSet = new Set(requests.map((r) => String(r.id)));

    await targetDb.transaction(async (tx) => {
      for (const u of users) {
        await tx.execute(
          `INSERT INTO users (
            id, email, name, password_hash, role, team, google_sub,
            is_active, email_notifications_enabled, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO NOTHING`,
          [
            u.id,
            u.email,
            u.name,
            u.google_sub ? null : (u.password_hash ?? null),
            u.role,
            u.team,
            u.google_sub ?? null,
            u.is_active ?? 1,
            u.email_notifications_enabled ?? 1,
            u.created_at,
            u.updated_at,
          ]
        );
      }

      for (const s of sessions) {
        if (!userIdSet.has(String(s.user_id))) continue;
        await tx.execute(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(token_hash) DO NOTHING`,
          [s.token_hash, s.user_id, s.expires_at, s.created_at]
        );
      }

      for (const r of requests) {
        await tx.execute(
          `INSERT INTO requests (
            id, title, problem, team, requester_name, requester_id, source,
            status, priority, roadmap_link, timing_type, timing_label, timing_end_date,
            next_review_label, next_review_date, compliance_status, compliance_note,
            compliance_screened_by, compliance_screened_at, latest_update_summary,
            latest_update_at, submitted_at, updated_at, conversation_id, submission_token,
            discovery_details_json, dev_stage, released_at, release_note, displaced_by_id,
            request_type, request_details_json
          ) VALUES (
            ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?
          )
          ON CONFLICT(id) DO NOTHING`,
          [
            r.id,
            r.title,
            r.problem,
            r.team,
            r.requester_name,
            r.requester_id,
            r.source ?? "Team request form",
            r.status,
            r.priority ?? "Not yet assigned",
            r.roadmap_link ?? null,
            r.timing_type ?? "not_estimated",
            r.timing_label ?? null,
            r.timing_end_date ?? null,
            r.next_review_label ?? null,
            r.next_review_date ?? null,
            r.compliance_status ?? "none",
            r.compliance_note ?? null,
            r.compliance_screened_by ?? null,
            r.compliance_screened_at ?? null,
            r.latest_update_summary,
            r.latest_update_at,
            r.submitted_at,
            r.updated_at,
            r.conversation_id ?? null,
            r.submission_token ?? null,
            r.discovery_details_json ?? null,
            r.dev_stage ?? "none",
            r.released_at ?? null,
            r.release_note ?? null,
            r.displaced_by_id ?? null,
            r.request_type ?? "feature",
            r.request_details_json ?? null,
          ]
        );
      }

      for (const u of requestUpdates) {
        if (!requestIdSet.has(String(u.request_id))) continue;
        await tx.execute(
          `INSERT INTO request_updates (
            id, request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO NOTHING`,
          [
            u.id,
            u.request_id,
            u.editor_name,
            u.editor_role,
            u.action_type,
            u.changes_json,
            u.reason,
            u.created_at,
          ]
        );
      }

      for (const n of notifications) {
        if (!requestIdSet.has(String(n.request_id))) continue;
        await tx.execute(
          `INSERT INTO notifications (
            id, request_id, recipient_id, title, message, is_read, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO NOTHING`,
          [
            n.id,
            n.request_id,
            n.recipient_id,
            n.title,
            n.message,
            n.is_read ?? 0,
            n.created_at,
          ]
        );
      }

      for (const m of messages) {
        await tx.execute(
          `INSERT INTO conversation_messages (
            message_id, conversation_id, seq, role, content, display_text,
            state, client_message_id, created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(message_id) DO NOTHING`,
          [
            m.message_id,
            m.conversation_id,
            Number(m.seq ?? 0),
            m.role,
            m.content,
            m.display_text,
            m.state ?? "",
            m.client_message_id ?? "",
            m.created_by ?? "",
            m.created_at,
          ]
        );
      }

      for (const a of attachments) {
        if (!requestIdSet.has(String(a.request_id))) continue;
        let fileData: Buffer | null = null;
        if (attHasFileData && a.file_data) {
          fileData = Buffer.from(a.file_data as Uint8Array);
        } else if (
          typeof a.stored_path === "string" &&
          !a.stored_path.startsWith("db:")
        ) {
          const fullPath = path.resolve(resolvedUploadsRoot, a.stored_path);
          if (
            fullPath.startsWith(resolvedUploadsRoot + path.sep) &&
            fs.existsSync(fullPath)
          ) {
            fileData = fs.readFileSync(fullPath);
          } else {
            console.warn(
              `[migrate] Attachment file missing on disk for ${String(a.id)}: ${fullPath}`
            );
          }
        }

        await tx.execute(
          `INSERT INTO request_attachments (
            id, request_id, file_name, stored_path, mime_type, size_bytes, uploaded_by, created_at, file_data
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO NOTHING`,
          [
            a.id,
            a.request_id,
            a.file_name,
            a.stored_path,
            a.mime_type,
            a.size_bytes,
            a.uploaded_by,
            a.created_at,
            fileData,
          ]
        );
      }

      for (const meta of appMeta) {
        if (meta.key === "migrated_from_sqlite_v1") continue;
        if (meta.key === "success_targets_v1") {
          await tx.execute(
            `INSERT INTO app_meta (key, value) VALUES (?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
            [meta.key, meta.value]
          );
        } else {
          await tx.execute(
            `INSERT INTO app_meta (key, value) VALUES (?, ?)
             ON CONFLICT(key) DO NOTHING`,
            [meta.key, meta.value]
          );
        }
      }

      if (tx.dialect === "postgres") {
        await tx.execRaw(`
          SELECT setval(
            pg_get_serial_sequence('request_updates', 'id'),
            COALESCE((SELECT MAX(id) FROM request_updates), 1),
            (SELECT COUNT(*) > 0 FROM request_updates)
          );
          SELECT setval(
            pg_get_serial_sequence('notifications', 'id'),
            COALESCE((SELECT MAX(id) FROM notifications), 1),
            (SELECT COUNT(*) > 0 FROM notifications)
          );
        `);
      }

      await tx.execute(
        `INSERT INTO app_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [
          "migrated_from_sqlite_v1",
          JSON.stringify({ migratedAt: nowIso, counts }),
        ]
      );
    });

    return counts;
  } finally {
    sqlite.close();
  }
}
