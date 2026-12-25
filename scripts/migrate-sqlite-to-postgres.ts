import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { initSchema } from "../src/lib/db";
import { createPostgresClient } from "../src/lib/dbClient";

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is required. Example: DATABASE_URL=postgres://... npm run migrate:pg"
    );
  }

  const dataDir = process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
  const sqlitePath =
    process.env.SQLITE_PATH?.trim() || path.join(dataDir, "request-tracker.db");
  const uploadsRoot = path.resolve(dataDir, "uploads");

  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`Source SQLite database not found at: ${sqlitePath}`);
  }

  console.log(`[migrate] Source SQLite: ${sqlitePath}`);
  console.log("[migrate] Connecting to target PostgreSQL...");

  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  const pgDb = createPostgresClient(databaseUrl);

  try {
    await initSchema(pgDb, { isDemo: false });

    const users = sqlite
      .prepare(
        `SELECT id, email, name, password_hash, role, team, google_sub, is_active,
                COALESCE(email_notifications_enabled, 1) AS email_notifications_enabled,
                created_at, updated_at
         FROM users
         WHERE id NOT LIKE 'demo-%'`
      )
      .all() as Array<Record<string, unknown>>;

    const requests = sqlite
      .prepare("SELECT * FROM requests")
      .all() as Array<Record<string, unknown>>;

    const requestUpdates = sqlite
      .prepare("SELECT * FROM request_updates ORDER BY id ASC")
      .all() as Array<Record<string, unknown>>;

    const notifications = sqlite
      .prepare(
        "SELECT * FROM notifications WHERE recipient_id NOT LIKE 'demo-%' ORDER BY id ASC"
      )
      .all() as Array<Record<string, unknown>>;

    const msgCols = sqlite
      .prepare("PRAGMA table_info(conversation_messages)")
      .all() as Array<{ name: string }>;
    const hasSeq = msgCols.some((c) => c.name === "seq");
    const messages = sqlite
      .prepare(
        hasSeq
          ? "SELECT * FROM conversation_messages ORDER BY seq ASC, created_at ASC"
          : "SELECT *, rowid AS seq FROM conversation_messages ORDER BY rowid ASC"
      )
      .all() as Array<Record<string, unknown>>;

    const attCols = sqlite
      .prepare("PRAGMA table_info(request_attachments)")
      .all() as Array<{ name: string }>;
    const hasFileData = attCols.some((c) => c.name === "file_data");
    const attachments = sqlite
      .prepare("SELECT * FROM request_attachments ORDER BY created_at ASC, id ASC")
      .all() as Array<Record<string, unknown>>;

    const appMeta = sqlite
      .prepare("SELECT key, value FROM app_meta")
      .all() as Array<{ key: string; value: string }>;

    await pgDb.transaction(async (tx) => {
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
        let fileData: Buffer | null = null;
        if (hasFileData && a.file_data) {
          fileData = Buffer.from(a.file_data as Uint8Array);
        } else if (typeof a.stored_path === "string" && !a.stored_path.startsWith("db:")) {
          const fullPath = path.resolve(uploadsRoot, a.stored_path);
          if (fullPath.startsWith(uploadsRoot + path.sep) && fs.existsSync(fullPath)) {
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
        await tx.execute(
          `INSERT INTO app_meta (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [meta.key, meta.value]
        );
      }

      // Advance SERIAL sequences past migrated IDs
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
    });

    const summary: Array<[string, number, string]> = [
      ["users (non-demo)", users.length, "SELECT COUNT(*) AS count FROM users WHERE id NOT LIKE 'demo-%'"],
      ["requests", requests.length, "SELECT COUNT(*) AS count FROM requests"],
      ["request_updates", requestUpdates.length, "SELECT COUNT(*) AS count FROM request_updates"],
      ["notifications", notifications.length, "SELECT COUNT(*) AS count FROM notifications"],
      ["conversation_messages", messages.length, "SELECT COUNT(*) AS count FROM conversation_messages"],
      ["request_attachments", attachments.length, "SELECT COUNT(*) AS count FROM request_attachments"],
      ["app_meta", appMeta.length, "SELECT COUNT(*) AS count FROM app_meta"],
    ];

    console.log("\n[migrate] Row count verification (SQLite -> PostgreSQL):");
    for (const [label, sqliteCount, countSql] of summary) {
      const pgRow = await pgDb.queryOne<{ count: number | string }>(countSql);
      console.log(`  ${label.padEnd(24)} ${String(sqliteCount).padStart(6)} -> ${String(Number(pgRow?.count ?? 0)).padStart(6)}`);
    }
    console.log("\n[migrate] Migration complete!");
  } finally {
    sqlite.close();
    await pgDb.close();
  }
}

main().catch((err) => {
  console.error("[migrate] FAILED:", err);
  process.exit(1);
});
