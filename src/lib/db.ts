import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getTeamPrefix } from "./rules";
import { SEED_NOTIFICATIONS, SEED_REQUESTS } from "./seed";
import type { TeamName } from "./types";

const globalForDb = globalThis as unknown as {
  __requestTrackerDb?: DatabaseSync;
  __requestTrackerSchemaVersion?: number;
  __requestTrackerDemoDb?: DatabaseSync;
  __requestTrackerDemoSchemaVersion?: number;
};

const SCHEMA_VERSION = 16;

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

const DB_DIR = process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "request-tracker.db");
const DEMO_DB_PATH = path.join(DB_DIR, "request-tracker-demo.db");

export function isDemoUser(user: { id: string } | null | undefined): boolean {
  return Boolean(user?.id?.startsWith("demo-"));
}

export function getUploadsDir(isDemo: boolean): string {
  return path.join(DB_DIR, isDemo ? "uploads-demo" : "uploads");
}

function initSchema(
  db: DatabaseSync,
  options?: { isDemo?: boolean }
): void {
  const isDemo = Boolean(options?.isDemo);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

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
      request_type TEXT NOT NULL DEFAULT 'feature',
      request_details_json TEXT
    );

    CREATE TABLE IF NOT EXISTS request_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
  `);

  // Idempotent migration for existing SQLite databases created before v2
  const columns = db
    .prepare("PRAGMA table_info(requests)")
    .all() as Array<{ name: string }>;
  const existingCols = new Set(columns.map((c) => c.name));

  const newCols: Array<[string, string]> = [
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
  ];

  for (const [colName, colType] of newCols) {
    if (!existingCols.has(colName)) {
      db.exec(`ALTER TABLE requests ADD COLUMN ${colName} ${colType};`);
    }
  }

  // Idempotent backfill for existing rows that have not been assigned a dev stage yet
  db.exec(`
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

  if (isDemo) {
    db.exec(`
      UPDATE requests
        SET displaced_by_id = 'O6'
        WHERE id = 'L14'
          AND (displaced_by_id IS NULL OR displaced_by_id = '')
          AND EXISTS (SELECT 1 FROM requests WHERE id = 'O6');
    `);
    const updateReqOwner = db.prepare(
      "UPDATE requests SET requester_id = ? WHERE requester_id = ?"
    );
    const updateNotifRecipient = db.prepare(
      "UPDATE notifications SET recipient_id = ? WHERE recipient_id = ?"
    );
    for (const [seedId, demoId] of Object.entries(DEMO_SEED_ID_MAP)) {
      updateReqOwner.run(demoId, seedId);
      updateNotifRecipient.run(demoId, seedId);
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_requests_conversation_id
      ON requests(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_requests_submission_token
      ON requests(submission_token);

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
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
      FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_request_attachments_request_id
      ON request_attachments(request_id);
  `);

  // Idempotent migration for users.email_notifications_enabled (v13)
  const userColumns = db
    .prepare("PRAGMA table_info(users)")
    .all() as Array<{ name: string }>;
  const existingUserCols = new Set(userColumns.map((c) => c.name));
  if (!existingUserCols.has("email_notifications_enabled")) {
    db.exec(
      "ALTER TABLE users ADD COLUMN email_notifications_enabled INTEGER NOT NULL DEFAULT 1;"
    );
  }

  // Prune expired sessions on init (v16)
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(
    new Date().toISOString()
  );

  // One-time cleanup on primary DB: clear password hashes on Google-linked accounts
  // and purge demo sandbox users/sessions previously stored in primary DB (v16)
  if (!isDemo) {
    const clearedGooglePw = db
      .prepare("SELECT value FROM app_meta WHERE key = 'clear_google_password_hash_v1'")
      .get() as { value: string } | undefined;

    if (!clearedGooglePw) {
      db.exec(
        "UPDATE users SET password_hash = NULL WHERE google_sub IS NOT NULL AND password_hash IS NOT NULL;"
      );
      db.prepare(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('clear_google_password_hash_v1', '1')"
      ).run();
    }

    const purgedDemoUsers = db
      .prepare("SELECT value FROM app_meta WHERE key = 'purge_demo_users_from_primary_v1'")
      .get() as { value: string } | undefined;

    if (!purgedDemoUsers) {
      db.exec("BEGIN TRANSACTION;");
      try {
        db.exec("DELETE FROM sessions WHERE user_id LIKE 'demo-%';");
        db.exec("DELETE FROM users WHERE id LIKE 'demo-%';");
        db.prepare(
          "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('purge_demo_users_from_primary_v1', '1')"
        ).run();
        db.exec("COMMIT;");
      } catch (err) {
        db.exec("ROLLBACK;");
        throw err;
      }
    }
  }

  // One-time sync ensuring PRODUCT_ADMIN_EMAILS accounts have Product Team (PM) access (v14)
  if (!isDemo) {
    const syncedAdmins = db
      .prepare("SELECT value FROM app_meta WHERE key = 'sync_product_admins_v1'")
      .get() as { value: string } | undefined;

    if (!syncedAdmins) {
      const envAdmins = (process.env.PRODUCT_ADMIN_EMAILS || "")
        .split(",")
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
      const adminEmails = Array.from(
        new Set(["benjamina@vitara.ag", "emmanuel@vitara.ag", ...envAdmins])
      );
      const nowIso = new Date().toISOString();
      const promoteStmt = db.prepare(
        "UPDATE users SET role = 'product', team = 'Product', updated_at = ? WHERE lower(email) = ? AND id NOT LIKE 'demo-%'"
      );
      for (const adminEmail of adminEmails) {
        promoteStmt.run(nowIso, adminEmail);
      }
      db.prepare(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('sync_product_admins_v1', '1')"
      ).run();
    }
  }

  // Opt-in one-time seed for the live O1 lead review request (Benjamin & Zoumana)
  if (!isDemo && process.env.SEED_LEAD_REVIEW_REQUEST === "true") {
    const seededO1 = db
      .prepare("SELECT value FROM app_meta WHERE key = 'seed_lead_review_o1_v1'")
      .get() as { value: string } | undefined;

    if (!seededO1) {
      const existingO1 = db
        .prepare("SELECT id FROM requests WHERE id = 'O1' LIMIT 1")
        .get() as { id: string } | undefined;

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

        db.exec("BEGIN TRANSACTION;");
        try {
          db.prepare(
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
            )`
          ).run(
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
            featureDetails
          );

          const insertUpdate = db.prepare(
            `INSERT INTO request_updates (
              request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`
          );
          insertUpdate.run(
            "O1",
            "Benjamin & Zoumana",
            "Leadership",
            "submitted",
            JSON.stringify([
              { field: "Status", from: "—", to: "Submitted" },
              { field: "Priority", from: "—", to: "High" },
            ]),
            "Initial request to build a centralized internal request tracking and honest timing portal for all departments.",
            "2026-12-10"
          );
          insertUpdate.run(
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
            "2026-12-16"
          );
          insertUpdate.run(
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
            "2026-12-23"
          );

          db.prepare(
            "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seed_lead_review_o1_v1', '1')"
          ).run();
          db.exec("COMMIT;");
        } catch (err) {
          db.exec("ROLLBACK;");
          throw err;
        }
      } else {
        db.prepare(
          "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seed_lead_review_o1_v1', '1')"
        ).run();
      }
    }
  }

  // One-time refresh of demo sandbox requests to plain-English sample data (preserves users & sessions)
  if (isDemo) {
    const refreshed = db
      .prepare(
        "SELECT value FROM app_meta WHERE key = 'demo_seed_plain_english_v1'"
      )
      .get() as { value: string } | undefined;

    if (!refreshed) {
      const existingReqCount = db
        .prepare("SELECT COUNT(*) as count FROM requests")
        .get() as { count: number } | undefined;

      if (existingReqCount && existingReqCount.count > 0) {
        db.exec("BEGIN TRANSACTION;");
        try {
          db.exec("DELETE FROM notifications;");
          db.exec("DELETE FROM request_updates;");
          db.exec("DELETE FROM requests;");
          db.exec("COMMIT;");
        } catch (err) {
          db.exec("ROLLBACK;");
          throw err;
        }
        seedData(db, { isDemo: true });
      }

      db.prepare(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('demo_seed_plain_english_v1', '1')"
      ).run();
    }
  }

  // One-time cleanup of mock/dummy seed data on primary DB (preserves real Google & demo accounts)
  if (!isDemo && !shouldSeedDemoData()) {
    const cleaned = db
      .prepare("SELECT value FROM app_meta WHERE key = 'primary_mock_cleared_v2'")
      .get() as { value: string } | undefined;

    if (!cleaned) {
      db.exec("BEGIN TRANSACTION;");
      try {
        const seedRequestIds = SEED_REQUESTS.map((r) => r.id);
        const userPlaceholders = SEEDED_MOCK_USER_IDS.map(() => "?").join(", ");
        if (seedRequestIds.length > 0) {
          const reqPlaceholders = seedRequestIds.map(() => "?").join(", ");
          db.prepare(
            `DELETE FROM requests WHERE id IN (${reqPlaceholders}) OR requester_id IN (${userPlaceholders})`
          ).run(...seedRequestIds, ...SEEDED_MOCK_USER_IDS);
        } else {
          db.prepare(
            `DELETE FROM requests WHERE requester_id IN (${userPlaceholders})`
          ).run(...SEEDED_MOCK_USER_IDS);
        }

        db.prepare(
          `DELETE FROM notifications WHERE recipient_id IN (${userPlaceholders})`
        ).run(...SEEDED_MOCK_USER_IDS);
        db.prepare(
          `DELETE FROM users WHERE id IN (${userPlaceholders})`
        ).run(...SEEDED_MOCK_USER_IDS);

        db.prepare(
          "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('primary_mock_cleared_v2', '1')"
        ).run();
        db.exec("COMMIT;");
      } catch (err) {
        db.exec("ROLLBACK;");
        throw err;
      }
    }
  }

  // Seed initial @vitara.ag organization accounts for local dev only
  if (!isDemo && shouldSeedDemoData()) {
    const allowedDomain = (
      process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase() || "vitara.ag"
    ).replace(/^@/, "");
    const seedPassword = process.env.SEED_USER_PASSWORD?.trim() || "Vitara@2026";
    const nowIso = new Date().toISOString();

    const existingUserCount = db
      .prepare("SELECT COUNT(*) as count FROM users")
      .get() as { count: number } | undefined;

    if (!existingUserCount || existingUserCount.count === 0) {
      const insertUser = db.prepare(`
        INSERT OR IGNORE INTO users (
          id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, 1, ?, ?)
      `);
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
        insertUser.run(
          id,
          email,
          name,
          hashPasswordSync(seedPassword),
          role,
          team,
          nowIso,
          nowIso
        );
      }
    }
  }
}

