import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookie,
  createSession,
  getAllowedEmailDomain,
  mapUserRowToAuthUser,
  normalizeEmail,
  type RawUserRow,
} from "@/lib/auth";
import { getDemoDb } from "@/lib/db";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const demoSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter a name (at least 2 characters).")
    .max(60, "Name must be 60 characters or fewer."),
  email: z.string().trim().email("Please enter a valid email address.").optional(),
  team: z.enum(["Ops", "Logistics", "Finance", "BD", "HR", "Leadership", "Product"]),
  role: z.enum(["requester", "stakeholder", "product"]).optional(),
});

export async function POST(request: Request) {
  const limit = checkRateLimit(request, {
    bucket: "auth:demo",
    max: 30,
    windowMs: 10 * 60 * 1000,
  });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many demo sign-in requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = demoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Please enter a valid name and select a team.",
        },
        { status: 400 }
      );
    }

    const { name } = parsed.data;
    const isStakeholder =
      parsed.data.team === "Leadership" || parsed.data.role === "stakeholder";
    const role =
      parsed.data.team === "Product"
        ? "product"
        : isStakeholder
          ? "stakeholder"
          : "requester";
    const team = isStakeholder ? "Leadership" : parsed.data.team;
    let id: string;
    let email: string;
    if (team === "Product" && parsed.data.email) {
      const normalizedPmEmail = normalizeEmail(parsed.data.email);
      const localSlug =
        normalizedPmEmail
          .split("@")[0]
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 24) || "pm";
      id = `demo-${localSlug}-product`;
      email = `demo+${normalizedPmEmail}`;
    } else {
      const slug =
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 24) || "user";
      const teamSlug = team.toLowerCase();
      id = `demo-${slug}-${teamSlug}`;
      email = `demo.${slug}.${teamSlug}@${getAllowedEmailDomain()}`;
    }
    const nowIso = new Date().toISOString();

    const db = await getDemoDb();
    await db.execute("DELETE FROM sessions WHERE expires_at <= ?", [nowIso]);

    const demoUserCount = await db.queryOne<{ count: number | string }>(
      "SELECT COUNT(*) as count FROM users WHERE id LIKE 'demo-%'"
    );
    const totalDemoUsers = Number(demoUserCount?.count ?? 0);
    if (totalDemoUsers > 200) {
      await db.execute(
        `DELETE FROM users
         WHERE id IN (
           SELECT u.id
           FROM users u
           LEFT JOIN sessions s ON s.user_id = u.id AND s.expires_at > ?
           WHERE u.id LIKE 'demo-%' AND s.token_hash IS NULL
           ORDER BY u.updated_at ASC
           LIMIT ?
         )`,
        [nowIso, totalDemoUsers - 150]
      );
    }

    await db.execute(
      `INSERT INTO users (
        id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, ?, ?, NULL, 1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        email = excluded.email,
        name = excluded.name,
        role = excluded.role,
        team = excluded.team,
        is_active = 1,
        updated_at = excluded.updated_at`,
      [id, email, name, role, team, nowIso, nowIso]
    );

    const userRow = await db.queryOne<RawUserRow>(
      "SELECT * FROM users WHERE id = ? LIMIT 1",
      [id]
    );

    if (!userRow) {
      return NextResponse.json(
        { error: "Could not start demo session." },
        { status: 500 }
      );
    }

    const { token } = await createSession(userRow.id);
    const response = NextResponse.json({
      ok: true,
      user: mapUserRowToAuthUser(userRow),
    });
    return attachSessionCookie(response, token);
  } catch (err) {
    console.error("POST /api/auth/demo failed:", err);
    return NextResponse.json(
      { error: "Could not start demo session. Please try again." },
      { status: 500 }
    );
  }
}
