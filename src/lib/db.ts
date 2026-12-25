import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  createPostgresClient,
  createSqliteClient,
  type DbClient,
} from "./dbClient";
import { migrateSqliteToTargetDb } from "./migrateSqlite";
import { getTeamPrefix } from "./rules";
import { SEED_NOTIFICATIONS, SEED_REQUESTS } from "./seed";
import type { TeamName } from "./types";

export type { DbClient, DbDialect } from "./dbClient";

const globalForDb = globalThis as unknown as {
  __requestTrackerDbPromise?: Promise<DbClient>;
  __requestTrackerDbUrl?: string;
  __requestTrackerSchemaVersion?: number;
  __requestTrackerDemoDbPromise?: Promise<DbClient>;
  __requestTrackerDemoSchemaVersion?: number;
};

const SCHEMA_VERSION = 18;

const DEMO_SEED_ID_MAP: Record<string, string> = {
  "ops-rashida": "demo-rashida-ops",
  "logistics-michael": "demo-michael-kyei-logistics",
  "finance-senyo": "demo-senyo-dordzi-finance",
  "bd-ama": "demo-ama-mensah-bd",
  "hr-maame-yaa": "demo-maame-yaa-hr",
  "product-sarah": "demo-sarah-chen-product",
};

function resolveSeedUserId(rawId: string, isDemo: boolean): string {
  return isDemo ? (DEMO_SEED_ID_MAP[rawId] ?? rawId) : rawId;
}

function shouldSeedDemoData(): boolean {
  return process.env.SEED_DEMO_DATA === "true";
}

const SEEDED_MOCK_USER_IDS = [
  "ops-rashida",
  "logistics-michael",
  "finance-senyo",
  "hr-maame-yaa",
  "product-sarah",
  "stakeholder-david",
];

function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function getDbDir(): string {
  return process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
}

function getPrimarySqlitePath(): string {
  return path.join(getDbDir(), "request-tracker.db");
}

function getDemoSqlitePath(): string {
  return path.join(getDbDir(), "request-tracker-demo.db");
}

