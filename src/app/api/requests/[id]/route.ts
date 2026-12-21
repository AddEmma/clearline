import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getRequestById } from "@/lib/queries";
import { canUseCommittedTiming, getTodayIso } from "@/lib/rules";
import {
  COMPLIANCE_STATUSES,
  REQUEST_STATUSES,
  TIMING_TYPES,
  type ComplianceStatus,
  type FieldChange,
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
  }

  return { changes, hasMaterialChange };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const record = getRequestById(id);
    if (!record) {
      return NextResponse.json(
        { error: `Request "${id}" not found.` },
        { status: 404 }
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
    const { id } = await context.params;
    const body = await request.json();

    // Normalize empty strings to null before regex validation
    const normalizedBody = {
      ...body,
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

    const db = getDb();
    const existing = getRequestById(id, db);
    if (!existing) {
      return NextResponse.json(
        { error: `Request "${id}" not found.` },
        { status: 404 }
      );
    }

    // Enforce honest-timing constraints (PRD §5.2 & §5.3)
    let timingType: TimingType = input.timingType;
    let timingLabel: string | null = input.timingLabel ?? null;
    let timingEndDate: string | null = input.timingEndDate ?? null;
    let nextReviewLabel: string | null = input.nextReviewLabel ?? null;
    let nextReviewDate: string | null = input.nextReviewDate ?? null;

    if (input.status === "Done") {
      timingType = "delivered";
      timingLabel = "Delivered";
      timingEndDate = null;
      nextReviewLabel = null;
      nextReviewDate = null;
    } else if (input.status === "Declined" || input.status === "Withdrawn") {
      timingType = "not_estimated";
      timingLabel = null;
      timingEndDate = null;
      nextReviewLabel = null;
      nextReviewDate = null;
    } else {
      if (timingType === "committed" && !canUseCommittedTiming(input.status)) {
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

    const { changes, hasMaterialChange } = buildChanges(existing, {
      status: input.status,
      priority: input.priority,
      roadmapLink,
      timingType,
      timingLabel,
      nextReviewLabel,
      complianceStatus: input.complianceStatus,
      complianceNote,
    });

    const today = getTodayIso();
    const actionType =
      input.status === "Declined" && existing.status !== "Declined"
        ? "declined"
        : input.status === "Withdrawn" && existing.status !== "Withdrawn"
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
          latest_update_summary = ?,
          latest_update_at = ?,
          updated_at = ?
        WHERE id = ?`
      ).run(
        input.status,
        input.priority,
        roadmapLink,
        timingType,
        timingLabel,
        timingEndDate,
        nextReviewLabel,
        nextReviewDate,
        input.complianceStatus,
        complianceNote,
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
        const titleSummary =
          existing.status !== input.status
            ? `${id} moved to ${input.status}`
            : timingType !== existing.timingType ||
                timingLabel !== existing.timingLabel
              ? `${id} timing updated`
              : `${id} updated`;

        db.prepare(
          `INSERT INTO notifications (
            request_id, recipient_id, title, message, is_read, created_at
          ) VALUES (?, ?, ?, ?, 0, ?)`
        ).run(
          id,
          existing.requesterId,
          titleSummary,
          `${input.actorName}: ${input.reason}`,
          today
        );
      }

      db.exec("COMMIT;");
    } catch (txErr) {
      db.exec("ROLLBACK;");
      throw txErr;
    }

    const updated = getRequestById(id, db);
    return NextResponse.json(updated);
  } catch (err) {
    console.error("PATCH /api/requests/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to update request." },
      { status: 500 }
    );
  }
}
