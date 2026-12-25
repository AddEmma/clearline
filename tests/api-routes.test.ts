import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

// Isolate DB strictly inside a temporary directory before importing app modules
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vitara-api-test-"));
process.env.DATA_DIR = tmpDataDir;
process.env.ALLOWED_EMAIL_DOMAIN = "vitara.ag";
delete process.env.SEED_DEMO_DATA;
delete process.env.ALLOW_PASSWORD_AUTH;
delete process.env.DATABASE_URL;
delete process.env.NOTIFICATION_WEBHOOK_URL;
delete process.env.BREVO_API_KEY;
delete process.env.RESEND_API_KEY;
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;

const { SESSION_COOKIE_NAME, createSession } = await import(
  "../src/lib/auth.ts"
);
const { closeAllDbs, getDb, getDemoDb } = await import("../src/lib/db.ts");
const requestsRoute = await import("../src/app/api/requests/route.ts");
const requestByIdRoute = await import("../src/app/api/requests/[id]/route.ts");
const withdrawRoute = await import(
  "../src/app/api/requests/[id]/withdraw/route.ts"
);
const attachmentsRoute = await import(
  "../src/app/api/requests/[id]/attachments/route.ts"
);
const attachmentByIdRoute = await import(
  "../src/app/api/requests/[id]/attachments/[attachmentId]/route.ts"
);
const messagesRoute = await import(
  "../src/app/api/requests/[id]/messages/route.ts"
);
const adminBackupRoute = await import("../src/app/api/admin/backup/route.ts");
const chatStartRoute = await import("../src/app/api/chat/start/route.ts");
const chatSendRoute = await import("../src/app/api/chat/send/route.ts");
const chatSubmitRoute = await import("../src/app/api/chat/submit/route.ts");
const userByIdRoute = await import("../src/app/api/users/[id]/route.ts");
const usersRoute = await import("../src/app/api/users/route.ts");
const registerRoute = await import("../src/app/api/auth/register/route.ts");
const loginRoute = await import("../src/app/api/auth/login/route.ts");
const demoAuthRoute = await import("../src/app/api/auth/demo/route.ts");
const resetRoute = await import("../src/app/api/reset/route.ts");
const targetsRoute = await import("../src/app/api/analytics/targets/route.ts");
const notificationsRoute = await import("../src/app/api/notifications/route.ts");
const { resetRateLimitsForTests } = await import("../src/lib/rateLimit.ts");
const {
  buildNotificationEmail,
  getActiveEmailProviderName,
  getEmailProviderOrder,
  parseFromAddress,
  resolveEmailRecipients,
} = await import("../src/lib/notifyEmail.ts");
const { getLlmProviderInfo } = await import("../src/lib/llm.ts");
const { shouldInvokeAiInChat } = await import("../src/lib/requestChat.ts");
const { getRequestById } = await import("../src/lib/queries.ts");

function setCookieToken(token: string | null) {
  const g = globalThis as unknown as {
    __TEST_COOKIES?: Record<string, string>;
  };
  g.__TEST_COOKIES = token ? { [SESSION_COOKIE_NAME]: token } : {};
}

function makeJsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

let reqOwnerToken = "";
let otherOpsToken = "";
let pmProdToken = "";
let stakeholderToken = "";
let demoPmToken = "";
let createdRequestId = "";

before(async () => {
  const db = await getDb();
  const now = new Date().toISOString();
  const insertUserSql = `
    INSERT INTO users (
      id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, NULL, ?, ?, NULL, 1, ?, ?)
  `;
  await db.execute(insertUserSql, ["u-ops-1", "ops1@vitara.ag", "Ops Owner", "requester", "Ops", now, now]);
  await db.execute(insertUserSql, ["u-ops-2", "ops2@vitara.ag", "Other Ops", "requester", "Ops", now, now]);
  await db.execute(insertUserSql, ["u-pm-1", "pm1@vitara.ag", "Prod PM", "product", "Product", now, now]);
  await db.execute(insertUserSql, ["u-stk-1", "stk1@vitara.ag", "Lead View", "stakeholder", "Leadership", now, now]);

  const demoDb = await getDemoDb();
  await demoDb.execute(
    `INSERT INTO users (
      id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, NULL, ?, ?, NULL, 1, ?, ?)`,
    ["demo-pm-1", "demo+pm@vitara.ag", "Demo PM", "product", "Product", now, now]
  );

  reqOwnerToken = (await createSession("u-ops-1")).token;
  otherOpsToken = (await createSession("u-ops-2")).token;
  pmProdToken = (await createSession("u-pm-1")).token;
  stakeholderToken = (await createSession("u-stk-1")).token;
  demoPmToken = (await createSession("demo-pm-1")).token;
});

after(async () => {
  setCookieToken(null);
  await closeAllDbs();
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
});

