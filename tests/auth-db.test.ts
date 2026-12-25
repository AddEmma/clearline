import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

// Isolate DB tests strictly inside a temporary directory before importing db.ts
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vitara-tracker-test-"));
process.env.DATA_DIR = tmpDataDir;
process.env.ALLOWED_EMAIL_DOMAIN = "vitara.ag";

const {
  hashPassword,
  isAllowedOrgEmail,
  mapUserRowToAuthUser,
  sanitizeRelativeNextPath,
  verifyPassword,
} = await import("../src/lib/auth.ts");
const { matchesExpectedMagicBytes } = await import("../src/lib/attachments.ts");
const { checkRateLimit, resetRateLimitsForTests } = await import(
  "../src/lib/rateLimit.ts"
);
const { createSqliteClient, translatePlaceholders } = await import(
  "../src/lib/dbClient.ts"
);
const { migrateSqliteToTargetDb } = await import(
  "../src/lib/migrateSqlite.ts"
);
const { closeAllDbs, generateNextId, getDb, getDemoDb, initSchema, isDemoUser } =
  await import("../src/lib/db.ts");

after(async () => {
  await closeAllDbs();
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
});

describe("Auth helpers & DB sandbox isolation", () => {
  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("SecretPass#123");
    assert.ok(hash.includes(":"));
    assert.equal(verifyPassword("SecretPass#123", hash), true);
    assert.equal(verifyPassword("WrongPass", hash), false);
    assert.equal(verifyPassword("SecretPass#123", null), false);
  });

  it("validates org email domain strictly", () => {
    assert.equal(isAllowedOrgEmail("user@vitara.ag"), true);
    assert.equal(isAllowedOrgEmail("USER@VITARA.AG"), true);
    assert.equal(isAllowedOrgEmail("user@evil-vitara.ag"), false);
    assert.equal(isAllowedOrgEmail("user@gmail.com"), false);
  });

  it("maps requester, stakeholder, and product roles properly", () => {
    const base = {
      id: "u-1",
      email: "person@vitara.ag",
      name: "Person",
      password_hash: null,
      team: "Leadership",
      google_sub: null,
      is_active: 1,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    };

    const stakeholder = mapUserRowToAuthUser({ ...base, role: "stakeholder" });
    assert.equal(stakeholder.role, "stakeholder");
    assert.equal(stakeholder.roleLabel, "Stakeholder / Lead");

    const product = mapUserRowToAuthUser({
      ...base,
      role: "product",
      team: "Product",
    });
    assert.equal(product.role, "product");
    assert.equal(product.roleLabel, "Product Team");

    const requester = mapUserRowToAuthUser({
      ...base,
      role: "requester",
      team: "Ops",
    });
    assert.equal(requester.role, "requester");
    assert.equal(requester.roleLabel, "Ops Requester");
  });

  it("isolates demo vs production SQLite databases and generates sequential IDs", async () => {
    assert.equal(isDemoUser({ id: "demo-ops-rashida" }), true);
    assert.equal(isDemoUser({ id: "g-123456" }), false);

    const prodDb = await getDb();
    const demoDb = await getDemoDb();
    assert.notEqual(prodDb, demoDb);

    // Production DB starts empty (no SEED_DEMO_DATA)
    const prodCount = await prodDb.queryOne<{ count: number | string }>(
      "SELECT COUNT(*) as count FROM requests"
    );
    assert.equal(Number(prodCount?.count ?? 0), 0);

    // Demo DB is auto-seeded with sample requests
    const demoCount = await demoDb.queryOne<{ count: number | string }>(
      "SELECT COUNT(*) as count FROM requests"
    );
    assert.ok(Number(demoCount?.count ?? 0) >= 10);

    // Sequential ID generation works cleanly per team prefix
    assert.equal(await generateNextId(prodDb, "Ops"), "O1");
    assert.equal(await generateNextId(prodDb, "Finance"), "F1");
  });

  it("translates SQL ? placeholders to Postgres $1, $2 without touching literals", () => {
    assert.equal(
      translatePlaceholders("SELECT * FROM requests WHERE id = ? AND team = ?"),
      "SELECT * FROM requests WHERE id = $1 AND team = $2"
    );
    assert.equal(
      translatePlaceholders(
        "SELECT * FROM requests WHERE title = 'Where is my request?' AND id = ?"
      ),
      "SELECT * FROM requests WHERE title = 'Where is my request?' AND id = $1"
    );
    assert.equal(
      translatePlaceholders(
        "INSERT INTO notes (body, req_id) VALUES ('don''t ask?', ?)"
      ),
      "INSERT INTO notes (body, req_id) VALUES ('don''t ask?', $1)"
    );
  });

  it("sanitizes OAuth next redirects and blocks open redirects", () => {
    assert.equal(sanitizeRelativeNextPath("/?request=O1"), "/?request=O1");
    assert.equal(sanitizeRelativeNextPath("/?nav=insights"), "/?nav=insights");
    assert.equal(sanitizeRelativeNextPath("https://evil.com"), "/");
    assert.equal(sanitizeRelativeNextPath("//evil.com"), "/");
    assert.equal(sanitizeRelativeNextPath("/\\evil.com"), "/");
    assert.equal(sanitizeRelativeNextPath("/?a=1\r\nSet-Cookie:x"), "/");
    assert.equal(sanitizeRelativeNextPath(""), "/");
    assert.equal(sanitizeRelativeNextPath(null), "/");
  });

  it("validates attachment magic bytes and blocks spoofed extensions", () => {
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    const validPdf = Buffer.from("%PDF-1.7\n1 0 obj\n");
    const validTxt = Buffer.from("Hello plain text request note");
    const spoofedPng = Buffer.from("not actually a png");
    const htmlInTxt = Buffer.from("  <!DOCTYPE html><html><body>xss</body></html>");
    const svgInTxt = Buffer.from("<svg onload=alert(1)></svg>");
    const binaryInTxt = Buffer.from([0x61, 0x62, 0x00, 0x63]);

    assert.equal(matchesExpectedMagicBytes("screen.png", validPng), true);
    assert.equal(matchesExpectedMagicBytes("doc.pdf", validPdf), true);
    assert.equal(matchesExpectedMagicBytes("note.txt", validTxt), true);
    assert.equal(matchesExpectedMagicBytes("fake.png", spoofedPng), false);
    assert.equal(matchesExpectedMagicBytes("evil.txt", htmlInTxt), false);
    assert.equal(matchesExpectedMagicBytes("evil.csv", svgInTxt), false);
    assert.equal(matchesExpectedMagicBytes("bin.txt", binaryInTxt), false);
  });

  it("enforces sliding-window rate limits per bucket and IP", () => {
    resetRateLimitsForTests();
    const makeReq = (ip: string) =>
      new Request("http://localhost/api/test", {
        headers: { "x-forwarded-for": ip },
      });

    assert.equal(
      checkRateLimit(makeReq("1.2.3.4"), {
        bucket: "unit",
        max: 2,
        windowMs: 60_000,
      }).ok,
      true
    );
    assert.equal(
      checkRateLimit(makeReq("1.2.3.4"), {
        bucket: "unit",
        max: 2,
        windowMs: 60_000,
      }).ok,
      true
    );
    const blocked = checkRateLimit(makeReq("1.2.3.4"), {
      bucket: "unit",
      max: 2,
      windowMs: 60_000,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.ok(blocked.retryAfterSec >= 1);
    }
    // Different IP is unaffected
    assert.equal(
      checkRateLimit(makeReq("5.6.7.8"), {
        bucket: "unit",
        max: 2,
        windowMs: 60_000,
      }).ok,
      true
    );
    resetRateLimitsForTests();
  });

  it("migrates SQLite users, active sessions, requests, disk attachments, and targets idempotently", async () => {
    const { DatabaseSync } = await import("node:sqlite");
    const migDir = fs.mkdtempSync(path.join(os.tmpdir(), "vitara-mig-test-"));
    const srcPath = path.join(migDir, "src.db");
    const dstPath = path.join(migDir, "dst.db");
    const uploadsDir = path.join(migDir, "uploads");
    fs.mkdirSync(path.join(uploadsDir, "O1"), { recursive: true });
    const legacyBytes = Buffer.from("Legacy disk attachment payload");
    fs.writeFileSync(path.join(uploadsDir, "O1", "legacy.txt"), legacyBytes);

    try {
      const srcSqlite = new DatabaseSync(srcPath);
      const srcClient = createSqliteClient(srcSqlite);
      await initSchema(srcClient, { isDemo: false });
      const futureIso = new Date(Date.now() + 86_400_000).toISOString();
      const nowIso = new Date().toISOString();
      await srcClient.execute(
        `INSERT INTO users (id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at)
         VALUES ('g-1', 'admin@vitara.ag', 'Admin', 'stale-hash', 'product', 'Product', 'sub-1', 1, ?, ?)`,
        [nowIso, nowIso]
      );
      await srcClient.execute(
        `INSERT INTO users (id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at)
         VALUES ('demo-skip', 'demo.skip@vitara.ag', 'Demo', NULL, 'requester', 'Ops', NULL, 1, ?, ?)`,
        [nowIso, nowIso]
      );
      await srcClient.execute(
        `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
         VALUES ('tok-active', 'g-1', ?, ?)`,
        [futureIso, nowIso]
      );
      await srcClient.execute(
        `INSERT INTO requests (id, title, problem, team, requester_name, requester_id, status, latest_update_summary, latest_update_at, submitted_at, updated_at)
         VALUES ('O1', 'Portal Launch', 'Need tracker', 'Ops', 'Admin', 'g-1', 'Done', 'Live', '2026-12-23', '2026-12-10', '2026-12-23')`
      );
      await srcClient.execute(
        `INSERT INTO request_attachments (id, request_id, file_name, stored_path, mime_type, size_bytes, uploaded_by, created_at, file_data)
         VALUES ('att-1', 'O1', 'legacy.txt', 'O1/legacy.txt', 'text/plain', ?, 'Admin', ?, NULL)`,
        [legacyBytes.length, nowIso]
      );
      await srcClient.execute(
        `INSERT INTO app_meta (key, value) VALUES ('success_targets_v1', '{"timingCoverageTargetPct":92}')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      );
      await srcClient.close();

      const dstClient = createSqliteClient(new DatabaseSync(dstPath));
      await initSchema(dstClient, { isDemo: false });

      // First run copies everything non-demo and loads disk attachment bytes into file_data
      const firstCounts = await migrateSqliteToTargetDb({
        sqlitePath: srcPath,
        uploadsRoot: uploadsDir,
        targetDb: dstClient,
      });
      assert.equal(firstCounts.users, 1);
      assert.equal(firstCounts.sessions, 1);
      assert.equal(firstCounts.requests, 1);
      assert.equal(firstCounts.attachments, 1);

      const dstUser = await dstClient.queryOne<{ password_hash: string | null }>(
        "SELECT password_hash FROM users WHERE id = 'g-1'"
      );
      assert.equal(dstUser?.password_hash, null);

      const dstAtt = await dstClient.queryOne<{ file_data: Uint8Array | null }>(
        "SELECT file_data FROM request_attachments WHERE id = 'att-1'"
      );
      assert.ok(dstAtt?.file_data);
      assert.deepEqual(Buffer.from(dstAtt.file_data), legacyBytes);

      const dstTargets = await dstClient.queryOne<{ value: string }>(
        "SELECT value FROM app_meta WHERE key = 'success_targets_v1'"
      );
      assert.equal(dstTargets?.value, '{"timingCoverageTargetPct":92}');

      const dstMarker = await dstClient.queryOne<{ value: string }>(
        "SELECT value FROM app_meta WHERE key = 'migrated_from_sqlite_v1'"
      );
      assert.ok(dstMarker?.value);

      // Second run is safely idempotent
      await migrateSqliteToTargetDb({
        sqlitePath: srcPath,
        uploadsRoot: uploadsDir,
        targetDb: dstClient,
      });
      const reqCount = await dstClient.queryOne<{ count: number | string }>(
        "SELECT COUNT(*) AS count FROM requests"
      );
      assert.equal(Number(reqCount?.count ?? 0), 1);

      await dstClient.close();
    } finally {
      fs.rmSync(migDir, { recursive: true, force: true });
    }
  });
});
