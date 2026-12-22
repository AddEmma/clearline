import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getAllowedEmailDomain,
  getCurrentSession,
  isGoogleOAuthConfigured,
  mapUserRowToAuthUser,
  type RawUserRow,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { SIGNUP_TEAMS } from "@/lib/types";

export const dynamic = "force-dynamic";

const patchTeamSchema = z.object({
  team: z.enum(SIGNUP_TEAMS),
});

export async function GET() {
  const user = await getCurrentSession();
  return NextResponse.json({
    user,
    googleOAuthEnabled: isGoogleOAuthConfigured(),
    allowedDomain: getAllowedEmailDomain(),
  });
}

export async function PATCH(request: Request) {
  const user = await getCurrentSession();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = patchTeamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please select a valid team." },
        { status: 400 }
      );
    }

    if (user.role === "product") {
      return NextResponse.json(
        { error: "Product Team accounts already have cross-team access." },
        { status: 400 }
      );
    }

    if (user.team !== "Not stated") {
      return NextResponse.json(
        {
          error:
            "Your team is already assigned. Contact the Product Team to change it.",
        },
        { status: 403 }
      );
    }

    const db = getDb();
    db.prepare(
      "UPDATE users SET team = ?, updated_at = ? WHERE id = ?"
    ).run(parsed.data.team, new Date().toISOString(), user.id);

    const row = db
      .prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
      .get(user.id) as unknown as RawUserRow;

    return NextResponse.json({ user: mapUserRowToAuthUser(row) });
  } catch (err) {
    console.error("PATCH /api/auth/me failed:", err);
    return NextResponse.json(
      { error: "Failed to save team selection." },
      { status: 500 }
    );
  }
}