describe("API Route Integration Guards", () => {
  it("rejects unauthenticated GET /api/requests with 401", async () => {
    setCookieToken(null);
    const res = await requestsRoute.GET();
    assert.equal(res.status, 401);
  });

  it("allows requester POST /api/requests with minimal fields and blocks PM/Stakeholder", async () => {
    const payload = {
      requestType: "feature",
      title: "Batch print warehouse labels",
      problem: "Manual label creation takes several hours every Monday.",
      team: "Ops",
      requesterName: "Ops Owner",
      requesterId: "u-ops-1",
    };

    // Product Manager -> 403
    setCookieToken(pmProdToken);
    const pmRes = await requestsRoute.POST(
      makeJsonRequest("http://localhost/api/requests", "POST", payload)
    );
    assert.equal(pmRes.status, 403);

    // Stakeholder -> 403
    setCookieToken(stakeholderToken);
    const stkRes = await requestsRoute.POST(
      makeJsonRequest("http://localhost/api/requests", "POST", payload)
    );
    assert.equal(stkRes.status, 403);

    // Requester -> 201 (no featureDetails / requestedTimeline required)
    setCookieToken(reqOwnerToken);
    const okRes = await requestsRoute.POST(
      makeJsonRequest("http://localhost/api/requests", "POST", payload)
    );
    assert.equal(okRes.status, 201);
    const created = (await okRes.json()) as { id: string; status: string };
    assert.equal(created.status, "Submitted");
    assert.ok(created.id.startsWith("O"));
    createdRequestId = created.id;
  });

  it("blocks Product Team and Stakeholder from POST /api/chat/submit", async () => {
    const body = {
      submissionToken: "tok-12345678",
      personaId: "u-pm-1",
      personaName: "Prod PM",
      personaRole: "product",
      fields: {
        title: "AI drafted item",
        problem_statement: "Testing role block",
        requester_name: "Someone",
        department: "Ops",
      },
    };

    setCookieToken(pmProdToken);
    const pmRes = await chatSubmitRoute.POST(
      makeJsonRequest("http://localhost/api/chat/submit", "POST", body)
    );
    assert.equal(pmRes.status, 403);

    setCookieToken(stakeholderToken);
    const stkRes = await chatSubmitRoute.POST(
      makeJsonRequest("http://localhost/api/chat/submit", "POST", body)
    );
    assert.equal(stkRes.status, 403);
  });

  it("enforces role, Committed timing, and Next review rules on PATCH /api/requests/[id]", async () => {
    const ctx = { params: Promise.resolve({ id: createdRequestId }) };

    // Requester -> 403
    setCookieToken(reqOwnerToken);
    const reqRes = await requestByIdRoute.PATCH(
      makeJsonRequest(`http://localhost/api/requests/${createdRequestId}`, "PATCH", {
        actorRole: "requester",
        actorName: "Ops Owner",
        status: "Backlog",
        priority: "Normal",
        timingType: "not_estimated",
        nextReviewLabel: "Jan 2027 planning",
        complianceStatus: "none",
        complianceScreened: true,
        reason: "Trying to triage as requester.",
      }),
      ctx
    );
    assert.equal(reqRes.status, 403);

    // PM trying Committed on Backlog -> 400
    setCookieToken(pmProdToken);
    const committedRes = await requestByIdRoute.PATCH(
      makeJsonRequest(`http://localhost/api/requests/${createdRequestId}`, "PATCH", {
        actorRole: "product",
        actorName: "Prod PM",
        status: "Backlog",
        priority: "Normal",
        timingType: "committed",
        timingLabel: "15 Jan 2027",
        timingEndDate: "2027-01-15",
        complianceStatus: "none",
        complianceScreened: true,
        reason: "Invalid commitment on backlog.",
      }),
      ctx
    );
    assert.equal(committedRes.status, 400);

    // PM trying Not estimated with NO next review -> 400
    const blankReviewRes = await requestByIdRoute.PATCH(
      makeJsonRequest(`http://localhost/api/requests/${createdRequestId}`, "PATCH", {
        actorRole: "product",
        actorName: "Prod PM",
        status: "Backlog",
        priority: "Normal",
        timingType: "not_estimated",
        nextReviewLabel: "",
        nextReviewDate: "",
        complianceStatus: "none",
        complianceScreened: true,
        reason: "Leaving review blank.",
      }),
      ctx
    );
    assert.equal(blankReviewRes.status, 400);

    // PM providing valid Next review date -> 200
    const validRes = await requestByIdRoute.PATCH(
      makeJsonRequest(`http://localhost/api/requests/${createdRequestId}`, "PATCH", {
        actorRole: "product",
        actorName: "Prod PM",
        status: "Backlog",
        priority: "Normal",
        timingType: "not_estimated",
        nextReviewLabel: "",
        nextReviewDate: "2027-01-25",
        complianceStatus: "none",
        complianceScreened: true,
        reason: "Retained in backlog for January review.",
      }),
      ctx
    );
    assert.equal(validRes.status, 200);
    const updated = (await validRes.json()) as {
      status: string;
      nextReviewLabel: string;
      nextReviewDate: string;
    };
    assert.equal(updated.status, "Backlog");
    assert.equal(updated.nextReviewDate, "2027-01-25");
    assert.ok(updated.nextReviewLabel.includes("25 Jan 2027"));
  });

  it("scopes attachment uploads and withdrawal to owner while retaining history", async () => {
    const ctx = { params: Promise.resolve({ id: createdRequestId }) };

    // Non-owner teammate cannot upload attachment -> 403
    setCookieToken(otherOpsToken);
    const fd = new FormData();
    fd.append("files", new File(["hello"], "note.txt", { type: "text/plain" }));
    const nonOwnerAttRes = await attachmentsRoute.POST(
      new Request(`http://localhost/api/requests/${createdRequestId}/attachments`, {
        method: "POST",
        body: fd,
      }),
      ctx
    );
    assert.equal(nonOwnerAttRes.status, 403);

    // Non-owner cannot withdraw -> 403
    const nonOwnerWithdrawRes = await withdrawRoute.POST(
      makeJsonRequest(`http://localhost/api/requests/${createdRequestId}/withdraw`, "POST", {
        reason: "Trying to withdraw teammate request.",
      }),
      ctx
    );
    assert.equal(nonOwnerWithdrawRes.status, 403);

    // Owner withdraws -> 200 with retained history
    setCookieToken(reqOwnerToken);
    const okWithdrawRes = await withdrawRoute.POST(
      makeJsonRequest(`http://localhost/api/requests/${createdRequestId}/withdraw`, "POST", {
        reason: "No longer needed.",
      }),
      ctx
    );
    assert.equal(okWithdrawRes.status, 200);
    const withdrawn = (await okWithdrawRes.json()) as {
      status: string;
      updates: Array<{ actionType: string }>;
    };
    assert.equal(withdrawn.status, "Withdrawn");
    assert.ok(withdrawn.updates.some((u) => u.actionType === "withdrawn"));

    // Closed request rejects attachment uploads -> 400
    const fdClosed = new FormData();
    fdClosed.append("files", new File(["late"], "late.txt", { type: "text/plain" }));
    const closedAttRes = await attachmentsRoute.POST(
      new Request(`http://localhost/api/requests/${createdRequestId}/attachments`, {
        method: "POST",
        body: fdClosed,
      }),
      ctx
    );
    assert.equal(closedAttRes.status, 400);
  });

  it("blocks Demo PM from production user mutations and blocks production DB reset", async () => {
    setCookieToken(demoPmToken);
    const demoUserEdit = await userByIdRoute.PATCH(
      makeJsonRequest("http://localhost/api/users/u-ops-1", "PATCH", {
        isActive: false,
      }),
      { params: Promise.resolve({ id: "u-ops-1" }) }
    );
    assert.equal(demoUserEdit.status, 403);

    setCookieToken(pmProdToken);
    const prodReset = await resetRoute.POST();
    assert.equal(prodReset.status, 403);
  });

  it("persists PRD §8 success targets for Product Team only", async () => {
    setCookieToken(reqOwnerToken);
    const forbidden = await targetsRoute.PATCH(
      makeJsonRequest("http://localhost/api/analytics/targets", "PATCH", {
        timingCoverageTargetPct: 90,
        reasonCoverageTargetPct: 100,
        medianTriageTargetDays: 4,
        weeklyFollowupsBaseline: 15,
        weeklyFollowupsTarget: 3,
      })
    );
    assert.equal(forbidden.status, 403);

    setCookieToken(pmProdToken);
    const savedRes = await targetsRoute.PATCH(
      makeJsonRequest("http://localhost/api/analytics/targets", "PATCH", {
        timingCoverageTargetPct: 90,
        reasonCoverageTargetPct: 100,
        medianTriageTargetDays: 4,
        weeklyFollowupsBaseline: 15,
        weeklyFollowupsTarget: 3,
      })
    );
    assert.equal(savedRes.status, 200);

    setCookieToken(stakeholderToken);
    const readRes = await targetsRoute.GET();
    assert.equal(readRes.status, 200);
    const data = (await readRes.json()) as {
      targets: {
        timingCoverageTargetPct: number;
        weeklyFollowupsBaseline: number;
        weeklyFollowupsTarget: number;
      };
    };
    assert.equal(data.targets.timingCoverageTargetPct, 90);
    assert.equal(data.targets.weeklyFollowupsBaseline, 15);
    assert.equal(data.targets.weeklyFollowupsTarget, 3);
  });

  it("handles casual greetings without burning follow-ups and gives PMs Preview Mode copy", async () => {
    // Product Manager gets PM Preview greeting and "Hi" stays at 0 follow-ups
    setCookieToken(pmProdToken);
    const pmStartRes = await chatStartRoute.POST();
    assert.equal(pmStartRes.status, 201);
    const pmStartJson = (await pmStartRes.json()) as {
      ok: boolean;
      data: { conversationId: string; messages: Array<{ text: string }> };
    };
    assert.equal(pmStartJson.ok, true);
    assert.match(pmStartJson.data.messages[0].text, /Preview Mode/i);
    assert.doesNotMatch(
      pmStartJson.data.messages[0].text,
      /Tell me the feature request you'd like to submit/i
    );

    const pmHiRes = await chatSendRoute.POST(
      makeJsonRequest("http://localhost/api/chat/send", "POST", {
        conversationId: pmStartJson.data.conversationId,
        clientMessageId: "msg-pm-hi-0001",
        text: "Hi",
      })
    );
    assert.equal(pmHiRes.status, 200);
    const pmHiJson = (await pmHiRes.json()) as {
      ok: boolean;
      data: { state: string; questionsAsked: number; message: string };
    };
    assert.equal(pmHiJson.data.state, "asking");
    assert.equal(pmHiJson.data.questionsAsked, 0);
    assert.match(pmHiJson.data.message, /Preview Mode/i);
    assert.doesNotMatch(pmHiJson.data.message, /Who needs this request/i);

    // Requester saying "Hi" also stays at 0 follow-ups and does not treat "Hi" as a request
    setCookieToken(reqOwnerToken);
    const reqStartRes = await chatStartRoute.POST();
    assert.equal(reqStartRes.status, 201);
    const reqStartJson = (await reqStartRes.json()) as {
      ok: boolean;
      data: { conversationId: string; messages: Array<{ text: string }> };
    };
    const reqHiRes = await chatSendRoute.POST(
      makeJsonRequest("http://localhost/api/chat/send", "POST", {
        conversationId: reqStartJson.data.conversationId,
        clientMessageId: "msg-req-hi-0001",
        text: "Hi",
      })
    );
    assert.equal(reqHiRes.status, 200);
    const reqHiJson = (await reqHiRes.json()) as {
      ok: boolean;
      data: { state: string; questionsAsked: number; message: string };
    };
    assert.equal(reqHiJson.data.state, "asking");
    assert.equal(reqHiJson.data.questionsAsked, 0);
    assert.doesNotMatch(reqHiJson.data.message, /Who needs this request/i);
  });

  it("persists requester-only email notification preference and resolves only requesters", async () => {
    // Product Team does not receive email notifications or expose email controls
    setCookieToken(pmProdToken);
    const pmGetRes = await notificationsRoute.GET();
    assert.equal(pmGetRes.status, 200);
    const pmInitialJson = (await pmGetRes.json()) as {
      emailConfigured: boolean;
      emailNotificationsEnabled: boolean;
    };
    assert.equal(pmInitialJson.emailConfigured, false);
    assert.equal(pmInitialJson.emailNotificationsEnabled, false);

    const pmPatchRes = await notificationsRoute.PATCH(
      makeJsonRequest("http://localhost/api/notifications", "PATCH", {
        emailNotificationsEnabled: false,
      })
    );
    assert.equal(pmPatchRes.status, 403);

    // Fetch created request record for recipient/template checks
    const reqRecord = await getRequestById(createdRequestId, await getDb());
    assert.ok(reqRecord);

    // submitted / withdrawn never email Product Team (in-app only)
    assert.equal(
      (
        await resolveEmailRecipients({
          eventType: "submitted",
          request: reqRecord,
          actorUserId: "u-ops-1",
        })
      ).length,
      0
    );
    assert.equal(
      (
        await resolveEmailRecipients({
          eventType: "withdrawn",
          request: reqRecord,
          actorUserId: "u-ops-1",
        })
      ).length,
      0
    );

    // Requester has email notifications enabled by default, Resend key unset -> emailConfigured: false
    setCookieToken(reqOwnerToken);
    const getInitialRes = await notificationsRoute.GET();
    assert.equal(getInitialRes.status, 200);
    const initialJson = (await getInitialRes.json()) as {
      emailConfigured: boolean;
      emailNotificationsEnabled: boolean;
    };
    assert.equal(initialJson.emailConfigured, false);
    assert.equal(initialJson.emailNotificationsEnabled, true);

    // On updated/declined/live -> opted-in requester (actor excluded)
    const requesterRecipients = await resolveEmailRecipients({
      eventType: "live",
      request: reqRecord,
      actorUserId: "u-pm-1",
    });
    assert.deepEqual(
      requesterRecipients.map((r) => r.id),
      ["u-ops-1"]
    );
    const declinedRecipients = await resolveEmailRecipients({
      eventType: "declined",
      request: reqRecord,
      actorUserId: "u-pm-1",
    });
    assert.deepEqual(
      declinedRecipients.map((r) => r.id),
      ["u-ops-1"]
    );
    const actorSelfExcluded = await resolveEmailRecipients({
      eventType: "updated",
      request: reqRecord,
      actorUserId: "u-ops-1",
    });
    assert.equal(actorSelfExcluded.length, 0);

    // Turn off email notifications for requester -> persists in SQLite and excludes requester
    const muteRes = await notificationsRoute.PATCH(
      makeJsonRequest("http://localhost/api/notifications", "PATCH", {
        emailNotificationsEnabled: false,
      })
    );
    assert.equal(muteRes.status, 200);
    const muteJson = (await muteRes.json()) as {
      emailNotificationsEnabled: boolean;
    };
    assert.equal(muteJson.emailNotificationsEnabled, false);

    assert.equal(
      (
        await resolveEmailRecipients({
          eventType: "updated",
          request: reqRecord,
          actorUserId: "u-pm-1",
        })
      ).length,
      0
    );

    // Re-enable email notifications for requester and confirm persistence on GET
    const unmuteRes = await notificationsRoute.PATCH(
      makeJsonRequest("http://localhost/api/notifications", "PATCH", {
        emailNotificationsEnabled: true,
      })
    );
    assert.equal(unmuteRes.status, 200);
    const getAfterRes = await notificationsRoute.GET();
    const afterJson = (await getAfterRes.json()) as {
      emailNotificationsEnabled: boolean;
    };
    assert.equal(afterJson.emailNotificationsEnabled, true);

    // Email builder escapes HTML and includes direct link
    const email = buildNotificationEmail({
      eventType: "updated",
      request: {
        ...reqRecord,
        title: `Report <script>alert("xss")</script>`,
      },
      actorName: "Prod PM",
      summary: `Moved to <b>Planned</b> & confirmed`,
      recipientName: "Ops Owner",
      appBaseUrl: "https://requests.vitara.ag",
    });
    assert.ok(email.subject.includes(reqRecord.id));
    assert.ok(email.html.includes(`https://requests.vitara.ag/?request=${encodeURIComponent(reqRecord.id)}`));
    assert.ok(!email.html.includes("<script>"));
    assert.ok(email.html.includes("&lt;script&gt;"));
    assert.ok(email.html.includes("&lt;b&gt;Planned&lt;/b&gt; &amp; confirmed"));
    assert.ok(email.text.includes(`https://requests.vitara.ag/?request=${encodeURIComponent(reqRecord.id)}`));
  });

  it("guards POST /api/notifications test email endpoint properly", async () => {
    setCookieToken(null);
    const unauthRes = await notificationsRoute.POST();
    assert.equal(unauthRes.status, 401);

    setCookieToken(pmProdToken);
    const pmRes = await notificationsRoute.POST();
    assert.equal(pmRes.status, 403);

    setCookieToken(stakeholderToken);
    const stkRes = await notificationsRoute.POST();
    assert.equal(stkRes.status, 403);

    setCookieToken(demoPmToken);
    const demoRes = await notificationsRoute.POST();
    assert.equal(demoRes.status, 403);

    setCookieToken(reqOwnerToken);
    const missingKeyRes = await notificationsRoute.POST();
    assert.equal(missingKeyRes.status, 400);
  });

  it("blocks /api/auth/register and /api/auth/login by default and prevents enumeration when enabled", async () => {
    delete process.env.ALLOW_PASSWORD_AUTH;
    resetRateLimitsForTests();

    const regDisabled = await registerRoute.POST(
      makeJsonRequest("http://localhost/api/auth/register", "POST", {
        name: "Outside User",
        email: "attacker@vitara.ag",
        password: "Password123!",
        team: "Ops",
      })
    );
    assert.equal(regDisabled.status, 403);

    const loginDisabled = await loginRoute.POST(
      makeJsonRequest("http://localhost/api/auth/login", "POST", {
        email: "ops1@vitara.ag",
        password: "Password123!",
      })
    );
    assert.equal(loginDisabled.status, 403);

    // Enable temporarily to verify generic error & rate limiting
    process.env.ALLOW_PASSWORD_AUTH = "true";
    try {
      // Admin email registration is still blocked
      const adminReg = await registerRoute.POST(
        makeJsonRequest("http://localhost/api/auth/register", "POST", {
          name: "Fake Admin",
          email: "benjamina@vitara.ag",
          password: "Password123!",
          team: "Ops",
        })
      );
      assert.equal(adminReg.status, 403);

      // Existing Google-only account returns identical error to nonexistent account
      const googleOnlyLogin = await loginRoute.POST(
        makeJsonRequest("http://localhost/api/auth/login", "POST", {
          email: "ops1@vitara.ag",
          password: "Password123!",
        })
      );
      assert.equal(googleOnlyLogin.status, 401);
      const googleOnlyJson = (await googleOnlyLogin.json()) as { error: string };
      assert.equal(googleOnlyJson.error, "Invalid email or password.");

      // Rate limit kicks in after 10 attempts (we already made 1)
      let lastStatus = 0;
      for (let i = 0; i < 10; i += 1) {
        const res = await loginRoute.POST(
          makeJsonRequest("http://localhost/api/auth/login", "POST", {
            email: "nobody@vitara.ag",
            password: "Password123!",
          })
        );
        lastStatus = res.status;
      }
      assert.equal(lastStatus, 429);
    } finally {
      delete process.env.ALLOW_PASSWORD_AUTH;
      resetRateLimitsForTests();
    }
  });

  it("isolates Demo users and sessions strictly inside the Demo DB", async () => {
    resetRateLimitsForTests();
    const prodDb = await getDb();
    const beforeUsers = Number(
      (await prodDb.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM users"))?.c ?? 0
    );
    const beforeSessions = Number(
      (await prodDb.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM sessions"))?.c ?? 0
    );

    const demoRes = await demoAuthRoute.POST(
      makeJsonRequest("http://localhost/api/auth/demo", "POST", {
        name: "Sandbox Tester",
        team: "Product",
        role: "product",
      })
    );
    assert.equal(demoRes.status, 200);
    const setCookie = demoRes.headers.get("set-cookie") ?? "";
    const match = setCookie.match(/cl_session=([^;]+)/);
    assert.ok(match && match[1].startsWith("demo_"));

    const afterUsers = Number(
      (await prodDb.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM users"))?.c ?? 0
    );
    const afterSessions = Number(
      (await prodDb.queryOne<{ c: number | string }>("SELECT COUNT(*) as c FROM sessions"))?.c ?? 0
    );
    assert.equal(afterUsers, beforeUsers);
    assert.equal(afterSessions, beforeSessions);

    // Demo session works with /api/requests and /api/users against Demo DB
    setCookieToken(match[1]);
    const reqListRes = await requestsRoute.GET();
    assert.equal(reqListRes.status, 200);
    const usersRes = await usersRoute.GET();
    assert.equal(usersRes.status, 200);
    const usersJson = (await usersRes.json()) as {
      users: Array<{ id: string }>;
    };
    assert.ok(usersJson.users.every((u) => u.id.startsWith("demo-")));
    resetRateLimitsForTests();
  });

  it("rejects spoofed attachment content and accepts valid magic bytes", async () => {
    resetRateLimitsForTests();
    setCookieToken(reqOwnerToken);
    const createRes = await requestsRoute.POST(
      makeJsonRequest("http://localhost/api/requests", "POST", {
        requestType: "feature",
        title: "Upload test request",
        problem: "Verify attachment content magic-byte validation works.",
        team: "Ops",
        requesterName: "Ops Owner",
        requesterId: "u-ops-1",
      })
    );
    assert.equal(createRes.status, 201);
    const newReq = (await createRes.json()) as { id: string };
    const ctx = { params: Promise.resolve({ id: newReq.id }) };

    // Spoofed PNG (plain text bytes) -> 400
    const spoofFd = new FormData();
    spoofFd.append(
      "files",
      new File(["not a real png"], "spoof.png", { type: "image/png" })
    );
    const spoofRes = await attachmentsRoute.POST(
      new Request(`http://localhost/api/requests/${newReq.id}/attachments`, {
        method: "POST",
        body: spoofFd,
      }),
      ctx
    );
    assert.equal(spoofRes.status, 400);

    // HTML disguised as TXT -> 400
    const htmlFd = new FormData();
    htmlFd.append(
      "files",
      new File(["<!DOCTYPE html><html><body>hi</body></html>"], "note.txt", {
        type: "text/plain",
      })
    );
    const htmlRes = await attachmentsRoute.POST(
      new Request(`http://localhost/api/requests/${newReq.id}/attachments`, {
        method: "POST",
        body: htmlFd,
      }),
      ctx
    );
    assert.equal(htmlRes.status, 400);

    // Valid TXT + valid PNG -> 201
    const validPngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validFd = new FormData();
    validFd.append(
      "files",
      new File(["Valid plain text note"], "valid.txt", { type: "text/plain" })
    );
    validFd.append(
      "files",
      new File([validPngBytes], "valid.png", { type: "image/png" })
    );
    const validRes = await attachmentsRoute.POST(
      new Request(`http://localhost/api/requests/${newReq.id}/attachments`, {
        method: "POST",
        body: validFd,
      }),
      ctx
    );
    assert.equal(validRes.status, 201);
    const validJson = (await validRes.json()) as {
      attachments: Array<{ id: string; fileName: string }>;
    };
    const pngAtt = validJson.attachments.find((a) => a.fileName === "valid.png");
    assert.ok(pngAtt);

    // Confirm attachment bytes are stored inside DB and served identically
    const db = await getDb();
    const storedRow = await db.queryOne<{
      stored_path: string;
      file_data: Buffer | Uint8Array | null;
    }>(
      "SELECT stored_path, file_data FROM request_attachments WHERE id = ?",
      [pngAtt.id]
    );
    assert.ok(storedRow?.stored_path.startsWith("db:"));
    assert.ok(storedRow?.file_data);
    assert.deepEqual(Buffer.from(storedRow.file_data), Buffer.from(validPngBytes));

    const dlRes = await attachmentByIdRoute.GET(
      new Request(
        `http://localhost/api/requests/${newReq.id}/attachments/${pngAtt.id}`
      ),
      { params: Promise.resolve({ id: newReq.id, attachmentId: pngAtt.id }) }
    );
    assert.equal(dlRes.status, 200);
    const dlBytes = new Uint8Array(await dlRes.arrayBuffer());
    assert.deepEqual(dlBytes, validPngBytes);
  });

  it("exports Product-only JSON/CSV backups without credentials and escapes CSV formulas", async () => {
    resetRateLimitsForTests();

    // Unauthenticated -> 401
    setCookieToken(null);
    const unauthRes = await adminBackupRoute.GET(
      new Request("http://localhost/api/admin/backup?format=json")
    );
    assert.equal(unauthRes.status, 401);

    // Requester -> 403
    setCookieToken(reqOwnerToken);
    const reqRes = await adminBackupRoute.GET(
      new Request("http://localhost/api/admin/backup?format=json")
    );
    assert.equal(reqRes.status, 403);

    // Stakeholder -> 403
    setCookieToken(stakeholderToken);
    const stkRes = await adminBackupRoute.GET(
      new Request("http://localhost/api/admin/backup?format=json")
    );
    assert.equal(stkRes.status, 403);

    // Create a request with a formula-like title to test CSV injection escaping
    setCookieToken(reqOwnerToken);
    const formulaCreate = await requestsRoute.POST(
      makeJsonRequest("http://localhost/api/requests", "POST", {
        requestType: "feature",
        title: "=SUM(A1:A10)",
        problem: "Testing CSV formula-injection neutralization on backup export.",
        team: "Ops",
        requesterName: "Ops Owner",
        requesterId: "u-ops-1",
      })
    );
    assert.equal(formulaCreate.status, 201);

    // Product Team JSON backup -> 200, excludes password_hash / google_sub / sessions
    setCookieToken(pmProdToken);
    const jsonRes = await adminBackupRoute.GET(
      new Request("http://localhost/api/admin/backup?format=json")
    );
    assert.equal(jsonRes.status, 200);
    const jsonText = await jsonRes.text();
    assert.ok(!jsonText.includes('"password_hash"'));
    assert.ok(!jsonText.includes('"google_sub"'));
    const backup = JSON.parse(jsonText) as {
      workspace: string;
      databaseEngine: string;
      requests: Array<{ title: string }>;
      users: Array<Record<string, unknown>>;
    };
    assert.equal(backup.workspace, "production");
    assert.equal(backup.databaseEngine, "sqlite");
    assert.ok(backup.requests.length >= 2);
    assert.ok(backup.users.length >= 4);
    assert.ok(
      backup.users.every((u) => !("password_hash" in u) && !("google_sub" in u))
    );
    assert.equal("sessions" in backup, false);

    // Product Team CSV export -> 200, formula neutralized with leading single quote
    const csvRes = await adminBackupRoute.GET(
      new Request("http://localhost/api/admin/backup?format=csv")
    );
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes("'=SUM(A1:A10)"));
    assert.ok(!csvText.includes(",=SUM(A1:A10)"));
  });

  it("prefers Resend HTTPS first in auto email mode and links follow-up emails to chat tab", async () => {
    const prevResend = process.env.RESEND_API_KEY;
    const prevUser = process.env.SMTP_USER;
    const prevPass = process.env.SMTP_PASS;
    const prevMode = process.env.EMAIL_PROVIDER;
    try {
      delete process.env.EMAIL_PROVIDER;
      process.env.RESEND_API_KEY = "re_test_key";
      process.env.SMTP_USER = "ops@vitara.ag";
      process.env.SMTP_PASS = "app-pass";
      assert.deepEqual(getEmailProviderOrder(), ["resend", "smtp"]);

      process.env.EMAIL_PROVIDER = "smtp";
      assert.deepEqual(getEmailProviderOrder(), ["smtp", "resend"]);

      process.env.EMAIL_PROVIDER = "resend";
      assert.deepEqual(getEmailProviderOrder(), ["resend"]);

      const reqRecord = await getRequestById(createdRequestId);
      assert.ok(reqRecord);
      const email = buildNotificationEmail({
        eventType: "followup",
        request: reqRecord,
        actorName: "Prod PM",
        summary: "Please attach the current label template.",
        recipientName: "Ops Owner",
        appBaseUrl: "https://tracker.vitara.ag",
      });
      assert.ok(email.html.includes(`/?request=${createdRequestId}&amp;tab=chat`));
      assert.ok(email.text.includes(`/?request=${createdRequestId}&tab=chat`));
      assert.ok(email.subject.includes("Follow-up on"));
    } finally {
      if (prevResend === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResend;
      if (prevUser === undefined) delete process.env.SMTP_USER;
      else process.env.SMTP_USER = prevUser;
      if (prevPass === undefined) delete process.env.SMTP_PASS;
      else process.env.SMTP_PASS = prevPass;
      if (prevMode === undefined) delete process.env.EMAIL_PROVIDER;
      else process.env.EMAIL_PROVIDER = prevMode;
    }
  });

  it("detects multi-provider LLM configuration cleanly", () => {
    const prevNeonUrl = process.env.NEON_AI_GATEWAY_BASE_URL;
    const prevNeonTok = process.env.NEON_AI_GATEWAY_TOKEN;
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevOpenRouter = process.env.OPENROUTER_API_KEY;
    const prevOpenAi = process.env.OPENAI_API_KEY;
    const prevProv = process.env.AI_PROVIDER;
    try {
      delete process.env.AI_PROVIDER;
      delete process.env.NEON_AI_GATEWAY_BASE_URL;
      delete process.env.NEON_AI_GATEWAY_TOKEN;
      delete process.env.GEMINI_API_KEY;
      delete process.env.OPENROUTER_API_KEY;
      delete process.env.OPENAI_API_KEY;
      assert.equal(getLlmProviderInfo().configured, false);
      assert.equal(getLlmProviderInfo().provider, "local_fallback");

      process.env.OPENAI_API_KEY = "sk-test";
      assert.equal(getLlmProviderInfo().provider, "openai");

      process.env.OPENROUTER_API_KEY = "or-test";
      assert.equal(getLlmProviderInfo().provider, "openrouter");

      process.env.NEON_AI_GATEWAY_BASE_URL = "https://gw.neon.tech";
      process.env.NEON_AI_GATEWAY_TOKEN = "nt_test";
      assert.equal(getLlmProviderInfo().provider, "neon");
      assert.equal(getLlmProviderInfo().configured, true);

      process.env.GEMINI_API_KEY = "gem-test";
      assert.equal(getLlmProviderInfo().provider, "gemini");
      assert.equal(getLlmProviderInfo().model, "gemini-3.5-flash-lite");
      assert.equal(getLlmProviderInfo().configured, true);
    } finally {
      if (prevNeonUrl === undefined) delete process.env.NEON_AI_GATEWAY_BASE_URL;
      else process.env.NEON_AI_GATEWAY_BASE_URL = prevNeonUrl;
      if (prevNeonTok === undefined) delete process.env.NEON_AI_GATEWAY_TOKEN;
      else process.env.NEON_AI_GATEWAY_TOKEN = prevNeonTok;
      if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGemini;
      if (prevOpenRouter === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = prevOpenRouter;
      if (prevOpenAi === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = prevOpenAi;
      if (prevProv === undefined) delete process.env.AI_PROVIDER;
      else process.env.AI_PROVIDER = prevProv;
    }
  });

  it("handles gibberish, status lookups, and existing-request comparison in AI Assistant", async () => {
    resetRateLimitsForTests();
    setCookieToken(reqOwnerToken);

    const startRes = await chatStartRoute.POST();
    assert.equal(startRes.status, 201);
    const startJson = (await startRes.json()) as {
      ok: boolean;
      data: { conversationId: string };
    };
    const convId = startJson.data.conversationId;

    // 1. Gibberish input should ask for clarification, NOT draft a request
    const gibRes = await chatSendRoute.POST(
      makeJsonRequest("http://localhost/api/chat/send", "POST", {
        conversationId: convId,
        clientMessageId: "gibmsg001",
        text: "zzzzqxvbnm",
        personaId: "u-ops-1",
        personaName: "Ops Owner",
        personaTeam: "Ops",
        personaRole: "requester",
      })
    );
    assert.equal(gibRes.status, 200);
    const gibJson = (await gibRes.json()) as {
      data: { state: string; intent?: string; summary: unknown };
    };
    assert.equal(gibJson.data.state, "asking");
    assert.equal(gibJson.data.intent, "clarify_input");
    assert.equal(gibJson.data.summary, null);

    // 2. Status lookup should return grounded info & card metadata for existing request
    const statusRes = await chatSendRoute.POST(
      makeJsonRequest("http://localhost/api/chat/send", "POST", {
        conversationId: convId,
        clientMessageId: "statmsg01",
        text: `What is the status of ${createdRequestId}?`,
        personaId: "u-ops-1",
        personaName: "Ops Owner",
        personaTeam: "Ops",
        personaRole: "requester",
      })
    );
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      data: {
        state: string;
        intent?: string;
        message: string;
        similarRequests?: Array<{
          id: string;
          team?: string;
          latestUpdateSummary?: string;
        }>;
      };
    };
    assert.equal(statusJson.data.intent, "status_update");
    assert.ok(statusJson.data.message.includes(createdRequestId));
    assert.ok(
      statusJson.data.similarRequests?.some(
        (m) =>
          m.id === createdRequestId &&
          m.team === "Ops" &&
          typeof m.latestUpdateSummary === "string"
      )
    );
    assert.ok(
      statusJson.data.similarRequests?.every((m) => m.team === "Ops")
    );

    // 3. Similar new feature idea triggers same / connected / different comparison
    const cmpRes = await chatSendRoute.POST(
      makeJsonRequest("http://localhost/api/chat/send", "POST", {
        conversationId: convId,
        clientMessageId: "cmpmsg001",
        text: "We need to batch print warehouse labels faster every Monday morning because manual printing takes hours.",
        personaId: "u-ops-1",
        personaName: "Ops Owner",
        personaTeam: "Ops",
        personaRole: "requester",
      })
    );
    assert.equal(cmpRes.status, 200);
    const cmpJson = (await cmpRes.json()) as {
      data: {
        state: string;
        intent?: string;
        quickReplies?: string[];
        similarRequests?: Array<{ id: string }>;
      };
    };
    assert.equal(cmpJson.data.state, "asking");
    assert.equal(cmpJson.data.intent, "compare_existing");
    assert.ok(cmpJson.data.quickReplies?.includes("It's the same request"));
    assert.ok(
      cmpJson.data.quickReplies?.includes("It's connected to an existing request")
    );
    assert.ok(
      cmpJson.data.similarRequests?.some((m) => m.id === createdRequestId)
    );

    // 4. Confirming "connected" links related_request_id on the drafted summary
    const connRes = await chatSendRoute.POST(
      makeJsonRequest("http://localhost/api/chat/send", "POST", {
        conversationId: convId,
        clientMessageId: "connmsg01",
        text: "It's connected to an existing request",
        personaId: "u-ops-1",
        personaName: "Ops Owner",
        personaTeam: "Ops",
        personaRole: "requester",
      })
    );
    assert.equal(connRes.status, 200);
    const connJson = (await connRes.json()) as {
      data: {
        state: string;
        summary?: { related_request_id?: string };
      };
    };
    assert.equal(connJson.data.state, "ready_for_review");
    assert.equal(connJson.data.summary?.related_request_id, createdRequestId);
  });

  it("supports tripartite group chat follow-ups, doc uploads, auto-resolution, and AI replies", async () => {
    resetRateLimitsForTests();
    setCookieToken(reqOwnerToken);
    const createRes = await requestsRoute.POST(
      makeJsonRequest("http://localhost/api/requests", "POST", {
        requestType: "feature",
        title: "Group chat workflow test",
        problem: "Verify tripartite chat with requester, engineering, and AI.",
        team: "Ops",
        requesterName: "Ops Owner",
        requesterId: "u-ops-1",
      })
    );
    assert.equal(createRes.status, 201);
    const reqObj = (await createRes.json()) as { id: string };
    const ctx = { params: Promise.resolve({ id: reqObj.id }) };

    // Stakeholder cannot post
    setCookieToken(stakeholderToken);
    const stkPost = await messagesRoute.POST(
      makeJsonRequest(`http://localhost/api/requests/${reqObj.id}/messages`, "POST", {
        body: "Trying to post as stakeholder",
      }),
      ctx
    );
    assert.equal(stkPost.status, 403);

    // Engineering/Product posts follow-up requesting a document
    setCookieToken(pmProdToken);
    const followUpRes = await messagesRoute.POST(
      makeJsonRequest(`http://localhost/api/requests/${reqObj.id}/messages`, "POST", {
        body: "Please share a sample spec sheet before we start scoping.",
        actionRequired: true,
      }),
      ctx
    );
    assert.equal(followUpRes.status, 201);
    const followUpJson = (await followUpRes.json()) as {
      createdMessage: { actionRequired: boolean; senderRole: string };
      request: { pendingFollowUpCount: number; messageCount: number };
    };
    assert.equal(followUpJson.createdMessage.senderRole, "engineering");
    assert.equal(followUpJson.createdMessage.actionRequired, true);
    assert.equal(followUpJson.request.pendingFollowUpCount, 1);

    // Requester replies with a document attachment + @ai mention -> resolves follow-up AND triggers AI reply
    setCookieToken(reqOwnerToken);
    const fd = new FormData();
    fd.append("body", "Attached the sample spec sheet. @ai please summarize.");
    fd.append(
      "files",
      new File(["Sample spec document contents"], "spec-sheet.txt", {
        type: "text/plain",
      })
    );
    const replyRes = await messagesRoute.POST(
      new Request(`http://localhost/api/requests/${reqObj.id}/messages`, {
        method: "POST",
        body: fd,
      }),
      ctx
    );
    assert.equal(replyRes.status, 201);
    const replyJson = (await replyRes.json()) as {
      createdMessage: {
        senderRole: string;
        messageType: string;
        attachments: Array<{ fileName: string }>;
      };
      aiMessage: { senderRole: string; senderName: string; body: string } | null;
      request: { pendingFollowUpCount: number; messageCount: number };
    };
    assert.equal(replyJson.createdMessage.senderRole, "requester");
    assert.equal(replyJson.createdMessage.messageType, "follow_up_response");
    assert.equal(replyJson.createdMessage.attachments[0]?.fileName, "spec-sheet.txt");
    assert.ok(replyJson.aiMessage);
    assert.equal(replyJson.aiMessage?.senderRole, "ai");
    assert.equal(replyJson.aiMessage?.senderName, "Vitara AI");
    assert.ok(replyJson.aiMessage?.body.includes(reqObj.id));
    assert.equal(replyJson.request.pendingFollowUpCount, 0);
    assert.equal(replyJson.request.messageCount, 3);

    // @VitaraAI mention regex matches full handle
    assert.equal(shouldInvokeAiInChat("@VitaraAI please check"), true);
    assert.equal(shouldInvokeAiInChat("@ai status?"), true);
    assert.equal(shouldInvokeAiInChat("@Engineering update?"), false);

    // GET returns mentionable participants scoped to workspace (no demo users, no self)
    const listRes = await messagesRoute.GET(
      new Request(`http://localhost/api/requests/${reqObj.id}/messages`),
      ctx
    );
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      participants: Array<{
        id: string;
        mention: string;
        label: string;
        role: string;
      }>;
    };
    assert.ok(listJson.participants.some((p) => p.mention === "VitaraAI" && p.role === "ai"));
    assert.ok(listJson.participants.some((p) => p.mention === "Engineering" && p.role === "engineering"));
    assert.ok(!listJson.participants.some((p) => p.id === "u-ops-1"));
    assert.ok(listJson.participants.some((p) => p.id === "u-pm-1" && p.role === "engineering"));
    assert.ok(listJson.participants.every((p) => !p.id.startsWith("demo-")));

    // As Product Team member, self (u-pm-1) is excluded while requester (u-ops-1) is included
    setCookieToken(pmProdToken);
    const pmListRes = await messagesRoute.GET(
      new Request(`http://localhost/api/requests/${reqObj.id}/messages`),
      ctx
    );
    assert.equal(pmListRes.status, 200);
    const pmListJson = (await pmListRes.json()) as {
      participants: Array<{ id: string; mention: string; role: string }>;
    };
    assert.ok(pmListJson.participants.some((p) => p.mention === "VitaraAI" && p.role === "ai"));
    assert.ok(pmListJson.participants.some((p) => p.mention === "Engineering" && p.role === "engineering"));
    assert.ok(!pmListJson.participants.some((p) => p.id === "u-pm-1"));
    assert.ok(pmListJson.participants.some((p) => p.id === "u-ops-1" && p.role === "requester"));
    setCookieToken(reqOwnerToken);

    // Two-step send: Step 1 saves user message immediately with skipAi: true
    const step1Res = await messagesRoute.POST(
      makeJsonRequest(`http://localhost/api/requests/${reqObj.id}/messages`, "POST", {
        body: "@VitaraAI what is the status?",
        skipAi: true,
      }),
      ctx
    );
    assert.equal(step1Res.status, 201);
    const step1Json = (await step1Res.json()) as {
      createdMessage: { body: string } | null;
      aiMessage: { id: string } | null;
      request: { messageCount: number };
    };
    assert.ok(step1Json.createdMessage);
    assert.equal(step1Json.aiMessage, null);
    assert.equal(step1Json.request.messageCount, 4);

    // Step 2 invokes AI separately using triggerMessage and empty body
    const step2Res = await messagesRoute.POST(
      makeJsonRequest(`http://localhost/api/requests/${reqObj.id}/messages`, "POST", {
        body: "",
        invokeAi: true,
        triggerMessage: "@VitaraAI what is the status?",
      }),
      ctx
    );
    assert.equal(step2Res.status, 201);
    const step2Json = (await step2Res.json()) as {
      createdMessage: { id: string } | null;
      aiMessage: { senderRole: string; messageType: string; body: string } | null;
      request: { messageCount: number };
    };
    assert.equal(step2Json.createdMessage, null);
    assert.ok(step2Json.aiMessage);
    assert.equal(step2Json.aiMessage?.senderRole, "ai");
    assert.equal(step2Json.aiMessage?.messageType, "message");
    assert.ok(step2Json.aiMessage?.body.includes(reqObj.id));
    assert.equal(step2Json.request.messageCount, 5);
  });

  it("parses sender addresses and prefers Brevo HTTPS when configured", () => {
    assert.deepEqual(
      parseFromAddress("Vitara Request Tracker <emmanuel@vitara.ag>"),
      { name: "Vitara Request Tracker", email: "emmanuel@vitara.ag" }
    );
    assert.deepEqual(parseFromAddress("emmanuel@vitara.ag"), {
      name: "Vitara Request Tracker",
      email: "emmanuel@vitara.ag",
    });

    const prevBrevo = process.env.BREVO_API_KEY;
    const prevResend = process.env.RESEND_API_KEY;
    const prevMode = process.env.EMAIL_PROVIDER;
    try {
      delete process.env.EMAIL_PROVIDER;
      process.env.BREVO_API_KEY = "xkeysib-test";
      process.env.RESEND_API_KEY = "re_test";
      assert.deepEqual(getEmailProviderOrder(), ["brevo", "resend"]);
      assert.equal(getActiveEmailProviderName(), "Brevo (HTTPS)");
    } finally {
      if (prevBrevo === undefined) delete process.env.BREVO_API_KEY;
      else process.env.BREVO_API_KEY = prevBrevo;
      if (prevResend === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResend;
      if (prevMode === undefined) delete process.env.EMAIL_PROVIDER;
      else process.env.EMAIL_PROVIDER = prevMode;
    }
  });
});