export function isPostgresPrimary(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function isDemoUser(user: { id: string } | null | undefined): boolean {
  return Boolean(user?.id?.startsWith("demo-"));
}

export function getUploadsDir(isDemo: boolean): string {
  return path.join(getDbDir(), isDemo ? "uploads-demo" : "uploads");
}

async function ensureAppMetaValue(
  db: DbClient,
  key: string,
  value: string
): Promise<void> {
  await db.execute(
    `INSERT INTO app_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export async function initSchema(
  db: DbClient,
  options?: { isDemo?: boolean }
): Promise<void> {
  const isDemo = Boolean(options?.isDemo);
  const isPg = db.dialect === "postgres";

  if (!isPg) {
    await db.execRaw(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA foreign_keys = ON;
    `);
  }

  const autoIncrementPk = isPg
    ? "SERIAL PRIMARY KEY"
    : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const blobType = isPg ? "BYTEA" : "BLOB";
  const emailColDef = isPg
    ? "TEXT NOT NULL UNIQUE"
    : "TEXT NOT NULL UNIQUE COLLATE NOCASE";

  await db.execRaw(`
    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      problem TEXT NOT NULL,
      team TEXT NOT NULL,
      requester_name TEXT NOT NULL,
      requester_id TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'Team request form',
      status TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Not yet assigned',
      roadmap_link TEXT,
      timing_type TEXT NOT NULL DEFAULT 'not_estimated',
      timing_label TEXT,
      timing_end_date TEXT,
      next_review_label TEXT,
      next_review_date TEXT,
      compliance_status TEXT NOT NULL DEFAULT 'none',
      compliance_note TEXT,
      compliance_screened_by TEXT,
      compliance_screened_at TEXT,
      latest_update_summary TEXT NOT NULL,
      latest_update_at TEXT NOT NULL,
      submitted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      conversation_id TEXT,
      submission_token TEXT,
      discovery_details_json TEXT,
      dev_stage TEXT NOT NULL DEFAULT 'none',
      released_at TEXT,
      release_note TEXT,
      displaced_by_id TEXT,
      related_request_id TEXT,
      request_type TEXT NOT NULL DEFAULT 'feature',
      request_details_json TEXT
    );

    CREATE TABLE IF NOT EXISTS request_updates (
      id ${autoIncrementPk},
      request_id TEXT NOT NULL,
      editor_name TEXT NOT NULL,
      editor_role TEXT NOT NULL,
      action_type TEXT NOT NULL,
      changes_json TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_request_updates_request_id
      ON request_updates(request_id);

    CREATE TABLE IF NOT EXISTS notifications (
      id ${autoIncrementPk},
      request_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_recipient_id
      ON notifications(recipient_id);

    CREATE TABLE IF NOT EXISTS conversation_messages (
      message_id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      seq INTEGER NOT NULL DEFAULT 0,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      display_text TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT '',
      client_message_id TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_conversation_messages_conv_id
      ON conversation_messages(conversation_id);

    CREATE INDEX IF NOT EXISTS idx_conversation_messages_client_msg
      ON conversation_messages(conversation_id, client_message_id);

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email ${emailColDef},
      name TEXT NOT NULL,
      password_hash TEXT,
      role TEXT NOT NULL DEFAULT 'requester',
      team TEXT NOT NULL DEFAULT 'Ops',
      google_sub TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      email_notifications_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
      ON users (lower(email));

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id
      ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS request_attachments (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      stored_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      file_data ${blobType},
      FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_request_attachments_request_id
      ON request_attachments(request_id);

    CREATE TABLE IF NOT EXISTS request_messages (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_label TEXT NOT NULL,
      body TEXT NOT NULL,
      message_type TEXT NOT NULL DEFAULT 'message',
      action_required INTEGER NOT NULL DEFAULT 0,
      resolved_at TEXT,
      attachment_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_request_messages_request_id
      ON request_messages(request_id);
  `);

  // Idempotent column migrations for existing databases
  const newRequestCols: Array<[string, string]> = [
    ["conversation_id", "TEXT"],
    ["submission_token", "TEXT"],
    ["discovery_details_json", "TEXT"],
    ["dev_stage", "TEXT NOT NULL DEFAULT 'none'"],
    ["released_at", "TEXT"],
    ["release_note", "TEXT"],
    ["displaced_by_id", "TEXT"],
    ["compliance_screened_by", "TEXT"],
    ["compliance_screened_at", "TEXT"],
    ["request_type", "TEXT NOT NULL DEFAULT 'feature'"],
    ["request_details_json", "TEXT"],
    ["related_request_id", "TEXT"],
  ];

  if (isPg) {
    for (const [colName, colType] of newRequestCols) {
      await db.execRaw(
        `ALTER TABLE requests ADD COLUMN IF NOT EXISTS ${colName} ${colType};`
      );
    }
    await db.execRaw(
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS email_notifications_enabled INTEGER NOT NULL DEFAULT 1;"
    );
    await db.execRaw(
      "ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS seq INTEGER NOT NULL DEFAULT 0;"
    );
    await db.execRaw(
      "ALTER TABLE request_attachments ADD COLUMN IF NOT EXISTS file_data BYTEA;"
    );
  } else {
    const reqCols = await db.queryAll<{ name: string }>(
      "PRAGMA table_info(requests)"
    );
    const existingReqCols = new Set(reqCols.map((c) => c.name));
    for (const [colName, colType] of newRequestCols) {
      if (!existingReqCols.has(colName)) {
        await db.execRaw(`ALTER TABLE requests ADD COLUMN ${colName} ${colType};`);
      }
    }

    const userCols = await db.queryAll<{ name: string }>(
      "PRAGMA table_info(users)"
    );
    if (!userCols.some((c) => c.name === "email_notifications_enabled")) {
      await db.execRaw(
        "ALTER TABLE users ADD COLUMN email_notifications_enabled INTEGER NOT NULL DEFAULT 1;"
      );
    }

    const msgCols = await db.queryAll<{ name: string }>(
      "PRAGMA table_info(conversation_messages)"
    );
    if (!msgCols.some((c) => c.name === "seq")) {
      await db.execRaw(
        "ALTER TABLE conversation_messages ADD COLUMN seq INTEGER NOT NULL DEFAULT 0;"
      );
    }
    await db.execRaw(
      "UPDATE conversation_messages SET seq = rowid WHERE seq = 0;"
    );

    const attCols = await db.queryAll<{ name: string }>(
      "PRAGMA table_info(request_attachments)"
    );
    if (!attCols.some((c) => c.name === "file_data")) {
      await db.execRaw("ALTER TABLE request_attachments ADD COLUMN file_data BLOB;");
    }
  }

  // Idempotent backfill for existing rows without a dev stage yet
  await db.execRaw(`
    UPDATE requests
      SET dev_stage = 'live', released_at = COALESCE(released_at, latest_update_at, updated_at)
      WHERE status = 'Done' AND (dev_stage IS NULL OR dev_stage = 'none');
    UPDATE requests
      SET dev_stage = 'in_development'
      WHERE status = 'In progress' AND (dev_stage IS NULL OR dev_stage = 'none');
    UPDATE requests
      SET dev_stage = 'user_engagement'
      WHERE status = 'Under review' AND (dev_stage IS NULL OR dev_stage = 'none');
    UPDATE requests
      SET compliance_screened_by = COALESCE(compliance_screened_by, 'Product Team'),
          compliance_screened_at = COALESCE(compliance_screened_at, updated_at)
      WHERE compliance_status IN ('review', 'cleared', 'blocked')
        AND compliance_screened_at IS NULL;
  `);

  await db.execRaw(`
    CREATE INDEX IF NOT EXISTS idx_requests_conversation_id
      ON requests(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_requests_submission_token
      ON requests(submission_token);
  `);

  if (isDemo) {
    // Migrate legacy Ops demo request "L14" (misleading Logistics prefix) to "O9" safely with FKs intact
    const legacyL14 = await db.queryOne<{ id: string }>(
      "SELECT id FROM requests WHERE id = 'L14'"
    );
    const existingO9 = await db.queryOne<{ id: string }>(
      "SELECT id FROM requests WHERE id = 'O9'"
    );
    if (legacyL14 && !existingO9) {
      await db.transaction(async (tx) => {
        await tx.execute(`
          INSERT INTO requests (
            id, title, problem, team, requester_name, requester_id, source,
            status, priority, roadmap_link, timing_type, timing_label, timing_end_date,
            next_review_label, next_review_date, compliance_status, compliance_note,
            compliance_screened_by, compliance_screened_at, latest_update_summary,
            latest_update_at, submitted_at, updated_at, conversation_id, submission_token,
            discovery_details_json, dev_stage, released_at, release_note, displaced_by_id,
            related_request_id, request_type, request_details_json
          )
          SELECT
            'O9', title, problem, team, requester_name, requester_id, source,
            status, priority,
            CASE WHEN roadmap_link LIKE 'L14%' THEN 'O9 · Automatic weekly stock matching' ELSE roadmap_link END,
            timing_type, timing_label, timing_end_date,
            next_review_label, next_review_date, compliance_status, compliance_note,
            compliance_screened_by, compliance_screened_at, latest_update_summary,
            latest_update_at, submitted_at, updated_at, conversation_id, submission_token,
            discovery_details_json, dev_stage, released_at, release_note, displaced_by_id,
            related_request_id, request_type, request_details_json
          FROM requests
          WHERE id = 'L14'
        `);
        await tx.execute("UPDATE request_updates SET request_id = 'O9' WHERE request_id = 'L14'");
        await tx.execute("UPDATE request_attachments SET request_id = 'O9' WHERE request_id = 'L14'");
        await tx.execute("UPDATE request_messages SET request_id = 'O9' WHERE request_id = 'L14'");
        await tx.execute("UPDATE notifications SET request_id = 'O9' WHERE request_id = 'L14'");
        await tx.execute(
          "UPDATE notifications SET title = 'O9 moved to late January' WHERE request_id = 'O9' AND title = 'L14 moved to late January'"
        );
        await tx.execute("UPDATE requests SET related_request_id = 'O9' WHERE related_request_id = 'L14'");
        await tx.execute("UPDATE requests SET displaced_by_id = 'O9' WHERE displaced_by_id = 'L14'");
        await tx.execute("DELETE FROM requests WHERE id = 'L14'");
      });
    }

    await db.execRaw(`
      UPDATE requests
        SET displaced_by_id = 'O6'
        WHERE id = 'O9'
          AND (displaced_by_id IS NULL OR displaced_by_id = '')
          AND EXISTS (SELECT 1 FROM requests WHERE id = 'O6');
    `);
    for (const [seedId, demoId] of Object.entries(DEMO_SEED_ID_MAP)) {
      await db.execute("UPDATE requests SET requester_id = ? WHERE requester_id = ?", [
        demoId,
        seedId,
      ]);
      await db.execute(
        "UPDATE notifications SET recipient_id = ? WHERE recipient_id = ?",
        [demoId, seedId]
      );
    }
  }

  // Prune expired sessions on init
  await db.execute("DELETE FROM sessions WHERE expires_at <= ?", [
    new Date().toISOString(),
  ]);

  // One-shot automatic cutover migration from existing primary SQLite DB -> PostgreSQL
  if (!isDemo && isPg) {
    const alreadyMigrated = await db.queryOne<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'migrated_from_sqlite_v1'"
    );
    const sqlitePath = getPrimarySqlitePath();
    if (!alreadyMigrated && fs.existsSync(sqlitePath)) {
      const counts = await migrateSqliteToTargetDb({
        sqlitePath,
        uploadsRoot: getUploadsDir(false),
        targetDb: db,
      });
      console.log("[db] Auto-migrated SQLite -> PostgreSQL:", counts);
    }
  }

  // One-time cleanup on primary DB: clear password hashes on Google-linked accounts
  // and purge demo sandbox users/sessions previously stored in primary DB
  if (!isDemo) {
    const clearedGooglePw = await db.queryOne<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'clear_google_password_hash_v1'"
    );
    if (!clearedGooglePw) {
      await db.execRaw(
        "UPDATE users SET password_hash = NULL WHERE google_sub IS NOT NULL AND password_hash IS NOT NULL;"
      );
      await ensureAppMetaValue(db, "clear_google_password_hash_v1", "1");
    }

    const purgedDemoUsers = await db.queryOne<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'purge_demo_users_from_primary_v1'"
    );
    if (!purgedDemoUsers) {
      await db.transaction(async (tx) => {
        await tx.execRaw("DELETE FROM sessions WHERE user_id LIKE 'demo-%';");
        await tx.execRaw("DELETE FROM users WHERE id LIKE 'demo-%';");
        await ensureAppMetaValue(tx, "purge_demo_users_from_primary_v1", "1");
      });
    }

    // One-time sync ensuring PRODUCT_ADMIN_EMAILS accounts have Product Team (PM) access
    const syncedAdmins = await db.queryOne<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'sync_product_admins_v1'"
    );
    if (!syncedAdmins) {
      const envAdmins = (process.env.PRODUCT_ADMIN_EMAILS || "")
        .split(",")
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
      const adminEmails = Array.from(
        new Set(["benjamina@vitara.ag", "emmanuel@vitara.ag", ...envAdmins])
      );
      const nowIso = new Date().toISOString();
      for (const adminEmail of adminEmails) {
        await db.execute(
          "UPDATE users SET role = 'product', team = 'Product', updated_at = ? WHERE lower(email) = ? AND id NOT LIKE 'demo-%'",
          [nowIso, adminEmail]
        );
      }
      await ensureAppMetaValue(db, "sync_product_admins_v1", "1");
    }
  }

  // Opt-in one-time seed for the live O1 lead review request (Benjamin & Zoumana)
  if (!isDemo && process.env.SEED_LEAD_REVIEW_REQUEST === "true") {
    const seededO1 = await db.queryOne<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'seed_lead_review_o1_v1'"
    );
    if (!seededO1) {
      const existingO1 = await db.queryOne<{ id: string }>(
        "SELECT id FROM requests WHERE id = 'O1' LIMIT 1"
      );
      if (!existingO1) {
        const releaseNote =
          "Vitara Request Tracker is now live for review! Includes the 6-column Board, List & Timeline views, AI Feature Request Assistant, structured Feature & Data Export forms, Compliance Screening, Insights Dashboard, Quick Tour, and requester-only email notifications.";
        const featureDetails = JSON.stringify({
          kind: "feature",
          expectedOutcome:
            "Every department has a single portal to submit requests, track honest status and delivery dates, and receive email updates when Product moves their request forward.",
          similarModel: "Linear-style Board + Timeline with audit history",
          consequencesIfNotImplemented:
            "Requests stay scattered across chat and email, creating repeated manual follow-ups and unclear delivery expectations.",
          requestedTimeline: "2026-12-23",
        });

        await db.transaction(async (tx) => {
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
              NULL, NULL, ?, ?,
              ?, ?, ?,
              ?, ?, ?, NULL, NULL,
              NULL, ?, ?, ?, NULL,
              'feature', ?
            )`,
            [
              "O1",
              "Internal Request Tracking & Timing Portal",
              "Departments submit feature and data export requests across scattered messages, making it hard to see real status, distinguish rough estimates from committed delivery dates, or track why priorities shift.",
              "Ops",
              "Benjamin & Zoumana",
              "lead-review-requester",
              "Leadership feature request",
              "Done",
              "High",
              "Q4 Product Ops Launch",
              "delivered",
              "23 Dec 2026",
              "2026-12-23",
              "cleared",
              "Google Workspace @vitara.ag domain lock, role-scoped visibility, and audit logging verified.",
              "Product Team",
              "2026-12-20",
              releaseNote,
              "2026-12-23",
              "2026-12-10",
              "2026-12-23",
              "live",
              "2026-12-23",
              releaseNote,
              featureDetails,
            ]
          );

          await tx.execute(
            `INSERT INTO request_updates (
              request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              "O1",
              "Benjamin & Zoumana",
              "Leadership",
              "submitted",
              JSON.stringify([
                { field: "Status", from: "—", to: "Submitted" },
                { field: "Priority", from: "—", to: "High" },
              ]),
              "Initial request to build a centralized internal request tracking and honest timing portal for all departments.",
              "2026-12-10",
            ]
          );
          await tx.execute(
            `INSERT INTO request_updates (
              request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              "O1",
              "Emmanuel",
              "Product Team",
              "updated",
              JSON.stringify([
                { field: "Status", from: "Submitted", to: "Planned" },
                {
                  field: "Timing",
                  from: "Not estimated",
                  to: "Committed: 23 Dec 2026",
                },
                { field: "Compliance", from: "Not started", to: "Cleared" },
              ]),
              "Scoped against PRD requirements, cleared @vitara.ag security review, and committed to Q4 launch.",
              "2026-12-16",
            ]
          );
          await tx.execute(
            `INSERT INTO request_updates (
              request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              "O1",
              "Emmanuel",
              "Product Team",
              "updated",
              JSON.stringify([
                { field: "Status", from: "Planned", to: "Done" },
                { field: "Dev stage", from: "None", to: "Live in Production" },
                {
                  field: "Timing",
                  from: "Committed: 23 Dec 2026",
                  to: "Delivered",
                },
              ]),
              releaseNote,
              "2026-12-23",
            ]
          );

          await ensureAppMetaValue(tx, "seed_lead_review_o1_v1", "1");
        });
      } else {
        await ensureAppMetaValue(db, "seed_lead_review_o1_v1", "1");
      }
    }
  }

  // One-time refresh of demo sandbox requests to plain-English sample data
  if (isDemo) {
    const refreshed = await db.queryOne<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'demo_seed_plain_english_v1'"
    );
    if (!refreshed) {
      const existingReqCount = await db.queryOne<{ count: number | string }>(
        "SELECT COUNT(*) as count FROM requests"
      );
      if (Number(existingReqCount?.count ?? 0) > 0) {
        await db.transaction(async (tx) => {
          await tx.execRaw("DELETE FROM notifications;");
          await tx.execRaw("DELETE FROM request_updates;");
          await tx.execRaw("DELETE FROM requests;");
        });
        await seedData(db, { isDemo: true });
      }
      await ensureAppMetaValue(db, "demo_seed_plain_english_v1", "1");
    }
  }

  // One-time cleanup of mock/dummy seed data on primary DB
  if (!isDemo && !shouldSeedDemoData()) {
    const cleaned = await db.queryOne<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'primary_mock_cleared_v2'"
    );
    if (!cleaned) {
      await db.transaction(async (tx) => {
        const seedRequestIds = SEED_REQUESTS.map((r) => r.id);
        const userPlaceholders = SEEDED_MOCK_USER_IDS.map(() => "?").join(", ");
        if (seedRequestIds.length > 0) {
          const reqPlaceholders = seedRequestIds.map(() => "?").join(", ");
          await tx.execute(
            `DELETE FROM requests WHERE id IN (${reqPlaceholders}) OR requester_id IN (${userPlaceholders})`,
            [...seedRequestIds, ...SEEDED_MOCK_USER_IDS]
          );
        } else {
          await tx.execute(
            `DELETE FROM requests WHERE requester_id IN (${userPlaceholders})`,
            [...SEEDED_MOCK_USER_IDS]
          );
        }
        await tx.execute(
          `DELETE FROM notifications WHERE recipient_id IN (${userPlaceholders})`,
          [...SEEDED_MOCK_USER_IDS]
        );
        await tx.execute(
          `DELETE FROM users WHERE id IN (${userPlaceholders})`,
          [...SEEDED_MOCK_USER_IDS]
        );
        await ensureAppMetaValue(tx, "primary_mock_cleared_v2", "1");
      });
    }
  }

  // Seed initial @vitara.ag organization accounts for local dev only
  if (!isDemo && shouldSeedDemoData()) {
    const allowedDomain = (
      process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase() || "vitara.ag"
    ).replace(/^@/, "");
    const seedPassword = process.env.SEED_USER_PASSWORD?.trim() || "Vitara@2026";
    const nowIso = new Date().toISOString();

    const existingUserCount = await db.queryOne<{ count: number | string }>(
      "SELECT COUNT(*) as count FROM users"
    );

    if (Number(existingUserCount?.count ?? 0) === 0) {
      const seedUsers: Array<[string, string, string, string, string]> = [
        ["ops-rashida", `rashida@${allowedDomain}`, "Rashida", "requester", "Ops"],
        [
          "logistics-michael",
          `michael@${allowedDomain}`,
          "Michael Kyei",
          "requester",
          "Logistics",
        ],
        [
          "finance-senyo",
          `senyo@${allowedDomain}`,
          "Senyo Dordzi",
          "requester",
          "Finance",
        ],
        [
          "hr-maame-yaa",
          `maame.yaa@${allowedDomain}`,
          "Maame Yaa",
          "requester",
          "HR",
        ],
        [
          "product-benjamina",
          `benjamina@${allowedDomain}`,
          "Benjamina",
          "product",
          "Product",
        ],
        [
          "product-emmanuel",
          `emmanuel@${allowedDomain}`,
          "Emmanuel",
          "product",
          "Product",
        ],
      ];
      for (const [id, email, name, role, team] of seedUsers) {
        await db.execute(
          `INSERT INTO users (
            id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, NULL, 1, ?, ?)
          ON CONFLICT(id) DO NOTHING`,
          [id, email, name, hashPasswordSync(seedPassword), role, team, nowIso, nowIso]
        );
      }
    }
  }
}

