import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser } from "@/lib/db";
import { isNotificationWebhookConfigured } from "@/lib/notifyWebhook";
import { getNotificationsForRecipient } from "@/lib/queries";

export const dynamic = "force-dynamic";

const patchNotificationSchema = z.union([
  z.object({
    id: z.number().int().positive(),
  }),
  z.object({
    markAllRead: z.literal(true),
  }),
]);

export async function GET() {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const data = getNotificationsForRecipient(user.id, getDbForUser(user));
    return NextResponse.json({
      ...data,
      webhookConfigured: isNotificationWebhookConfigured(),
    });
  } catch (err) {
    console.error("GET /api/notifications failed:", err);
    return NextResponse.json(
      { error: "Failed to load notifications." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = patchNotificationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid notification update payload." },
        { status: 400 }
      );
    }

    const db = getDbForUser(user);
    if ("markAllRead" in parsed.data) {
      db.prepare(
        "UPDATE notifications SET is_read = 1 WHERE recipient_id = ?"
      ).run(user.id);
      return NextResponse.json(getNotificationsForRecipient(user.id, db));
    }

    db.prepare(
      "UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_id = ?"
    ).run(parsed.data.id, user.id);

    return NextResponse.json(getNotificationsForRecipient(user.id, db));
  } catch (err) {
    console.error("PATCH /api/notifications failed:", err);
    return NextResponse.json(
      { error: "Failed to update notifications." },
      { status: 500 }
    );
  }
}
