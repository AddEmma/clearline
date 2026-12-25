import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { generateNextId, getDbForUser, isDemoUser } from "@/lib/db";
import { dispatchEventNotificationWebhook } from "@/lib/notifyWebhook";
import {
  buildCounts,
  getAllRequestsData,
  getRequestById,
  notifyProductTeam,
} from "@/lib/queries";
import {
  canViewAllTeams,
  getTodayIso,
  isRequestVisibleToPersona,
} from "@/lib/rules";
import {
  DATA_EXPORT_FORMATS,
  PRIORITIES,
  REQUEST_TYPES,
  TEAMS,
  type DataExportRequestDetails,
  type FeatureRequestDetails,
  type FieldChange,
  type RequestIntakeDetails,
  type RequestType,
  type TeamName,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const featureDetailsSchema = z.object({
  expectedOutcome: z.string().trim().max(2000).optional(),
  similarModel: z.string().trim().max(1500).optional(),
  consequencesIfNotImplemented: z.string().trim().max(2000).optional(),
  requestedTimeline: z
    .string()
    .trim()
    .refine(
      (val) => !val || /^\d{4}-\d{2}-\d{2}$/.test(val),
      "Please pick a valid requested timeline date."
    )
    .optional(),
  requestedTimelineNote: z.string().trim().max(200).optional(),
});

const dataExportDetailsSchema = z.object({
  purposes: z.array(z.string().trim().min(1).max(160)).default([]),
  purposeOther: z.string().trim().max(500).optional(),
  businessJustification: z
    .string()
    .trim()
    .min(5, "Please provide a business justification (at least 5 characters).")
    .max(2000),
  dataTypes: z.array(z.string().trim().min(1).max(160)).default([]),
  dataTypeOther: z.string().trim().max(500).optional(),
  priorityScale: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  preferredDueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Please pick a valid preferred due date."),
  ultimateDueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Please pick a valid ultimate due date."),
  moreDetails: z.string().trim().max(2000).optional(),
  dataFormat: z.enum(DATA_EXPORT_FORMATS),
  dataFormatOther: z.string().trim().max(200).optional(),
  confidentialityAcknowledgements: z.object({
    storedSecurely: z.boolean(),
    deleteWhenDone: z.boolean(),
    noRepurposing: z.boolean(),
    noExternalSharing: z.boolean(),
  }),
});

const createRequestSchema = z.object({
  requestType: z.enum(REQUEST_TYPES).optional(),
  title: z.string().trim().max(180, "Title must be 180 characters or fewer.").optional(),
  problem: z.string().trim().max(2000, "Problem description must be 2000 characters or fewer.").optional(),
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
  featureDetails: featureDetailsSchema.optional(),
  dataExportDetails: dataExportDetailsSchema.optional(),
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

    const data = await getAllRequestsData(await getDbForUser(user));
    if (!canViewAllTeams(user.role)) {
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
    if (user.role !== "requester") {
      return NextResponse.json(
        { error: "Only department requesters can submit new requests." },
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
    const requestType: RequestType = input.requestType ?? "feature";
    let effectiveTitle = (input.title ?? "").trim();
    let effectiveProblem = (input.problem ?? "").trim();
    let requestDetails: RequestIntakeDetails | null = null;
    let derivedPriority = input.priority ?? "Not yet assigned";
    let forceComplianceReview = Boolean(input.flagCompliance);
    let defaultComplianceNote =
      input.complianceNote?.trim() ||
      "Flagged by requester for compliance screening during intake.";
    let source =
      input.source?.trim() ||
      (requestType === "data_export"
        ? "Data export request form"
        : "Feature request form");

    if (requestType === "data_export") {
      const exportData = input.dataExportDetails;
      if (!exportData) {
        return NextResponse.json(
          { error: "Data export request details are required." },
          { status: 400 }
        );
      }
      const purposeOther = (exportData.purposeOther ?? "").trim();
      if (exportData.purposes.length === 0 && !purposeOther) {
        return NextResponse.json(
          { error: "Please select at least one purpose for this data export." },
          { status: 400 }
        );
      }
      const dataTypeOther = (exportData.dataTypeOther ?? "").trim();
      if (exportData.dataTypes.length === 0 && !dataTypeOther) {
        return NextResponse.json(
          { error: "Please select at least one type of data required." },
          { status: 400 }
        );
      }
      if (exportData.ultimateDueDate < exportData.preferredDueDate) {
        return NextResponse.json(
          {
            error:
              "Ultimate due date cannot be earlier than the preferred due date.",
          },
          { status: 400 }
        );
      }
      const dataFormatOther = (exportData.dataFormatOther ?? "").trim();
      if (exportData.dataFormat === "Other" && !dataFormatOther) {
        return NextResponse.json(
          { error: "Please specify the required data format." },
          { status: 400 }
        );
      }
      const ack = exportData.confidentialityAcknowledgements;
      if (
        !ack.storedSecurely ||
        !ack.deleteWhenDone ||
        !ack.noRepurposing ||
        !ack.noExternalSharing
      ) {
        return NextResponse.json(
          {
            error:
              "All four confidentiality acknowledgements must be checked before submitting a data export request.",
          },
          { status: 400 }
        );
      }

      const fmtLabel =
        exportData.dataFormat === "Other"
          ? dataFormatOther
          : exportData.dataFormat;
      const scopePreview = [
        ...exportData.dataTypes.slice(0, 2),
        ...(exportData.dataTypes.length === 0 && dataTypeOther
          ? [dataTypeOther]
          : []),
      ].join(", ");
      if (!effectiveTitle) {
        effectiveTitle = `Data Export: ${scopePreview || "Requested data"} (${fmtLabel})`.slice(
          0,
          180
        );
      }
      effectiveProblem = exportData.businessJustification;
      derivedPriority =
        exportData.priorityScale === 1
          ? "Critical"
          : exportData.priorityScale === 2
            ? "High"
            : exportData.priorityScale === 3
              ? "Normal"
              : "Low";
      forceComplianceReview = true;
      defaultComplianceNote =
        input.complianceNote?.trim() ||
        "Data export request — requires PM data-sensitivity & approval check.";
      const details: DataExportRequestDetails = {
        kind: "data_export",
        purposes: exportData.purposes,
        ...(purposeOther ? { purposeOther } : {}),
        businessJustification: exportData.businessJustification,
        dataTypes: exportData.dataTypes,
        ...(dataTypeOther ? { dataTypeOther } : {}),
        priorityScale: exportData.priorityScale,
        preferredDueDate: exportData.preferredDueDate,
        ultimateDueDate: exportData.ultimateDueDate,
        ...(exportData.moreDetails?.trim()
          ? { moreDetails: exportData.moreDetails.trim() }
          : {}),
        dataFormat: exportData.dataFormat,
        ...(dataFormatOther ? { dataFormatOther } : {}),
        confidentialityAcknowledgements: ack,
      };
      requestDetails = details;
    } else {
      if (effectiveTitle.length < 4) {
        return NextResponse.json(
          { error: "Title must be at least 4 characters." },
          { status: 400 }
        );
      }
      if (effectiveProblem.length < 10) {
        return NextResponse.json(
          {
            error:
              "Please describe the problem or need in at least 10 characters.",
          },
          { status: 400 }
        );
      }
      if (input.featureDetails) {
        const expectedOutcome = input.featureDetails.expectedOutcome?.trim();
        const similarModel = input.featureDetails.similarModel?.trim();
        const consequencesIfNotImplemented =
          input.featureDetails.consequencesIfNotImplemented?.trim();
        const requestedTimeline =
          input.featureDetails.requestedTimeline?.trim();
        const note = input.featureDetails.requestedTimelineNote?.trim();
        if (
          expectedOutcome ||
          similarModel ||
          consequencesIfNotImplemented ||
          requestedTimeline ||
          note
        ) {
          const details: FeatureRequestDetails = {
            kind: "feature",
            ...(expectedOutcome ? { expectedOutcome } : {}),
            ...(similarModel ? { similarModel } : {}),
            ...(consequencesIfNotImplemented
              ? { consequencesIfNotImplemented }
              : {}),
            ...(requestedTimeline ? { requestedTimeline } : {}),
            ...(note ? { requestedTimelineNote: note } : {}),
          };
          requestDetails = details;
        }
      }
    }

    const lockedTeam = TEAMS.includes(user.team as TeamName)
      ? (user.team as TeamName)
      : null;
    const team: TeamName = lockedTeam ?? input.team;
    const demoSession = isDemoUser(user);
    const effectiveRequesterName = user.name;
    const effectiveRequesterId = user.id;
    const effectiveRequesterRole = user.roleLabel;
    const db = await getDbForUser(user);
    const today = getTodayIso();
    const priority = derivedPriority;
    const complianceStatus = forceComplianceReview ? "review" : "none";
    const complianceNote = forceComplianceReview ? defaultComplianceNote : null;
    const isPmScreened = false;
    const complianceScreenedBy = null;
    const complianceScreenedAt = null;
    const nextReviewLabel = "Next weekly product intake";
    const latestSummary =
      requestType === "data_export"
        ? "Data export request received; queued for PM compliance & extraction review."
        : "Received; queued for the next weekly intake review.";

    const changes: FieldChange[] = [
      {
        field: "Type",
        from: "—",
        to: requestType === "data_export" ? "Data Export" : "Feature Request",
      },
      { field: "Status", from: "—", to: "Submitted" },
      { field: "Next review", from: "—", to: nextReviewLabel },
    ];
    if (priority !== "Not yet assigned") {
      changes.push({ field: "Priority", from: "—", to: priority });
    }
    if (requestType === "feature" && input.featureDetails?.requestedTimeline) {
      changes.push({
        field: "Requested timeline",
        from: "—",
        to: input.featureDetails.requestedTimeline,
      });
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

    const id = await db.transaction(async (tx) => {
      const nextId = await generateNextId(tx, team);
      await tx.execute(
        `INSERT INTO requests (
          id, title, problem, team, requester_name, requester_id, source,
          status, priority, roadmap_link, timing_type, timing_label, timing_end_date,
          next_review_label, next_review_date, compliance_status, compliance_note,
          compliance_screened_by, compliance_screened_at,
          latest_update_summary, latest_update_at, submitted_at, updated_at,
          request_type, request_details_json
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?,
          'Submitted', ?, NULL, 'not_estimated', NULL, NULL,
          ?, NULL, ?, ?,
          ?, ?,
          ?, ?, ?, ?,
          ?, ?
        )`,
        [
          nextId,
          effectiveTitle,
          effectiveProblem,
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
          today,
          requestType,
          requestDetails ? JSON.stringify(requestDetails) : null,
        ]
      );

      await tx.execute(
        `INSERT INTO request_updates (
          request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
        ) VALUES (?, ?, ?, 'submitted', ?, ?, ?)`,
        [
          nextId,
          effectiveRequesterName,
          effectiveRequesterRole,
          JSON.stringify(changes),
          requestType === "data_export"
            ? "New data export request submitted via Request Tracker."
            : "New feature request submitted via Request Tracker.",
          today,
        ]
      );

      await notifyProductTeam(tx, demoSession, {
        requestId: nextId,
        title: `${nextId} submitted by ${effectiveRequesterName} (${team})`,
        message: effectiveTitle,
        createdAt: today,
        excludeUserId: null,
      });

      return nextId;
    });

    const created = await getRequestById(id, db);
    if (created) {
      void dispatchEventNotificationWebhook({
        eventType: "submitted",
        request: created,
        actorName: effectiveRequesterName,
        summary: latestSummary,
        isDemo: demoSession,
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