async function seedData(
  db: DbClient,
  options?: { isDemo?: boolean }
): Promise<void> {
  const isDemo = Boolean(options?.isDemo);

  await db.transaction(async (tx) => {
    for (const req of SEED_REQUESTS) {
      await tx.execute(
        `INSERT INTO requests (
          id, title, problem, team, requester_name, requester_id, source,
          status, priority, roadmap_link, timing_type, timing_label, timing_end_date,
          next_review_label, next_review_date, compliance_status, compliance_note,
          latest_update_summary, latest_update_at, submitted_at, updated_at,
          dev_stage, released_at, release_note, displaced_by_id
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?
        )`,
        [
          req.id,
          req.title,
          req.problem,
          req.team,
          req.requesterName,
          resolveSeedUserId(req.requesterId, isDemo),
          req.source,
          req.status,
          req.priority,
          req.roadmapLink,
          req.timingType,
          req.timingLabel,
          req.timingEndDate,
          req.nextReviewLabel,
          req.nextReviewDate,
          req.complianceStatus,
          req.complianceNote,
          req.latestUpdateSummary,
          req.latestUpdateAt,
          req.submittedAt,
          req.updatedAt,
          req.status === "Done"
            ? "live"
            : req.status === "In progress"
              ? "in_development"
              : req.status === "Under review"
                ? "user_engagement"
                : "none",
          req.status === "Done" ? req.latestUpdateAt : null,
          null,
          req.displacedById ?? null,
        ]
      );

      for (const update of req.updates) {
        await tx.execute(
          `INSERT INTO request_updates (
            request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            req.id,
            update.editorName,
            update.editorRole,
            update.actionType,
            JSON.stringify(update.changes),
            update.reason,
            update.createdAt,
          ]
        );
      }
    }

    for (const note of SEED_NOTIFICATIONS) {
      await tx.execute(
        `INSERT INTO notifications (
          request_id, recipient_id, title, message, is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          note.requestId,
          resolveSeedUserId(note.recipientId, isDemo),
          note.title,
          note.message,
          note.isRead,
          note.createdAt,
        ]
      );
    }

    if (isDemo) {
      const sampleReq = SEED_REQUESTS.find((r) => r.team === "Ops" && r.status !== "Done" && r.status !== "Declined" && r.status !== "Withdrawn") ?? SEED_REQUESTS[0];
      if (sampleReq) {
        const msgTime1 = new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
        const msgTime2 = new Date(Date.now() - 1000 * 60 * 60 * 23).toISOString();
        await tx.execute(
          `INSERT INTO request_messages (
            id, request_id, sender_id, sender_name, sender_role, sender_label,
            body, message_type, action_required, resolved_at, attachment_ids_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '[]', ?)
          ON CONFLICT(id) DO NOTHING`,
          [
            `demo-msg-${sampleReq.id}-1`,
            sampleReq.id,
            resolveSeedUserId("product-sarah", true),
            "Sarah Chen",
            "engineering",
            "Engineering / Product",
            "Thanks for submitting this! Before we scope it for the next sprint, could you upload a sample template or screenshot of the current workflow you're replacing?",
            "follow_up_request",
            1,
            msgTime1,
          ]
        );
        await tx.execute(
          `INSERT INTO request_messages (
            id, request_id, sender_id, sender_name, sender_role, sender_label,
            body, message_type, action_required, resolved_at, attachment_ids_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '[]', ?)
          ON CONFLICT(id) DO NOTHING`,
          [
            `demo-msg-${sampleReq.id}-2`,
            sampleReq.id,
            "vitara-ai",
            "Vitara AI",
            "ai",
            "AI Assistant",
            `Summary for ${sampleReq.id}: Current stage is **${sampleReq.status}**. There is 1 open follow-up from Engineering asking for a sample template/screenshot. Reply here with the file attached and I can summarize the updated scope for the team.`,
            "ai_summary",
            0,
            msgTime2,
          ]
        );
      }
    }
  });
}

async function openPrimaryDb(): Promise<DbClient> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const db = databaseUrl
    ? createPostgresClient(databaseUrl)
    : (() => {
        fs.mkdirSync(getDbDir(), { recursive: true });
        return createSqliteClient(new DatabaseSync(getPrimarySqlitePath()));
      })();

  await initSchema(db, { isDemo: false });

  const countRow = await db.queryOne<{ count: number | string }>(
    "SELECT COUNT(*) as count FROM requests"
  );
  if (shouldSeedDemoData() && Number(countRow?.count ?? 0) === 0) {
    await seedData(db, { isDemo: false });
  }

  return db;
}

