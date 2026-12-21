import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getSheetsSyncStatus,
  pullFromSheets,
  pushAllToSheets,
} from "@/lib/sheetsSync";

export const dynamic = "force-dynamic";

const syncPostSchema = z.object({
  action: z.enum(["push", "pull"]),
  actorRole: z.string().trim().min(1),
});

export async function GET() {
  return NextResponse.json(getSheetsSyncStatus());
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = syncPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid sync request payload." },
        { status: 400 }
      );
    }

    if (parsed.data.actorRole !== "product") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Only Product Team members can run Google Sheets push/pull sync.",
        },
        { status: 403 }
      );
    }

    const status = getSheetsSyncStatus();
    if (!status.configured) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Google Sheets sync is not configured. Set GOOGLE_SHEETS_WEBHOOK_URL in .env.local (see .env.example and docs/SyncBridge.gs).",
        },
        { status: 400 }
      );
    }

    if (parsed.data.action === "push") {
      const result = await pushAllToSheets();
      return NextResponse.json({ ok: true, action: "push", ...result });
    }

    const result = await pullFromSheets();
    return NextResponse.json({ ok: true, action: "pull", ...result });
  } catch (err) {
    console.error("POST /api/sync/sheets failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Google Sheets sync failed. Please try again.",
      },
      { status: 502 }
    );
  }
}
