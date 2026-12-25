import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { INLINE_SAFE_MIME_TYPES } from "@/lib/attachments";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser, getUploadsDir, isDemoUser } from "@/lib/db";
import { getRequestById } from "@/lib/queries";
import { isRequestVisibleToPersona } from "@/lib/rules";

export const dynamic = "force-dynamic";

interface RawAttachmentRow {
  id: string;
  request_id: string;
  file_name: string;
  stored_path: string;
  mime_type: string;
  size_bytes: number;
  file_data: Buffer | Uint8Array | null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  const user = await getCurrentSession();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  try {
    const { id, attachmentId } = await context.params;
    const db = await getDbForUser(user);
    const reqRecord = await getRequestById(id, db);
    if (!reqRecord) {
      return NextResponse.json(
        { error: "Request not found." },
        { status: 404 }
      );
    }
    if (!isRequestVisibleToPersona(reqRecord, user)) {
      return NextResponse.json(
        { error: "You do not have access to this attachment." },
        { status: 403 }
      );
    }

    const row = await db.queryOne<RawAttachmentRow>(
      `SELECT id, request_id, file_name, stored_path, mime_type, size_bytes, file_data
       FROM request_attachments
       WHERE id = ? AND request_id = ?
       LIMIT 1`,
      [attachmentId, id]
    );

    if (!row) {
      return NextResponse.json(
        { error: "Attachment not found." },
        { status: 404 }
      );
    }

    let fileBytes: Buffer;
    if (row.file_data && row.file_data.byteLength > 0) {
      fileBytes = Buffer.from(row.file_data);
    } else {
      const uploadsRoot = path.resolve(getUploadsDir(isDemoUser(user)));
      const fullPath = path.resolve(uploadsRoot, row.stored_path);
      if (!fullPath.startsWith(uploadsRoot + path.sep)) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
      if (!fs.existsSync(fullPath)) {
        return NextResponse.json(
          { error: "Attachment file is missing." },
          { status: 404 }
        );
      }
      fileBytes = fs.readFileSync(fullPath);
    }

    const url = new URL(request.url);
    const wantInline =
      url.searchParams.get("inline") === "1" &&
      INLINE_SAFE_MIME_TYPES.has((row.mime_type || "").toLowerCase());
    const escapedFileName = row.file_name.replace(/["\\\r\n]/g, "_");

    return new NextResponse(new Uint8Array(fileBytes), {
      status: 200,
      headers: {
        "Content-Type": row.mime_type || "application/octet-stream",
        "Content-Length": String(fileBytes.length),
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `${wantInline ? "inline" : "attachment"}; filename="${escapedFileName}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    console.error("GET /api/requests/[id]/attachments/[attachmentId] failed:", err);
    return NextResponse.json(
      { error: "Failed to read attachment." },
      { status: 500 }
    );
  }
}
