import { NextResponse } from "next/server";
import {
  AiAppError,
  MAX_FOLLOW_UP_QUESTIONS,
  extractJson,
  getAiModeInfo,
  normalizeCovered,
  normalizeSummary,
  validateConversationId,
  type ChatSummary,
  type DiscoveryArea,
} from "@/lib/ai";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser } from "@/lib/db";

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
  _request: Request,
  context: { params: Promise<{ conversationId: string }> }
) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "UNAUTHENTICATED",
            message: "Authentication required.",
            retryable: false,
          },
        },
        { status: 401 }
      );
    }

    const { conversationId: rawId } = await context.params;
    const conversationId = validateConversationId(rawId);
    const personaId = user.id;
    const personaRole = user.role;

    const db = await getDbForUser(user);
    const msgs = await db.queryAll<RawMessageRow>(
      "SELECT * FROM conversation_messages WHERE conversation_id = ? ORDER BY seq ASC, created_at ASC",
      [conversationId]
    );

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
    let questionsAsked = 0;
    let maxQuestions = MAX_FOLLOW_UP_QUESTIONS;

    for (const m of msgs) {
      if (m.role !== "assistant") continue;
      const obj = extractJson(m.content);
      const nextCovered = normalizeCovered(obj?.covered);
      if (nextCovered && nextCovered.length > 0) covered = nextCovered;
      if (typeof obj?.questionsAsked === "number") {
        questionsAsked = obj.questionsAsked;
      }
      if (typeof obj?.maxQuestions === "number") {
        maxQuestions = obj.maxQuestions;
      }
      state =
        obj?.state === "ready_for_review" ? "ready_for_review" : "asking";
      summary =
        state === "ready_for_review" ? normalizeSummary(obj?.summary) : null;
    }

    const last = msgs[msgs.length - 1];
    const existingReq = await db.queryOne<{ id: string }>(
      "SELECT id FROM requests WHERE conversation_id = ? LIMIT 1",
      [conversationId]
    );

    const aiInfo = getAiModeInfo();
    return NextResponse.json({
      ok: true,
      data: {
        conversationId,
        messages: msgs.map((m) => {
          const obj = m.role === "assistant" ? extractJson(m.content) : null;
          return {
            role: m.role === "user" ? "user" : "assistant",
            text: m.display_text || m.content,
            clientMessageId: m.client_message_id || "",
            ...(obj && typeof obj.intent === "string"
              ? { intent: obj.intent }
              : {}),
            ...(obj && Array.isArray(obj.quickReplies)
              ? { quickReplies: obj.quickReplies }
              : {}),
            ...(obj && Array.isArray(obj.similarRequests)
              ? { similarRequests: obj.similarRequests }
              : {}),
          };
        }),
        covered,
        state: last.role === "user" ? "awaiting_reply" : state,
        pendingClientMessageId:
          last.role === "user" ? last.client_message_id || "" : "",
        pendingText: last.role === "user" ? last.content : "",
        summary: last.role === "user" ? null : summary,
        questionsAsked,
        maxQuestions,
        requestId: existingReq?.id || "",
        aiMode: aiInfo.mode,
        aiModel: aiInfo.model,
        aiProvider: aiInfo.provider,
        aiLabel: aiInfo.label,
        aiConfigured: aiInfo.configured,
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
