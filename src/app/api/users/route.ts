import { NextResponse } from "next/server";
import {
  getCurrentSession,
  mapUserRowToAuthUser,
  type RawUserRow,
} from "@/lib/auth";
import { getDb } from "@/lib/db";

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

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM users
       ORDER BY CASE role WHEN 'product' THEN 0 WHEN 'stakeholder' THEN 1 ELSE 2 END,
                name COLLATE NOCASE ASC`
    )
    .all() as unknown as RawUserRow[];

  return NextResponse.json({
    users: rows.map(mapUserRowToAuthUser),
  });
}
