import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  MAX_FOLLOW_UP_QUESTIONS,
  buildGreeting,
  getAiModeInfo,
} from "@/lib/ai";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "UNAUTHENTICATED",
            message: "Please sign in to start a conversation.",
            retryable: false,
          },
        },
        { status: 401 }
      );
    }
    if (user.role === "stakeholder") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message: "Stakeholder accounts have read-only access.",
            retryable: false,
          },
        },
        { status: 403 }
      );
    }

    const db = await getDbForUser(user);
    const conversationId = crypto.randomUUID();
    const messageId = crypto.randomUUID();
    const greeting = buildGreeting(user.name, user.team, user.role);
    const createdAt = new Date().toISOString();

    const storedPayload = JSON.stringify({
      state: "asking",
      message: greeting,
      covered: [],
      summary: null,
      questionsAsked: 0,
      maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
      askedBundles: [],
      collected: {
        requester_name: user.name,
        department: user.team || "",
      },
      pendingBundle: "",
      pendingGap: "",
    });

    await db.execute(
      `INSERT INTO conversation_messages (
        message_id, conversation_id, seq, role, content, display_text,
        state, client_message_id, created_by, created_at
      ) VALUES (?, ?, 1, 'assistant', ?, ?, 'asking', '', ?, ?)`,
      [messageId, conversationId, storedPayload, greeting, user.id, createdAt]
    );

    const aiInfo = getAiModeInfo();
    return NextResponse.json(
      {
        ok: true,
        data: {
          conversationId,
          messages: [{ role: "assistant", text: greeting, clientMessageId: "" }],
          covered: [],
          state: "asking",
          summary: null,
          questionsAsked: 0,
          maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
          requestId: "",
          aiMode: aiInfo.mode,
          aiModel: aiInfo.model,
          aiProvider: aiInfo.provider,
          aiLabel: aiInfo.label,
          aiConfigured: aiInfo.configured,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/chat/start failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNEXPECTED",
          message: "Could not start a conversation. Please retry.",
          retryable: true,
        },
      },
      { status: 500 }
    );
  }
}
