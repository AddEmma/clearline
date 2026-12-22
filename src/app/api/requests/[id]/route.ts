import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser, isDemoUser } from "@/lib/db";
import { getRequestById } from "@/lib/queries";
import {
  DEV_STAGE_LABELS,
  canUseCommittedTiming,
  getTodayIso,
  isRequestVisibleToPersona,
} from "@/lib/rules";
import { mirrorMutationToSheets } from "@/lib/sheetsSync";
import {
  COMPLIANCE_STATUSES,
  DEV_STAGES,
  REQUEST_STATUSES,
  TIMING_TYPES,
  type ComplianceStatus,
  type DevStage,
  type FieldChange,
  type PersonaRole,
  type RequestRecord,
  type TimingType,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const updateRequestSchema = z.object({
  actorRole: z.string(),
  actorName: z.string().trim().min(2).max(80),
  actorRoleLabel: z.string().trim().min(2).max(60).optional(),
  status: z.enum(REQUEST_STATUSES),
  priority: z.string().trim().min(1).max(60),
  roadmapLink: z.string().trim().max(200).nullable().optional(),
  timingType: z.enum(TIMING_TYPES),
  timingLabel: z.string().trim().max(120).nullable().optional(),
  timingEndDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format.")
    .nullable()
    .optional(),
  nextReviewLabel: z.string().trim().max(120).nullable().optional(),
  nextReviewDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format.")
    .nullable()
    .optional(),
  complianceStatus: z.enum(COMPLIANCE_STATUSES),
  complianceNote: z.string().trim().max(600).nullable().optional(),
  complianceScreened: z.boolean().optional(),
  devStage: z.enum(DEV_STAGES).optional(),
  releasedAt: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format.")
    .nullable()
    .optional(),
  releaseNote: z.string().trim().max(600).nullable().optional(),
  displacedById: z.string().trim().max(40).nullable().optional(),
  reason: z
    .string()
    .trim()
    .min(3, "A short explanation (at least 3 characters) is required.")
    .max(600),
});

function formatComplianceLabel(status: ComplianceStatus): string {
  switch (status) {
    case "review":
      return "Review needed";
    case "cleared":
      return "Cleared";
    case "blocked":
      return "Blocked";
    case "none":
    default:
      return "None";
  }
}

function formatTimingChangeLabel(
  timingType: TimingType,
  timingLabel: string | null
): string {
  if (timingType === "delivered") return "Delivered";
  if (timingType === "estimate") {
    return `Estimate: ${timingLabel ?? "TBD"}`;
  }
  if (timingType === "committed") {
    return `Committed: ${timingLabel ?? "TBD"}`;
  }
  return "Not estimated";
}

function buildChanges(
  existing: RequestRecord,
  next: {
    status: RequestRecord["status"];
    priority: string;
    roadmapLink: string | null;
    timingType: TimingType;
    timingLabel: string | null;
    nextReviewLabel: string | null;
    complianceStatus: ComplianceStatus;
    complianceNote: string | null;
    complianceScreenedAt: string | null;
    devStage: DevStage;
    releasedAt: string | null;
    releaseNote: string | null;
    displacedById: string | null;
  }
): { changes: FieldChange[]; hasMaterialChange: boolean } {
  const changes: FieldChange[] = [];
  let hasMaterialChange = false;

  if (existing.status !== next.status) {
    changes.push({ field: "Status", from: existing.status, to: next.status });
    hasMaterialChange = true;
  }

  const prevTiming = formatTimingChangeLabel(
    existing.timingType,
    existing.timingLabel
  );
  const nextTiming = formatTimingChangeLabel(next.timingType, next.timingLabel);
  if (prevTiming !== nextTiming) {
    changes.push({ field: "Timing", from: prevTiming, to: nextTiming });
    hasMaterialChange = true;
  }

  const prevReview = existing.nextReviewLabel || "Not set";
  const nextReview = next.nextReviewLabel || "Not set";
  if (prevReview !== nextReview) {
    changes.push({ field: "Next review", from: prevReview, to: nextReview });
    hasMaterialChange = true;
  }

  if (existing.priority !== next.priority) {
    changes.push({
      field: "Priority",
      from: existing.priority,
      to: next.priority,
    });
    hasMaterialChange = true;
  }

  const prevRoadmap = existing.roadmapLink || "None";
  const nextRoadmap = next.roadmapLink || "None";
  if (prevRoadmap !== nextRoadmap) {
    changes.push({
      field: "Roadmap link",
      from: prevRoadmap,
      to: nextRoadmap,
    });
  }

  if (existing.complianceStatus !== next.complianceStatus) {
    changes.push({
      field: "Compliance check",
      from: formatComplianceLabel(existing.complianceStatus),
      to: formatComplianceLabel(next.complianceStatus),
    });
    hasMaterialChange = true;
  } else if (
    (existing.complianceNote || "") !== (next.complianceNote || "")
  ) {
    changes.push({
      field: "Compliance note",
      from: existing.complianceNote ? "Previous note" : "None",
      to: next.complianceNote ? "Updated note" : "Cleared",
    });
  } else if (
    !existing.complianceScreenedAt &&
    next.complianceScreenedAt &&
    next.complianceStatus === "none"
  ) {
    changes.push({
      field: "Compliance screening",
      from: "Not screened",
      to: "Checked (no impact)",
    });
  }

  if (existing.devStage !== next.devStage) {
    changes.push({
      field: "Dev stage",
      from: DEV_STAGE_LABELS[existing.devStage] ?? existing.devStage,
      to: DEV_STAGE_LABELS[next.devStage] ?? next.devStage,
    });
    hasMaterialChange = true;
  }

  if (
    next.devStage === "live" &&
    (existing.releaseNote || "") !== (next.releaseNote || "") &&
    next.releaseNote
  ) {
    changes.push({
      field: "Production release",
      from: existing.releasedAt || "—",
      to: next.releasedAt ? `Live (${next.releasedAt})` : "Live",
    });
    hasMaterialChange = true;
  }

  const prevDisplaced = existing.displacedById || null;
  const nextDisplaced = next.displacedById || null;
  if (prevDisplaced !== nextDisplaced) {
    changes.push({
      field: "Displaced by",
      from: prevDisplaced || "None",
      to: nextDisplaced || "None",
    });
    hasMaterialChange = true;
  }

  return { changes, hasMaterialChange };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const record = getRequestById(id, getDbForUser(user));
    if (!record) {
      return NextResponse.json(
        { error: `Request "${id}" not found.` },
        { status: 404 }
      );
    }

    if (!isRequestVisibleToPersona(record, user)) {
      return NextResponse.json(
        { error: "You can only view requests belonging to your team." },
        { status: 403 }
      );
    }

    return NextResponse.json(record);
  } catch (err) {
    console.error("GET /api/requests/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to load request." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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
        {
          error:
            "Only authorized Product Team members can update status, timing, or decisions.",
        },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    // Normalize empty strings to null before regex validation
    const normalizedBody = {
      ...body,
      actorRole: user.role,
      actorName: user.name,
      actorRoleLabel: user.roleLabel,
      roadmapLink:
        body?.roadmapLink === "" ? null : body?.roadmapLink ?? null,
      timingLabel:
        body?.timingLabel === "" ? null : body?.timingLabel ?? null,
      timingEndDate:
        body?.timingEndDate === "" ? null : body?.timingEndDate ?? null,
      nextReviewLabel:
        body?.nextReviewLabel === "" ? null : body?.nextReviewLabel ?? null,
      nextReviewDate:
        body?.nextReviewDate === "" ? null : body?.nextReviewDate ?? null,
      complianceNote:
        body?.complianceNote === "" ? null : body?.complianceNote ?? null,
      releasedAt:
        body?.releasedAt === "" ? null : body?.releasedAt ?? null,
      releaseNote:
        body?.releaseNote === "" ? null : body?.releaseNote ?? null,
      displacedById:
        body?.displacedById === ""
          ? null
          : body?.displacedById === undefined
            ? undefined
            : body.displacedById,
    };

    const parsed = updateRequestSchema.safeParse(normalizedBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid update payload.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.actorRole !== "product") {
      return NextResponse.json(
        {
          error:
            "Only authorized Product Team members can update status, timing, or decisions.",
        },
        { status: 403 }
      );
    }

    const db = getDbForUser(user);
    const existing = getRequestById(id, db);
    if (!existing) {
      return NextResponse.json(
        { error: `Request "${id}" not found.` },
        { status: 404 }
      );
    }

    const today = getTodayIso();

    // Auto-sync PRD lifecycle status and Developer / Release Stage
    let nextStatus = input.status;
    let nextDevStage: DevStage = input.devStage ?? existing.devStage;
    let nextReleasedAt: string | null =
      input.releasedAt !== undefined ? input.releasedAt : existing.releasedAt;
    let nextReleaseNote: string | null =
      input.releaseNote !== undefined ? input.releaseNote : existing.releaseNote;

    const statusChanged = input.status !== existing.status;
    const devStageExplicitlyChanged =
      input.devStage !== undefined && input.devStage !== existing.devStage;

    if (nextStatus === "Done") {
      nextDevStage = "live";
      nextReleasedAt = nextReleasedAt || today;
    } else if (nextStatus === "Declined" || nextStatus === "Withdrawn") {
      nextDevStage = "none";
      nextReleasedAt = null;
      nextReleaseNote = null;
    } else if (devStageExplicitlyChanged && !statusChanged) {
      if (nextDevStage === "live") {
        nextStatus = "Done";
        nextReleasedAt = nextReleasedAt || today;
      } else if (
        nextDevStage === "in_development" ||
        nextDevStage === "testing"
      ) {
        nextStatus = "In progress";
        nextReleasedAt = null;
        nextReleaseNote = null;
      } else if (nextDevStage === "user_engagement") {
        nextReleasedAt = null;
        nextReleaseNote = null;
        if (nextStatus === "Submitted") {
          nextStatus = "Under review";
        }
      } else {
        nextReleasedAt = null;
        nextReleaseNote = null;
      }
    } else {
      nextReleasedAt = null;
      nextReleaseNote = null;
      if (
        nextStatus === "Submitted" ||
        nextStatus === "Backlog" ||
        nextStatus === "Planned"
      ) {
        if (!(devStageExplicitlyChanged && nextDevStage === "user_engagement")) {
          nextDevStage = "none";
        }
      } else if (nextStatus === "Under review") {
        if (!devStageExplicitlyChanged || nextDevStage !== "user_engagement") {
          nextDevStage = "user_engagement";
        }
      } else if (nextStatus === "In progress") {
        if (
          nextDevStage !== "in_development" &&
          nextDevStage !== "testing"
        ) {
          nextDevStage = "in_development";
        }
      }
    }

    // PM compliance screening enforcement
    const isClosingWithoutRelease =
      nextStatus === "Declined" || nextStatus === "Withdrawn";
    const alreadyScreened = Boolean(existing.complianceScreenedAt);
    const screeningConfirmed =
      Boolean(input.complianceScreened) || alreadyScreened;

    if (!isClosingWithoutRelease && !screeningConfirmed) {
      return NextResponse.json(
        {
          error:
            "Please complete the Compliance Screening check before saving this update.",
        },
        { status: 400 }
      );
    }

    if (
      (nextStatus === "Done" || nextDevStage === "live") &&
      (input.complianceStatus === "review" ||
        input.complianceStatus === "blocked")
    ) {
      return NextResponse.json(
        {
          error:
            'Requests with a pending or blocked compliance check cannot be marked "Done" / Live until compliance is cleared.',
        },
        { status: 400 }
      );
    }

    // Enforce honest-timing constraints (PRD §5.2 & §5.3)
    let timingType: TimingType = input.timingType;
    let timingLabel: string | null = input.timingLabel ?? null;
    let timingEndDate: string | null = input.timingEndDate ?? null;
    let nextReviewLabel: string | null = input.nextReviewLabel ?? null;
    let nextReviewDate: string | null = input.nextReviewDate ?? null;

    if (nextStatus === "Done") {
      timingType = "delivered";
      timingLabel = "Delivered";
      timingEndDate = null;
      nextReviewLabel = null;
      nextReviewDate = null;
    } else if (nextStatus === "Declined" || nextStatus === "Withdrawn") {
      timingType = "not_estimated";
      timingLabel = null;
      timingEndDate = null;
      nextReviewLabel = null;
      nextReviewDate = null;
    } else {
      if (timingType === "committed" && !canUseCommittedTiming(nextStatus)) {
        return NextResponse.json(
          {
            error:
              'Committed delivery dates are only allowed when status is "Planned" or "In progress". Use "Not estimated" or a provisional "Estimate" instead.',
          },
          { status: 400 }
        );
      }

      if (timingType === "delivered") {
        timingType = "not_estimated";
      }

      if (
        (timingType === "estimate" || timingType === "committed") &&
        !timingLabel?.trim()
      ) {
        return NextResponse.json(
          {
            error:
              timingType === "committed"
                ? "Please enter a committed delivery date label."
                : "Please enter a provisional estimate window (e.g., Q1 Sprint S2, 18–29 Jan 2027).",
          },
          { status: 400 }
        );
      }

      if (timingType === "not_estimated") {
        timingLabel = null;
        timingEndDate = null;
      } else {
        nextReviewLabel = null;
        nextReviewDate = null;
      }
    }

    const roadmapLink = input.roadmapLink?.trim() || null;
    const complianceNote =
      input.complianceStatus === "none"
        ? null
        : input.complianceNote?.trim() || null;

    const shouldRecordScreening =
      Boolean(input.complianceScreened) ||
      input.complianceStatus !== existing.complianceStatus;
    const nextComplianceScreenedBy = shouldRecordScreening
      ? input.actorName
      : existing.complianceScreenedBy;
    const nextComplianceScreenedAt = shouldRecordScreening
      ? today
      : existing.complianceScreenedAt;

    let nextDisplacedById: string | null;
    if (
      nextStatus === "Done" ||
      nextStatus === "Declined" ||
      nextStatus === "Withdrawn"
    ) {
      nextDisplacedById = null;
    } else {
      nextDisplacedById =
        input.displacedById !== undefined
          ? input.displacedById
          : existing.displacedById;
    }

    if (nextDisplacedById) {
      if (nextDisplacedById === id) {
        return NextResponse.json(
          { error: "A request cannot be prioritized behind itself." },
          { status: 400 }
        );
      }
      const refExists = db
        .prepare("SELECT id FROM requests WHERE id = ?")
        .get(nextDisplacedById) as { id: string } | undefined;
      if (!refExists) {
        return NextResponse.json(
          { error: `Referenced request "${nextDisplacedById}" does not exist.` },
          { status: 400 }
        );
      }
    }

    const { changes, hasMaterialChange } = buildChanges(existing, {
      status: nextStatus,
      priority: input.priority,
      roadmapLink,
      timingType,
      timingLabel,
      nextReviewLabel,
      complianceStatus: input.complianceStatus,
      complianceNote,
      complianceScreenedAt: nextComplianceScreenedAt,
      devStage: nextDevStage,
      releasedAt: nextReleasedAt,
      releaseNote: nextReleaseNote,
      displacedById: nextDisplacedById,
    });

    const actionType =
      nextStatus === "Declined" && existing.status !== "Declined"
        ? "declined"
        : nextStatus === "Withdrawn" && existing.status !== "Withdrawn"
          ? "withdrawn"
          : "updated";

    db.exec("BEGIN TRANSACTION;");
    try {
      db.prepare(
        `UPDATE requests SET
          status = ?,
          priority = ?,
          roadmap_link = ?,
          timing_type = ?,
          timing_label = ?,
          timing_end_date = ?,
          next_review_label = ?,
          next_review_date = ?,
          compliance_status = ?,
          compliance_note = ?,
          compliance_screened_by = ?,
          compliance_screened_at = ?,
          dev_stage = ?,
          released_at = ?,
          release_note = ?,
          displaced_by_id = ?,
          latest_update_summary = ?,
          latest_update_at = ?,
          updated_at = ?
        WHERE id = ?`
      ).run(
        nextStatus,
        input.priority,
        roadmapLink,
        timingType,
        timingLabel,
        timingEndDate,
        nextReviewLabel,
        nextReviewDate,
        input.complianceStatus,
        complianceNote,
        nextComplianceScreenedBy,
        nextComplianceScreenedAt,
        nextDevStage,
        nextReleasedAt,
        nextReleaseNote,
        nextDisplacedById,
        input.reason,
        today,
        today,
        id
      );

      db.prepare(
        `INSERT INTO request_updates (
          request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        input.actorName,
        input.actorRoleLabel || "Product Team",
        actionType,
        JSON.stringify(
          changes.length > 0
            ? changes
            : [{ field: "Update note", from: "—", to: "Added explanation" }]
        ),
        input.reason,
        today
      );

      if (hasMaterialChange) {
        const wentLive =
          nextStatus === "Done" && existing.status !== "Done";
        const titleSummary = wentLive
          ? `${id} is now Live in Production!`
          : existing.devStage !== nextDevStage
            ? `${id} moved to ${DEV_STAGE_LABELS[nextDevStage]}`
            : existing.status !== nextStatus
              ? `${id} moved to ${nextStatus}`
              : timingType !== existing.timingType ||
                  timingLabel !== existing.timingLabel
                ? `${id} timing updated`
                : `${id} updated`;

        const messageBody =
          wentLive && nextReleaseNote
            ? `${input.actorName}: ${nextReleaseNote}`
            : `${input.actorName}: ${input.reason}`;

        db.prepare(
          `INSERT INTO notifications (
            request_id, recipient_id, title, message, is_read, created_at
          ) VALUES (?, ?, ?, ?, 0, ?)`
        ).run(id, existing.requesterId, titleSummary, messageBody, today);
      }

      db.exec("COMMIT;");
    } catch (txErr) {
      db.exec("ROLLBACK;");
      throw txErr;
    }

    const updated = getRequestById(id, db);
    if (updated) {
      let notificationsToMirror: Array<{
        id: number;
        requestId: string;
        recipientId: string;
        title: string;
        message: string;
        isRead: boolean;
        createdAt: string;
      }> = [];
      if (hasMaterialChange) {
        const latestNote = db
          .prepare(
            "SELECT * FROM notifications WHERE request_id = ? ORDER BY id DESC LIMIT 1"
          )
          .get(id) as
          | {
              id: number;
              request_id: string;
              recipient_id: string;
              title: string;
              message: string;
              is_read: number;
              created_at: string;
            }
          | undefined;
        if (latestNote) {
          notificationsToMirror = [
            {
              id: latestNote.id,
              requestId: latestNote.request_id,
              recipientId: latestNote.recipient_id,
              title: latestNote.title,
              message: latestNote.message,
              isRead: latestNote.is_read === 1,
              createdAt: latestNote.created_at,
            },
          ];
        }
      }
      if (!isDemoUser(user)) {
        void mirrorMutationToSheets({
          action: "update",
          request: updated,
          updates: updated.updates.slice(0, 1),
          notifications: notificationsToMirror,
        });
      }
    }
    return NextResponse.json(updated);
  } catch (err) {
    console.error("PATCH /api/requests/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to update request." },
      { status: 500 }
    );
  }
}
