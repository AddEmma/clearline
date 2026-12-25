import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  destroySessionByToken,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    await destroySessionByToken(token);
  } catch (err) {
    console.warn("Logout session cleanup warning:", err);
  }
  const response = NextResponse.json({ ok: true });
  return clearSessionCookie(response);
}
