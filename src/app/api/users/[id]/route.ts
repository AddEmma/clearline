import { NextResponse } from "next/server";
import { z } from "zod";
import {
  destroyAllUserSessions,
  getCurrentSession,
  mapUserRowToAuthUser,
  type RawUserRow,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { TEAMS } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_USER_TEAMS = [...TEAMS, "Product"] as const;

const updateUserSchema = z.object({
  role: z.enum(["requester", "product", "stakeholder"]).optional(),
  team: z.enum(ALLOWED_USER_TEAMS).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }
  if (session.role !== "product") {
    return NextResponse.json(
      { error: "Only Product Team members can manage users." },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user update." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
      .get(id) as unknown as RawUserRow | undefined;

    if (!existing) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const nextRole = parsed.data.role ?? existing.role;
    const nextTeam =
      parsed.data.team ??
      (nextRole === "product" ? "Product" : existing.team === "Product" ? "Ops" : existing.team);
    const nextActive =
      parsed.data.isActive !== undefined
        ? parsed.data.isActive
          ? 1
          : 0
        : existing.is_active;

    // Prevent demoting or deactivating the last active Product Team account
    const wasActiveProduct =
      existing.role === "product" && existing.is_active === 1;
    const stillActiveProduct = nextRole === "product" && nextActive === 1;
    if (wasActiveProduct && !stillActiveProduct) {
      const countRow = db
        .prepare(
          "SELECT COUNT(*) as count FROM users WHERE role = 'product' AND is_active = 1"
        )
        .get() as { count: number } | undefined;
      if (!countRow || countRow.count <= 1) {
        return NextResponse.json(
          {
            error: "At least one active Product Team account must remain.",
          },
          { status: 400 }
        );
      }
    }

    db.prepare(
      `UPDATE users SET role = ?, team = ?, is_active = ?, updated_at = ? WHERE id = ?`
    ).run(nextRole, nextTeam, nextActive, new Date().toISOString(), id);

    if (nextActive === 0) {
      destroyAllUserSessions(id);
    }

    const updated = db
      .prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
      .get(id) as unknown as RawUserRow;

    return NextResponse.json({ user: mapUserRowToAuthUser(updated) });
  } catch (err) {
    console.error("PATCH /api/users/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to update user." },
      { status: 500 }
    );
  }
}
