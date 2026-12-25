import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getDb, getDemoDb, isDemoUser } from "./db";
import type { AuthUser, PersonaRole } from "./types";

export const SESSION_COOKIE_NAME = "cl_session";
export const OAUTH_STATE_COOKIE_NAME = "cl_oauth_state";
export const OAUTH_NEXT_COOKIE_NAME = "cl_oauth_next";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export function isPasswordAuthEnabled(): boolean {
  return process.env.ALLOW_PASSWORD_AUTH === "true";
}

export function sanitizeRelativeNextPath(
  raw: string | null | undefined
): string {
  const value = String(raw ?? "").trim();
  if (
    !value ||
    value.length > 200 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\r\n]/.test(value)
  ) {
    return "/";
  }
  return value;
}

export interface RawUserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  role: string;
  team: string;
  google_sub: string | null;
  is_active: number;
  email_notifications_enabled?: number;
  created_at: string;
  updated_at: string;
}

export function getAllowedEmailDomain(): string {
  return (
    process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase() || "vitara.ag"
  ).replace(/^@/, "");
}

export function normalizeEmail(email: string): string {
  return String(email || "").trim().toLowerCase();
}

export function isAllowedOrgEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  const parts = normalized.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  return parts[1] === getAllowedEmailDomain();
}

export const DEFAULT_PRODUCT_ADMIN_EMAILS: readonly string[] = [
  "benjamina@vitara.ag",
  "emmanuel@vitara.ag",
];

export function getProductAdminEmails(): string[] {
  const envList = (process.env.PRODUCT_ADMIN_EMAILS || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_PRODUCT_ADMIN_EMAILS, ...envList]));
}

export function isProductAdminEmail(email: string): boolean {
  return getProductAdminEmails().includes(normalizeEmail(email));
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(
  password: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, "hex");
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    return (
      derived.length === keyBuf.length &&
      crypto.timingSafeEqual(derived, keyBuf)
    );
  } catch {
    return false;
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function roleLabelFor(role: PersonaRole, team: string): string {
  if (role === "product") return "Product Team";
  if (role === "stakeholder") return "Stakeholder / Lead";
  const labelTeam = !team || team === "Not stated" ? "Department" : team;
  return `${labelTeam} Requester`;
}

export function roleDescriptionFor(role: PersonaRole, team: string): string {
  if (role === "product") {
    return "Full cross-department backlog visibility. Review requests, manage dev stages, and manage users.";
  }
  if (role === "stakeholder") {
    return "Read-only visibility across all departments to track planned vs. under-review requests.";
  }
  return `Submit and track ${team} requests, and withdraw your own open requests.`;
}

export function mapUserRowToAuthUser(row: RawUserRow): AuthUser {
  const role: PersonaRole =
    row.role === "product"
      ? "product"
      : row.role === "stakeholder"
        ? "stakeholder"
        : "requester";
  const displayEmail =
    row.id.startsWith("demo-") && row.email.startsWith("demo+")
      ? row.email.slice("demo+".length)
      : row.email;
  return {
    id: row.id,
    email: displayEmail,
    name: row.name,
    role,
    roleLabel: roleLabelFor(role, row.team),
    team: row.team,
    description: roleDescriptionFor(role, row.team),
    isActive: row.is_active === 1,
    canSelectProductManager: isProductAdminEmail(displayEmail),
    emailNotificationsEnabled: row.email_notifications_enabled !== 0,
  };
}

export async function createSession(userId: string): Promise<{
  token: string;
  expiresAt: string;
}> {
  const isDemo = isDemoUser({ id: userId });
  const db = isDemo ? await getDemoDb() : await getDb();
  const token = `${isDemo ? "demo_" : ""}${crypto.randomBytes(32).toString("hex")}`;
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  const nowIso = now.toISOString();
  const expiresIso = expires.toISOString();

  await db.execute("DELETE FROM sessions WHERE expires_at <= ?", [nowIso]);

  await db.execute(
    `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
     VALUES (?, ?, ?, ?)`,
    [tokenHash, userId, expiresIso, nowIso]
  );

  return { token, expiresAt: expiresIso };
}

export async function destroySessionByToken(
  token: string | undefined
): Promise<void> {
  if (!token) return;
  const db = token.startsWith("demo_") ? await getDemoDb() : await getDb();
  await db.execute("DELETE FROM sessions WHERE token_hash = ?", [
    hashSessionToken(token),
  ]);
}

export async function destroyAllUserSessions(userId: string): Promise<void> {
  const db = isDemoUser({ id: userId }) ? await getDemoDb() : await getDb();
  await db.execute("DELETE FROM sessions WHERE user_id = ?", [userId]);
}

export async function getCurrentSession(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const isDemoToken = rawToken.startsWith("demo_");
  const db = isDemoToken ? await getDemoDb() : await getDb();
  const tokenHash = hashSessionToken(rawToken);
  const nowIso = new Date().toISOString();

  const row = await db.queryOne<RawUserRow>(
    `SELECT u.*
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.is_active = 1
     LIMIT 1`,
    [tokenHash, nowIso]
  );

  if (!row) return null;
  if (isDemoToken && !row.id.startsWith("demo-")) return null;
  if (!isDemoToken && row.id.startsWith("demo-")) return null;
  return mapUserRowToAuthUser(row);
}

export function attachSessionCookie(
  response: NextResponse,
  token: string
): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}

export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function getAppBaseUrl(request: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, "");
  return new URL(request.url).origin;
}
