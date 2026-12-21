import { NextResponse } from "next/server";
import { resetDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    resetDatabase();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/reset failed:", err);
    return NextResponse.json(
      { error: "Failed to reset demo database." },
      { status: 500 }
    );
  }
}
