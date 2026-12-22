import { getRequesterStage } from "./rules";
import {
  TEAMS,
  type DiscoveryDetails,
  type RequestRecord,
  type RequestStatus,
  type TeamName,
} from "./types";

export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_OPENROUTER_MODEL = "openrouter/auto";
export const MAX_TOKENS = 900;
export const TEMPERATURE = 0.4;
export const MAX_ATTEMPTS = 3;
export const MAX_MESSAGES = 80;
export const MAX_MESSAGE_CHARS = 4000;
export const MAX_FIELD_CHARS = 8000;

export const DISCOVERY_AREAS = [
  "requester",
  "problem",
  "users",
  "workaround",
  "impact",
  "outcome",
  "urgency",
  "platform",
] as const;

export type DiscoveryArea = (typeof DISCOVERY_AREAS)[number];

export const DISCOVERY_AREA_LABELS: Record<DiscoveryArea, string> = {
  requester: "Requester",
  problem: "Problem",
  users: "Users",
  workaround: "Workaround",
  impact: "Impact",
  outcome: "Outcome",
  urgency: "Urgency",
  platform: "Platform",
};

export interface SimilarRequestMatch {
  id: string;
  title: string;
  stage: string;
  status: RequestStatus;
  releasedAt: string | null;
}

export interface ChatRequestFieldDef {
  key: keyof ChatSummary;
  label: string;
  max: number;
  long: boolean;
  required: boolean;
}

export interface ChatSummary {
  title: string;
  requester_name: string;
  department: string;
  problem_statement: string;
  intended_users: string;
  current_workaround: string;
  business_impact: string;
  desired_outcome: string;
  urgency: string;
  target_date: string;
  platform: string;
  constraints: string;
  open_questions: string;
}

export const REQUIRED_CHAT_FIELDS: ReadonlyArray<keyof ChatSummary> = [
  "title",
  "requester_name",
  "department",
  "problem_statement",
  "desired_outcome",
];

