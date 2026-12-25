import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser, isDemoUser } from "@/lib/db";
import { getAllRequestsData } from "@/lib/queries";
import { checkRateLimit } from "@/lib/rateLimit";
import { getTodayIso } from "@/lib/rules";

export const dynamic = "force-dynamic";

function escapeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? "" : String(raw);
  const trimmedStart = str.trimStart();
  const neutralized =
    trimmedStart.length > 0 &&
    (trimmedStart.startsWith("=") ||
      trimmedStart.startsWith("+") ||
      trimmedStart.startsWith("-") ||
      trimmedStart.startsWith("@") ||
      str.startsWith("\t") ||
      str.startsWith("\r"))
      ? `'${str}`
      : str;

  if (
    neutralized.includes(",") ||
    neutralized.includes('"') ||
    neutralized.includes("\n") ||
    neutralized.includes("\r")
  ) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    if (user.role !== "product") {
      return NextResponse.json(
        { error: "Only Product Team members can download workspace backups." },
        { status: 403 }
      );
    }

    const limit = checkRateLimit(request, {
      bucket: `admin:backup:${user.id}`,
      max: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.ok) {
      return NextResponse.json(
        { error: "Too many backup requests. Please wait a moment and try again." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }

    const url = new URL(request.url);
    const format = url.searchParams.get("format") === "csv" ? "csv" : "json";
    const workspace = isDemoUser(user) ? "demo" : "production";
    const today = getTodayIso();
    const db = await getDbForUser(user);

    const { requests } = await getAllRequestsData(db);

    if (format === "csv") {
      const headers = [
        "id",
        "title",
        "request_type",
        "team",
        "requester_name",
        "status",
        "dev_stage",
        "priority",
        "timing_type",
        "timing_label",
        "timing_end_date",
        "next_review_label",
        "next_review_date",
        "compliance_status",
        "submitted_at",
        "latest_update_at",
        "latest_update_summary",
      ];
      const rows = requests.map((r) => [
        r.id,
        r.title,
        r.requestType,
        r.team,
        r.requesterName,
        r.status,
        r.devStage,
        r.priority,
        r.timingType,
        r.timingLabel ?? "",
        r.timingEndDate ?? "",
        r.nextReviewLabel ?? "",
        r.nextReviewDate ?? "",
        r.complianceStatus,
        r.submittedAt,
        r.latestUpdateAt,
        r.latestUpdateSummary,
      ]);

      const csvBody = [
        headers.map(escapeCsvCell).join(","),
        ...rows.map((cols) => cols.map(escapeCsvCell).join(",")),
      ].join("\r\n");

      return new NextResponse(csvBody, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="vitara-requests-${workspace}-${today}.csv"`,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    // Explicitly exclude password_hash, google_sub, and sessions from backups
    const users = await db.queryAll<{
      id: string;
      email: string;
      name: string;
      role: string;
      team: string;
      is_active: number;
      email_notifications_enabled: number;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT id, email, name, role, team, is_active, email_notifications_enabled, created_at, updated_at
       FROM users
       ORDER BY lower(name) ASC`
    );

    const notifications = await db.queryAll(
      "SELECT id, request_id, recipient_id, title, message, is_read, created_at FROM notifications ORDER BY created_at DESC, id DESC"
    );

    const appMeta = await db.queryAll<{ key: string; value: string }>(
      "SELECT key, value FROM app_meta ORDER BY key ASC"
    );

    const payload = {
      schemaVersion: 17,
      workspace,
      databaseEngine: db.dialect,
      exportedAt: new Date().toISOString(),
      exportedBy: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      counts: {
        requests: requests.length,
        users: users.length,
        notifications: notifications.length,
        appMeta: appMeta.length,
      },
      requests,
      users,
      notifications,
      appMeta,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="vitara-backup-${workspace}-${today}.json"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("GET /api/admin/backup failed:", err);
    return NextResponse.json(
      { error: "Failed to generate workspace backup." },
      { status: 500 }
    );
  }
}
