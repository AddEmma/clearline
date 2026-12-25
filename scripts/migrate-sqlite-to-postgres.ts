import fs from "node:fs";
import path from "node:path";
import { initSchema } from "../src/lib/db";
import { createPostgresClient } from "../src/lib/dbClient";
import { migrateSqliteToTargetDb } from "../src/lib/migrateSqlite";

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

  const pgDb = createPostgresClient(databaseUrl);
  try {
    await initSchema(pgDb, { isDemo: false });
    const counts = await migrateSqliteToTargetDb({
      sqlitePath,
      uploadsRoot,
      targetDb: pgDb,
    });

    const summary: Array<[string, number, string]> = [
      ["users (non-demo)", counts.users, "SELECT COUNT(*) AS count FROM users WHERE id NOT LIKE 'demo-%'"],
      ["sessions (active)", counts.sessions, "SELECT COUNT(*) AS count FROM sessions"],
      ["requests", counts.requests, "SELECT COUNT(*) AS count FROM requests"],
      ["request_updates", counts.requestUpdates, "SELECT COUNT(*) AS count FROM request_updates"],
      ["notifications", counts.notifications, "SELECT COUNT(*) AS count FROM notifications"],
      ["conversation_messages", counts.messages, "SELECT COUNT(*) AS count FROM conversation_messages"],
      ["request_attachments", counts.attachments, "SELECT COUNT(*) AS count FROM request_attachments"],
      ["app_meta", counts.appMeta, "SELECT COUNT(*) AS count FROM app_meta"],
    ];

    console.log("\n[migrate] Row count verification (SQLite -> PostgreSQL):");
    for (const [label, sqliteCount, countSql] of summary) {
      const pgRow = await pgDb.queryOne<{ count: number | string }>(countSql);
      console.log(
        `  ${label.padEnd(24)} ${String(sqliteCount).padStart(6)} -> ${String(Number(pgRow?.count ?? 0)).padStart(6)}`
      );
    }
    console.log("\n[migrate] Migration complete!");
  } finally {
    await pgDb.close();
  }
}

main().catch((err) => {
  console.error("[migrate] FAILED:", err);
  process.exit(1);
});
