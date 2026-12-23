import { getDb } from "./db";
import type { NotificationEventType } from "./notifyWebhook";
import { formatTimingSummary, getRequesterStage } from "./rules";
import type { RequestRecord } from "./types";

const RESEND_API_URL = "https://api.resend.com/emails";

const EVENT_HEADLINES: Record<NotificationEventType, string> = {
  submitted: "New request submitted",
  updated: "Request updated",
  declined: "Request declined",
  withdrawn: "Request withdrawn",
  live: "Request is now Live",
};

const EVENT_SUBJECT_PREFIX: Record<NotificationEventType, string> = {
  submitted: "New request",
  updated: "Update on",
  declined: "Declined:",
  withdrawn: "Withdrawn:",
  live: "Now Live:",
};

const EVENT_BADGE_COLORS: Record<
  NotificationEventType,
  { bg: string; border: string; text: string }
> = {
  submitted: { bg: "#e8f8f0", border: "#9fe2c4", text: "#0c6b43" },
  updated: { bg: "#eff6ff", border: "#bfdbfe", text: "#1d4ed8" },
  declined: { bg: "#fff1f2", border: "#fecdd3", text: "#be123c" },
  withdrawn: { bg: "#f8fafc", border: "#cbd5e1", text: "#334155" },
  live: { bg: "#ecfdf5", border: "#a7f3d0", text: "#047857" },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isEmailNotificationConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function getEmailFromAddress(): string {
  return (
    process.env.EMAIL_FROM?.trim() ||
    "Vitara Request Tracker <onboarding@resend.dev>"
  );
}

export function buildNotificationEmail(params: {
  eventType: NotificationEventType;
  request: RequestRecord;
  actorName: string;
  summary: string;
  recipientName?: string;
  appBaseUrl?: string;
}): { subject: string; text: string; html: string } {
  const { eventType, request, actorName, summary, recipientName } = params;
  const origin = (
    params.appBaseUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    ""
  ).trim();
  const requestUrl = origin
    ? `${origin.replace(/\/+$/, "")}/?request=${encodeURIComponent(request.id)}`
    : null;

  const stageLabel = getRequesterStage(request);
  const timingSummary = formatTimingSummary(request);
  const headline = EVENT_HEADLINES[eventType];
  const prefix = EVENT_SUBJECT_PREFIX[eventType];
  const subject = `[Vitara — Request Tracker] ${prefix} ${request.id} — ${request.title}`;
  const greeting = recipientName?.trim()
    ? `Hi ${recipientName.trim().split(/\s+/)[0]},`
    : "Hi,";

  const textLines = [
    greeting,
    "",
    `${headline} by ${actorName}.`,
    "",
    `Request: ${request.id} — ${request.title}`,
    `Department: ${request.team}`,
    `Status: ${stageLabel}`,
    `Timing: ${timingSummary}`,
    `Latest update: ${summary}`,
  ];
  if (requestUrl) {
    textLines.push("", `View request: ${requestUrl}`);
  }
  textLines.push(
    "",
    "— Vitara — Request Tracker",
    "To mute email notifications, open the notification bell in Vitara Request Tracker and turn off Email notifications."
  );

  const palette = EVENT_BADGE_COLORS[eventType];
  const ctaHtml = requestUrl
    ? `<div style="margin-top:20px;">
         <a href="${escapeHtml(requestUrl)}"
            style="display:inline-block;padding:10px 18px;background:#159962;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
           View request ${escapeHtml(request.id)}
         </a>
       </div>`
    : "";

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;background:#ffffff;">
          <div style="font-size:15px;font-weight:700;color:#0f172a;line-height:20px;">Vitara</div>
          <div style="font-size:11px;font-weight:500;color:#64748b;line-height:15px;">Request Tracker</div>
          <div style="margin-top:8px;">
            <span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:600;background:${palette.bg};border:1px solid ${palette.border};color:${palette.text};">
              ${escapeHtml(headline)}
            </span>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 24px;font-size:14px;line-height:22px;color:#1e293b;">
          <p style="margin:0 0 12px 0;">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 16px 0;">
            <strong>${escapeHtml(actorName)}</strong> triggered an update on
            <strong>${escapeHtml(request.id)}</strong>:
            ${escapeHtml(request.title)}
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;font-size:13px;">
            <tr>
              <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;width:110px;">Department</td>
              <td style="padding:8px 12px;color:#0f172a;font-weight:500;border-bottom:1px solid #e2e8f0;">${escapeHtml(request.team)}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Status</td>
              <td style="padding:8px 12px;color:#0f172a;font-weight:500;border-bottom:1px solid #e2e8f0;">${escapeHtml(stageLabel)}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Timing</td>
              <td style="padding:8px 12px;color:#0f172a;font-weight:500;border-bottom:1px solid #e2e8f0;">${escapeHtml(timingSummary)}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;color:#64748b;vertical-align:top;">Latest update</td>
              <td style="padding:8px 12px;color:#0f172a;white-space:pre-line;">${escapeHtml(summary)}</td>
            </tr>
          </table>
          ${ctaHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:14px 24px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:11px;line-height:17px;color:#64748b;">
          Sent by Vitara — Request Tracker. To stop receiving email alerts, open the notification bell in the app and turn off <strong>Email notifications</strong>.
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    subject,
    text: textLines.join("\n"),
    html,
  };
}

export async function sendTestEmail(params: {
  toEmail: string;
  recipientName: string;
  appBaseUrl?: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      error: "RESEND_API_KEY is not configured on the server.",
    };
  }

  const origin = (
    params.appBaseUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    ""
  ).trim();
  const appUrl = origin ? origin.replace(/\/+$/, "") : null;
  const firstName = params.recipientName?.trim().split(/\s+/)[0] || "";
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  const from = getEmailFromAddress();
  const subject = "[Vitara — Request Tracker] Test email notification";

  const textLines = [
    greeting,
    "",
    "This is a test email from Vitara — Request Tracker confirming that Resend email notifications are working for your account.",
    `Recipient: ${params.toEmail}`,
  ];
  if (appUrl) {
    textLines.push("", `Open Vitara Request Tracker: ${appUrl}`);
  }
  textLines.push("", "— Vitara — Request Tracker");

  const ctaHtml = appUrl
    ? `<div style="margin-top:20px;">
         <a href="${escapeHtml(appUrl)}"
            style="display:inline-block;padding:10px 18px;background:#159962;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
           Open Vitara Request Tracker
         </a>
       </div>`
    : "";

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;background:#ffffff;">
          <div style="font-size:15px;font-weight:700;color:#0f172a;line-height:20px;">Vitara</div>
          <div style="font-size:11px;font-weight:500;color:#64748b;line-height:15px;">Request Tracker</div>
          <div style="margin-top:8px;">
            <span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:600;background:#ecfdf5;border:1px solid #a7f3d0;color:#047857;">
              Email delivery active
            </span>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 24px;font-size:14px;line-height:22px;color:#1e293b;">
          <p style="margin:0 0 12px 0;">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 12px 0;">
            This is a test email from <strong>Vitara — Request Tracker</strong> confirming that Resend email notifications are working for <strong>${escapeHtml(params.toEmail)}</strong>.
          </p>
          ${ctaHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:14px 24px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:11px;line-height:17px;color:#64748b;">
          Sent via Resend test action from the notification bell in Vitara Request Tracker.
        </td>
      </tr>
    </table>
  </body>
</html>`;

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.toEmail],
        subject,
        html,
        text: textLines.join("\n"),
      }),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await res.json().catch(() => null)) as {
      id?: string;
      message?: string;
    } | null;

    if (!res.ok) {
      return {
        ok: false,
        error: data?.message || `Resend returned HTTP ${res.status}`,
      };
    }

    return { ok: true, id: data?.id };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Network error while contacting Resend.",
    };
  }
}

export interface EmailRecipient {
  id: string;
  email: string;
  name: string;
}

export function resolveEmailRecipients(params: {
  eventType: NotificationEventType;
  request: RequestRecord;
  actorUserId?: string | null;
}): EmailRecipient[] {
  // Email notifications are strictly for department requesters only
  // (Product Team receives submitted/withdrawn notifications in-app).
  if (params.eventType === "submitted" || params.eventType === "withdrawn") {
    return [];
  }

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, email, name
       FROM users
       WHERE id = ?
         AND role = 'requester'
         AND is_active = 1
         AND COALESCE(email_notifications_enabled, 1) = 1
         AND id NOT LIKE 'demo-%'
         AND email NOT LIKE 'demo+%'`
    )
    .all(params.request.requesterId) as unknown as EmailRecipient[];

  return rows.filter((r) => {
    if (!r.email || !r.email.includes("@")) return false;
    if (params.actorUserId && r.id === params.actorUserId) return false;
    return true;
  });
}

