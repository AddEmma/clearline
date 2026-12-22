import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { isDemoUser } from "@/lib/db";

export const dynamic = "force-dynamic";

const sendDigestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(10, "Digest content is too short.")
    .max(16000, "Digest content exceeds maximum length."),
  subject: z.string().trim().max(200).optional(),
});

function getWebhookInfo(): { configured: boolean; webhookUrl: string; host: string | null } {
  const webhookUrl = process.env.DIGEST_WEBHOOK_URL?.trim() || "";
  if (!webhookUrl) {
    return { configured: false, webhookUrl: "", host: null };
  }
  try {
    return {
      configured: true,
      webhookUrl,
      host: new URL(webhookUrl).host,
    };
  } catch {
    return { configured: true, webhookUrl, host: null };
  }
}

export async function GET() {
  const user = await getCurrentSession();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }
  const { configured, host } = getWebhookInfo();
  return NextResponse.json({
    configured,
    host,
    demoMode: isDemoUser(user),
  });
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

    const body = await request.json().catch(() => ({}));
    const parsed = sendDigestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid digest payload." },
        { status: 400 }
      );
    }

    if (isDemoUser(user)) {
      return NextResponse.json({
        ok: true,
        simulated: true,
        message:
          "Demo mode: webhook delivery simulated (no external message sent).",
      });
    }

    const { configured, webhookUrl } = getWebhookInfo();
    if (!configured) {
      return NextResponse.json(
        {
          error:
            "DIGEST_WEBHOOK_URL is not configured in .env.local. Copy or download the digest instead.",
        },
        { status: 400 }
      );
    }

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: parsed.data.text,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return NextResponse.json(
        {
          error: `Webhook returned HTTP ${res.status}${detail ? `: ${detail.slice(0, 120)}` : ""}`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      simulated: false,
      message: "Digest sent to configured webhook.",
    });
  } catch (err) {
    console.error("POST /api/digest/send failed:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === "TimeoutError"
            ? "Webhook request timed out after 8 seconds."
            : "Failed to send digest to webhook.",
      },
      { status: 500 }
    );
  }
}
