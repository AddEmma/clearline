import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser, isDemoUser } from "@/lib/db";
import { dispatchEventNotificationWebhook } from "@/lib/notifyWebhook";
import { getRequestById, notifyProductTeam } from "@/lib/queries";
import { getTodayIso, isOpenStatus } from "@/lib/rules";
import type { FieldChange } from "@/lib/types";

export const dynamic = "force-dynamic";

const withdrawSchema = z.object({
  actorId: z.string().trim().min(2).max(80),
  actorName: z.string().trim().min(2).max(80),
  actorRoleLabel: z.string().trim().min(2).max(60).optional(),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(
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

    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = withdrawSchema.safeParse({
      ...body,
      actorId: user.id,
      actorName: user.name,
      actorRoleLabel: user.roleLabel,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid withdrawal payload.",
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const db = getDbForUser(user);
    const existing = getRequestById(id, db);

    if (!existing) {
      return NextResponse.json(
        { error: `Request "${id}" not found.` },
        { status: 404 }
      );
    }

    if (!isOpenStatus(existing.status)) {
      return NextResponse.json(
        {
          error: `Request ${id} is already "${existing.status}" and cannot be withdrawn.`,
        },
        { status: 400 }
      );
    }

    if (user.role !== "requester" || existing.requesterId !== user.id) {
      return NextResponse.json(
        {
          error: `Only the requester (${existing.requesterName}) can withdraw this request.`,
        },
        { status: 403 }
      );
    }

    const today = getTodayIso();
    const reasonText =
      input.reason?.trim() || "Withdrawn by requester — no longer needed.";
    const changes: FieldChange[] = [
      { field: "Status", from: existing.status, to: "Withdrawn" },
    ];

    db.exec("BEGIN TRANSACTION;");
    try {
      db.prepare(
        `UPDATE requests SET
          status = 'Withdrawn',
          timing_type = 'not_estimated',
          timing_label = NULL,
          timing_end_date = NULL,
          next_review_label = NULL,
          next_review_date = NULL,
          displaced_by_id = NULL,
          dev_stage = 'none',
          released_at = NULL,
          release_note = NULL,
          latest_update_summary = ?,
          latest_update_at = ?,
          updated_at = ?
        WHERE id = ?`
      ).run(reasonText, today, today, id);

      db.prepare(
        `INSERT INTO request_updates (
          request_id, editor_name, editor_role, action_type, changes_json, reason, created_at
        ) VALUES (?, ?, ?, 'withdrawn', ?, ?, ?)`
      ).run(
        id,
        input.actorName,
        input.actorRoleLabel || `${existing.team} Requester`,
        JSON.stringify(changes),
        reasonText,
        today
      );

      notifyProductTeam(db, isDemoUser(user), {
        requestId: id,
        title: `${id} withdrawn by ${input.actorName}`,
        message: reasonText,
        createdAt: today,
      });

      db.exec("COMMIT;");
    } catch (txErr) {
      db.exec("ROLLBACK;");
      throw txErr;
    }

    const updated = getRequestById(id, db);
    if (updated) {
      void dispatchEventNotificationWebhook({
        eventType: "withdrawn",
        request: updated,
        actorName: input.actorName,
        summary: reasonText,
        isDemo: isDemoUser(user),
      });
    }
    return NextResponse.json(updated);
  } catch (err) {
    console.error("POST /api/requests/[id]/withdraw failed:", err);
    return NextResponse.json(
      { error: "Failed to withdraw request." },
      { status: 500 }
    );
  }
}
