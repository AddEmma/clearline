import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachSessionCookie,
  createSession,
  getAllowedEmailDomain,
  mapUserRowToAuthUser,
  type RawUserRow,
} from "@/lib/auth";
import { getDb, getDemoDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const demoSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter a name (at least 2 characters).")
    .max(60, "Name must be 60 characters or fewer."),
  team: z.enum(["Ops", "Logistics", "Finance", "BD", "Product"]),
  role: z.enum(["requester", "stakeholder", "product"]).optional(),
});

export async function POST(request: Request) {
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

    const { name, team } = parsed.data;
    const role =
      team === "Product"
        ? "product"
        : parsed.data.role === "stakeholder"
          ? "stakeholder"
          : "requester";
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 24) || "user";
    const teamSlug = team.toLowerCase();
    const id =
      role === "stakeholder"
        ? `demo-${slug}-${teamSlug}-stakeholder`
        : `demo-${slug}-${teamSlug}`;
    const email =
      role === "stakeholder"
        ? `demo.${slug}.${teamSlug}.stakeholder@${getAllowedEmailDomain()}`
        : `demo.${slug}.${teamSlug}@${getAllowedEmailDomain()}`;
    const nowIso = new Date().toISOString();

    const db = getDb();
    db.prepare(
      `INSERT INTO users (
        id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, ?, ?, NULL, 1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        role = excluded.role,
        team = excluded.team,
        is_active = 1,
        updated_at = excluded.updated_at`
    ).run(id, email, name, role, team, nowIso, nowIso);

    const userRow = db
      .prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
      .get(id) as unknown as RawUserRow | undefined;

    if (!userRow) {
      return NextResponse.json(
        { error: "Could not start demo session." },
        { status: 500 }
      );
    }

    // Pre-initialize the isolated Demo sandbox database with sample PRD requests
    getDemoDb();

    const { token } = createSession(userRow.id);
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