export const CHAT_REQUEST_FIELDS: readonly ChatRequestFieldDef[] = [
  { key: "title", label: "Title", max: 200, long: false, required: true },
  {
    key: "requester_name",
    label: "Requester name",
    max: 200,
    long: false,
    required: true,
  },
  {
    key: "department",
    label: "Team / department",
    max: 200,
    long: false,
    required: true,
  },
  {
    key: "problem_statement",
    label: "Problem",
    max: MAX_FIELD_CHARS,
    long: true,
    required: true,
  },
  {
    key: "intended_users",
    label: "Intended users",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
  {
    key: "current_workaround",
    label: "Current workaround",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
  {
    key: "business_impact",
    label: "Business impact",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
  {
    key: "desired_outcome",
    label: "Desired outcome",
    max: MAX_FIELD_CHARS,
    long: true,
    required: true,
  },
  {
    key: "urgency",
    label: "Urgency",
    max: 1000,
    long: false,
    required: false,
  },
  {
    key: "target_date",
    label: "Requester's requested timeframe",
    max: 100,
    long: false,
    required: false,
  },
  {
    key: "platform",
    label: "Platform / system",
    max: 500,
    long: false,
    required: false,
  },
  {
    key: "constraints",
    label: "Constraints and dependencies",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
  {
    key: "open_questions",
    label: "Open questions",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
];

export interface DiscoveryTurn {
  state: "asking" | "ready_for_review";
  message: string;
  covered: DiscoveryArea[];
  summary: ChatSummary | null;
  quickReplies?: string[];
  similarRequests?: SimilarRequestMatch[];
  collected?: Partial<ChatSummary>;
  pendingGap?: DiscoveryArea | "";
  paused?: boolean;
}

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export class AiAppError extends Error {
  code: string;
  retryable: boolean;
  httpStatus: number;

  constructor(
    code: string,
    message: string,
    retryable: boolean,
    httpStatus = 502
  ) {
    super(message);
    this.name = "AiAppError";
    this.code = code;
    this.retryable = retryable;
    this.httpStatus = httpStatus;
  }
}

export function isOpenRouterConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

export function getOpenRouterModel(): string {
  return process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
}

export function getAiModeInfo(): {
  mode: "openrouter" | "local_fallback";
  model: string;
} {
  if (isOpenRouterConfigured()) {
    return { mode: "openrouter", model: getOpenRouterModel() };
  }
  return { mode: "local_fallback", model: "Smart Local Assistant" };
}

export function validateToken(token: unknown, name: string): string {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(token)) {
    throw new AiAppError("INVALID_INPUT", `Invalid ${name}.`, false, 400);
  }
  return token;
}

export function validateConversationId(id: unknown): string {
  if (typeof id !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    throw new AiAppError(
      "INVALID_INPUT",
      "Invalid conversation reference.",
      false,
      400
    );
  }
  return id;
}

export function mapDepartmentToTeam(
  department: string,
  fallbackTeam?: string
): TeamName {
  const norm = String(department || "").trim().toLowerCase();
  if (norm === "ops" || norm.includes("operation")) return "Ops";
  if (
    norm === "logistics" ||
    norm.includes("logistic") ||
    norm.includes("warehouse")
  ) {
    return "Logistics";
  }
  if (
    norm === "finance" ||
    norm.includes("financ") ||
    norm.includes("account")
  ) {
    return "Finance";
  }
  if (
    norm === "bd" ||
    norm.includes("business dev") ||
    norm === "business" ||
    norm.includes("sales") ||
    norm.includes("buyer")
  ) {
    return "BD";
  }
  if (norm === "not stated" || norm === "unknown") return "Not stated";

  if (fallbackTeam && TEAMS.includes(fallbackTeam as TeamName)) {
    return fallbackTeam as TeamName;
  }
  return "Not stated";
}

export function buildGreeting(
  personaName?: string,
  personaTeam?: string
): string {
  const name = personaName?.trim();
  const team = personaTeam?.trim();
  const hasKnownTeam = Boolean(team && TEAMS.includes(team as TeamName));

  if (name && hasKnownTeam) {
    return `Hi ${name}! Share as much or as little as you have (pre-filled for **${name}** · **${team}**).\n\nI'll extract the key details automatically, check for similar requests already in Clearline, and only ask what's missing so we finish fast.`;
  }
  if (name) {
    return `Hi ${name}! Share what you're trying to solve — paste rough notes if you have them.\n\nI'll structure the request, check for existing items, and only ask for gaps.`;
  }
  return "Hi! Share your problem or feature idea — rough notes are completely fine. I'll structure everything automatically and only ask what's missing.";
}

const SUMMARY_ALIASES: Record<string, keyof ChatSummary> = {
  team: "department",
  problem: "problem_statement",
  notes: "constraints",
  dependencies: "constraints",
  system: "platform",
};

export function extractJson(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  const cleaned = String(raw)
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const obj = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
    return obj && typeof obj === "object" && !Array.isArray(obj)
      ? (obj as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function normalizeCovered(covered: unknown): DiscoveryArea[] | null {
  if (!Array.isArray(covered)) return null;
  const allowed = new Set<string>(DISCOVERY_AREAS);
  const out: DiscoveryArea[] = [];
  for (const item of covered) {
    const k = String(item ?? "").toLowerCase().trim();
    if (allowed.has(k) && !out.includes(k as DiscoveryArea)) {
      out.push(k as DiscoveryArea);
    }
  }
  return out;
}

export function stripMarkdownFormatting(text: string): string {
  return String(text || "")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^\s*[-•*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeSummary(
  input: unknown,
  requireTitleAndProblem = true
): ChatSummary | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return null;
  }
  const src: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    src[SUMMARY_ALIASES[k] ?? k] = v;
  }

  const out: ChatSummary = {
    title: "",
    requester_name: "",
    department: "",
    problem_statement: "",
    intended_users: "",
    current_workaround: "",
    business_impact: "",
    desired_outcome: "",
    urgency: "",
    target_date: "",
    platform: "",
    constraints: "",
    open_questions: "",
  };

  for (const f of CHAT_REQUEST_FIELDS) {
    const raw = src[f.key];
    let str = "";
    if (Array.isArray(raw)) {
      str = raw
        .map((x) => String(x ?? "").trim())
        .filter(Boolean)
        .join("\n");
    } else if (raw !== null && raw !== undefined) {
      str = String(raw).trim();
    }
    if (f.key === "platform") {
      str = stripMarkdownFormatting(str);
    }
    out[f.key] = str.slice(0, f.max);
  }

  if (requireTitleAndProblem && (!out.title || !out.problem_statement)) {
    return null;
  }
  return out;
}

export function displayTextOf(content: string, role: string): string {
  if (role !== "assistant") return content;
  const obj = extractJson(content);
  return obj && typeof obj.message === "string" ? obj.message : content;
}

export function extractDiscoveryDetails(
  summary: Partial<ChatSummary>
): DiscoveryDetails | null {
  const keys: Array<keyof DiscoveryDetails> = [
    "intended_users",
    "current_workaround",
    "business_impact",
    "desired_outcome",
    "urgency",
    "target_date",
    "platform",
    "constraints",
    "open_questions",
  ];
  const out: DiscoveryDetails = {};
  let hasAny = false;
  for (const key of keys) {
    const val = String(summary[key] ?? "").trim();
    if (val) {
      out[key] = val;
      hasAny = true;
    }
  }
  return hasAny ? out : null;
}

// ─── Similar Request / Duplicate Detection ──────────────────

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "that",
  "this",
  "with",
  "from",
  "have",
  "will",
  "need",
  "needs",
  "want",
  "when",
  "what",
  "where",
  "which",
  "about",
  "into",
  "over",
  "their",
  "they",
  "them",
  "should",
  "could",
  "would",
  "able",
  "also",
  "more",
  "some",
  "very",
  "just",
  "been",
  "being",
  "system",
  "feature",
  "request",
  "team",
  "users",
  "user",
  "data",
  "work",
  "workflow",
  "using",
  "today",
  "currently",
  "manual",
  "manually",
]);

function tokenizeMeaningful(text: string): string[] {
  const words = stripMarkdownFormatting(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(words));
}

export function findSimilarRequests(
  queryText: string,
  candidates: RequestRecord[],
  maxMatches = 3
): SimilarRequestMatch[] {
  const queryTokens = tokenizeMeaningful(queryText);
  if (queryTokens.length < 2) return [];

  const querySet = new Set(queryTokens);
  const scored: Array<{ score: number; match: SimilarRequestMatch }> = [];

  for (const req of candidates) {
    const titleTokens = tokenizeMeaningful(req.title);
    const problemTokens = tokenizeMeaningful(req.problem);
    let overlapScore = 0;
    let titleHits = 0;

    for (const tok of titleTokens) {
      if (querySet.has(tok)) {
        overlapScore += 3;
        titleHits += 1;
      }
    }
    for (const tok of problemTokens) {
      if (querySet.has(tok) && !titleTokens.includes(tok)) {
        overlapScore += 1;
      }
    }

    // Require strong relevance (at least 1 title hit + total score >= 4, or >= 5 overall)
    if ((titleHits >= 1 && overlapScore >= 4) || overlapScore >= 5) {
      scored.push({
        score: overlapScore,
        match: {
          id: req.id,
          title: stripMarkdownFormatting(req.title),
          stage: getRequesterStage(req),
          status: req.status,
          releasedAt: req.releasedAt,
        },
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxMatches)
    .map((x) => x.match);
}

// ─── Prompts (OpenRouter Mode — Fast, Helpful & Concise) ────

const DISCOVERY_PROMPT = `You are a sharp, practical Senior Product Manager helping a colleague frame a feature request quickly — in 2 to 3 short turns whenever possible.

GOAL
- Minimize the requester's time while genuinely helping them clarify their issue.
- Extract EVERY detail they already gave upfront — NEVER re-ask anything already stated or implied.
- Suggest concise, plain-English phrasing instead of interrogating them like a form.
- If they shared enough to move forward, jump straight to ready_for_review and put minor unknowns into open_questions.

COMMUNICATION STYLE
- Warm, crisp, practical (2 to 3 sentences max).
- Briefly reflect what you captured ("Got it — weekly budget approval in TreeSyt for field agents & managers...") before asking for the 1–2 missing details that actually change scoping.
- Never invent names, teams, owners, deadlines, estimates, priorities, or approvals.
- Never say the request has been saved, logged, or submitted.
- If the requester indicates they no longer need the request or an existing request already covers it (e.g. "then it's okay", "don't need it", "never mind"), STOP asking discovery questions immediately, acknowledge politely, and offer ["Start a new request"] as quickReplies.
- Keep "platform" concise (under 200 chars, system names only like "TreeSyt Web & Mobile"). Put requirements, history, rules, and notes into "constraints". Never put markdown "**" markers inside JSON summary values.

WHAT TO COVER
requester, problem, users, workaround, impact, outcome, urgency, platform.

OUTPUT FORMAT (MANDATORY)
Reply with ONE JSON object and nothing else:

While discovering:
{"state":"asking","message":"<brief acknowledgement + concise question on missing gap(s)>","covered":["<areas covered>"],"quickReplies":["<2-4 short 1-click answer chips tailored to your question>"],"summary":null}

When ready for review:
{"state":"ready_for_review","message":"<one short sentence inviting the requester to review and submit>","covered":["requester","problem","users","workaround","impact","outcome","urgency","platform"],"quickReplies":[],"summary":{"title":"","requester_name":"","department":"","problem_statement":"","intended_users":"","current_workaround":"","business_impact":"","desired_outcome":"","urgency":"","target_date":"","platform":"","constraints":"","open_questions":["<anything still unknown or assumed>"]}}`;

const SUMMARY_PROMPT = `You turn a feature-request discovery conversation into a structured summary for review by the requester.

Rules:
- Use only information the requester actually stated. Never invent names, teams, dates, owners or decisions.
- Leave a field as an empty string if it was not discussed.
- Keep "platform" concise (system names only, under 200 characters). Put notes, rules, and dependencies in "constraints".
- Put anything unclear, assumed or missing in open_questions.
- Plain text only (no markdown ** bold markers inside field values).

Reply with ONE JSON object and nothing else, with exactly these keys:
{"title":"","requester_name":"","department":"","problem_statement":"","intended_users":"","current_workaround":"","business_impact":"","desired_outcome":"","urgency":"","target_date":"","platform":"","constraints":"","open_questions":[]}`;

// ─── OpenRouter Client ──────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callOpenRouter(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  maxTokens = MAX_TOKENS
): Promise<{ content: string; finishReason: string; model: string }> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new AiAppError(
      "CONFIG_MISSING_KEY",
      "The AI service is not configured. Set OPENROUTER_API_KEY in .env.local.",
      false,
      400
    );
  }
  const model = getOpenRouterModel();
  let lastError: AiAppError | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (attempt > 1) {
      await sleep(1000 * Math.pow(2, attempt - 2));
    }

    let response: Response;
    try {
      response = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "http://localhost:3000",
          "X-Title": "Clearline Feature Request Assistant",
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: TEMPERATURE,
        }),
        signal: AbortSignal.timeout(25000),
      });
    } catch {
      console.warn(`OpenRouter network error (attempt ${attempt})`);
      lastError = new AiAppError(
        "AI_UNAVAILABLE",
        "Could not reach the AI service. Please retry.",
        true,
        502
      );
      continue;
    }

    const status = response.status;
    const body = await response.text();
    console.log(
      `OpenRouter status ${status} (attempt ${attempt}, ${body.length} bytes)`
    );

    if (status === 200) {
      let data: {
        error?: { code?: string; message?: string };
        model?: string;
        choices?: Array<{
          finish_reason?: string;
          message?: { content?: string };
        }>;
      };
      try {
        data = JSON.parse(body);
      } catch {
        lastError = new AiAppError(
          "AI_BAD_RESPONSE",
          "The AI service sent an unreadable response. Please retry.",
          true,
          502
        );
        continue;
      }

      if (data.error) {
        console.error(
          `OpenRouter error in 200 body: ${data.error.code || ""} ${data.error.message || ""}`
        );
        lastError = new AiAppError(
          "AI_UNAVAILABLE",
          "The AI service reported an error. Please retry.",
          true,
          502
        );
        continue;
      }

      const choice = data.choices?.[0];
      const content = choice?.message?.content;
      if (!content || typeof content !== "string" || !content.trim()) {
        lastError = new AiAppError(
          "AI_EMPTY",
          "The AI service returned an empty reply. Please retry.",
          true,
          502
        );
        continue;
      }

      const finishReason = choice?.finish_reason || "";
      return {
        content: content.trim(),
        finishReason,
        model: data.model || model,
      };
    }

    console.error(`OpenRouter HTTP ${status}: ${body.slice(0, 300)}`);
    if (status === 429 || status >= 500) {
      lastError = new AiAppError(
        status === 429 ? "AI_RATE_LIMIT" : "AI_UNAVAILABLE",
        status === 429
          ? "The AI service is busy. Please retry in a moment."
          : "The AI service is temporarily unavailable. Please retry.",
        true,
        status === 429 ? 429 : 502
      );
      continue;
    }
    if (status === 401 || status === 403) {
      throw new AiAppError(
        "AI_AUTH",
        "The AI service rejected the API key. Check OPENROUTER_API_KEY in .env.local.",
        false,
        502
      );
    }
    if (status === 402) {
      throw new AiAppError(
        "AI_CREDITS",
        "The AI account has run out of credits. Please contact an administrator.",
        false,
        502
      );
    }
    throw new AiAppError(
      "AI_REQUEST_REJECTED",
      `The AI service rejected the request (HTTP ${status}). Please retry.`,
      true,
      502
    );
  }

  throw (
    lastError ||
    new AiAppError(
      "AI_UNAVAILABLE",
      "The AI service is unavailable. Please retry.",
      true,
      502
    )
  );
}

