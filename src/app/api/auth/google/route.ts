import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE_NAME,
  getAllowedEmailDomain,
  getAppBaseUrl,
  isGoogleOAuthConfigured,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const baseUrl = getAppBaseUrl(request);
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${baseUrl}/login?error=google_not_configured`);
  }

  const state = crypto.randomBytes(16).toString("hex");
  const allowedDomain = getAllowedEmailDomain();
  const redirectUri = `${baseUrl}/api/auth/google/callback`;

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!.trim());
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("hd", allowedDomain);
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return response;
}
