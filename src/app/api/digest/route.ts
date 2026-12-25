import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser, isDemoUser } from "@/lib/db";
import { buildUpdateDigest } from "@/lib/digest";
import { getAllRequestsData } from "@/lib/queries";
import { TEAMS, type TeamName } from "@/lib/types";

export const dynamic = "force-dynamic";

const digestPostSchema = z.object({
  team: z.union([z.literal("All"), z.enum(TEAMS)]).default("All"),
  windowDays: z.union([
    z.literal(7),
    z.literal(14),
    z.literal(30),
    z.literal(365),
  ]),
  fromDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid start date.")
    .optional(),
  toDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid end date.")
    .optional(),
  format: z.enum(["email", "markdown"]).default("email"),
  origin: z.string().trim().max(240).optional(),
  sendWebhook: z.boolean().optional(),
});

export async function GET() {
  const user = await getCurrentSession();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }
  return NextResponse.json({
    webhookConfigured: Boolean(process.env.DIGEST_WEBHOOK_URL?.trim()),
    isDemo: isDemoUser(user),
  });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Authentication required." },
        { status: 401 }
      );
    }
    if (user.role !== "product") {
      return NextResponse.json(
        {
          ok: false,
          error: "Only Product Team members can publish a digest webhook.",
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = digestPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? "Invalid digest request.",
        },
        { status: 400 }
      );
    }

    const { team, windowDays, fromDate, toDate, format, origin, sendWebhook } =
      parsed.data;
    if (fromDate && toDate && toDate < fromDate) {
      return NextResponse.json(
        {
          ok: false,
          error: "End date must be on or after the start date.",
        },
        { status: 400 }
      );
    }
    const { requests, today } = await getAllRequestsData(
      await getDbForUser(user)
    );
    const digest = buildUpdateDigest(requests, {
      team: team as "All" | TeamName,
      windowDays,
      fromDate,
      toDate,
      today,
      format,
      origin,
    });

    if (!sendWebhook) {
      return NextResponse.json({
        ok: true,
        simulated: false,
        ...digest,
      });
    }

    if (isDemoUser(user)) {
      return NextResponse.json({
        ok: true,
        simulated: true,
        message:
          "Demo mode: webhook delivery simulated (no external message sent).",
        ...digest,
      });
    }

    const webhookUrl = process.env.DIGEST_WEBHOOK_URL?.trim();
    if (!webhookUrl) {
      return NextResponse.json(
        {
          ok: false,
          error: "DIGEST_WEBHOOK_URL is not configured in .env.local.",
        },
        { status: 400 }
      );
    }

    const webhookRes = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: digest.body,
        subject: digest.subject,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!webhookRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `Digest webhook returned HTTP ${webhookRes.status}.`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      simulated: false,
      message: "Weekly update digest sent to webhook.",
      ...digest,
    });
  } catch (err) {
    console.error("POST /api/digest failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate or send digest.",
      },
      { status: 500 }
    );
  }
}
