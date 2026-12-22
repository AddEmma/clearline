import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { generateNextId, getDbForUser, isDemoUser } from "@/lib/db";
import { buildCounts, getAllRequestsData, getRequestById } from "@/lib/queries";
import { getTodayIso, isRequestVisibleToPersona } from "@/lib/rules";
import { mirrorMutationToSheets } from "@/lib/sheetsSync";
import {
  PRIORITIES,
  TEAMS,
  type FieldChange,
  type TeamName,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const createRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, "Title must be at least 4 characters.")
    .max(180, "Title must be 180 characters or fewer."),
  problem: z
    .string()
    .trim()
    .min(10, "Please describe the problem or need in at least 10 characters.")
    .max(2000, "Problem description must be 2000 characters or fewer."),
  team: z.enum(TEAMS),
  requesterName: z
    .string()
    .trim()
    .min(2, "Requester name is required.")
    .max(80),
  requesterId: z.string().trim().min(2).max(80),
  requesterRole: z.string().trim().min(2).max(60).optional(),
  priority: z.enum(PRIORITIES).optional(),
  source: z.string().trim().min(2).max(80).optional(),
  flagCompliance: z.boolean().optional(),
  complianceNote: z.string().trim().max(600).optional(),
  complianceScreened: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const data = getAllRequestsData(getDbForUser(user));
    if (user.role !== "product") {
      const scoped = data.requests.filter((r) =>
        isRequestVisibleToPersona(r, user)
      );
      return NextResponse.json({
        requests: scoped,
        counts: buildCounts(scoped),
        today: data.today,
      });
    }
    return NextResponse.json(data);
  } catch (err) {
    console.error("GET /api/requests failed:", err);
    return NextResponse.json(
      { error: "Failed to load requests." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    if (user.role === "stakeholder") {
      return NextResponse.json(
        { error: "Stakeholder accounts have read-only access." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }
    const parsed = createRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid request submission.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (
      user.role === "product" &&
      !input.flagCompliance &&
      !input.complianceScreened
    ) {
      return NextResponse.json(
        {
          error:
            "Product Managers must complete the Compliance Screening check before submitting a request.",
        },
        { status: 400 }
      );
    }
    const lockedTeam =
      user.role !== "product" && TEAMS.includes(user.team as TeamName)
        ? (user.team as TeamName)
        : null;
    const team: TeamName = lockedTeam ?? input.team;
    const effectiveRequesterName =
      user.role === "product" ? input.requesterName : user.name;
    const effectiveRequesterId = user.id;
    const effectiveRequesterRole = user.roleLabel;
    const db = getDbForUser(user);
    const today = getTodayIso();
    const id = generateNextId(db, team);
    const priority = input.priority ?? "Not yet assigned";
    const source = input.source?.trim() || "Team request form";
    const complianceStatus = input.flagCompliance ? "review" : "none";
    const complianceNote = input.flagCompliance
      ? input.complianceNote?.trim() ||
        "Flagged by requester for compliance screening during intake."
      : null;
    const isPmScreened =
      user.role === "product" &&
      Boolean(input.complianceScreened || input.flagCompliance);
    const complianceScreenedBy = isPmScreened ? user.name : null;
    const complianceScreenedAt = isPmScreened ? today : null;
    const nextReviewLabel = "Next weekly product intake";
    const latestSummary =
      "Received; queued for the next weekly intake review.";

    const changes: FieldChange[] = [
      { field: "Status", from: "—", to: "Submitted" },
      { field: "Next review", from: "—", to: nextReviewLabel },
    ];
    if (priority !== "Not yet assigned") {
      changes.push({ field: "Priority", from: "—", to: priority });
    }
    if (complianceStatus === "review") {
      changes.push({
        field: "Compliance check",
        from: "—",
        to: "Review needed",
      });
    } else if (isPmScreened) {
      changes.push({
        field: "Compliance screening",
        from: "—",
        to: "Checked (no impact)",
      });
    }

    db.exec("BEGIN TRANSACTION;");
    try {
      db.prepare(
        `INSERT INTO requests (
          id, title, problem, team, requester_name, requester_id, source,
          status, priority, roadmap_link, timing_type, timing_label, timing_end_date,
          next_review_label, next_review_date, compliance_status, compliance_note,
          compliance_screened_by, compliance_screened_at,
          latest_update_summary, latest_update_at, submitted_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?,
          'Submitted', ?, NULL, 'not_estimated', NULL, NULL,
          ?, NULL, ?, ?,
          ?, ?,
          ?, ?, ?, ?
        )`
      ).run(
        id,
        input.title,
        input.problem,
        team,
        effectiveRequesterName,
        effectiveRequesterId,
        source,
        priority,
        nextReviewLabel,
        complianceStatus,
        complianceNote,
        complianceScreenedBy,
        complianceScreenedAt,
        latestSummary,
        today,
        today,
        today
      );

      db.prepare(
        `INSERT INTO request_updates (
          request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
        ) VALUES (?, ?, ?, 'submitted', ?, ?, ?)`
      ).run(
        id,
        effectiveRequesterName,
        effectiveRequesterRole,
        JSON.stringify(changes),
        "New request submitted via Request Tracker.",
        today
      );

      db.exec("COMMIT;");
    } catch (txErr) {
      db.exec("ROLLBACK;");
      throw txErr;
    }

    const created = getRequestById(id, db);
    if (created && !isDemoUser(user)) {
      void mirrorMutationToSheets({
        action: "create",
        request: created,
        updates: created.updates.slice(0, 1),
      });
    }
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("POST /api/requests failed:", err);
    return NextResponse.json(
      { error: "Failed to submit request." },
      { status: 500 }
    );
  }
}