function seedData(db: DatabaseSync, options?: { isDemo?: boolean }): void {
  const isDemo = Boolean(options?.isDemo);
  const insertRequest = db.prepare(`
    INSERT INTO requests (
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
    )
  `);

  const insertUpdate = db.prepare(`
    INSERT INTO request_updates (
      request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertNotification = db.prepare(`
    INSERT INTO notifications (
      request_id, recipient_id, title, message, is_read, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  db.exec("BEGIN TRANSACTION;");
  try {
    for (const req of SEED_REQUESTS) {
      insertRequest.run(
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
        req.displacedById ?? null
      );

      for (const update of req.updates) {
        insertUpdate.run(
          req.id,
          update.editorName,
          update.editorRole,
          update.actionType,
          JSON.stringify(update.changes),
          update.reason,
          update.createdAt
        );
      }
    }

    for (const note of SEED_NOTIFICATIONS) {
      insertNotification.run(
        note.requestId,
        resolveSeedUserId(note.recipientId, isDemo),
        note.title,
        note.message,
        note.isRead,
        note.createdAt
      );
    }

    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}

export function getDb(): DatabaseSync {
  if (globalForDb.__requestTrackerDb) {
    if (globalForDb.__requestTrackerSchemaVersion !== SCHEMA_VERSION) {
      initSchema(globalForDb.__requestTrackerDb);
      globalForDb.__requestTrackerSchemaVersion = SCHEMA_VERSION;
    }
    return globalForDb.__requestTrackerDb;
  }

  fs.mkdirSync(DB_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  initSchema(db);

  const countRow = db
    .prepare("SELECT COUNT(*) as count FROM requests")
    .get() as { count: number } | undefined;

  if (shouldSeedDemoData() && (!countRow || countRow.count === 0)) {
    seedData(db);
  }

  globalForDb.__requestTrackerDb = db;
  globalForDb.__requestTrackerSchemaVersion = SCHEMA_VERSION;
  return db;
}

export function getDemoDb(): DatabaseSync {
  if (globalForDb.__requestTrackerDemoDb) {
    if (globalForDb.__requestTrackerDemoSchemaVersion !== SCHEMA_VERSION) {
      initSchema(globalForDb.__requestTrackerDemoDb, { isDemo: true });
      globalForDb.__requestTrackerDemoSchemaVersion = SCHEMA_VERSION;
    }
    return globalForDb.__requestTrackerDemoDb;
  }

  fs.mkdirSync(DB_DIR, { recursive: true });
  const db = new DatabaseSync(DEMO_DB_PATH);
  initSchema(db, { isDemo: true });

  const countRow = db
    .prepare("SELECT COUNT(*) as count FROM requests")
    .get() as { count: number } | undefined;

  if (!countRow || countRow.count === 0) {
    seedData(db, { isDemo: true });
  }

  globalForDb.__requestTrackerDemoDb = db;
  globalForDb.__requestTrackerDemoSchemaVersion = SCHEMA_VERSION;
  return db;
}

export function getDbForUser(
  user: { id: string } | null | undefined
): DatabaseSync {
  return isDemoUser(user) ? getDemoDb() : getDb();
}

export function resetDatabase(options?: { isDemo?: boolean }): void {
  const isDemo = Boolean(options?.isDemo);
  const db = isDemo ? getDemoDb() : getDb();
  db.exec("BEGIN TRANSACTION;");
  try {
    db.exec("DELETE FROM conversation_messages;");
    db.exec("DELETE FROM notifications;");
    db.exec("DELETE FROM request_attachments;");
    db.exec("DELETE FROM request_updates;");
    db.exec("DELETE FROM requests;");
    db.exec("DELETE FROM sqlite_sequence;");
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
  if (isDemo) {
    try {
      fs.rmSync(getUploadsDir(true), { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
  if (isDemo || shouldSeedDemoData()) {
    seedData(db, { isDemo });
  }
}

export function generateNextId(db: DatabaseSync, team: TeamName): string {
  const prefix = getTeamPrefix(team);
  const rows = db
    .prepare("SELECT id FROM requests WHERE id LIKE ?")
    .all(`${prefix}%`) as Array<{ id: string }>;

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
