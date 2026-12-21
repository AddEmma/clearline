import { NextResponse } from "next/server";
import {
  AiAppError,
  extractJson,
  getAiModeInfo,
  normalizeCovered,
  normalizeSummary,
  validateConversationId,
  type ChatSummary,
  type DiscoveryArea,
} from "@/lib/ai";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

interface RawMessageRow {
  message_id: string;
  conversation_id: string;
  role: string;
  content: string;
  display_text: string;
  state: string;
  client_message_id: string;
  created_by: string;
  created_at: string;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ conversationId: string }> }
) {
  try {
    const { conversationId: rawId } = await context.params;
    const conversationId = validateConversationId(rawId);
    const url = new URL(request.url);
    const personaId = url.searchParams.get("personaId")?.trim() || "";
    const personaRole = url.searchParams.get("personaRole")?.trim() || "";

    const db = getDb();
    const msgs = db
      .prepare(
        "SELECT * FROM conversation_messages WHERE conversation_id = ? ORDER BY rowid ASC"
      )
      .all(conversationId) as unknown as RawMessageRow[];

    if (!msgs.length) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "NOT_FOUND",
            message:
              "This conversation could not be found. Please start a new request.",
            retryable: false,
          },
        },
        { status: 404 }
      );
    }

    const owner = msgs[0].created_by;
    if (owner && personaId && owner !== personaId && personaRole !== "product") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message: "This conversation belongs to another persona.",
            retryable: false,
          },
        },
        { status: 403 }
      );
    }

    let covered: DiscoveryArea[] = [];
    let summary: ChatSummary | null = null;
    let state: "asking" | "ready_for_review" = "asking";

    for (const m of msgs) {
      if (m.role !== "assistant") continue;
      const obj = extractJson(m.content);
      const nextCovered = normalizeCovered(obj?.covered);
      if (nextCovered && nextCovered.length > 0) covered = nextCovered;
      state =
        obj?.state === "ready_for_review" ? "ready_for_review" : "asking";
      summary =
        state === "ready_for_review" ? normalizeSummary(obj?.summary) : null;
    }

    const last = msgs[msgs.length - 1];
    const existingReq = db
      .prepare("SELECT id FROM requests WHERE conversation_id = ? LIMIT 1")
      .get(conversationId) as { id: string } | undefined;

    const aiInfo = getAiModeInfo();
    return NextResponse.json({
      ok: true,
      data: {
        conversationId,
        messages: msgs.map((m) => ({
          role: m.role === "user" ? "user" : "assistant",
          text: m.display_text || m.content,
          clientMessageId: m.client_message_id || "",
        })),
        covered,
        state: last.role === "user" ? "awaiting_reply" : state,
        pendingClientMessageId:
          last.role === "user" ? last.client_message_id || "" : "",
        pendingText: last.role === "user" ? last.content : "",
        summary: last.role === "user" ? null : summary,
        requestId: existingReq?.id || "",
        aiMode: aiInfo.mode,
        aiModel: aiInfo.model,
      },
    });
  } catch (err) {
    if (err instanceof AiAppError) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: err.code,
            message: err.message,
            retryable: err.retryable,
          },
        },
        { status: err.httpStatus }
      );
    }
    console.error("GET /api/chat/[conversationId] failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNEXPECTED",
          message: "Failed to load conversation. Please retry.",
          retryable: true,
        },
      },
      { status: 500 }
    );
  }
}
