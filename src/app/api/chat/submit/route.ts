import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AiAppError,
  CHAT_REQUEST_FIELDS,
  REQUIRED_CHAT_FIELDS,
  extractDiscoveryDetails,
  mapDepartmentToTeam,
  mapUrgencyToPriority,
  validateConversationId,
  validateToken,
  type ChatSummary,
} from "@/lib/ai";
import { getCurrentSession } from "@/lib/auth";
import { generateNextId, getDbForUser, isDemoUser } from "@/lib/db";
import { dispatchEventNotificationWebhook } from "@/lib/notifyWebhook";
import { getRequestById, notifyProductTeam } from "@/lib/queries";
import { getTodayIso } from "@/lib/rules";
import { TEAMS, type FeatureRequestDetails, type FieldChange, type TeamName } from "@/lib/types";

export const dynamic = "force-dynamic";

const submitSchema = z.object({
  conversationId: z.string().optional(),
  submissionToken: z.string(),
  personaId: z.string().trim().min(1).max(80),
  personaName: z.string().trim().min(1).max(80),
  personaTeam: z.string().trim().max(80).optional(),
  personaRole: z.string().trim().min(1).max(40),
  personaRoleLabel: z.string().trim().max(60).optional(),
  fields: z.record(z.string(), z.unknown()),
});

