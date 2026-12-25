import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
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
import { getDbForUser, getUploadsDir, isDemoUser } from "@/lib/db";
import { getRequestById } from "@/lib/queries";
import { checkRateLimit } from "@/lib/rateLimit";
import { isOpenStatus, isRequestVisibleToPersona } from "@/lib/rules";

export const dynamic = "force-dynamic";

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
    bucket: `attachments:${user.id}`,
    max: 20,
    windowMs: 10 * 60 * 1000,
  });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attachment uploads. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }
  try {
    const { id } = await context.params;
    const db = getDbForUser(user);
    const existing = getRequestById(id, db);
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
    if (!isOpenStatus(existing.status)) {
      return NextResponse.json(
        { error: "Attachments can only be added to open requests." },
        { status: 400 }
      );
    }
    if (user.role !== "product" && existing.requesterId !== user.id) {
      return NextResponse.json(
        {
          error:
            "Only the request owner or Product Team can attach files to this request.",
        },
        { status: 403 }
      );
    }

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json(
        { error: "Invalid multipart form data." },
        { status: 400 }
      );
    }

    const rawFiles = formData.getAll("files");
    const files = rawFiles.filter(
      (entry): entry is File => entry instanceof File
    );

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one file to upload." },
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

    const preparedFiles: Array<{
      fileName: string;
      safeName: string;
      mimeType: string;
      buffer: Buffer;
    }> = [];
    let totalIncomingBytes = 0;

    for (const file of files) {
      if (file.size <= 0) {
        return NextResponse.json(
          { error: `File "${file.name}" is empty.` },
          { status: 400 }
        );
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        return NextResponse.json(
          {
            error: `File "${file.name}" exceeds the 5 MB size limit.`,
          },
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
          {
            error: `File "${file.name}" has an invalid size.`,
          },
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
        fileName: file.name,
        safeName,
        mimeType: resolveSafeMimeType(safeName, file.type),
        buffer,
      });
      totalIncomingBytes += buffer.length;
    }

    const demoSession = isDemoUser(user);
    const uploadsRoot = path.resolve(getUploadsDir(demoSession));
    if (demoSession) {
      const currentDemoBytes = getDirectorySizeBytes(uploadsRoot);
      if (currentDemoBytes + totalIncomingBytes > MAX_DEMO_UPLOADS_BYTES) {
        return NextResponse.json(
          {
            error:
              "Demo sandbox storage limit reached (50 MB). Please reset demo data to free up space.",
          },
          { status: 400 }
        );
      }
    }

    const safeRequestFolder = existing.id.replace(/[^a-zA-Z0-9_-]/g, "");
    const reqDir = path.resolve(uploadsRoot, safeRequestFolder);
    if (!reqDir.startsWith(uploadsRoot + path.sep)) {
      return NextResponse.json(
        { error: "Invalid request directory." },
        { status: 400 }
      );
    }
    fs.mkdirSync(reqDir, { recursive: true });

    const insertStmt = db.prepare(`
      INSERT INTO request_attachments (
        id, request_id, file_name, stored_path, mime_type, size_bytes, uploaded_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const nowIso = new Date().toISOString();
    for (const prepared of preparedFiles) {
      const attId = `att-${crypto.randomUUID().slice(0, 12)}`;
      const diskFileName = `${attId}-${prepared.safeName}`;
      const fullPath = path.resolve(reqDir, diskFileName);
      if (!fullPath.startsWith(uploadsRoot + path.sep)) {
        return NextResponse.json(
          { error: "Invalid attachment path." },
          { status: 400 }
        );
      }
      fs.writeFileSync(fullPath, prepared.buffer);

      const storedPath = `${safeRequestFolder}/${diskFileName}`;
      insertStmt.run(
        attId,
        existing.id,
        prepared.safeName,
        storedPath,
        prepared.mimeType,
        prepared.buffer.length,
        user.name,
        nowIso
      );
    }

    const updated = getRequestById(existing.id, db);
    return NextResponse.json(
      {
        attachments: updated?.attachments ?? [],
        request: updated,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/requests/[id]/attachments failed:", err);
    return NextResponse.json(
      { error: "Failed to upload attachment(s)." },
      { status: 500 }
    );
  }
}
