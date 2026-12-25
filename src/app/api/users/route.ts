import { NextResponse } from "next/server";
import {
  getCurrentSession,
  mapUserRowToAuthUser,
  type RawUserRow,
} from "@/lib/auth";
import { getDbForUser, isDemoUser } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }
  if (session.role !== "product") {
    return NextResponse.json(
      { error: "Only Product Team members can view and manage users." },
      { status: 403 }
    );
  }

  const db = await getDbForUser(session);
  const rows = await db.queryAll<RawUserRow>(
    isDemoUser(session)
      ? `SELECT * FROM users
         WHERE id LIKE 'demo-%'
         ORDER BY CASE role WHEN 'product' THEN 0 ELSE 1 END,
                  lower(name) ASC`
      : `SELECT * FROM users
         WHERE id NOT LIKE 'demo-%'
         ORDER BY CASE role WHEN 'product' THEN 0 ELSE 1 END,
                  lower(name) ASC`
  );

  return NextResponse.json({
    users: rows.map(mapUserRowToAuthUser),
  });
}
