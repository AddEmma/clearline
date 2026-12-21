import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getNotificationsForRecipient } from "@/lib/queries";

export const dynamic = "force-dynamic";

const patchNotificationSchema = z.union([
  z.object({
    id: z.number().int().positive(),
    recipientId: z.string().trim().min(1).optional(),
  }),
  z.object({
    recipientId: z.string().trim().min(1),
    markAllRead: z.literal(true),
  }),
]);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const recipientId = searchParams.get("recipientId")?.trim();

    if (!recipientId) {
      return NextResponse.json({ notifications: [], unreadCount: 0 });
    }

    const data = getNotificationsForRecipient(recipientId);
    return NextResponse.json(data);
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
    const body = await request.json();
    const parsed = patchNotificationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid notification update payload." },
        { status: 400 }
      );
    }

    const db = getDb();
    if ("markAllRead" in parsed.data) {
      db.prepare(
        "UPDATE notifications SET is_read = 1 WHERE recipient_id = ?"
      ).run(parsed.data.recipientId);
      const data = getNotificationsForRecipient(parsed.data.recipientId, db);
      return NextResponse.json(data);
    }

    db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ?").run(
      parsed.data.id
    );

    if (parsed.data.recipientId) {
      const data = getNotificationsForRecipient(parsed.data.recipientId, db);
      return NextResponse.json(data);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/notifications failed:", err);
    return NextResponse.json(
      { error: "Failed to update notifications." },
      { status: 500 }
    );
  }
}
