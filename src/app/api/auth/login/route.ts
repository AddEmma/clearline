import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookie,
  createSession,
  getAllowedEmailDomain,
  isAllowedOrgEmail,
  isPasswordAuthEnabled,
  mapUserRowToAuthUser,
  normalizeEmail,
  verifyPassword,
  type RawUserRow,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: Request) {
  if (!isPasswordAuthEnabled()) {
    return NextResponse.json(
      {
        error: "Password sign-in is disabled. Please sign in with Google.",
      },
      { status: 403 }
    );
  }

  const limit = checkRateLimit(request, {
    bucket: "auth:login",
    max: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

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

    const db = await getDb();
    const row = await db.queryOne<RawUserRow>(
      "SELECT * FROM users WHERE lower(email) = ? LIMIT 1",
      [email]
    );

    if (!row || !row.password_hash) {
      return NextResponse.json(
        { error: "Invalid email or password." },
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

    const { token } = await createSession(row.id);
    const response = NextResponse.json({
      user: mapUserRowToAuthUser(row),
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
