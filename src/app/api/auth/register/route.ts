import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookie,
  createSession,
  getAllowedEmailDomain,
  hashPassword,
  isAllowedOrgEmail,
  mapUserRowToAuthUser,
  normalizeEmail,
  type RawUserRow,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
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

    const db = getDb();
    const existing = db
      .prepare("SELECT id FROM users WHERE email = ? LIMIT 1")
      .get(email) as { id: string } | undefined;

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

    db.prepare(
      `INSERT INTO users (
        id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'requester', ?, NULL, 1, ?, ?)`
    ).run(id, email, parsed.data.name, passwordHash, parsed.data.team, nowIso, nowIso);

    const row = db
      .prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
      .get(id) as unknown as RawUserRow;

    const { token } = createSession(id);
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
