import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookie,
  createSession,
  getAllowedEmailDomain,
  isAllowedOrgEmail,
  isProductAdminEmail,
  mapUserRowToAuthUser,
  normalizeEmail,
  verifyPassword,
  type RawUserRow,
} from "@/lib/auth";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid credentials." },
        { status: 400 }
      );
    }

    const domain = getAllowedEmailDomain();
    const email = normalizeEmail(parsed.data.email);
    if (!isAllowedOrgEmail(email)) {
      return NextResponse.json(
        {
          error: `Only @${domain} organization accounts can sign in.`,
        },
        { status: 403 }
      );
    }

    const db = getDb();
    const row = db
      .prepare("SELECT * FROM users WHERE email = ? LIMIT 1")
      .get(email) as unknown as RawUserRow | undefined;

    if (!row || !row.password_hash) {
      return NextResponse.json(
        {
          error: row && !row.password_hash
            ? "This account uses Google Sign-In. Please continue with Google."
            : "Invalid email or password.",
        },
        { status: 401 }
      );
    }

    if (!verifyPassword(parsed.data.password, row.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (row.is_active !== 1) {
      return NextResponse.json(
        {
          error:
            "This account has been deactivated. Contact the Product Team.",
        },
        { status: 403 }
      );
    }

    let effectiveRow = row;
    if (isProductAdminEmail(row.email)) {
      db.prepare(
        "UPDATE users SET role = 'requester', team = 'Not stated', updated_at = ? WHERE id = ?"
      ).run(new Date().toISOString(), row.id);
      effectiveRow = db
        .prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
        .get(row.id) as unknown as RawUserRow;
    } else if (row.role !== "product") {
      db.prepare(
        "UPDATE users SET team = 'Not stated', updated_at = ? WHERE id = ?"
      ).run(new Date().toISOString(), row.id);
      effectiveRow = db
        .prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
        .get(row.id) as unknown as RawUserRow;
    }

    const { token } = createSession(effectiveRow.id);
    const response = NextResponse.json({
      user: mapUserRowToAuthUser(effectiveRow),
    });
    return attachSessionCookie(response, token);
  } catch (err) {
    console.error("POST /api/auth/login failed:", err);
    return NextResponse.json(
      { error: "Failed to sign in. Please try again." },
      { status: 500 }
    );
  }
}
