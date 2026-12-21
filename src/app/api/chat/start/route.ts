import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { buildGreeting, getAiModeInfo } from "@/lib/ai";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const startSchema = z.object({
  personaId: z.string().trim().min(1).max(80),
  personaName: z.string().trim().min(1).max(80),
  personaTeam: z.string().trim().max(80).optional(),
  personaRole: z.string().trim().min(1).max(40),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = startSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_INPUT",
            message:
              parsed.error.issues[0]?.message ?? "Invalid session details.",
            retryable: false,
          },
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.personaRole === "stakeholder") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message:
              "Stakeholder accounts have read-only access and cannot submit requests.",
            retryable: false,
          },
        },
        { status: 403 }
      );
    }

    const db = getDb();
    const conversationId = crypto.randomUUID();
    const messageId = crypto.randomUUID();
    const greeting = buildGreeting(input.personaName, input.personaTeam);
    const createdAt = new Date().toISOString();

    const storedPayload = JSON.stringify({
      state: "asking",
      message: greeting,
      covered: [],
      summary: null,
      step: 0,
      collected: {
        requester_name: input.personaName,
        department: input.personaTeam || "",
      },
    });

    db.prepare(
      `INSERT INTO conversation_messages (
        message_id, conversation_id, role, content, display_text,
        state, client_message_id, created_by, created_at
      ) VALUES (?, ?, 'assistant', ?, ?, 'asking', '', ?, ?)`
    ).run(
      messageId,
      conversationId,
      storedPayload,
      greeting,
      input.personaId,
      createdAt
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
          requestId: "",
          aiMode: aiInfo.mode,
          aiModel: aiInfo.model,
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