export async function POST(request: Request) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "UNAUTHENTICATED",
            message: "Please sign in to submit a request.",
            retryable: false,
          },
        },
        { status: 401 }
      );
    }
    if (user.role !== "requester") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message: "Only department requesters can submit feature requests.",
            retryable: false,
          },
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = submitSchema.safeParse({
      ...body,
      personaId: user.id,
      personaName: user.name,
      personaTeam: user.team,
      personaRole: user.role,
      personaRoleLabel: user.roleLabel,
    });
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_INPUT",
            message:
              parsed.error.issues[0]?.message ?? "Invalid submission payload.",
            retryable: false,
          },
        },
        { status: 400 }
      );
    }

    const input = parsed.data;

    const submissionToken = validateToken(
      input.submissionToken,
      "submissionToken"
    );
    const conversationId = input.conversationId
      ? validateConversationId(input.conversationId)
      : null;

    const cleaned: ChatSummary = {
      title: "",
      requester_name: "",
      department: "",
      problem_statement: "",
      proposed_solution: "",
      intended_users: "",
      current_workaround: "",
      business_impact: "",
      desired_outcome: "",
      urgency: "",
      target_date: "",
      platform: "",
      constraints: "",
      open_questions: "",
      related_request_id: "",
    };

    for (const f of CHAT_REQUEST_FIELDS) {
      const raw = input.fields[f.key];
      const str = raw === null || raw === undefined ? "" : String(raw).trim();
      if (str.length > f.max) {
        throw new AiAppError(
          "INVALID_INPUT",
          `${f.label} is too long (limit ${f.max} characters).`,
          false,
          400
        );
      }
      cleaned[f.key] = str;
    }

    const missing = REQUIRED_CHAT_FIELDS.filter((key) => !cleaned[key]);
    if (missing.length > 0) {
      const labels = missing.map(
        (key) => CHAT_REQUEST_FIELDS.find((f) => f.key === key)?.label ?? key
      );
      throw new AiAppError(
        "INVALID_INPUT",
        `Please fill in: ${labels.join(", ")}.`,
        false,
        400
      );
    }

    const db = await getDbForUser(user);

    const lockedTeam =
      input.personaTeam && TEAMS.includes(input.personaTeam as TeamName)
        ? (input.personaTeam as TeamName)
        : null;
    const team = lockedTeam ?? mapDepartmentToTeam(cleaned.department, input.personaTeam);
    if (lockedTeam) {
      cleaned.department = lockedTeam;
    }
    const today = getTodayIso();
    const priority = mapUrgencyToPriority(cleaned.urgency);
    const nextReviewLabel = "Next weekly product intake";
    const latestSummary =
      "Submitted via AI Feature Request Assistant; queued for the next weekly intake review.";
    const discoveryDetails = extractDiscoveryDetails(cleaned);
    const discoveryJson = discoveryDetails
      ? JSON.stringify(discoveryDetails)
      : null;
    const validTargetDate = /^\d{4}-\d{2}-\d{2}$/.test(cleaned.target_date)
      ? cleaned.target_date
      : undefined;
    const featureDetailsJson =
      cleaned.desired_outcome || validTargetDate
        ? JSON.stringify({
            kind: "feature",
            expectedOutcome: cleaned.desired_outcome || "",
            similarModel: "",
            consequencesIfNotImplemented: cleaned.business_impact || "",
            ...(validTargetDate ? { requestedTimeline: validTargetDate } : {}),
          } satisfies FeatureRequestDetails)
        : null;

    const effectiveRequesterName = user.name;
    const changes: FieldChange[] = [
      { field: "Status", from: "—", to: "Submitted" },
      { field: "Source", from: "—", to: "AI Feature Request Assistant" },
      { field: "Next review", from: "—", to: nextReviewLabel },
    ];
    if (priority !== "Not yet assigned") {
      changes.push({ field: "Priority", from: "—", to: priority });
    }
    if (validTargetDate) {
      changes.push({
        field: "Requested timeline",
        from: "—",
        to: validTargetDate,
      });
    }

    const { duplicateId, id } = await db.transaction(async (tx) => {
      // Atomic idempotent duplicate check per submissionToken or conversationId
      const existing = await tx.queryOne<{ id: string }>(
        conversationId
          ? "SELECT id FROM requests WHERE submission_token = ? OR conversation_id = ? LIMIT 1"
          : "SELECT id FROM requests WHERE submission_token = ? LIMIT 1",
        conversationId ? [submissionToken, conversationId] : [submissionToken]
      );

      if (existing) {
        return { duplicateId: existing.id, id: "" };
      }

      let validatedRelatedId: string | null = null;
      if (cleaned.related_request_id) {
        const relRow = await tx.queryOne<{ id: string }>(
          "SELECT id FROM requests WHERE LOWER(id) = LOWER(?) LIMIT 1",
          [cleaned.related_request_id]
        );
        if (relRow) validatedRelatedId = relRow.id;
      }

      const nextId = await generateNextId(tx, team);

      await tx.execute(
        `INSERT INTO requests (
          id, title, problem, team, requester_name, requester_id, source,
          status, priority, roadmap_link, timing_type, timing_label, timing_end_date,
          next_review_label, next_review_date, compliance_status, compliance_note,
          latest_update_summary, latest_update_at, submitted_at, updated_at,
          conversation_id, submission_token, discovery_details_json,
          request_type, request_details_json, related_request_id
        ) VALUES (
          ?, ?, ?, ?, ?, ?, 'AI Feature Request Assistant',
          'Submitted', ?, NULL, 'not_estimated', NULL, NULL,
          ?, NULL, 'none', NULL,
          ?, ?, ?, ?,
          ?, ?, ?,
          'feature', ?, ?
        )`,
        [
          nextId,
          cleaned.title,
          cleaned.problem_statement,
          team,
          effectiveRequesterName,
          input.personaId,
          priority,
          nextReviewLabel,
          latestSummary,
          today,
          today,
          today,
          conversationId,
          submissionToken,
          discoveryJson,
          featureDetailsJson,
          validatedRelatedId,
        ]
      );

      await tx.execute(
        `INSERT INTO request_updates (
          request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
        ) VALUES (?, ?, ?, 'submitted', ?, ?, ?)`,
        [
          nextId,
          effectiveRequesterName,
          input.personaRoleLabel?.trim() || `${team} Requester`,
          JSON.stringify(changes),
          "New request submitted via AI Feature Request Assistant.",
          today,
        ]
      );

      await notifyProductTeam(tx, isDemoUser(user), {
        requestId: nextId,
        title: `${nextId} submitted via AI Assistant (${team})`,
        message: cleaned.title,
        createdAt: today,
        excludeUserId: null,
      });

      return { duplicateId: null, id: nextId };
    });

    if (duplicateId) {
      const existingReq = await getRequestById(duplicateId, db);
      return NextResponse.json({
        ok: true,
        data: {
          requestId: duplicateId,
          request: existingReq,
          duplicate: true,
        },
      });
    }

    const created = await getRequestById(id, db);
    if (created) {
      void dispatchEventNotificationWebhook({
        eventType: "submitted",
        request: created,
        actorName: effectiveRequesterName,
        summary: latestSummary,
        isDemo: isDemoUser(user),
      });
    }

    return NextResponse.json(
      {
        ok: true,
        data: {
          requestId: id,
          request: created,
          duplicate: false,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AiAppError) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: err.code,
            message: err.message,
            retryable: err.retryable,
          },
        },
        { status: err.httpStatus }
      );
    }
    console.error("POST /api/chat/submit failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNEXPECTED",
          message: "Failed to submit request. Please retry.",
          retryable: true,
        },
      },
      { status: 500 }
    );
  }
}
