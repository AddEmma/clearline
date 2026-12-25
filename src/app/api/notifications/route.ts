import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser, isDemoUser } from "@/lib/db";
import {
  getActiveEmailProviderName,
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

    const data = await getNotificationsForRecipient(
      user.id,
      await getDbForUser(user)
    );
    return NextResponse.json({
      ...data,
      webhookConfigured: isNotificationWebhookConfigured(),
      emailConfigured:
        user.role === "requester" && isEmailNotificationConfigured(),
      emailProvider:
        user.role === "requester" ? getActiveEmailProviderName() : null,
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

    const db = await getDbForUser(user);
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
      await db.execute(
        "UPDATE users SET email_notifications_enabled = ?, updated_at = ? WHERE id = ?",
        [enabled ? 1 : 0, new Date().toISOString(), user.id]
      );
      return NextResponse.json({
        ...(await getNotificationsForRecipient(user.id, db)),
        webhookConfigured: isNotificationWebhookConfigured(),
        emailConfigured: isEmailNotificationConfigured(),
        emailNotificationsEnabled: enabled,
      });
    }

    if ("markAllRead" in parsed.data) {
      await db.execute(
        "UPDATE notifications SET is_read = 1 WHERE recipient_id = ?",
        [user.id]
      );
      return NextResponse.json(await getNotificationsForRecipient(user.id, db));
    }

    await db.execute(
      "UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_id = ?",
      [parsed.data.id, user.id]
    );

    return NextResponse.json(await getNotificationsForRecipient(user.id, db));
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
      console.warn(
        `[email] Test email failed (${result.provider ?? "none"} -> ${user.email}):`,
        result.error
      );
      return NextResponse.json(
        {
          error: result.error || "Could not send test email.",
          provider: result.provider ?? null,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      to: user.email,
      id: result.id ?? null,
      provider: result.provider ?? null,
    });
  } catch (err) {
    console.error("POST /api/notifications failed:", err);
    return NextResponse.json(
      { error: "Failed to send test email." },
      { status: 500 }
    );
  }
}
