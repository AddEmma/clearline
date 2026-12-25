import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookie,
  createSession,
  getAllowedEmailDomain,
  getProductAdminEmails,
  hashPassword,
  isAllowedOrgEmail,
  isPasswordAuthEnabled,
  mapUserRowToAuthUser,
  normalizeEmail,
  type RawUserRow,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { checkRateLimit } from "@/lib/rateLimit";
import { SIGNUP_TEAMS } from "@/lib/types";

export const dynamic = "force-dynamic";

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(80, "Full name must be 80 characters or fewer."),
  email: z.string().trim().email("Please enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
  team: z.enum(SIGNUP_TEAMS),
});

export async function POST(request: Request) {
  if (!isPasswordAuthEnabled()) {
    return NextResponse.json(
      {
        error:
          "Self-service password registration is disabled. Please sign in with Google.",
      },
      { status: 403 }
    );
  }

  const limit = checkRateLimit(request, {
    bucket: "auth:register",
    max: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid registration details.",
        },
        { status: 400 }
      );
    }

    const domain = getAllowedEmailDomain();
    const email = normalizeEmail(parsed.data.email);
    if (!isAllowedOrgEmail(email)) {
      return NextResponse.json(
        {
          error: `Only @${domain} organization email addresses can create an account.`,
        },
        { status: 403 }
      );
    }

    if (email.startsWith("demo.") || email.startsWith("demo+")) {
      return NextResponse.json(
        { error: "Reserved demo email prefix cannot be registered." },
        { status: 400 }
      );
    }

    if (getProductAdminEmails().includes(email)) {
      return NextResponse.json(
        {
          error:
            "This organization account must sign in with Google SSO.",
        },
        { status: 403 }
      );
    }

    const db = await getDb();
    const existing = await db.queryOne<{ id: string }>(
      "SELECT id FROM users WHERE lower(email) = ? LIMIT 1",
      [email]
    );

    if (existing) {
      return NextResponse.json(
        {
          error:
            "An account with this email already exists. Please sign in instead.",
        },
        { status: 409 }
      );
    }

    const id = `u-${crypto.randomUUID().slice(0, 12)}`;
    const nowIso = new Date().toISOString();
    const passwordHash = hashPassword(parsed.data.password);

    await db.execute(
      `INSERT INTO users (
        id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'requester', ?, NULL, 1, ?, ?)`,
      [id, email, parsed.data.name, passwordHash, parsed.data.team, nowIso, nowIso]
    );

    const row = await db.queryOne<RawUserRow>(
      "SELECT * FROM users WHERE id = ? LIMIT 1",
      [id]
    );
    if (!row) {
      return NextResponse.json(
        { error: "Failed to create account. Please try again." },
        { status: 500 }
      );
    }

    const { token } = await createSession(id);
    const response = NextResponse.json(
      { user: mapUserRowToAuthUser(row) },
      { status: 201 }
    );
    return attachSessionCookie(response, token);
  } catch (err) {
    console.error("POST /api/auth/register failed:", err);
    return NextResponse.json(
      { error: "Failed to create account. Please try again." },
      { status: 500 }
    );
  }
}
