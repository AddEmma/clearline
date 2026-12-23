import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getDb, getDbForUser, isDemoUser } from "@/lib/db";
import {
  isEmailNotificationConfigured,
  sendTestEmail,
} from "@/lib/notifyEmail";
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
  z.object({
    emailNotificationsEnabled: z.boolean(),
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
      emailConfigured:
        user.role === "requester" && isEmailNotificationConfigured(),
      emailNotificationsEnabled:
        user.role === "requester"
          ? user.emailNotificationsEnabled !== false
          : false,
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
    if ("emailNotificationsEnabled" in parsed.data) {
      if (user.role !== "requester") {
        return NextResponse.json(
          {
            error:
              "Email notifications are only available for department requesters.",
          },
          { status: 403 }
        );
      }
      const enabled = parsed.data.emailNotificationsEnabled;
      getDb()
        .prepare(
          "UPDATE users SET email_notifications_enabled = ?, updated_at = ? WHERE id = ?"
        )
        .run(enabled ? 1 : 0, new Date().toISOString(), user.id);
      return NextResponse.json({
        ...getNotificationsForRecipient(user.id, db),
        webhookConfigured: isNotificationWebhookConfigured(),
        emailConfigured: isEmailNotificationConfigured(),
        emailNotificationsEnabled: enabled,
      });
    }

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

export async function POST() {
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
        {
          error:
            "Email notifications are only available for department requesters.",
        },
        { status: 403 }
      );
    }

    if (isDemoUser(user)) {
      return NextResponse.json(
        {
          error:
            "Test emails are disabled in Demo mode. Sign in with your @vitara.ag account to test live delivery.",
        },
        { status: 400 }
      );
    }

    if (!isEmailNotificationConfigured()) {
      return NextResponse.json(
        { error: "Email notifications are not configured on the server." },
        { status: 400 }
      );
    }

    const result = await sendTestEmail({
      toEmail: user.email,
      recipientName: user.name,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "Could not send test email." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      to: user.email,
      id: result.id ?? null,
    });
  } catch (err) {
    console.error("POST /api/notifications failed:", err);
    return NextResponse.json(
      { error: "Failed to send test email." },
      { status: 500 }
    );
  }
}
