import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  OAUTH_NEXT_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  attachSessionCookie,
  createSession,
  getAppBaseUrl,
  isAllowedOrgEmail,
  isGoogleOAuthConfigured,
  isProductAdminEmail,
  normalizeEmail,
  sanitizeRelativeNextPath,
  type RawUserRow,
} from "@/lib/auth";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

function redirectWithError(baseUrl: string, code: string): NextResponse {
  const res = NextResponse.redirect(`${baseUrl}/login?error=${encodeURIComponent(code)}`);
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export async function GET(request: Request) {
  const baseUrl = getAppBaseUrl(request);
  if (!isGoogleOAuthConfigured()) {
    return redirectWithError(baseUrl, "google_not_configured");
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    return redirectWithError(baseUrl, "google_cancelled");
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  if (!code || !state || !expectedState || state !== expectedState) {
    return redirectWithError(baseUrl, "oauth_state_mismatch");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: `${baseUrl}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return redirectWithError(baseUrl, "google_token_failed");
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return redirectWithError(baseUrl, "google_token_failed");
    }

    const profileRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );

    if (!profileRes.ok) {
      return redirectWithError(baseUrl, "google_profile_failed");
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    const email = normalizeEmail(profile.email || "");
    if (!profile.email_verified || !isAllowedOrgEmail(email)) {
      return redirectWithError(baseUrl, "org_domain_only");
    }

    const db = await getDb();
    const nowIso = new Date().toISOString();
    const isAdminEmail = isProductAdminEmail(email);
    const showPickerForAdmin = email === "emmanuel@vitara.ag";
    let userRow = await db.queryOne<RawUserRow>(
      "SELECT * FROM users WHERE lower(email) = ? LIMIT 1",
      [email]
    );

    if (userRow) {
      if (userRow.is_active !== 1) {
        return redirectWithError(baseUrl, "account_disabled");
      }
      if (userRow.google_sub && profile.sub && userRow.google_sub !== profile.sub) {
        return redirectWithError(baseUrl, "google_failed");
      }
      if ((!userRow.google_sub && profile.sub) || userRow.password_hash) {
        await db.execute(
          "UPDATE users SET google_sub = COALESCE(google_sub, ?), password_hash = NULL, updated_at = ? WHERE id = ?",
          [profile.sub || null, nowIso, userRow.id]
        );
        userRow = await db.queryOne<RawUserRow>(
          "SELECT * FROM users WHERE id = ? LIMIT 1",
          [userRow.id]
        );
      }
      if (userRow && showPickerForAdmin) {
        await db.execute(
          "UPDATE users SET role = 'requester', team = 'Not stated', updated_at = ? WHERE id = ?",
          [nowIso, userRow.id]
        );
        userRow = await db.queryOne<RawUserRow>(
          "SELECT * FROM users WHERE id = ? LIMIT 1",
          [userRow.id]
        );
      } else if (
        userRow &&
        isAdminEmail &&
        (userRow.role !== "product" || userRow.team !== "Product")
      ) {
        await db.execute(
          "UPDATE users SET role = 'product', team = 'Product', updated_at = ? WHERE id = ?",
          [nowIso, userRow.id]
        );
        userRow = await db.queryOne<RawUserRow>(
          "SELECT * FROM users WHERE id = ? LIMIT 1",
          [userRow.id]
        );
      }
    } else {
      const id = `g-${crypto.randomUUID().slice(0, 12)}`;
      const displayName = profile.name?.trim() || email.split("@")[0];
      const initialRole = isAdminEmail && !showPickerForAdmin ? "product" : "requester";
      const initialTeam = isAdminEmail && !showPickerForAdmin ? "Product" : "Not stated";
      await db.execute(
        `INSERT INTO users (
          id, email, name, password_hash, role, team, google_sub, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, 1, ?, ?)`,
        [
          id,
          email,
          displayName,
          initialRole,
          initialTeam,
          profile.sub || null,
          nowIso,
          nowIso,
        ]
      );
      userRow = await db.queryOne<RawUserRow>(
        "SELECT * FROM users WHERE id = ? LIMIT 1",
        [id]
      );
    }

    if (!userRow) {
      return redirectWithError(baseUrl, "google_failed");
    }

    const { token } = await createSession(userRow.id);
    const safeNext = sanitizeRelativeNextPath(
      cookieStore.get(OAUTH_NEXT_COOKIE_NAME)?.value
    );
    const response = NextResponse.redirect(`${baseUrl}${safeNext}`);
    response.cookies.set(OAUTH_STATE_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    response.cookies.set(OAUTH_NEXT_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return attachSessionCookie(response, token);
  } catch (err) {
    console.error("Google OAuth callback failed:", err);
    return redirectWithError(baseUrl, "google_failed");
  }
}
