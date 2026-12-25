import { formatRequestStatusCard } from "./digest";
import { formatTimingSummary } from "./rules";
import type { RequestRecord } from "./types";

export type NotificationEventType =
  | "submitted"
  | "updated"
  | "declined"
  | "withdrawn"
  | "live"
  | "followup";

const EVENT_HEADLINES: Record<NotificationEventType, string> = {
  submitted: "New request submitted",
  updated: "Request updated",
  declined: "Request declined",
  withdrawn: "Request withdrawn",
  live: "Request is now Live",
  followup: "Follow-up requested",
};

export function isNotificationWebhookConfigured(): boolean {
  return Boolean(process.env.NOTIFICATION_WEBHOOK_URL?.trim());
}

export async function dispatchEventNotificationWebhook(params: {
  eventType: NotificationEventType;
  request: RequestRecord;
  actorName: string;
  summary: string;
  isDemo: boolean;
}): Promise<void> {
  if (params.isDemo) return;
  const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;

  const origin = process.env.NEXT_PUBLIC_APP_URL?.trim() || undefined;
  const link = origin
    ? `${origin.replace(/\/+$/, "")}/?request=${encodeURIComponent(params.request.id)}`
    : null;
  const headline = `${EVENT_HEADLINES[params.eventType]} by ${params.actorName}`;
  const card = formatRequestStatusCard(params.request, origin);

  const payload = {
    event: params.eventType,
    requestId: params.request.id,
    title: params.request.title,
    team: params.request.team,
    status: params.request.status,
    timing: formatTimingSummary(params.request),
    actor: params.actorName,
    summary: params.summary,
    link,
    text: `${headline}\n${card}`,
  };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      console.warn(
        `Notification webhook (${params.eventType}) returned HTTP ${res.status}`
      );
    }
  } catch (err) {
    console.warn(
      `Notification webhook (${params.eventType}) skipped:`,
      err instanceof Error ? err.message : String(err)
    );
  }
}
