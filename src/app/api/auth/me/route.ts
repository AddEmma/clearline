import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getAllowedEmailDomain,
  getCurrentSession,
  isGoogleOAuthConfigured,
  isProductAdminEmail,
  mapUserRowToAuthUser,
  type RawUserRow,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ONBOARDING_DEPARTMENTS } from "@/lib/types";

export const dynamic = "force-dynamic";

const patchTeamSchema = z.object({
  team: z.enum(ONBOARDING_DEPARTMENTS),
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
        { error: "Please select a valid department." },
        { status: 400 }
      );
    }

    if (user.team !== "Not stated") {
      return NextResponse.json(
        {
          error:
            "Your department is already assigned. Contact the Product Team to change it.",
        },
        { status: 403 }
      );
    }

    const db = getDb();
    if (parsed.data.team === "Product") {
      if (!isProductAdminEmail(user.email)) {
        return NextResponse.json(
          {
            error: "Product Manager access is restricted to approved emails.",
          },
          { status: 403 }
        );
      }
      db.prepare(
        "UPDATE users SET role = 'product', team = 'Product', updated_at = ? WHERE id = ?"
      ).run(new Date().toISOString(), user.id);
    } else {
      const nextRole = user.role === "stakeholder" ? "stakeholder" : "requester";
      db.prepare(
        "UPDATE users SET role = ?, team = ?, updated_at = ? WHERE id = ?"
      ).run(nextRole, parsed.data.team, new Date().toISOString(), user.id);
    }

    const row = db
      .prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
      .get(user.id) as unknown as RawUserRow;

    return NextResponse.json({ user: mapUserRowToAuthUser(row) });
  } catch (err) {
    console.error("PATCH /api/auth/me failed:", err);
    return NextResponse.json(
      { error: "Failed to save department selection." },
      { status: 500 }
    );
  }
}
