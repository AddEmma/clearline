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
const { generateNextId, getDb, getDemoDb, isDemoUser } = await import(
  "../src/lib/db.ts"
);

after(() => {
  try {
    getDb().close();
  } catch {
    // ignore
  }
  try {
    getDemoDb().close();
  } catch {
    // ignore
  }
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

  it("isolates demo vs production SQLite databases and generates sequential IDs", () => {
    assert.equal(isDemoUser({ id: "demo-ops-rashida" }), true);
    assert.equal(isDemoUser({ id: "g-123456" }), false);

    const prodDb = getDb();
    const demoDb = getDemoDb();
    assert.notEqual(prodDb, demoDb);

    // Production DB starts empty (no SEED_DEMO_DATA)
    const prodCount = prodDb
      .prepare("SELECT COUNT(*) as c FROM requests")
      .get() as { c: number };
    assert.equal(prodCount.c, 0);

    // Demo DB is auto-seeded with sample requests
    const demoCount = demoDb
      .prepare("SELECT COUNT(*) as c FROM requests")
      .get() as { c: number };
    assert.ok(demoCount.c >= 10);

    // Sequential ID generation works cleanly per team prefix
    assert.equal(generateNextId(prodDb, "Ops"), "O1");
    assert.equal(generateNextId(prodDb, "Finance"), "F1");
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
});