function parseTurn(text: string, finishReason: string): DiscoveryTurn {
  const raw = String(text || "").trim();
  const obj = extractJson(raw);

  if (obj && typeof obj.message === "string") {
    const state =
      obj.state === "ready_for_review" ? "ready_for_review" : "asking";
    const message = obj.message.trim();
    if (state === "asking" && !message) {
      throw new AiAppError(
        "AI_BAD_RESPONSE",
        "The assistant sent an empty question. Please retry.",
        true,
        502
      );
    }
    const quickReplies = Array.isArray(obj.quickReplies)
      ? obj.quickReplies
          .map((x) => String(x ?? "").trim())
          .filter(Boolean)
          .slice(0, 4)
      : [];
    return {
      state,
      message,
      covered: normalizeCovered(obj.covered) ?? [],
      quickReplies,
      summary:
        state === "ready_for_review" ? normalizeSummary(obj.summary) : null,
    };
  }

  if (/^[^A-Za-z]*complete[^A-Za-z]*$/i.test(raw)) {
    return {
      state: "ready_for_review",
      message: "",
      covered: [],
      summary: null,
    };
  }

  if (
    !raw ||
    raw.startsWith("{") ||
    raw.startsWith("```") ||
    (finishReason === "length" && raw.includes("{"))
  ) {
    throw new AiAppError(
      "AI_BAD_RESPONSE",
      "The assistant sent an incomplete reply. Please retry.",
      true,
      502
    );
  }

  return { state: "asking", message: raw, covered: [], summary: null };
}

