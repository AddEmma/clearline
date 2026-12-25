import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AiAppError,
  MAX_FOLLOW_UP_QUESTIONS,
  MAX_MESSAGES,
  MAX_MESSAGE_CHARS,
  extractJson,
  findSimilarRequests,
  generateDiscoveryTurn,
  normalizeCovered,
  normalizeSummary,
  validateConversationId,
  validateToken,
  type SimilarRequestMatch,
} from "@/lib/ai";
import { getCurrentSession } from "@/lib/auth";
import { getDbForUser } from "@/lib/db";
import { getAllRequestsData } from "@/lib/queries";
import { isRequestVisibleToPersona } from "@/lib/rules";
import type { PersonaRole } from "@/lib/types";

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

const sendSchema = z.object({
  conversationId: z.string(),
  clientMessageId: z.string(),
  text: z.string(),
  personaId: z.string().trim().min(1).max(80),
  personaName: z.string().trim().min(1).max(80),
  personaTeam: z.string().trim().max(80).optional(),
  personaRole: z.string().trim().min(1).max(40),
  forceSummary: z.boolean().optional(),
  currentDraft: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await getCurrentSession();
    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "UNAUTHENTICATED",
            message: "Please sign in to continue.",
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

    const body = await request.json().catch(() => ({}));
    const parsed = sendSchema.safeParse({
      ...body,
      personaId: user.id,
      personaName: user.name,
      personaTeam: user.team,
      personaRole: user.role,
    });
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_INPUT",
            message: parsed.error.issues[0]?.message ?? "Invalid message payload.",
            retryable: false,
          },
        },
        { status: 400 }
      );
    }

    const input = parsed.data;

    const conversationId = validateConversationId(input.conversationId);
    const clientMessageId = validateToken(
      input.clientMessageId,
      "clientMessageId"
    );
    const text = input.text.trim();
    if (!text) {
      throw new AiAppError(
        "INVALID_INPUT",
        "Please type a message.",
        false,
        400
      );
    }
    if (text.length > MAX_MESSAGE_CHARS) {
      throw new AiAppError(
        "INVALID_INPUT",
        `Messages are limited to ${MAX_MESSAGE_CHARS} characters.`,
        false,
        400
      );
    }

    const db = await getDbForUser(user);
    let msgs = await db.queryAll<RawMessageRow>(
      "SELECT * FROM conversation_messages WHERE conversation_id = ? ORDER BY seq ASC, created_at ASC",
      [conversationId]
    );

    if (!msgs.length) {
      throw new AiAppError(
        "NOT_FOUND",
        "This conversation could not be found. Please start a new request.",
        false,
        404
      );
    }

    const owner = msgs[0].created_by;
    if (owner && owner !== input.personaId && input.personaRole !== "product") {
      throw new AiAppError(
        "FORBIDDEN",
        "This conversation belongs to another persona.",
        false,
        403
      );
    }

    const alreadySubmitted = await db.queryOne<{ id: string }>(
      "SELECT id FROM requests WHERE conversation_id = ? LIMIT 1",
      [conversationId]
    );

    if (alreadySubmitted) {
      throw new AiAppError(
        "ALREADY_SUBMITTED",
        "This conversation has already been submitted. Start a new request to continue.",
        false,
        409
      );
    }

    // Idempotent check by clientMessageId
    const existingIdx = msgs.findIndex(
      (m) => m.role === "user" && m.client_message_id === clientMessageId
    );
    if (existingIdx !== -1) {
      const storedReply = msgs
        .slice(existingIdx + 1)
        .find((m) => m.role === "assistant");
      if (storedReply) {
        const obj = extractJson(storedReply.content) ?? {};
        const state =
          obj.state === "ready_for_review" ? "ready_for_review" : "asking";
        return NextResponse.json({
          ok: true,
          data: {
            state,
            ...(typeof obj.intent === "string" ? { intent: obj.intent } : {}),
            message: String(storedReply.display_text || obj.message || ""),
            covered: normalizeCovered(obj.covered) ?? [],
            quickReplies: Array.isArray(obj.quickReplies)
              ? obj.quickReplies
              : [],
            similarRequests: Array.isArray(obj.similarRequests)
              ? obj.similarRequests
              : [],
            questionsAsked:
              typeof obj.questionsAsked === "number" ? obj.questionsAsked : 0,
            maxQuestions:
              typeof obj.maxQuestions === "number"
                ? obj.maxQuestions
                : MAX_FOLLOW_UP_QUESTIONS,
            summary:
              state === "ready_for_review"
                ? normalizeSummary(obj.summary)
                : null,
          },
        });
      }
    } else {
      if (msgs.length >= MAX_MESSAGES) {
        throw new AiAppError(
          "INVALID_INPUT",
          "This conversation is too long. Please submit it or start a new request.",
          false,
          400
        );
      }

      // Persist user message BEFORE calling AI so failures never lose what was typed
      const seqRow = await db.queryOne<{ next_seq: number | string }>(
        "SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM conversation_messages WHERE conversation_id = ?",
        [conversationId]
      );
      const userSeq = Number(seqRow?.next_seq ?? msgs.length + 1);
      await db.execute(
        `INSERT INTO conversation_messages (
          message_id, conversation_id, seq, role, content, display_text,
          state, client_message_id, created_by, created_at
        ) VALUES (?, ?, ?, 'user', ?, ?, '', ?, ?, ?)`,
        [
          crypto.randomUUID(),
          conversationId,
          userSeq,
          text,
          text,
          clientMessageId,
          input.personaId,
          new Date().toISOString(),
        ]
      );

      msgs = await db.queryAll<RawMessageRow>(
        "SELECT * FROM conversation_messages WHERE conversation_id = ? ORDER BY seq ASC, created_at ASC",
        [conversationId]
      );
    }

    const history = msgs.map((m) => ({
      role: (m.role === "user" ? "user" : "assistant") as "user" | "assistant",
      content: m.content,
    }));

    if (history[history.length - 1]?.role !== "user") {
      throw new AiAppError("INVALID_INPUT", "Nothing to answer yet.", false, 400);
    }

    // Always load scoped existing requests so AI can check updates AND compare semantically
    const { requests: allRequests } = await getAllRequestsData(db);
    const scopedCandidates = allRequests.filter((r) =>
      isRequestVisibleToPersona(r, {
        id: input.personaId,
        role: input.personaRole as PersonaRole,
        team: input.personaTeam || "",
      })
    );

    // Check for similar / already-live requests until a draft is finalized or the user already answered the comparison
    let alreadyComparedSincePause = false;
    for (const m of history) {
      if (m.role !== "assistant") continue;
      const obj = extractJson(m.content);
      if (obj?.paused === true) {
        alreadyComparedSincePause = false;
      } else if (obj?.intent === "compare_existing") {
        alreadyComparedSincePause = true;
      }
    }
    let similarRequests: SimilarRequestMatch[] = [];
    if (!input.forceSummary && !input.currentDraft && !alreadyComparedSincePause) {
      similarRequests = findSimilarRequests(text, scopedCandidates, 3);
    }

    const currentDraft = input.currentDraft
      ? normalizeSummary(input.currentDraft, false)
      : null;

    const turn = await generateDiscoveryTurn({
      history,
      personaName: input.personaName,
      personaTeam: input.personaTeam,
      personaRole: input.personaRole,
      forceSummary: input.forceSummary,
      similarRequests,
      scopedRequests: scopedCandidates,
      currentDraft,
    });

    const assistantPayload = JSON.stringify({
      state: turn.state,
      ...(turn.intent ? { intent: turn.intent } : {}),
      message: turn.message,
      covered: turn.covered,
      summary: turn.summary,
      questionsAsked: turn.questionsAsked,
      maxQuestions: turn.maxQuestions,
      askedBundles: turn.askedBundles ?? [],
      pendingBundle: turn.pendingBundle ?? "",
      quickReplies: turn.quickReplies ?? [],
      similarRequests: turn.similarRequests ?? [],
      ...(turn.isMetaReply ? { isMetaReply: true } : {}),
      ...(turn.collected ? { collected: turn.collected } : {}),
      ...(turn.pendingGap ? { pendingGap: turn.pendingGap } : {}),
      ...(turn.paused ? { paused: true } : {}),
    });

    const assistantSeqRow = await db.queryOne<{ next_seq: number | string }>(
      "SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM conversation_messages WHERE conversation_id = ?",
      [conversationId]
    );
    const assistantSeq = Number(assistantSeqRow?.next_seq ?? msgs.length + 1);
    await db.execute(
      `INSERT INTO conversation_messages (
        message_id, conversation_id, seq, role, content, display_text,
        state, client_message_id, created_by, created_at
      ) VALUES (?, ?, ?, 'assistant', ?, ?, ?, '', ?, ?)`,
      [
        crypto.randomUUID(),
        conversationId,
        assistantSeq,
        assistantPayload,
        turn.message,
        turn.state,
        input.personaId,
        new Date().toISOString(),
      ]
    );

    return NextResponse.json({
      ok: true,
      data: {
        state: turn.state,
        ...(turn.intent ? { intent: turn.intent } : {}),
        message: turn.message,
        covered: turn.covered,
        quickReplies: turn.quickReplies ?? [],
        similarRequests: turn.similarRequests ?? [],
        questionsAsked: turn.questionsAsked,
        maxQuestions: turn.maxQuestions,
        summary: turn.summary,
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
    console.error("POST /api/chat/send failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNEXPECTED",
          message: "Something went wrong while generating a reply. Please retry.",
          retryable: true,
        },
      },
      { status: 500 }
    );
  }
}
