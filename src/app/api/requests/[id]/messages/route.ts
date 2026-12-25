import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  MAX_ATTACHMENTS_PER_REQUEST,
  MAX_ATTACHMENT_BYTES,
  MAX_DEMO_UPLOADS_BYTES,
  isAllowedAttachment,
  matchesExpectedMagicBytes,
  resolveSafeMimeType,
  sanitizeFileName,
} from "@/lib/attachments";
import { getCurrentSession } from "@/lib/auth";
import { getDb, getDbForUser, getDemoDb, getUploadsDir, isDemoUser } from "@/lib/db";
import { getLlmProviderInfo } from "@/lib/llm";
import { dispatchEventEmailNotifications } from "@/lib/notifyEmail";
import {
  getRequestById,
  getRequestMessages,
  notifyProductTeam,
} from "@/lib/queries";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  generateTripartiteAiReply,
  shouldInvokeAiInChat,
} from "@/lib/requestChat";
import { isOpenStatus, isRequestVisibleToPersona } from "@/lib/rules";
import type {
  RequestChatParticipant,
  RequestMessageSenderRole,
  RequestMessageType,
  RequestRecord,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const patchFollowUpSchema = z.object({
  messageId: z.string().trim().min(1).max(120),
  resolved: z.boolean(),
});

function getDirectorySizeBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      total += getDirectorySizeBytes(full);
    } else if (entry.isFile()) {
      try {
        total += fs.statSync(full).size;
      } catch {
        // ignore transient file errors
      }
    }
  }
  return total;
}

const MAX_CHAT_PARTICIPANTS = 12;

function toMentionHandle(name: string): string {
  const cleaned = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  return cleaned.slice(0, 32) || "User";
}

function isSameChatUser(
  entryId: string,
  entryLabel: string,
  currentUser: { id: string; name: string }
): boolean {
  if (entryId === "vitara-ai" || entryId === "team-engineering") return false;
  if (entryId === currentUser.id) return true;
  if (entryId.replace(/^demo-/, "") === currentUser.id.replace(/^demo-/, "")) {
    return true;
  }
  const normalizedLabel = entryLabel.trim().toLowerCase();
  const normalizedCurrent = currentUser.name.trim().toLowerCase();
  return Boolean(normalizedLabel && normalizedCurrent && normalizedLabel === normalizedCurrent);
}