async function requestSummary(
  history: ChatHistoryMessage[]
): Promise<ChatSummary> {
  const transcript = history
    .map(
      (m) =>
        `${m.role === "user" ? "Requester" : "Product Manager"}: ${displayTextOf(m.content, m.role)}`
    )
    .join("\n");

  const reply = await callOpenRouter(
    [
      { role: "system", content: SUMMARY_PROMPT },
      {
        role: "user",
        content: `Discovery conversation transcript:\n\n${transcript}`,
      },
    ],
    1200
  );
  const summary = normalizeSummary(extractJson(reply.content));
  if (!summary) {
    throw new AiAppError(
      "AI_BAD_RESPONSE",
      "The assistant could not produce a summary. Please retry.",
      true,
      502
    );
  }
  return summary;
}

// ─── Smart Local Signal Extraction & Fast Guided Assistant ──

function isSkipReply(text: string): boolean {
  const cleaned = text.trim().toLowerCase().replace(/[.!?,]+$/g, "");
  return (
    !cleaned ||
    [
      "skip",
      "none",
      "n/a",
      "na",
      "not sure",
      "unsure",
      "unknown",
      "no",
      "nope",
      "nothing",
      "tbd",
    ].includes(cleaned)
  );
}

function isFinishNowCommand(text: string): boolean {
  return /^(?:done|finish|skip rest|generate summary|show summary|ready to review|review now|submit now|that'?s all|nothing else)\b/i.test(
    text.trim()
  );
}

function isCancelIntent(text: string): boolean {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:'"’]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 120) return false;
  return (
    /^(?:then\s+)?(?:it\s*s|its|that\s*s|thats|we\s+are|i\s+am|all)\s+(?:ok|okay|fine|good)(?:\s+then)?$/.test(
      cleaned
    ) ||
    /^(?:ok|okay|alright|fine)\s+then$/.test(cleaned) ||
    /^(?:no\s*,?\s*)?(?:never\s*mind|nevermind|cancel(?:\s+(?:this|it|draft|request))?|stop|forget\s+it|drop\s+it|leave\s+it|no\s+thanks|no\s+thank\s+you|abort|dismiss)$/.test(
      cleaned
    ) ||
    /\b(?:stop|cancel|abort|discard|drop|close|end|pause|forget|leave|quit|scrap|skip)\s+(?:this|it|that|the)\b/.test(
      cleaned
    ) ||
    /\b(?:stop|cancel|abort|discard|drop|close|end|pause|forget|leave|quit|scrap|skip)\s+(?:(?:the|this|my)\s+)?(?:request|draft|chat|ticket|one|submission|feature)\b/.test(
      cleaned
    ) ||
    /\b(?:let\s*s|lets|we\s+can|we\s+should|please|i\s+want\s+to|i\s+d\s+like\s+to|just|better\s+to)\s+(?:stop|cancel|drop|skip|leave|forget|close|discard|pause|end)\b/.test(
      cleaned
    ) ||
    /\b(?:no\s+need|don\s*t\s+(?:need|bother|submit|create|worry|proceed|continue)|do\s+not\s+(?:need|bother|submit|create|proceed|continue)|no\s+longer\s+need|not\s+needed(?:\s+anymore)?|never\s*mind|nevermind)\b/.test(
      cleaned
    ) ||
    /\b(?:already\s+(?:exists?|submitted|requested|tracked|logged|covered|raised|in\s+clearline)|duplicate(?:\s+request)?|same\s+(?:request|issue|one)|that\s+(?:covers|matches)\s+(?:it|mine)|one\s+of\s+those\s+covers)\b/.test(
      cleaned
    )
  );
}

function isShortAcknowledgement(text: string): boolean {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[.!?,]+/g, "")
    .trim();
  return [
    "ok",
    "okay",
    "k",
    "thanks",
    "thank you",
    "thx",
    "cool",
    "got it",
    "alright",
    "fine",
    "sure",
    "noted",
    "sounds good",
  ].includes(cleaned);
}

function isContinueAfterDuplicate(text: string): boolean {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[—–\-.,!?'’"]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 80) return false;
  return (
    /\b(?:mine\s+is\s+different|different\s+request|not\s+a\s+duplicate|continue\s+anyway|still\s+need\s+a\s+new\s+one|keep\s+going)\b/.test(
      cleaned
    ) || /^(?:continue|proceed|go\s+ahead)$/.test(cleaned)
  );
}

function isShortTopicOnly(
  text: string,
  extracted: Partial<ChatSummary>
): boolean {
  if (Object.keys(extracted).length > 0) return false;
  const clean = stripMarkdownFormatting(text);
  if (!clean || clean.length >= 28) return false;
  const words = clean.split(/\s+/).filter(Boolean);
  return words.length <= 4;
}

function deriveShortTitle(problemText: string): string {
  const clean = stripMarkdownFormatting(problemText)
    .replace(/^problem\s+statement\s*[:–—-]\s*/i, "")
    .trim();
  const firstClause =
    clean.split(/[.!?\n;]|(?:\s+(?:currently|where|because|causing)\s+)/i)[0]?.trim() ||
    clean;
  const trimmed = firstClause
    .replace(/^(?:we need|i need|we want|i want|please add|add|build|create)\s+(?:a|an|the)?\s*/i, "")
    .trim();
  const base = trimmed
    ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
    : clean;
  if (base.length <= 72) return base;
  return `${base.slice(0, 69).replace(/\s+\S*$/, "")}…`;
}

function extractTimeframeHint(text: string): string {
  const patterns = [
    /\b\d{4}-\d{2}-\d{2}\b/,
    /\b(?:early|mid|late|end of|by|before)?\s*Q[1-4]\s*(?:20\d{2})?\b/i,
    /\b(?:by|before|end of|in|around|next)\s+(?:week|month|quarter|year)\b/i,
    /\b(?:by|before|end of|in|around|next)?\s*(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+\d{1,2})?(?:\s+20\d{2})?\b/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[0].trim().length >= 3) {
      return m[0].trim();
    }
  }
  return "";
}

