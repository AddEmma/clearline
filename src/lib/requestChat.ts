import { callLlmChat, isLlmConfigured } from "./llm";
import { formatTimingSummary, getRequesterStage } from "./rules";
import type {
  RequestMessageRecord,
  RequestMessageSenderRole,
  RequestRecord,
} from "./types";

export function shouldInvokeAiInChat(
  body: string,
  explicitInvoke?: boolean
): boolean {
  if (explicitInvoke) return true;
  return /@(?:ai|vitara[\s_-]*ai|vitara|assistant)\b/i.test(body || "");
}

function buildOfflineTripartiteReply(params: {
  request: RequestRecord;
  messages: RequestMessageRecord[];
  triggerMessage: string;
  reason: "unconfigured" | "unavailable";
}): string {
  const { request, messages, reason } = params;
  const stage = getRequesterStage(request);
  const timing = formatTimingSummary(request);
  const pendingFollowUps = messages.filter(
    (m) => m.actionRequired && !m.resolvedAt
  );
  const attachmentNames = request.attachments.map((a) => a.fileName);
  const lines = [
    `**${request.id} — ${request.title}**`,
    `• **Current stage:** ${stage} (${request.status})`,
    `• **Timing:** ${timing}`,
    `• **Latest update:** ${request.latestUpdateSummary}`,
  ];
  if (attachmentNames.length > 0) {
    lines.push(`• **Files on record (${attachmentNames.length}):** ${attachmentNames.join(", ")}`);
  } else {
    lines.push(`• **Files on record:** None uploaded yet`);
  }
  if (pendingFollowUps.length > 0) {
    lines.push(
      `• **Open follow-up (${pendingFollowUps.length}):** ${pendingFollowUps
        .map((f) => `"${f.body.slice(0, 120)}${f.body.length > 120 ? "…" : ""}" (from ${f.senderName})`)
        .join("; ")}`
    );
  } else {
    lines.push(`• **Open follow-ups:** None — all follow-ups are resolved.`);
  }
  lines.push(
    "",
    reason === "unconfigured"
      ? "*(Running in offline fallback mode — configure an AI provider key in environment variables for full conversational AI responses.)*"
      : "*(Live AI was temporarily busy, so Vitara AI posted an instant grounded summary from the request record. Tag @VitaraAI again in a moment for a full conversational reply.)*"
  );
  return lines.join("\n");
}

export async function generateTripartiteAiReply(params: {
  request: RequestRecord;
  messages: RequestMessageRecord[];
  triggerMessage: string;
  triggerSenderName: string;
  triggerSenderRole: RequestMessageSenderRole;
}): Promise<string> {
  const { request, messages, triggerMessage, triggerSenderName, triggerSenderRole } =
    params;

  if (!isLlmConfigured()) {
    return buildOfflineTripartiteReply({
      request,
      messages,
      triggerMessage,
      reason: "unconfigured",
    });
  }

  const stage = getRequesterStage(request);
  const timing = formatTimingSummary(request);
  const pendingFollowUps = messages
    .filter((m) => m.actionRequired && !m.resolvedAt)
    .map((m) => `- From ${m.senderName}: ${m.body}`)
    .join("\n");
  const attachmentList =
    request.attachments.length > 0
      ? request.attachments
          .map((a) => `- ${a.fileName} (uploaded by ${a.uploadedBy})`)
          .join("\n")
      : "(none uploaded yet)";
  const historyList = messages
    .slice(-15)
    .map((m) => {
      const files =
        m.attachments.length > 0
          ? ` [Attached: ${m.attachments.map((a) => a.fileName).join(", ")}]`
          : "";
      return `[${m.senderRole.toUpperCase()} · ${m.senderName}]: ${m.body}${files}`;
    })
    .join("\n");
  const recentAudit = request.updates
    .slice(0, 6)
    .map((u) => `- ${u.createdAt} (${u.editorName}): ${u.reason}`)
    .join("\n");

  const systemPrompt = `You are Vitara AI, the helpful 3rd participant in a tripartite group chat inside Vitara Request Tracker.
The three participants in this thread are:
1. Requester (${request.requesterName}, ${request.team} department)
2. Engineering / Product Team
3. Vitara AI (you)

Your job:
- Be concise, accurate, neutral, and action-oriented (under 180 words).
- Answer questions from either the requester or engineering using ONLY the factual request record, attachments, audit history, and chat thread below.
- Help summarize what has been agreed, what documents or clarifications are still pending, and what the next concrete step is.
- STRICT HONEST TIMING RULE: Never invent, promise, or guess a delivery date or ETA. Always quote the exact Timing value below.
- If a document or clarification is still missing, explicitly call out who needs to provide it.

REQUEST CONTEXT
- ID: ${request.id}
- Title: ${request.title}
- Team: ${request.team}
- Requester: ${request.requesterName}
- Stage / Status: ${stage} (${request.status})
- Priority: ${request.priority}
- Timing: ${timing}
- Problem: ${request.problem}
- Latest update: ${request.latestUpdateSummary} (${request.latestUpdateAt})
${request.relatedRequestId ? `- Connected request: ${request.relatedRequestId}\n` : ""}
OPEN FOLLOW-UPS
${pendingFollowUps || "(none)"}

ATTACHMENTS ON RECORD
${attachmentList}

RECENT AUDIT HISTORY
${recentAudit || "(none)"}

GROUP CHAT TRANSCRIPT (oldest to newest)
${historyList || "(no messages yet)"}`;

  const userPrompt = triggerMessage.trim()
    ? `${triggerSenderName} (${triggerSenderRole}) said: "${triggerMessage.trim()}"\nPlease reply concisely in the group chat.`
    : `${triggerSenderName} (${triggerSenderRole}) asked for a quick summary of the request status, open follow-ups, attachments, and next steps.`;

  try {
    const res = await callLlmChat(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      { maxTokens: 500, temperature: 0.3 }
    );
    return res.content.trim();
  } catch (err) {
    console.warn(
      `[requestChat] LLM reply failed for ${request.id}, using grounded fallback:`,
      err instanceof Error ? err.message : String(err)
    );
    return buildOfflineTripartiteReply({
      request,
      messages,
      triggerMessage,
      reason: "unavailable",
    });
  }
}