async function getRequestChatParticipants(
  existing: RequestRecord,
  demoSession: boolean,
  currentUser: { id: string; name: string }
): Promise<RequestChatParticipant[]> {
  const participants: RequestChatParticipant[] = [];
  const seenIds = new Set<string>();
  const seenMentions = new Set<string>();

  const pushUnique = (entry: RequestChatParticipant) => {
    if (participants.length >= MAX_CHAT_PARTICIPANTS) return;
    if (isSameChatUser(entry.id, entry.label, currentUser)) return;
    if (seenIds.has(entry.id)) return;
    let mention = entry.mention;
    let suffix = 2;
    while (seenMentions.has(mention.toLowerCase())) {
      mention = `${entry.mention}${suffix++}`;
    }
    seenIds.add(entry.id);
    seenMentions.add(mention.toLowerCase());
    participants.push({ ...entry, mention });
  };

  pushUnique({
    id: "vitara-ai",
    mention: "VitaraAI",
    label: "Vitara AI",
    subtitle: "AI Assistant · instant reply",
    role: "ai",
  });

  pushUnique({
    id: "team-engineering",
    mention: "Engineering",
    label: "Engineering / Product",
    subtitle: "Product & Engineering team",
    role: "engineering",
  });

  pushUnique({
    id: existing.requesterId,
    mention: toMentionHandle(existing.requesterName),
    label: existing.requesterName,
    subtitle: `${existing.team} Requester`,
    role: "requester",
  });

  try {
    const authDb = demoSession ? await getDemoDb() : await getDb();
    const productUsers = await authDb.queryAll<{
      id: string;
      name: string;
      team: string;
    }>(
      demoSession
        ? `SELECT id, name, team FROM users
           WHERE is_active = 1 AND role = 'product' AND id LIKE 'demo-%'
           ORDER BY name ASC`
        : `SELECT id, name, team FROM users
           WHERE is_active = 1 AND role = 'product' AND id NOT LIKE 'demo-%'
           ORDER BY name ASC`
    );

    for (const u of productUsers) {
      pushUnique({
        id: u.id,
        mention: toMentionHandle(u.name),
        label: u.name,
        subtitle: "Product / Engineering",
        role: "engineering",
      });
    }

    const teammates = await authDb.queryAll<{
      id: string;
      name: string;
      team: string;
    }>(
      demoSession
        ? `SELECT id, name, team FROM users
           WHERE is_active = 1 AND role = 'requester' AND team = ? AND id LIKE 'demo-%'
           ORDER BY name ASC`
        : `SELECT id, name, team FROM users
           WHERE is_active = 1 AND role = 'requester' AND team = ? AND id NOT LIKE 'demo-%'
           ORDER BY name ASC`,
      [existing.team]
    );

    for (const u of teammates) {
      pushUnique({
        id: u.id,
        mention: toMentionHandle(u.name),
        label: u.name,
        subtitle: `${u.team} teammate`,
        role: "requester",
      });
    }
  } catch (err) {
    console.warn(
      "getRequestChatParticipants lookup skipped:",
      err instanceof Error ? err.message : String(err)
    );
  }

  return participants;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const db = await getDbForUser(user);
    const existing = await getRequestById(id, db);
    if (!existing) {
      return NextResponse.json(
        { error: "Request not found." },
        { status: 404 }
      );
    }
    if (!isRequestVisibleToPersona(existing, user)) {
      return NextResponse.json(
        { error: "You do not have access to this request." },
        { status: 403 }
      );
    }

    const messages = await getRequestMessages(existing.id, db);
    const pendingFollowUpCount = messages.filter(
      (m) => m.actionRequired && !m.resolvedAt
    ).length;
    const aiInfo = getLlmProviderInfo();
    const participants = await getRequestChatParticipants(
      existing,
      isDemoUser(user),
      { id: user.id, name: user.name }
    );

    return NextResponse.json({
      messages,
      participants,
      pendingFollowUpCount,
      aiConfigured: aiInfo.configured,
      aiProvider: aiInfo.provider,
      aiLabel: aiInfo.label,
      aiModel: aiInfo.model,
    });
  } catch (err) {
    console.error("GET /api/requests/[id]/messages failed:", err);
    return NextResponse.json(
      { error: "Failed to load group chat messages." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentSession();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }
  if (user.role === "stakeholder") {
    return NextResponse.json(
      { error: "Stakeholder accounts have read-only access." },
      { status: 403 }
    );
  }

  const limit = checkRateLimit(request, {
    bucket: `req-chat:${user.id}`,
    max: 30,
    windowMs: 5 * 60 * 1000,
  });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many messages. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  try {
    const { id } = await context.params;
    const db = await getDbForUser(user);
    const existing = await getRequestById(id, db);
    if (!existing) {
      return NextResponse.json(
        { error: "Request not found." },
        { status: 404 }
      );
    }
    if (!isRequestVisibleToPersona(existing, user)) {
      return NextResponse.json(
        { error: "You do not have access to this request." },
        { status: 403 }
      );
    }

    let bodyText = "";
    let actionRequired = false;
    let explicitInvokeAi = false;
    let skipAi = false;
    let triggerMessageInput = "";
    let files: File[] = [];

    const contentType = (request.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData().catch(() => null);
      if (!formData) {
        return NextResponse.json(
          { error: "Invalid multipart form data." },
          { status: 400 }
        );
      }
      bodyText = String(formData.get("body") ?? "").trim();
      actionRequired = String(formData.get("actionRequired") ?? "") === "true";
      explicitInvokeAi = String(formData.get("invokeAi") ?? "") === "true";
      skipAi = String(formData.get("skipAi") ?? "") === "true";
      triggerMessageInput = String(formData.get("triggerMessage") ?? "")
        .trim()
        .slice(0, 4000);
      files = formData
        .getAll("files")
        .filter((entry): entry is File => entry instanceof File);
    } else {
      const json = (await request.json().catch(() => null)) as {
        body?: unknown;
        actionRequired?: unknown;
        invokeAi?: unknown;
        skipAi?: unknown;
        triggerMessage?: unknown;
      } | null;
      if (!json || typeof json !== "object") {
        return NextResponse.json(
          { error: "Invalid JSON payload." },
          { status: 400 }
        );
      }
      bodyText = String(json.body ?? "").trim();
      actionRequired = json.actionRequired === true;
      explicitInvokeAi = json.invokeAi === true;
      skipAi = json.skipAi === true;
      triggerMessageInput = String(json.triggerMessage ?? "")
        .trim()
        .slice(0, 4000);
    }

    if (bodyText.length > 4000) {
      return NextResponse.json(
        { error: "Messages are limited to 4,000 characters." },
        { status: 400 }
      );
    }

    if (!bodyText && files.length === 0 && !explicitInvokeAi) {
      return NextResponse.json(
        { error: "Please enter a message, attach a file, or ask Vitara AI." },
        { status: 400 }
      );
    }

    // Validate attachments strictly before mutating DB
    const preparedFiles: Array<{
      id: string;
      safeName: string;
      mimeType: string;
      buffer: Buffer;
    }> = [];
    let totalIncomingBytes = 0;

    if (files.length > 0) {
      if (!isOpenStatus(existing.status)) {
        return NextResponse.json(
          { error: "Documents can only be uploaded to open requests." },
          { status: 400 }
        );
      }
      if (existing.attachments.length + files.length > MAX_ATTACHMENTS_PER_REQUEST) {
        return NextResponse.json(
          {
            error: `Maximum ${MAX_ATTACHMENTS_PER_REQUEST} files allowed per request.`,
          },
          { status: 400 }
        );
      }
      for (const file of files) {
        if (file.size <= 0) {
          return NextResponse.json(
            { error: `File "${file.name}" is empty.` },
            { status: 400 }
          );
        }
        if (file.size > MAX_ATTACHMENT_BYTES) {
          return NextResponse.json(
            { error: `File "${file.name}" exceeds the 5 MB limit.` },
            { status: 400 }
          );
        }
        if (!isAllowedAttachment(file.name, file.type)) {
          return NextResponse.json(
            {
              error: `File type not allowed for "${file.name}". Allowed: PNG, JPG, WebP, PDF, Excel, CSV, Word, or TXT.`,
            },
            { status: 400 }
          );
        }
        const buffer = Buffer.from(await file.arrayBuffer());
        if (buffer.length <= 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
          return NextResponse.json(
            { error: `File "${file.name}" has an invalid size.` },
            { status: 400 }
          );
        }
        if (!matchesExpectedMagicBytes(file.name, buffer)) {
          return NextResponse.json(
            {
              error: `File "${file.name}" contents do not match its file extension.`,
            },
            { status: 400 }
          );
        }
        const safeName = sanitizeFileName(file.name);
        preparedFiles.push({
          id: `att-${crypto.randomUUID().slice(0, 12)}`,
          safeName,
          mimeType: resolveSafeMimeType(safeName, file.type),
          buffer,
        });
        totalIncomingBytes += buffer.length;
      }

      if (isDemoUser(user)) {
        const uploadsRoot = path.resolve(getUploadsDir(true));
        const diskBytes = getDirectorySizeBytes(uploadsRoot);
        const dbBytesRow = await db.queryOne<{ total: number | string }>(
          "SELECT COALESCE(SUM(size_bytes), 0) AS total FROM request_attachments WHERE file_data IS NOT NULL"
        );
        if (diskBytes + Number(dbBytesRow?.total ?? 0) + totalIncomingBytes > MAX_DEMO_UPLOADS_BYTES) {
          return NextResponse.json(
            {
              error:
                "Demo sandbox storage limit reached (50 MB). Reset demo data to free space.",
            },
            { status: 400 }
          );
        }
      }
    }

    const demoSession = isDemoUser(user);
    const nowIso = new Date().toISOString();
    const senderRole: RequestMessageSenderRole =
      user.role === "product" ? "engineering" : "requester";
    const senderLabel =
      user.role === "product"
        ? "Engineering / Product"
        : `${user.team} Requester`;

    const isFollowUpRequest =
      senderRole === "engineering" && actionRequired;

    let createdMessageId: string | null = null;
    const attachmentIds = preparedFiles.map((f) => f.id);
    const effectiveUserBody =
      bodyText ||
      (preparedFiles.length > 0
        ? `Uploaded ${preparedFiles.length} supporting ${preparedFiles.length === 1 ? "document" : "documents"}: ${preparedFiles.map((f) => f.safeName).join(", ")}`
        : "");

    const shouldCreateUserMsg = Boolean(effectiveUserBody || preparedFiles.length > 0);
    const notifSummary = effectiveUserBody.slice(0, 220);

    await db.transaction(async (tx) => {
      for (const prepared of preparedFiles) {
        const storedPath = `db:${prepared.id}/${prepared.safeName}`;
        await tx.execute(
          `INSERT INTO request_attachments (
            id, request_id, file_name, stored_path, mime_type, size_bytes, uploaded_by, created_at, file_data
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            prepared.id,
            existing.id,
            prepared.safeName,
            storedPath,
            prepared.mimeType,
            prepared.buffer.length,
            user.name,
            nowIso,
            prepared.buffer,
          ]
        );
      }

      if (shouldCreateUserMsg) {
        let messageType: RequestMessageType = "message";
        if (isFollowUpRequest) {
          messageType = "follow_up_request";
        } else if (senderRole === "requester") {
          const openFollowUps = await tx.queryOne<{ total: number | string }>(
            `SELECT COUNT(*) AS total FROM request_messages
             WHERE request_id = ? AND action_required = 1 AND resolved_at IS NULL`,
            [existing.id]
          );
          if (Number(openFollowUps?.total ?? 0) > 0) {
            await tx.execute(
              `UPDATE request_messages
               SET resolved_at = ?
               WHERE request_id = ? AND action_required = 1 AND resolved_at IS NULL`,
              [nowIso, existing.id]
            );
            messageType = "follow_up_response";
          }
        }

        createdMessageId = `msg-${crypto.randomUUID().slice(0, 12)}`;
        await tx.execute(
          `INSERT INTO request_messages (
            id, request_id, sender_id, sender_name, sender_role, sender_label,
            body, message_type, action_required, resolved_at, attachment_ids_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
          [
            createdMessageId,
            existing.id,
            user.id,
            user.name,
            senderRole,
            senderLabel,
            effectiveUserBody,
            messageType,
            isFollowUpRequest ? 1 : 0,
            JSON.stringify(attachmentIds),
            nowIso,
          ]
        );

        // Notify the other party in-app
        if (senderRole === "engineering") {
          await tx.execute(
            `INSERT INTO notifications (
              request_id, recipient_id, title, message, is_read, created_at
            ) VALUES (?, ?, ?, ?, 0, ?)`,
            [
              existing.id,
              existing.requesterId,
              isFollowUpRequest
                ? `${existing.id}: Follow-up requested by ${user.name}`
                : `${existing.id}: New reply from ${user.name}`,
              notifSummary,
              nowIso,
            ]
          );
        } else {
          await notifyProductTeam(tx, demoSession, {
            requestId: existing.id,
            title:
              preparedFiles.length > 0
                ? `${existing.id}: ${user.name} replied with ${preparedFiles.length} document${preparedFiles.length === 1 ? "" : "s"}`
                : `${existing.id}: ${user.name} replied in group chat`,
            message: notifSummary,
            createdAt: nowIso,
            excludeUserId: user.id,
          });
        }
      }
    });

    // Non-blocking email alert to requester when Engineering/Product replies or requests a follow-up
    if (shouldCreateUserMsg && senderRole === "engineering") {
      void dispatchEventEmailNotifications({
        eventType: "followup",
        request: existing,
        actorName: user.name,
        actorUserId: user.id,
        summary: notifSummary,
        isDemo: demoSession,
        openChatTab: true,
      });
    }

    // Tripartite AI turn when @ai/@VitaraAI is mentioned or "Ask AI" is clicked
    // (skipped when the client sends the user message first with skipAi: true)
    let aiMessageId: string | null = null;
    if (!skipAi && shouldInvokeAiInChat(bodyText, explicitInvokeAi)) {
      const refreshedRequest = (await getRequestById(existing.id, db)) ?? existing;
      const currentMessages = await getRequestMessages(existing.id, db);
      const effectiveTrigger = bodyText || triggerMessageInput;
      const aiReply = await generateTripartiteAiReply({
        request: refreshedRequest,
        messages: currentMessages,
        triggerMessage: effectiveTrigger,
        triggerSenderName: user.name,
        triggerSenderRole: senderRole,
      });

      aiMessageId = `msg-${crypto.randomUUID().slice(0, 12)}`;
      const aiCreatedAt = new Date().toISOString();
      await db.execute(
        `INSERT INTO request_messages (
          id, request_id, sender_id, sender_name, sender_role, sender_label,
          body, message_type, action_required, resolved_at, attachment_ids_json, created_at
        ) VALUES (?, ?, 'vitara-ai', 'Vitara AI', 'ai', 'AI Assistant', ?, ?, 0, NULL, '[]', ?)`,
        [
          aiMessageId,
          existing.id,
          aiReply,
          effectiveTrigger ? "message" : "ai_summary",
          aiCreatedAt,
        ]
      );
    }

    const updatedMessages = await getRequestMessages(existing.id, db);
    const updatedRequest = await getRequestById(existing.id, db);
    const createdMessage = createdMessageId
      ? updatedMessages.find((m) => m.id === createdMessageId) ?? null
      : null;
    const aiMessage = aiMessageId
      ? updatedMessages.find((m) => m.id === aiMessageId) ?? null
      : null;

    return NextResponse.json(
      {
        messages: updatedMessages,
        createdMessage,
        aiMessage,
        request: updatedRequest,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/requests/[id]/messages failed:", err);
    return NextResponse.json(
      { error: "Failed to send message." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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
        { error: "Only Product / Engineering team members can resolve follow-ups." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = patchFollowUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid follow-up update payload." },
        { status: 400 }
      );
    }

    const db = await getDbForUser(user);
    const existing = await getRequestById(id, db);
    if (!existing) {
      return NextResponse.json(
        { error: "Request not found." },
        { status: 404 }
      );
    }

    const resolvedAt = parsed.data.resolved ? new Date().toISOString() : null;
    await db.execute(
      `UPDATE request_messages
       SET resolved_at = ?
       WHERE id = ? AND request_id = ?`,
      [resolvedAt, parsed.data.messageId, existing.id]
    );

    const messages = await getRequestMessages(existing.id, db);
    const updatedRequest = await getRequestById(existing.id, db);
    return NextResponse.json({ messages, request: updatedRequest });
  } catch (err) {
    console.error("PATCH /api/requests/[id]/messages failed:", err);
    return NextResponse.json(
      { error: "Failed to update follow-up." },
      { status: 500 }
    );
  }
}