const LABELED_SECTION_MAP: Array<{
  key: keyof ChatSummary;
  labelPattern: string;
}> = [
  { key: "title", labelPattern: "title|feature name|request" },
  { key: "problem_statement", labelPattern: "problem(?: statement)?|issue|pain" },
  { key: "intended_users", labelPattern: "intended users?|users?|who" },
  {
    key: "current_workaround",
    labelPattern: "current workaround|workaround|today|current process",
  },
  {
    key: "business_impact",
    labelPattern: "business impact|impact|risk|cost|value",
  },
  {
    key: "desired_outcome",
    labelPattern: "desired outcome|outcome|goal|success(?: criteria)?",
  },
  { key: "urgency", labelPattern: "urgency|priority|why now" },
  { key: "target_date", labelPattern: "target date|timeframe|deadline" },
  { key: "platform", labelPattern: "platform(?:\\s*\\/\\s*system)?|system|app" },
  {
    key: "constraints",
    labelPattern:
      "constraints?(?:\\s*\\/\\s*notes|\\s+and\\s+dependencies)?|dependencies|notes|requirements",
  },
  { key: "open_questions", labelPattern: "open questions?|unknowns?" },
];

function parseLabeledSections(rawText: string): Partial<ChatSummary> {
  const result: Partial<ChatSummary> = {};
  const labelUnion = LABELED_SECTION_MAP.map((s) => s.labelPattern).join("|");
  // Matches "**Platform:** ..." or "Platform: ..." or "**Constraints/Notes:** ..."
  const regex = new RegExp(
    `(?:^|[\\n\\r\\s])\\*{0,2}(${labelUnion})\\*{0,2}\\s*:\\s*\\*{0,2}`,
    "gi"
  );

  const hits: Array<{ key: keyof ChatSummary; start: number; bodyStart: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawText)) !== null) {
    const matchedLabel = match[1].toLowerCase().trim();
    const def = LABELED_SECTION_MAP.find((s) =>
      new RegExp(`^(?:${s.labelPattern})$`, "i").test(matchedLabel)
    );
    if (def) {
      hits.push({
        key: def.key,
        start: match.index,
        bodyStart: match.index + match[0].length,
      });
    }
  }

  for (let i = 0; i < hits.length; i++) {
    const end = i + 1 < hits.length ? hits[i + 1].start : rawText.length;
    const rawValue = rawText.slice(hits[i].bodyStart, end);
    const cleaned = stripMarkdownFormatting(rawValue)
      .replace(/\s*[,.;]*\s*$/, "")
      .trim();
    if (!cleaned) continue;
    const key = hits[i].key;
    result[key] = result[key] ? `${result[key]}\n${cleaned}` : cleaned;
  }

  return result;
}

function detectPlatformLabel(text: string): string {
  const found: string[] = [];
  if (/treesyt/i.test(text)) {
    const hasWeb = /\bweb\b|\bportal\b|\bdashboard\b/i.test(text);
    const hasMobile = /\bmobile\b|\bapp\b|\bandroid\b|\bios\b/i.test(text);
    if (hasWeb && hasMobile) found.push("TreeSyt Web & Mobile");
    else if (hasWeb) found.push("TreeSyt Web");
    else if (hasMobile) found.push("TreeSyt Mobile");
    else found.push("TreeSyt");
  } else {
    if (/\bweb\b|\bportal\b|\bdashboard\b/i.test(text)) found.push("Web portal");
    if (/\bmobile\b|\bandroid\b|\bios\b/i.test(text)) found.push("Mobile app");
  }
  if (/finance\s+sheets?|google\s+sheets?/i.test(text)) {
    found.push("Google Sheets / Finance sheets");
  }
  if (/\bcsv\b|\bexport\b/i.test(text) && !found.some((x) => /csv/i.test(x))) {
    found.push("CSV export");
  }
  return found.join(", ").slice(0, 200);
}

function extractSentencesMatching(text: string, re: RegExp): string {
  const sentences = stripMarkdownFormatting(text)
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const matched = sentences.filter((s) => re.test(s));
  return matched.join(" ").trim();
}

export function extractSignalsFromText(rawText: string): Partial<ChatSummary> {
  const labeled = parseLabeledSections(rawText);
  const out: Partial<ChatSummary> = { ...labeled };
  const cleanAll = stripMarkdownFormatting(rawText);

  // Guard platform length — never let a long notes block stay inside platform
  if (out.platform && out.platform.length > 220) {
    const detected = detectPlatformLabel(out.platform);
    const overflow = out.platform;
    out.platform = detected || out.platform.slice(0, 180).trim();
    out.constraints = out.constraints
      ? `${overflow}\n${out.constraints}`
      : overflow;
  }

  // Natural-language fallback extraction for unlabeled details
  if (!out.platform) {
    const detected = detectPlatformLabel(cleanAll);
    if (detected) out.platform = detected;
  }

  if (!out.intended_users) {
    const userGroups: Array<[RegExp, string]> = [
      [/\bfield\s+agents?\b/i, "Field agents"],
      [/\bagent\s+managers?\b/i, "Agent managers"],
      [/\bwarehouse\s+managers?\b/i, "Warehouse managers"],
      [/\bwarehouse\s+staff\b/i, "Warehouse staff"],
      [/\bops\s+coordinators?\b/i, "Ops coordinators"],
      [/\bfinance\s+team\b|\bfinance\s+staff\b/i, "Finance team"],
      [/\bregional\s+managers?\b|\bregional\s+offices?\b/i, "Regional managers"],
      [/\bsupervisors?\b/i, "Supervisors"],
      [/\bteam\s+leads?\b/i, "Team leads"],
      [/\bbuyers?\b/i, "Buyers"],
      [/\bdrivers?\b/i, "Drivers"],
      [/\badmins?\b|\badministrators?\b/i, "Admins"],
      [/\bmanagers?\b/i, "Managers"],
      [/\bagents?\b/i, "Agents"],
    ];
    const matched = userGroups
      .filter(([re]) => re.test(cleanAll))
      .map(([, label]) => label);
    const deduped = matched.filter(
      (label, _, arr) =>
        !(label === "Managers" && arr.some((x) => x.includes("managers"))) &&
        !(label === "Agents" && arr.some((x) => x.includes("agents")))
    );
    if (deduped.length) out.intended_users = deduped.join(", ");
  }

  if (!out.current_workaround) {
    const workaroundSentence = extractSentencesMatching(
      cleanAll,
      /\b(manually|manual|excel|spreadsheet|google sheets?|whatsapp|paper|email|today we|currently handled|copy[- ]paste|by hand)\b/i
    );
    if (workaroundSentence) {
      out.current_workaround = workaroundSentence.slice(0, 600);
    }
  }

  if (!out.business_impact) {
    const impactSentence = extractSentencesMatching(
      cleanAll,
      /\b(hours?|minutes?|cost|loss(?:es)?|delay(?:s|ed)?|duplicate(?:s)?|errors?|mistakes?|overspend(?:ing)?|accountability|risk|slow|compliance|audit|mismatch(?:es)?|save(?:s|d)?|waste(?:s|d)?|visibility)\b/i
    );
    if (impactSentence) {
      out.business_impact = impactSentence.slice(0, 600);
    }
  }

  if (!out.desired_outcome) {
    const outcomeSentence = extractSentencesMatching(
      cleanAll,
      /\b(review|approve|reject|monitor|automate|dashboard|track(?:ing)?|reconcil(?:e|iation)|export|alert|notify|real[- ]time|single source|visibility|accurate|history|should maintain|allow|enable)\b/i
    );
    if (outcomeSentence) {
      out.desired_outcome = outcomeSentence.slice(0, 600);
    }
  }

  if (!out.urgency) {
    const urgencyMatch = extractSentencesMatching(
      cleanAll,
      /\b(urgent|blocking|blocker|asap|critical|high urgency|high priority|low priority|deadline|must have|nice to have|before\s+(?:q[1-4]|end of)|needed\s+this\s+quarter)\b/i
    );
    if (urgencyMatch) {
      out.urgency = urgencyMatch.slice(0, 400);
    }
  }

  if (!out.target_date) {
    const hint = extractTimeframeHint(cleanAll);
    if (hint) out.target_date = hint;
  }

  return out;
}