export async function dispatchEventEmailNotifications(params: {
  eventType: NotificationEventType;
  request: RequestRecord;
  actorName: string;
  actorUserId?: string | null;
  summary: string;
  isDemo: boolean;
}): Promise<void> {
  if (params.isDemo) return;
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return;

  let recipients: EmailRecipient[] = [];
  try {
    recipients = resolveEmailRecipients({
      eventType: params.eventType,
      request: params.request,
      actorUserId: params.actorUserId,
    });
  } catch (err) {
    console.warn(
      `Email notification recipient lookup (${params.eventType}) failed:`,
      err instanceof Error ? err.message : String(err)
    );
    return;
  }

  if (recipients.length === 0) return;

  const from = getEmailFromAddress();
  await Promise.allSettled(
    recipients.map(async (recipient) => {
      try {
        const emailContent = buildNotificationEmail({
          eventType: params.eventType,
          request: params.request,
          actorName: params.actorName,
          summary: params.summary,
          recipientName: recipient.name,
        });
        const res = await fetch(RESEND_API_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [recipient.email],
            subject: emailContent.subject,
            html: emailContent.html,
            text: emailContent.text,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          console.warn(
            `Email notification (${params.eventType} -> ${recipient.email}) returned HTTP ${res.status}: ${errText.slice(0, 200)}`
          );
        }
      } catch (err) {
        console.warn(
          `Email notification (${params.eventType} -> ${recipient.email}) skipped:`,
          err instanceof Error ? err.message : String(err)
        );
      }
    })
  );
}