async function openDemoDb(): Promise<DbClient> {
  fs.mkdirSync(getDbDir(), { recursive: true });
  const db = createSqliteClient(new DatabaseSync(getDemoSqlitePath()));
  await initSchema(db, { isDemo: true });

  const countRow = await db.queryOne<{ count: number | string }>(
    "SELECT COUNT(*) as count FROM requests"
  );
  if (Number(countRow?.count ?? 0) === 0) {
    await seedData(db, { isDemo: true });
  }

  return db;
}

export async function getDb(): Promise<DbClient> {
  const currentTarget = process.env.DATABASE_URL?.trim() || getPrimarySqlitePath();
  if (
    globalForDb.__requestTrackerDbPromise &&
    globalForDb.__requestTrackerDbUrl === currentTarget
  ) {
    const db = await globalForDb.__requestTrackerDbPromise;
    if (globalForDb.__requestTrackerSchemaVersion !== SCHEMA_VERSION) {
      await initSchema(db, { isDemo: false });
      globalForDb.__requestTrackerSchemaVersion = SCHEMA_VERSION;
    }
    return db;
  }

  if (globalForDb.__requestTrackerDbPromise) {
    try {
      const prev = await globalForDb.__requestTrackerDbPromise;
      await prev.close();
    } catch {
      // ignore close errors on switch
    }
  }

  globalForDb.__requestTrackerDbUrl = currentTarget;
  const promise = openPrimaryDb();
  globalForDb.__requestTrackerDbPromise = promise;
  try {
    const db = await promise;
    globalForDb.__requestTrackerSchemaVersion = SCHEMA_VERSION;
    return db;
  } catch (err) {
    globalForDb.__requestTrackerDbPromise = undefined;
    globalForDb.__requestTrackerDbUrl = undefined;
    throw err;
  }
}