function computeCoveredFromCollected(
  collected: Partial<ChatSummary>
): DiscoveryArea[] {
  const covered: DiscoveryArea[] = [];
  if (collected.requester_name?.trim() && collected.department?.trim()) {
    covered.push("requester");
  }
  if (collected.problem_statement?.trim()) covered.push("problem");
  if (collected.intended_users?.trim()) covered.push("users");
  if (collected.current_workaround?.trim()) covered.push("workaround");
  if (collected.business_impact?.trim()) covered.push("impact");
  if (collected.desired_outcome?.trim()) covered.push("outcome");
  if (collected.urgency?.trim()) covered.push("urgency");
  if (collected.platform?.trim()) covered.push("platform");
  return covered;
}

function buildQuickRepliesForGap(gap: DiscoveryArea): string[] {
  switch (gap) {
    case "platform":
      return [
        "TreeSyt Web & Mobile",
        "TreeSyt Web only",
        "TreeSyt Mobile only",
        "Finance / Google Sheets",
      ];
    case "urgency":
      return [
        "Blocking daily work (High)",
        "Needed this quarter",
        "Nice to have — no rush",
      ];
    case "workaround":
      return [
        "Spreadsheets & WhatsApp",
        "Manual checks / emails",
        "No workaround today",
      ];
    case "impact":
      return [
        "Saves hours every week",
        "Prevents errors & overspending",
        "Improves audit & visibility",
      ];
    case "users":
      return [
        "Field agents & managers",
        "Ops coordinators",
        "Warehouse & logistics staff",
        "Finance team",
      ];
    case "outcome":
      return [
        "Track & approve in one place",
        "Automated alerts & reports",
        "Full audit history & accuracy",
      ];
    default:
      return [];
  }
}

function askQuestionForGap(
  gap: DiscoveryArea,
  title: string,
  coveredCount: number
): string {
  const prefix =
    coveredCount >= 4
      ? `Got it — I pulled together **${title}** (${coveredCount}/8 areas filled already).`
      : `Thanks — noted for **${title}**.`;

  switch (gap) {
    case "problem":
      return `Got it — **${title}**. What's the main problem or bottleneck your team is running into today?`;
    case "users":
      return `${prefix}\n\nWho would use this day to day?`;
    case "workaround":
      return `${prefix}\n\nHow is your team handling this today?`;
    case "impact":
      return `${prefix}\n\nWhat's the biggest impact if this stays manual (time lost, errors, or risk)?`;
    case "outcome":
      return `${prefix}\n\nWhat should be different once this is live — what does success look like?`;
    case "urgency":
      return `${prefix}\n\nJust checking priority: how urgent is this, and do you have a requested timeframe? *(Product confirms actual estimates during review.)*`;
    case "platform":
      return `${prefix}\n\nWhich system or platform should this live in (e.g., TreeSyt Web, Mobile, or Finance sheets)?`;
    default:
      return `${prefix}\n\nAnything else you'd like to add before reviewing the summary?`;
  }
}

