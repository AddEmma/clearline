import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { isDemoUser, resetDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    if (user.role !== "product") {
      return NextResponse.json(
        { error: "Only Product Team members can reset demo data." },
        { status: 403 }
      );
    }
    resetDatabase({ isDemo: isDemoUser(user) });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/reset failed:", err);
    return NextResponse.json(
      { error: "Failed to reset demo database." },
      { status: 500 }
    );
  }
}