export async function getDemoDb(): Promise<DbClient> {
  if (globalForDb.__requestTrackerDemoDbPromise) {
    const db = await globalForDb.__requestTrackerDemoDbPromise;
    if (globalForDb.__requestTrackerDemoSchemaVersion !== SCHEMA_VERSION) {
      await initSchema(db, { isDemo: true });
      globalForDb.__requestTrackerDemoSchemaVersion = SCHEMA_VERSION;
    }
    return db;
  }

  const promise = openDemoDb();
  globalForDb.__requestTrackerDemoDbPromise = promise;
  try {
    const db = await promise;
    globalForDb.__requestTrackerDemoSchemaVersion = SCHEMA_VERSION;
    return db;
  } catch (err) {
    globalForDb.__requestTrackerDemoDbPromise = undefined;
    throw err;
  }
}

export async function getDbForUser(
  user: { id: string } | null | undefined
): Promise<DbClient> {
  return isDemoUser(user) ? getDemoDb() : getDb();
}

export async function closeAllDbs(): Promise<void> {
  const primaryPromise = globalForDb.__requestTrackerDbPromise;
  const demoPromise = globalForDb.__requestTrackerDemoDbPromise;
  globalForDb.__requestTrackerDbPromise = undefined;
  globalForDb.__requestTrackerDbUrl = undefined;
  globalForDb.__requestTrackerSchemaVersion = undefined;
  globalForDb.__requestTrackerDemoDbPromise = undefined;
  globalForDb.__requestTrackerDemoSchemaVersion = undefined;

  if (primaryPromise) {
    try {
      const db = await primaryPromise;
      await db.close();
    } catch {
      // ignore
    }
  }
  if (demoPromise) {
    try {
      const db = await demoPromise;
      await db.close();
    } catch {
      // ignore
    }
  }
}