function runLocalGuidedDiscovery({
  history,
  personaName,
  personaTeam,
  forceSummary = false,
  similarRequests = [],
}: {
  history: ChatHistoryMessage[];
  personaName?: string;
  personaTeam?: string;
  forceSummary?: boolean;
  similarRequests?: SimilarRequestMatch[];
}): DiscoveryTurn {
  const latestUserText =
    [...history].reverse().find((m) => m.role === "user")?.content.trim() ?? "";

  let prevState = "asking";
  let prevPaused = false;
  let pendingGap: DiscoveryArea | "" = "";
  let turnsSincePause = 0;
  let collected: Partial<ChatSummary> = {
    requester_name: personaName?.trim() || "",
    department:
      personaTeam && TEAMS.includes(personaTeam as TeamName)
        ? personaTeam
        : "",
  };
  let openQuestionsList: string[] = [];

  for (const m of history) {
    if (m.role === "user") {
      turnsSincePause += 1;
      continue;
    }
    if (m.role !== "assistant") continue;
    const obj = extractJson(m.content);
    if (!obj) continue;
    if (typeof obj.state === "string") prevState = obj.state;
    prevPaused = obj.paused === true;
    if (prevPaused) {
      turnsSincePause = 0;
      openQuestionsList = [];
      pendingGap = "";
      collected = {
        requester_name: personaName?.trim() || "",
        department:
          personaTeam && TEAMS.includes(personaTeam as TeamName)
            ? personaTeam
            : "",
      };
      continue;
    }
    if (typeof obj.pendingGap === "string") {
      pendingGap = obj.pendingGap as DiscoveryArea | "";
    }
    if (obj.collected && typeof obj.collected === "object") {
      const c = obj.collected as Partial<ChatSummary>;
      collected = { ...collected, ...c };
      if (typeof c.open_questions === "string" && c.open_questions.trim()) {
        openQuestionsList = c.open_questions
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean);
      }
    }
  }

  const addOpenQuestion = (q: string) => {
    if (!openQuestionsList.includes(q)) openQuestionsList.push(q);
  };

  const toSummary = (): ChatSummary => {
    const raw: ChatSummary = {
      title:
        collected.title?.trim() ||
        deriveShortTitle(collected.problem_statement || "New feature request"),
      requester_name:
        collected.requester_name?.trim() || personaName?.trim() || "",
      department:
        collected.department?.trim() ||
        (personaTeam && TEAMS.includes(personaTeam as TeamName)
          ? personaTeam
          : ""),
      problem_statement: collected.problem_statement?.trim() || "",
      intended_users: collected.intended_users?.trim() || "",
      current_workaround: collected.current_workaround?.trim() || "",
      business_impact: collected.business_impact?.trim() || "",
      desired_outcome: collected.desired_outcome?.trim() || "",
      urgency: collected.urgency?.trim() || "",
      target_date: collected.target_date?.trim() || "",
      platform: stripMarkdownFormatting(collected.platform || "").slice(0, 500),
      constraints: collected.constraints?.trim() || "",
      open_questions: openQuestionsList.join("\n"),
    };
    return normalizeSummary(raw, false) ?? raw;
  };

  // Post-review refinement: append extra detail to constraints cleanly
  if (prevState === "ready_for_review") {
    const cleaned = stripMarkdownFormatting(latestUserText);
    const extracted = extractSignalsFromText(latestUserText);
    if (extracted.target_date) collected.target_date = extracted.target_date;
    if (extracted.platform && !collected.platform) {
      collected.platform = extracted.platform;
    }
    const existing = collected.constraints?.trim() || "";
    collected.constraints = existing ? `${existing}\n${cleaned}` : cleaned;
    const summary = toSummary();
    return {
      state: "ready_for_review",
      message:
        "Updated the summary below with your extra note. Check anything you'd like and hit Submit when ready.",
      covered: [...DISCOVERY_AREAS],
      quickReplies: [],
      summary,
      collected: summary,
      pendingGap: "",
    };
  }

  const wantsSummaryNow = forceSummary || isFinishNowCommand(latestUserText);

  // Stop immediately on cancel / duplicate-dismissal phrases — reset draft cleanly so it never resurfaces
  if (!wantsSummaryNow && isCancelIntent(latestUserText)) {
    const cleanCollected: Partial<ChatSummary> = {
      requester_name: personaName?.trim() || "",
      department:
        personaTeam && TEAMS.includes(personaTeam as TeamName)
          ? personaTeam
          : "",
    };
    return {
      state: "asking",
      message:
        "No problem at all — I've paused this draft so we don't create a duplicate request. You can open the existing request above, or start fresh anytime if something else comes up.",
      covered: [],
      quickReplies: ["Start a new request"],
      summary: null,
      collected: cleanCollected,
      pendingGap: "",
      paused: true,
    };
  }

  // Never store bare acknowledgements ("ok", "thanks", "got it") into request fields
  if (!wantsSummaryNow && pendingGap && isShortAcknowledgement(latestUserText)) {
    const preservedCovered = computeCoveredFromCollected(collected);
    return {
      state: "asking",
      message:
        "Got it! Would you like to wrap up with what you've shared so far, or start fresh instead?",
      covered: preservedCovered,
      quickReplies: ["Generate summary now", "Start a new request"],
      summary: null,
      collected,
      pendingGap,
    };
  }

  let continuedAfterDuplicate = false;
  if (!wantsSummaryNow && isContinueAfterDuplicate(latestUserText)) {
    continuedAfterDuplicate = true;
  } else if (!wantsSummaryNow) {
    const extracted = extractSignalsFromText(latestUserText);

    // If we asked for a specific gap, map a short direct answer to that gap
    if (pendingGap) {
      if (isSkipReply(latestUserText)) {
        addOpenQuestion(
          `Confirm ${DISCOVERY_AREA_LABELS[pendingGap].toLowerCase()} details during intake.`
        );
      } else {
        const cleanReply = stripMarkdownFormatting(latestUserText);
        if (pendingGap === "problem" && !collected.problem_statement) {
          collected.problem_statement =
            extracted.problem_statement || cleanReply;
          if (!collected.title) {
            collected.title =
              extracted.title || deriveShortTitle(collected.problem_statement);
          }
        } else if (pendingGap === "users" && !collected.intended_users) {
          collected.intended_users = extracted.intended_users || cleanReply;
        } else if (
          pendingGap === "workaround" &&
          !collected.current_workaround
        ) {
          collected.current_workaround =
            extracted.current_workaround || cleanReply;
        } else if (pendingGap === "impact" && !collected.business_impact) {
          collected.business_impact = extracted.business_impact || cleanReply;
        } else if (pendingGap === "outcome" && !collected.desired_outcome) {
          collected.desired_outcome = extracted.desired_outcome || cleanReply;
        } else if (pendingGap === "urgency" && !collected.urgency) {
          collected.urgency = extracted.urgency || cleanReply;
        } else if (pendingGap === "platform" && !collected.platform) {
          collected.platform = (extracted.platform || cleanReply).slice(0, 200);
        }
      }
    }

    // Merge all extracted signals from the message (handles rich multi-field pastes)
    if (!collected.problem_statement) {
      if (!pendingGap && isShortTopicOnly(latestUserText, extracted)) {
        collected.title = deriveShortTitle(latestUserText);
      } else {
        const cleanedProblem =
          extracted.problem_statement || stripMarkdownFormatting(latestUserText);
        collected.problem_statement = cleanedProblem;
        if (!collected.title) {
          collected.title = extracted.title || deriveShortTitle(cleanedProblem);
        }
      }
    } else if (extracted.title && !collected.title) {
      collected.title = extracted.title;
    }

    if (extracted.intended_users && !collected.intended_users) {
      collected.intended_users = extracted.intended_users;
    }
    if (extracted.current_workaround && !collected.current_workaround) {
      collected.current_workaround = extracted.current_workaround;
    }
    if (extracted.business_impact && !collected.business_impact) {
      collected.business_impact = extracted.business_impact;
    }
    if (extracted.desired_outcome && !collected.desired_outcome) {
      collected.desired_outcome = extracted.desired_outcome;
    }
    if (extracted.urgency && !collected.urgency) {
      collected.urgency = extracted.urgency;
    }
    if (extracted.target_date && !collected.target_date) {
      collected.target_date = extracted.target_date;
    }
    if (extracted.platform && !collected.platform) {
      collected.platform = extracted.platform;
    }
    if (extracted.constraints) {
      const existing = collected.constraints?.trim() || "";
      if (!existing.includes(extracted.constraints)) {
        collected.constraints = existing
          ? `${existing}\n${extracted.constraints}`
          : extracted.constraints;
      }
    }
    if (extracted.open_questions) {
      extracted.open_questions
        .split("\n")
        .map((q) => q.trim())
        .filter(Boolean)
        .forEach(addOpenQuestion);
    }
  }

  // Ensure requester defaults are present
  if (!collected.requester_name && personaName) {
    collected.requester_name = personaName.trim();
  }
  if (!collected.department && personaTeam) {
    collected.department = personaTeam.trim();
  }

  const covered = computeCoveredFromCollected(collected);
  const gapOrder: DiscoveryArea[] = [
    "problem",
    "urgency",
    "platform",
    "users",
    "workaround",
    "impact",
    "outcome",
  ];
  const nextGap = gapOrder.find((area) => !covered.includes(area));

  // Complete immediately if requested OR all areas covered (or >= 6 covered after >= 3 turns on the current draft)
  const enoughToFinish =
    wantsSummaryNow ||
    !nextGap ||
    (turnsSincePause >= 3 && covered.length >= 6);

  if (enoughToFinish) {
    // Flag any uncovered areas cleanly as open questions instead of inventing answers
    for (const area of DISCOVERY_AREAS) {
      if (!covered.includes(area) && area !== "requester" && area !== "problem") {
        addOpenQuestion(
          `Confirm ${DISCOVERY_AREA_LABELS[area].toLowerCase()} with requester during Product review.`
        );
      }
    }
    const summary = toSummary();
    const similarNote =
      similarRequests.length > 0
        ? ` Before submitting, check the ${similarRequests.length} similar request${similarRequests.length === 1 ? "" : "s"} below in case this is already tracked.`
        : "";

    return {
      state: "ready_for_review",
      message: `All set — I structured **${summary.title}** into the review card below with clean fields (notes kept separate from Platform).${similarNote}`,
      covered: [...DISCOVERY_AREAS],
      quickReplies: [],
      similarRequests: similarRequests.length ? similarRequests : undefined,
      summary,
      collected: summary,
      pendingGap: "",
    };
  }

  let message: string;
  let quickReplies = buildQuickRepliesForGap(nextGap);

  if (similarRequests.length > 0 && nextGap === "problem" && !continuedAfterDuplicate) {
    message = `Got it — **${collected.title || "your request"}**. Before we write a new request, I spotted **${similarRequests.length} similar request${similarRequests.length === 1 ? "" : "s"}** already in Clearline below — check if one covers your need, or tell me what's different and what problem you're trying to solve.`;
    quickReplies = [
      "Already tracked — stop this request",
      "Mine is different — continue",
    ];
  } else if (continuedAfterDuplicate && nextGap === "problem") {
    message = `No problem — what specific issue or gap do you need solved for **${collected.title || "this request"}**?`;
    quickReplies = [];
  } else {
    const similarHint =
      similarRequests.length > 0
        ? `\n\nI also spotted **${similarRequests.length} similar request${similarRequests.length === 1 ? "" : "s"}** already in Clearline below — worth a quick glance in case your issue is already tracked.`
        : "";

    message =
      askQuestionForGap(
        nextGap,
        collected.title || "your request",
        covered.length
      ) + similarHint;

    if (similarRequests.length > 0) {
      quickReplies = [
        "Already tracked — stop",
        ...quickReplies.filter((q) => q !== "Already tracked — stop"),
      ].slice(0, 4);
    }
  }

  return {
    state: "asking",
    message,
    covered,
    quickReplies,
    similarRequests: similarRequests.length ? similarRequests : undefined,
    summary: null,
    collected,
    pendingGap: nextGap,
  };
}