export async function resetDatabase(options?: {
  isDemo?: boolean;
}): Promise<void> {
  const isDemo = Boolean(options?.isDemo);
  const db = isDemo ? await getDemoDb() : await getDb();

  await db.transaction(async (tx) => {
    await tx.execRaw("DELETE FROM request_messages;");
    await tx.execRaw("DELETE FROM conversation_messages;");
    await tx.execRaw("DELETE FROM notifications;");
    await tx.execRaw("DELETE FROM request_attachments;");
    await tx.execRaw("DELETE FROM request_updates;");
    await tx.execRaw("DELETE FROM requests;");
    if (tx.dialect === "sqlite") {
      await tx.execRaw("DELETE FROM sqlite_sequence;");
    }
  });

  if (isDemo) {
    try {
      fs.rmSync(getUploadsDir(true), { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }

  if (isDemo || shouldSeedDemoData()) {
    await seedData(db, { isDemo });
  }
}

export async function generateNextId(
  db: DbClient,
  team: TeamName
): Promise<string> {
  const prefix = getTeamPrefix(team);
  if (db.dialect === "postgres") {
    await db.queryOne("SELECT pg_advisory_xact_lock(hashtext(?))", [
      `req-id:${team}`,
    ]);
  }
  const rows = await db.queryAll<{ id: string }>(
    "SELECT id FROM requests WHERE id LIKE ?",
    [`${prefix}%`]
  );

  let maxNum = 0;
  for (const row of rows) {
    const match = row.id.slice(prefix.length).match(/^(\d+)$/);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${maxNum + 1}`;
}