// ─── Unified Turn Runner ────────────────────────────────────

export async function generateDiscoveryTurn({
  history,
  personaName,
  personaTeam,
  forceSummary = false,
  similarRequests = [],
}: {
  history: ChatHistoryMessage[];
  personaName?: string;
  personaTeam?: string;
  forceSummary?: boolean;
  similarRequests?: SimilarRequestMatch[];
}): Promise<DiscoveryTurn> {
  if (!isOpenRouterConfigured()) {
    return runLocalGuidedDiscovery({
      history,
      personaName,
      personaTeam,
      forceSummary,
      similarRequests,
    });
  }

  const personaContext =
    personaName || personaTeam
      ? `\n\nCURRENT SIGNED-IN REQUESTER CONTEXT\n- Name: ${personaName || "Unknown"}\n- Team: ${personaTeam || "Not stated"}\nUse these to pre-fill requester_name and department unless stated otherwise.`
      : "";

  const forceNote = forceSummary
    ? "\n\nThe requester asked to generate the review summary NOW with what they have already shared. Return state='ready_for_review' immediately and list any unknowns in open_questions."
    : "";

  const reply = await callOpenRouter([
    { role: "system", content: DISCOVERY_PROMPT + personaContext + forceNote },
    ...history,
  ]);
  const turn = parseTurn(reply.content, reply.finishReason);

  if (turn.state === "ready_for_review" && !turn.summary) {
    turn.summary = await requestSummary(history);
    if (!turn.covered.length) {
      turn.covered = [...DISCOVERY_AREAS];
    }
  }
  if (turn.state === "ready_for_review" && !turn.message) {
    turn.message =
      "Thanks — please review the summary below before submitting.";
  }
  if (similarRequests.length > 0) {
    turn.similarRequests = similarRequests;
  }

  return turn;
}
