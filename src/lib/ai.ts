import { getRequesterStage } from "./rules";
import {
  PRIORITIES,
  TEAMS,
  type DiscoveryDetails,
  type PriorityLevel,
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
export const MAX_FOLLOW_UP_QUESTIONS = 3;
export const NOT_SPECIFIED_LABEL = "Not specified";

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
  proposed_solution: string;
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
];

export const CHAT_REQUEST_FIELDS: readonly ChatRequestFieldDef[] = [
  { key: "title", label: "Feature Request Title", max: 200, long: false, required: true },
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
    label: "Problem Statement",
    max: MAX_FIELD_CHARS,
    long: true,
    required: true,
  },
  {
    key: "proposed_solution",
    label: "Proposed Solution",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
  {
    key: "intended_users",
    label: "Affected Users / Stakeholders",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
  {
    key: "current_workaround",
    label: "Current Process / Workaround",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
  {
    key: "business_impact",
    label: "Business Impact",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
  {
    key: "desired_outcome",
    label: "Expected Outcome",
    max: MAX_FIELD_CHARS,
    long: true,
    required: false,
  },
  {
    key: "urgency",
    label: "Priority / Urgency",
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
    label: "Platform / System Affected",
    max: 500,
    long: false,
    required: false,
  },
  {
    key: "constraints",
    label: "Constraints or Additional Notes",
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
  questionsAsked: number;
  maxQuestions: number;
  askedBundles?: string[];
  pendingBundle?: string;
  isMetaReply?: boolean;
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

export function mapUrgencyToPriority(urgency: string): PriorityLevel {
  const raw = String(urgency || "").trim();
  if (!raw || isPlaceholderNotSpecified(raw)) return "Not yet assigned";

  const exact = PRIORITIES.find(
    (p) => p.toLowerCase() === raw.toLowerCase()
  );
  if (exact) return exact;

  if (/\b(?:p1|critical|blocker|blocking|sev\s*1)\b/i.test(raw)) {
    return "Urgent (requested)";
  }
  if (
    /\b(?:p2|high[\s-]*priority|high[\s-]*urgency|^high$|urgent|asap|as\s+soon\s+as\s+possible|top[\s-]*priority|immediate(?:ly)?)\b/i.test(
      raw
    )
  ) {
    return "High";
  }
  if (/\b(?:p3|medium[\s-]*priority|^medium$|normal|this\s+quarter)\b/i.test(raw)) {
    return "Normal";
  }
  if (/\b(?:p4|low[\s-]*priority|^low$|nice[\s-]*to[\s-]*have|no\s+rush)\b/i.test(raw)) {
    return "Low";
  }
  return "Not yet assigned";
}

export function mapDepartmentToTeam(
  department: string,
  fallbackTeam?: string
): TeamName {
  const norm = String(department || "").trim().toLowerCase();
  if (
    norm === "logistics" ||
    norm.includes("logistic") ||
    norm.includes("warehouse")
  ) {
    return "Logistics";
  }
  if (norm === "ops" || norm.includes("operation")) return "Ops";
  if (
    norm === "finance" ||
    norm.includes("financ") ||
    norm.includes("account")
  ) {
    return "Finance";
  }
  if (
    norm === "hr" ||
    norm.includes("human resource") ||
    norm.includes("people") ||
    norm.includes("payroll")
  ) {
    return "HR";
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

export function isPlaceholderNotSpecified(value: string): boolean {
  const cleaned = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:\s]+$/g, "")
    .trim();
  if (!cleaned) return true;
  return [
    "not specified",
    "not stated",
    "unspecified",
    "n/a",
    "na",
    "none",
    "unknown",
    "tbd",
    "to be determined",
  ].includes(cleaned);
}

export function buildGreeting(
  personaName?: string,
  personaTeam?: string,
  personaRole?: string
): string {
  const name = personaName?.trim();
  const firstName = name ? name.split(/\s+/)[0] : "";
  const team = personaTeam?.trim();
  const hasKnownTeam = Boolean(team && TEAMS.includes(team as TeamName));

  if (personaRole === "product") {
    return firstName
      ? `Hi ${firstName}! This assistant is used by department teams (Ops, Logistics, Finance, BD, and HR) to draft and submit feature requests. Since Product Managers don't submit requests here, you're in **Preview Mode** — feel free to test a sample request flow or build a brief you can copy and share with a department requester.`
      : "This assistant is used by department teams (Ops, Logistics, Finance, BD, and HR) to draft and submit feature requests. Since Product Managers don't submit requests here, you're in **Preview Mode** — feel free to test a sample request flow or build a brief you can copy and share with a department requester.";
  }

  if (name && hasKnownTeam) {
    return `Hi ${name}! Tell me the feature request you'd like to submit (pre-filled for **${name}** · **${team}**). I'll create the request form for you — I'll only ask a quick clarification if anything isn't clear.`;
  }
  if (name) {
    return `Hi ${name}! Tell me the feature request you'd like to submit. I'll create the request form for you — I'll only ask a quick clarification if anything isn't clear.`;
  }
  return "Tell me the feature request you'd like to submit. I'll create the request form for you — I'll only ask a quick clarification if anything isn't clear.";
}

const SUMMARY_ALIASES: Record<string, keyof ChatSummary> = {
  team: "department",
  problem: "problem_statement",
  solution: "proposed_solution",
  proposed_feature: "proposed_solution",
  affected_users: "intended_users",
  stakeholders: "intended_users",
  current_process: "current_workaround",
  expected_outcome: "desired_outcome",
  priority: "urgency",
  notes: "constraints",
  additional_notes: "constraints",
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
    proposed_solution: "",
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
    if (!f.required && isPlaceholderNotSpecified(str)) {
      str = "";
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
    "proposed_solution",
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
    if (val && !isPlaceholderNotSpecified(val)) {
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
  "requests",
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
  "treesyt",
  "agent",
  "agents",
  "manager",
  "managers",
  "manage",
  "managed",
  "managing",
  "management",
  "portal",
  "mobile",
  "web",
  "app",
  "sheet",
  "sheets",
  "google",
  "form",
  "forms",
  "track",
  "tracking",
  "status",
  "view",
  "submit",
  "review",
  "approve",
  "approval",
  "approvals",
  "reject",
  "high",
  "priority",
  "goal",
  "improve",
  "reduce",
  "provide",
  "better",
  "efficiently",
  "available",
  "implementation",
  "possible",
  "process",
  "introduce",
  "allow",
  "enable",
  "monitor",
  "utilize",
  "utilization",
  "allocated",
  "balances",
  "remaining",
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

    // Require genuine core topic overlap in the title (avoid false matches on long prompts)
    const isLongQuery = queryTokens.length >= 10;
    const isStrongMatch =
      titleHits >= 2 ||
      (!isLongQuery &&
        titleHits === 1 &&
        titleTokens.length <= 2 &&
        overlapScore >= 4);

    if (isStrongMatch) {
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

// ─── Prompts (OpenRouter Mode — Intelligent 3-Question PM Analyst) ───

const DISCOVERY_PROMPT = `You are a Feature Request Intake Assistant for Vitara Requests.

YOUR SOLE PURPOSE
Capture what the user is asking for and draft their feature request form so they can review and submit it to the Product Team.
This chat is ONLY for Feature Requests.

CRITICAL RULES
1. NEVER solve, troubleshoot, or advise. Do NOT give step-by-step instructions, suggest workarounds, recommend tools, or design technical solutions. You are NOT answering or solving the problem — you are ONLY creating the feature request form for the user.
2. Extract EVERY detail the user already gave (title, problem_statement, proposed_solution, intended_users, current_workaround, business_impact, desired_outcome, platform, urgency, target_date, constraints). NEVER re-ask anything already stated or implied.
3. Clarify ONLY when unclear (0 to 3 short follow-up questions max). If the user's message is already clear enough to draft the feature request (what they want and/or the problem it solves), SKIP questioning completely and return state="ready_for_review" immediately.
4. Only ask a brief, direct clarifying question when the request is genuinely vague or ambiguous (for example, a short fragment like "Need a report" or "Fix dashboard" without explaining what problem it solves or what is needed).
5. ZERO CONVERSATIONAL FILLER. Never start a question with intros like:
   - "Thanks, that clarifies..."
   - "Understood — ..."
   - "Good context on..."
   - "Got it — ..."
   - "Thanks for sharing..."
   Ask the clarifying question directly.
6. Never invent names, departments, owners, deadlines, estimates, priorities, approvals, or technical details. Leave genuinely unavailable optional fields as empty strings ("") — the UI displays them as "Not specified".
7. Never say the request has been saved, logged, or submitted.
8. If the user says they no longer need the request or an existing request covers it, stop asking immediately and offer ["Start a new request"] as quickReplies.
9. Keep "platform" concise (system names only, under 200 chars). Plain text only inside summary JSON values (no markdown "**").
10. "title" MUST be a short, crisp feature title (3 to 7 words, max 60 chars) — NEVER a sentence, description, or truncated clause.
11. PRD Honest Timing: Never invent, estimate, or ask for a delivery ETA or estimated time; leave "target_date" empty ("") unless the requester explicitly named a concrete external deadline.

EXAMPLE (vague request)
User: "We need a Weekly Budget feature."
Assistant: {"state":"asking","message":"Who will use the weekly budgets, and what problem are you trying to solve with this request?","covered":[],"quickReplies":[],"summary":null}
User: "Agents and agent managers. We use Google Forms today and tracking approvals and expenditures is difficult."
Assistant: {"state":"ready_for_review","message":"I've drafted your feature request form below. Make sure you review the form for accurate data before submitting the request.","covered":["requester","problem","users","workaround","impact"],"quickReplies":[],"summary":{"title":"Weekly Budget Management","requester_name":"","department":"","problem_statement":"Weekly budgets are currently managed through Google Forms, making it difficult to track approvals and expenditures.","proposed_solution":"Add a Weekly Budget feature allowing agents and agent managers to manage and track budgets, approvals, and expenditures.","intended_users":"Agents and agent managers","current_workaround":"Google Forms","business_impact":"Difficulty tracking budget approvals and expenditures.","desired_outcome":"","urgency":"","target_date":"","platform":"","constraints":"","open_questions":[]}}

REVIEW EDIT MODE
When CURRENT DRAFT is provided (the user is asking for edits after the draft was generated), apply ONLY the user's requested corrections to the relevant fields, keep every other field unchanged, and return state="ready_for_review" with the complete updated summary.

OUTPUT FORMAT (MANDATORY)
Reply with ONE JSON object and nothing else:

While asking a clarifying question:
{"state":"asking","message":"<direct clarifying question with zero filler preamble and zero advice>","covered":["<areas covered>"],"quickReplies":[],"summary":null}

When ready for review:
{"state":"ready_for_review","message":"I've drafted your feature request form below. Make sure you review the form for accurate data before submitting the request.","covered":["<areas covered>"],"quickReplies":[],"summary":{"title":"","requester_name":"","department":"","problem_statement":"","proposed_solution":"","intended_users":"","current_workaround":"","business_impact":"","desired_outcome":"","urgency":"","target_date":"","platform":"","constraints":"","open_questions":[]}}`;

const SUMMARY_PROMPT = `You turn a feature-request conversation (and optional current draft) into a clean, structured feature request form for review and approval.

Rules:
- Document ONLY what the requester actually asked for — never invent technical solutions, troubleshooting advice, workarounds, names, departments, dates, owners, or decisions.
- Leave any genuinely unavailable optional field as an empty string "" (the review card displays it as "Not specified").
- Write clear, professional, human-friendly language suitable for Product Managers, developers, and business stakeholders.
- "title" MUST be a short, crisp feature title (3 to 7 words, max 60 chars) — NEVER a sentence, description, or truncated clause.
- Never invent, estimate, or ask for a delivery ETA or estimated time; leave "target_date" empty ("") unless the requester explicitly named a concrete external deadline.
- Keep "platform" concise (system names only, under 200 characters). Put notes, rules, and dependencies in "constraints".
- Plain text only (no markdown ** bold markers inside field values).

Reply with ONE JSON object and nothing else, with exactly these keys:
{"title":"","requester_name":"","department":"","problem_statement":"","proposed_solution":"","intended_users":"","current_workaround":"","business_impact":"","desired_outcome":"","urgency":"","target_date":"","platform":"","constraints":"","open_questions":[]}`;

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
          "X-Title": "Vitara Requests Feature Request Assistant",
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
      questionsAsked: 0,
      maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
      summary:
        state === "ready_for_review" ? normalizeSummary(obj.summary) : null,
    };
  }

  if (/^[^A-Za-z]*complete[^A-Za-z]*$/i.test(raw)) {
    return {
      state: "ready_for_review",
      message: "",
      covered: [],
      questionsAsked: 0,
      maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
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

  return {
    state: "asking",
    message: raw,
    covered: [],
    questionsAsked: 0,
    maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
    summary: null,
  };
}

async function requestSummary(
  history: ChatHistoryMessage[],
  currentDraft?: Partial<ChatSummary> | null
): Promise<ChatSummary> {
  const transcript = history
    .map(
      (m) =>
        `${m.role === "user" ? "Requester" : "Product Analyst"}: ${displayTextOf(m.content, m.role)}`
    )
    .join("\n");

  const draftContext = currentDraft
    ? `\n\nCurrent draft JSON (preserve existing details unless changed in transcript):\n${JSON.stringify(currentDraft)}`
    : "";

  const reply = await callOpenRouter(
    [
      { role: "system", content: SUMMARY_PROMPT },
      {
        role: "user",
        content: `Feature request conversation transcript:\n\n${transcript}${draftContext}`,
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

export function stripConversationalFiller(text: string): string {
  let cleaned = String(text || "").trim();
  if (!cleaned) return "";

  const leadInPatterns = [
    /^(?:thanks|thank you)(?:[\s,!—–\-]+(?:that|this|for|noted|appreciate|very|so|great|helpful|clarifies|makes)[^.?!\n]*[.!?\n]+)\s*/i,
    /^(?:understood|got it|noted|great|perfect|awesome|makes sense|good context|great context|helpful context)(?:[\s,!—–\-]+[^.?!\n]*[.!?\n]+)\s*/i,
    /^(?:understood|got it|noted|thanks|thank you|good context|great context)[,!—–\-]+\s*/i,
  ];

  for (let pass = 0; pass < 2; pass++) {
    for (const re of leadInPatterns) {
      const next = cleaned.replace(re, "").trim();
      if (next.length >= 12) {
        cleaned = next;
      }
    }
  }

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function countFollowUpQuestions(history: ChatHistoryMessage[]): number {
  let seenUser = false;
  let count = 0;
  for (const m of history) {
    if (m.role === "user") {
      seenUser = true;
      continue;
    }
    const obj = extractJson(m.content);
    if (obj?.paused === true) {
      seenUser = false;
      count = 0;
      continue;
    }
    if (!seenUser) continue;
    if (obj?.state === "asking" && obj?.isMetaReply !== true) {
      count += 1;
    }
  }
  return count;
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
    /\b(?:already\s+(?:exists?|submitted|requested|tracked|logged|covered|raised|in\s+(?:vitara\s+requests|clearline))|duplicate(?:\s+request)?|same\s+(?:request|issue|one)|that\s+(?:covers|matches)\s+(?:it|mine)|one\s+of\s+those\s+covers)\b/.test(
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

export function isGreetingOrSmallTalk(text: string): boolean {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:'"’]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 60) return false;
  return (
    /^(?:hi+|hello+|hey+|heya|hiya|yo+|sup|hola|howdy|greetings)(?:\s+(?:there|ai|bot|assistant|team|everyone|all))?$/.test(
      cleaned
    ) ||
    /^good\s+(?:morning|afternoon|evening|day)(?:\s+(?:there|ai|assistant))?$/.test(
      cleaned
    ) ||
    /^(?:how\s+are\s+you(?:\s+doing)?|how\s*s\s+it\s+going|what\s*s\s+up|whats\s+up|who\s+are\s+you|what\s+(?:can\s+you\s+do|do\s+you\s+do|is\s+this))$/.test(
      cleaned
    ) ||
    /^(?:test|testing|ping|hello\s+world|anyone\s+there|are\s+you\s+there|help|can\s+you\s+help(?:\s+me)?)$/.test(
      cleaned
    )
  );
}

function isPmSubmitQuestion(text: string): boolean {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:'"’]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 100) return false;
  return (
    /^(?:can\s+i|how\s+(?:do|can)\s+i|i\s+want\s+to|i\s+d\s+like\s+to|why\s+can\s*t\s+i)\s+(?:submit|send|create|raise|file|log)\s+(?:a\s+)?(?:feature\s+)?request\b/.test(
      cleaned
    ) ||
    /^(?:submit|send|create)\s+(?:a\s+)?(?:feature\s+)?request$/.test(cleaned)
  );
}

function buildGreetingMetaReply(
  personaName?: string,
  personaRole?: string,
  askedAboutSubmit = false
): string {
  const firstName = personaName?.trim().split(/\s+/)[0] || "";
  const hi = firstName ? `Hi ${firstName}!` : "Hi there!";

  if (personaRole === "product") {
    if (askedAboutSubmit) {
      return "Product Managers manage and triage incoming requests here rather than submitting them — submission stays restricted to department requesters (Ops, Logistics, Finance, BD, and HR). You can still describe a sample request here to preview the department intake flow, then use **Copy draft brief** to hand it off to a requester.";
    }
    return `${hi} You're in **Preview Mode** for the Department Intake Assistant. Try typing a sample department request (for example, *"Logistics needs automated delivery delay alerts"*) to test how the AI guides requesters and builds a structured brief you can copy.`;
  }

  return `${hi} Tell me about the feature or improvement you'd like to request — what problem are you running into today and who does it affect? I'll turn it into a structured request form for you.`;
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
    clean.split(
      /[.!?\n;:]|\s+[–—-]\s+|\s*,\s*(?:specifically|especially|including|such\s+as|where|which|that|so\s+that)\b|\s+(?:specifically|especially|currently|where|because|causing|so\s+that|in\s+order\s+to|allowing|enabling|that\s+allows|which\s+allows)\b/i
    )[0]?.trim() || clean;
  const trimmed = firstClause
    .replace(
      /^(?:(?:we|i)\s+(?:need|want|would\s+like)|(?:we|i)'d\s+like|please)\s+(?:(?:to\s+)?(?:introduce|add|build|create|implement|launch|develop|enable|have|support|provide)\s+)?(?:(?:a|an|the)\s+)?/i,
      ""
    )
    .replace(
      /^(?:to\s+)?(?:introduce|add|build|create|implement|the\s+proposed)\s+(?:(?:a|an|the)\s+)?/i,
      ""
    )
    .replace(/\s+feature(?=\s+(?:in|for)\b|$)/i, "")
    .trim();
  const rawBase = trimmed
    ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
    : clean;

  // Enforce crisp title length (<= 60 chars, <= 8 words) with NO ellipsis truncation
  const words = rawBase.split(/\s+/).filter(Boolean);
  let out = "";
  for (const w of words.slice(0, 8)) {
    const candidate = out ? `${out} ${w}` : w;
    if (candidate.length > 60 && out) break;
    out = candidate;
  }
  out = out.replace(/\s+(?:for|to|of|with|in|on|at|by|and|or|the|a|an)$/i, "").trim();
  return out || rawBase.slice(0, 60).trim();
}

function extractTimeframeHint(text: string): string {
  const patterns = [
    /\b\d{4}-\d{2}-\d{2}\b/,
    /\b(?:by|before|end of|around|next|early|mid|late)\s+Q[1-4](?:\s+20\d{2})?\b/i,
    /\b(?:by|before|end of|around|next)\s+(?:week|month|quarter|year)\b/i,
    /\b(?:by|before|end of|around|next)\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+\d{1,2})?(?:\s+20\d{2})?\b/i,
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
  { key: "title", labelPattern: "feature request title|title|feature name|request" },
  { key: "problem_statement", labelPattern: "problem(?: statement)?|issue|pain" },
  {
    key: "proposed_solution",
    labelPattern: "proposed solution|solution|proposed feature|idea",
  },
  {
    key: "intended_users",
    labelPattern: "affected users?(?:\\s*\\/\\s*stakeholders?)?|intended users?|stakeholders?|users?|who",
  },
  {
    key: "current_workaround",
    labelPattern: "current process(?:\\s*\\/\\s*workaround)?|current workaround|workaround|today",
  },
  {
    key: "business_impact",
    labelPattern: "business impact|impact|risk|cost|value",
  },
  {
    key: "desired_outcome",
    labelPattern: "expected outcome|desired outcome|outcome|goal|success(?: criteria)?",
  },
  { key: "urgency", labelPattern: "priority(?:\\s*\\/\\s*urgency)?|urgency|why now" },
  { key: "target_date", labelPattern: "target date|requested timeframe|timeframe|deadline" },
  { key: "platform", labelPattern: "platform(?:\\s*\\/\\s*system(?:\\s+affected)?)?|system|app" },
  {
    key: "constraints",
    labelPattern:
      "constraints?(?:\\s+or\\s+additional\\s+notes|\\s*\\/\\s*notes|\\s+and\\s+dependencies)?|additional notes?|dependencies|notes|requirements",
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

function splitSentences(text: string): string[] {
  return stripMarkdownFormatting(text)
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function cleanProposedSolutionText(sentence: string): string {
  const cleaned = sentence
    .trim()
    .replace(/^(?:i|we)\s+want\s+(.+?)\s+to\s+be\s+able\s+to\s+/i, "Enable $1 to ")
    .replace(/^(?:i|we)\s+would\s+like\s+(.+?)\s+to\s+be\s+able\s+to\s+/i, "Enable $1 to ")
    .replace(/^(?:i|we)\s+want\s+to\s+/i, "");
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : "";
}

const URGENCY_RE =
  /\b(urgent|blocking|blocker|asap|as\s+soon\s+as\s+possible|critical|high[\s-]+urgency|high[\s-]+priority|medium[\s-]+priority|low[\s-]+priority|top[\s-]+priority|time[\s-]+sensitive|immediate(?:ly)?|deadline|must[\s-]+have|nice[\s-]+to[\s-]+have|before\s+(?:q[1-4]|end of)|needed\s+this\s+quarter|p[1-4]\b)\b/i;

const GOAL_RE =
  /\b(?:the\s+goal\s+is|goal\s+is\s+to|expected\s+outcome|desired\s+outcome|objective\s+is\s+to|aim\s+is\s+to|success\s+(?:is|looks?\s+like))\b/i;

const SOLUTION_RE =
  /\b(?:(?:i|we)\s+want\s+.+?\s+to\s+be\s+able\s+to|allow(?:s|ing)?\s+\w+(?:\s+\w+){0,4}\s+to|should\s+be\s+able\s+to|should\s+be\s+forwarded\s+to|should\s+support|enable(?:s|ing)?\s+\w+(?:\s+\w+){0,4}\s+to|(?:build|add|create|introduce)\s+(?:a|an|the)\s+[^.?!]{8,}\b(?:that|to|with|for)\b|(?:feature|module|tool|workflow|dashboard|system)\s+that)\b/i;

const WORKAROUND_RE =
  /\b(?:currently\b|today\s+we\b|we\s+use\b|use\s+(?:google\s+forms?|google\s+sheets?|excel|spreadsheets?|whatsapp|email|paper)|handled\s+(?:in|via|through|manually)|managed\s+(?:in|via|through|manually)|manually\s+(?:track|manage|enter|reconcil|log|check|process|submit)|copy[- ]paste|by\s+hand)\b/i;

const IMPACT_RE =
  /\b(?:makes?\s+it\s+difficult|difficult\s+to|hard\s+to|causes?|causing|results?\s+in|leads?\s+to|hours?|minutes?|cost|loss(?:es)?|delay(?:s|ed)?|duplicate(?:s)?|errors?|mistakes?|overspend(?:ing)?|expenditures?|bottleneck|slow|mismatch(?:es)?|waste(?:s|d)?|risk|compliance|audit|frustrat(?:ing|ed|ion)?)\b/i;

const PLATFORM_DECL_RE =
  /\b(?:should\s+be\s+available\s+on|available\s+on|live\s+(?:in|on)|supported\s+on)\b/i;

const FALLBACK_OUTCOME_RE =
  /\b(real[- ]time|single source|faster|reduce|improve|automate|visibility|accurate|audit\s+(?:trail|history)|reconcil(?:e|iation)|alert|notify|export|review\s+and\s+approve|should maintain)\b/i;

export function extractSignalsFromText(rawText: string): Partial<ChatSummary> {
  const labeled = parseLabeledSections(rawText);
  const out: Partial<ChatSummary> = { ...labeled };
  const cleanAll = stripMarkdownFormatting(rawText);
  const sentences = splitSentences(cleanAll);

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
      [/\blogistics\s+managers?\b/i, "Logistics managers"],
      [/\bwarehouse\s+managers?\b/i, "Warehouse managers"],
      [/\bwarehouse\s+staff\b/i, "Warehouse staff"],
      [/\bops\s+coordinators?\b/i, "Ops coordinators"],
      [/\bops\s+team\b|\boperations\s+team\b/i, "Operations team"],
      [/\blogistics\s+team\b/i, "Logistics team"],
      [/\bfinance\s+team\b|\bfinance\s+staff\b/i, "Finance team"],
      [/\bbd\s+team\b|\bsales\s+team\b/i, "BD / Sales team"],
      [/\bregional\s+managers?\b|\bregional\s+offices?\b/i, "Regional managers"],
      [/\bcoordinators?\b/i, "Coordinators"],
      [/\bsupervisors?\b/i, "Supervisors"],
      [/\bteam\s+leads?\b/i, "Team leads"],
      [/\bbuyers?\b/i, "Buyers"],
      [/\bdrivers?\b/i, "Drivers"],
      [/\badmins?\b|\badministrators?\b/i, "Admins"],
      [/\bstakeholders?\b/i, "Stakeholders"],
      [/\bcustomers?\b|\bclients?\b/i, "Customers"],
      [/\bmanagers?\b/i, "Managers"],
      [/\bagents?\b/i, "Agents"],
    ];
    const matched = userGroups
      .map(([re, label]) => {
        const m = re.exec(cleanAll);
        return m ? { label, index: m.index } : null;
      })
      .filter((x): x is { label: string; index: number } => Boolean(x));
    const deduped = matched
      .filter(
        (item, _, arr) =>
          !(
            item.label === "Managers" &&
            arr.some(
              (x) =>
                x.label.toLowerCase().includes("managers") &&
                x.label !== "Managers"
            )
          ) &&
          !(
            item.label === "Agents" &&
            arr.some(
              (x) =>
                x.label.toLowerCase().includes("agents") && x.label !== "Agents"
            )
          )
      )
      .sort((a, b) => a.index - b.index)
      .map((x) => x.label);
    if (deduped.length) out.intended_users = deduped.join(", ");
  }

  // Sentence-level intent classification to prevent cross-section leakage & duplication
  const goalSentences: string[] = [];
  const urgencySentences: string[] = [];
  const platformSentences: string[] = [];
  const solutionSentences: string[] = [];
  const workaroundSentences: string[] = [];
  const impactSentences: string[] = [];
  const fallbackOutcomeSentences: string[] = [];
  const sentenceOrder = new Map<string, number>();

  sentences.forEach((s, idx) => {
    sentenceOrder.set(s, idx);
    if (GOAL_RE.test(s)) {
      goalSentences.push(s);
      return;
    }
    if (URGENCY_RE.test(s) && !WORKAROUND_RE.test(s)) {
      urgencySentences.push(s);
      return;
    }
    if (PLATFORM_DECL_RE.test(s) && detectPlatformLabel(s)) {
      platformSentences.push(s);
      return;
    }
    if (SOLUTION_RE.test(s)) {
      solutionSentences.push(s);
      return;
    }
    const isWorkaround = WORKAROUND_RE.test(s);
    const isImpact = IMPACT_RE.test(s);
    if (isWorkaround) workaroundSentences.push(s);
    if (isImpact) impactSentences.push(s);
    if (!isWorkaround && !isImpact && FALLBACK_OUTCOME_RE.test(s)) {
      fallbackOutcomeSentences.push(s);
    }
  });

  if (!out.proposed_solution && solutionSentences.length > 0) {
    const isIntroOnly = (s: string) =>
      /^(?:i|we)\s+(?:want|need|would\s+like)\s+to\s+(?:introduce|add|build|create)\b/i.test(
        s
      );
    const refinedSolutions =
      solutionSentences.length > 1 && isIntroOnly(solutionSentences[0])
        ? solutionSentences.slice(1)
        : solutionSentences;
    out.proposed_solution = refinedSolutions
      .map(cleanProposedSolutionText)
      .join(" ")
      .slice(0, 600);
  }

  if (!out.current_workaround && workaroundSentences.length > 0) {
    out.current_workaround = workaroundSentences.join(" ").slice(0, 600);
  }

  if (!out.business_impact && impactSentences.length > 0) {
    out.business_impact = impactSentences.join(" ").slice(0, 600);
  }

  if (!out.desired_outcome) {
    const outcomeList =
      goalSentences.length > 0 ? goalSentences : fallbackOutcomeSentences;
    if (outcomeList.length > 0) {
      out.desired_outcome = outcomeList.join(" ").slice(0, 600);
    }
  }

  if (!out.urgency && urgencySentences.length > 0) {
    out.urgency = urgencySentences.join(" ").slice(0, 400);
  }

  // Isolate Problem Statement on rich unlabeled multi-paragraph messages instead of dumping verbatim
  if (
    !out.problem_statement &&
    sentences.length >= 3 &&
    (workaroundSentences.length > 0 || impactSentences.length > 0) &&
    (solutionSentences.length > 0 ||
      goalSentences.length > 0 ||
      urgencySentences.length > 0 ||
      platformSentences.length > 0)
  ) {
    const problemParts = Array.from(
      new Set([...workaroundSentences, ...impactSentences])
    ).sort((a, b) => (sentenceOrder.get(a) ?? 0) - (sentenceOrder.get(b) ?? 0));
    out.problem_statement = problemParts.join(" ").slice(0, 1200);
    if (!out.title) {
      const opening = sentences[0];
      if (
        opening &&
        !problemParts.includes(opening) &&
        /^(?:i|we)\s+(?:want|need|would\s+like)|^(?:add|build|create|introduce)\b/i.test(
          opening
        )
      ) {
        out.title = deriveShortTitle(opening);
      }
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

type QuestionBundle = "users_scope" | "process_impact" | "platform_urgency";

const FIELD_LABELS_BY_KEY: Record<keyof ChatSummary, string> = {
  title: "Feature Request Title",
  requester_name: "Requester",
  department: "Team / Department",
  problem_statement: "Problem Statement",
  proposed_solution: "Proposed Solution",
  intended_users: "Affected Users / Stakeholders",
  current_workaround: "Current Process / Workaround",
  business_impact: "Business Impact",
  desired_outcome: "Expected Outcome",
  urgency: "Priority / Urgency",
  target_date: "Requested Timeframe",
  platform: "Platform / System Affected",
  constraints: "Constraints or Additional Notes",
  open_questions: "Open Questions",
};

function deriveTopicPhrase(title?: string): string {
  const clean = stripMarkdownFormatting(title || "")
    .replace(/…$/, "")
    .replace(/\b(?:feature|request|module|tool|enhancement|improvement|update|new)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !clean ||
    clean.length < 3 ||
    clean.length > 36 ||
    /^new\b/i.test(clean) ||
    /\b(?:need a|better way|agents? and|managers? on)\b/i.test(clean)
  ) {
    return "this request";
  }
  const lower =
    clean === clean.toUpperCase() && clean.length <= 5
      ? clean
      : clean.toLowerCase();
  return lower;
}

function isSubstantialProblem(text?: string): boolean {
  const clean = stripMarkdownFormatting(text || "").trim();
  if (!clean) return false;
  if (clean.length >= 42) return true;
  if (
    /\b(cannot|can't|cant|unable|difficult|hard to|manual(?:ly)?|slow|error|errors|mistake|delay|delays|delayed|loss|overspend|fail|fails|failing|broken|missing|no way|too long|tracking|approvals?|bottleneck|mismatch|duplicate|risk|because|causing|instead of|via|using)\b/i.test(
      clean
    ) &&
    clean.split(/\s+/).length >= 5
  ) {
    return true;
  }
  return false;
}

function buildBundleQuestion(
  bundle: QuestionBundle,
  collected: Partial<ChatSummary>
): string {
  const topic = deriveTopicPhrase(collected.title);
  const hasUsers = Boolean(collected.intended_users?.trim());
  const hasScope = Boolean(
    collected.proposed_solution?.trim() || collected.desired_outcome?.trim()
  );
  const hasWorkaround = Boolean(collected.current_workaround?.trim());
  const hasImpactOrProblem = Boolean(
    collected.business_impact?.trim() || isSubstantialProblem(collected.problem_statement)
  );
  const hasPlatform = Boolean(collected.platform?.trim());
  const hasUrgency = Boolean(collected.urgency?.trim());

  switch (bundle) {
    case "users_scope":
      if (!hasUsers && !hasScope) {
        return `Who needs ${topic}, and what do you want this feature to do?`;
      }
      if (!hasUsers) {
        return `Who will use or be affected by ${topic}?`;
      }
      return `What should ${topic} allow users to do?`;
    case "process_impact":
      if (!hasWorkaround && !hasImpactOrProblem) {
        return `What problem are you facing today with ${topic} so I can describe it clearly in your request?`;
      }
      if (!hasWorkaround) {
        return `How is this handled today so I can include it in your request?`;
      }
      return `Why is ${topic} needed — what impact does the current problem have?`;
    case "platform_urgency":
      if (!hasUrgency) {
        return `How urgent is ${topic}, and is there a target timeline you'd like noted on the request?`;
      }
      return `Is there a specific system or extra context I should note on the request for ${topic}?`;
  }
}

const EDIT_FIELD_MATCHERS: Array<{
  key: keyof ChatSummary;
  re: RegExp;
}> = [
  { key: "title", re: /\b(?:feature\s+request\s+title|title|name)\b/i },
  { key: "problem_statement", re: /\b(?:problem\s+statement|problem|issue)\b/i },
  {
    key: "proposed_solution",
    re: /\b(?:proposed\s+solution|solution|proposed\s+feature)\b/i,
  },
  {
    key: "intended_users",
    re: /\b(?:affected\s+users?|intended\s+users?|stakeholders?|users?|audience)\b/i,
  },
  {
    key: "current_workaround",
    re: /\b(?:current\s+process|current\s+workaround|workaround|process)\b/i,
  },
  { key: "business_impact", re: /\b(?:business\s+impact|impact)\b/i },
  {
    key: "desired_outcome",
    re: /\b(?:expected\s+outcome|desired\s+outcome|outcome|goal|success\s+criteria)\b/i,
  },
  { key: "platform", re: /\b(?:platform|system|app)\b/i },
  { key: "urgency", re: /\b(?:priority\s*\/\s*urgency|priority|urgency)\b/i },
  {
    key: "target_date",
    re: /\b(?:requested\s+timeframe|target\s+date|timeframe|deadline)\b/i,
  },
  {
    key: "constraints",
    re: /\b(?:constraints?|additional\s+notes?|notes?|dependencies)\b/i,
  },
];

function matchEditTargetField(label: string): keyof ChatSummary | null {
  const clean = label.trim();
  for (const m of EDIT_FIELD_MATCHERS) {
    if (m.re.test(clean)) return m.key;
  }
  return null;
}

function appendUniqueValue(
  existing: string | undefined,
  addition: string,
  separator: string
): string {
  const base = (existing ?? "").trim();
  const next = addition.trim();
  if (!next) return base;
  if (!base || isPlaceholderNotSpecified(base)) return next;
  if (base.toLowerCase().includes(next.toLowerCase())) return base;
  return `${base}${separator}${next}`;
}

function applyReviewEditInstruction(
  collected: Partial<ChatSummary>,
  rawText: string
): string[] {
  const updated = new Set<string>();

  // 1) Support structured "Field: Value" edits cleanly
  const labeled = parseLabeledSections(rawText);
  const labeledKeys = Object.keys(labeled) as Array<keyof ChatSummary>;
  if (labeledKeys.length > 0) {
    for (const key of labeledKeys) {
      const val = labeled[key]?.trim();
      if (!val) continue;
      if (key === "title" || key === "platform" || key === "urgency" || key === "target_date") {
        collected[key] = val.slice(0, key === "target_date" ? 100 : key === "title" ? 200 : 500);
      } else {
        collected[key] = isPlaceholderNotSpecified(val) ? "" : val;
      }
      updated.add(FIELD_LABELS_BY_KEY[key]);
    }
    return Array.from(updated);
  }

  // 2) Support natural-language multi-clause edit commands
  const cleanedFull = stripMarkdownFormatting(rawText).trim();
  const clauses = cleanedFull
    .split(
      /\s*(?:;|\n|,?\s+and\s+(?=(?:change|update|set|make|add|remove|replace|rename|edit|mark|include|put|move|switch)\b))\s*/i
    )
    .map((c) => c.trim().replace(/[.]+$/, ""))
    .filter(Boolean);

  for (const clause of clauses) {
    // Pattern A: "change/update/set/rename/edit/mark <field> to/as <value>"
    const replaceMatch = clause.match(
      /^(?:please\s+)?(?:change|update|set|rename|edit|replace|mark|switch)\s+(?:the\s+)?(.+?)\s+(?:to|as|=)\s+(.+)$/i
    );
    if (replaceMatch) {
      const target = matchEditTargetField(replaceMatch[1]);
      const val = replaceMatch[2].trim().replace(/^["']|["']$/g, "");
      if (target && val) {
        collected[target] = isPlaceholderNotSpecified(val) ? "" : val;
        updated.add(FIELD_LABELS_BY_KEY[target]);
        continue;
      }
    }

    // Pattern B: "make <field> <value>" (e.g., "make urgency high", "make priority P1")
    const makeMatch = clause.match(
      /^(?:please\s+)?make\s+(?:the\s+)?(title|urgency|priority|platform|system)\s+(.+)$/i
    );
    if (makeMatch) {
      const target = matchEditTargetField(makeMatch[1]);
      const val = makeMatch[2].trim().replace(/^["']|["']$/g, "");
      if (target && val) {
        collected[target] = isPlaceholderNotSpecified(val) ? "" : val;
        updated.add(FIELD_LABELS_BY_KEY[target]);
        continue;
      }
    }

    // Pattern C: "add/include/put <value> to/in/under <field>"
    const addMatch = clause.match(
      /^(?:please\s+)?(?:add|include|put|append)\s+(.+?)\s+(?:to|in|into|under|as)\s+(?:the\s+)?(.+)$/i
    );
    if (addMatch) {
      const val = addMatch[1].trim().replace(/^["']|["']$/g, "");
      const target = matchEditTargetField(addMatch[2]);
      if (target && val) {
        const sep = target === "intended_users" || target === "platform" ? ", " : "\n";
        collected[target] = appendUniqueValue(collected[target], val, sep);
        updated.add(FIELD_LABELS_BY_KEY[target]);
        continue;
      }
    }

    // Pattern D: "add/include <field>: <value>" or "add <value> note"
    const addShortNote = clause.match(/^(?:please\s+)?(?:add\s+(?:a\s+)?note|note)\s*:?\s+(.+)$/i);
    if (addShortNote) {
      collected.constraints = appendUniqueValue(collected.constraints, addShortNote[1].trim(), "\n");
      updated.add(FIELD_LABELS_BY_KEY.constraints);
      continue;
    }

    // Fallback: extract recognizable signals or store in constraints
    const extracted = extractSignalsFromText(clause);
    let matchedSignal = false;
    if (extracted.target_date) {
      collected.target_date = extracted.target_date;
      updated.add(FIELD_LABELS_BY_KEY.target_date);
      matchedSignal = true;
    }
    if (extracted.urgency) {
      collected.urgency = extracted.urgency;
      updated.add(FIELD_LABELS_BY_KEY.urgency);
      matchedSignal = true;
    }
    if (extracted.platform) {
      collected.platform = appendUniqueValue(collected.platform, extracted.platform, ", ");
      updated.add(FIELD_LABELS_BY_KEY.platform);
      matchedSignal = true;
    }
    if (!matchedSignal && clause) {
      collected.constraints = appendUniqueValue(collected.constraints, clause, "\n");
      updated.add(FIELD_LABELS_BY_KEY.constraints);
    }
  }

  return Array.from(updated);
}

function synthesizeProblemStatement(collected: Partial<ChatSummary>): string {
  const topic = deriveTopicPhrase(collected.title);
  const parts: string[] = [];
  if (collected.current_workaround?.trim()) {
    parts.push(
      `${topic === "this request" ? "The process" : topic.charAt(0).toUpperCase() + topic.slice(1)} is currently managed through: ${collected.current_workaround.trim()}`
    );
  }
  if (
    collected.business_impact?.trim() &&
    collected.business_impact.trim() !== collected.current_workaround?.trim()
  ) {
    parts.push(collected.business_impact.trim());
  }
  if (parts.length > 0) {
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }
  return collected.title?.trim() || "";
}

function runLocalGuidedDiscovery({
  history,
  personaName,
  personaTeam,
  personaRole,
  forceSummary = false,
  similarRequests = [],
  currentDraft = null,
}: {
  history: ChatHistoryMessage[];
  personaName?: string;
  personaTeam?: string;
  personaRole?: string;
  forceSummary?: boolean;
  similarRequests?: SimilarRequestMatch[];
  currentDraft?: Partial<ChatSummary> | null;
}): DiscoveryTurn {
  const latestUserText =
    [...history].reverse().find((m) => m.role === "user")?.content.trim() ?? "";

  let prevState = "asking";
  let prevPaused = false;
  let pendingBundle: QuestionBundle | "" = "";
  let askedBundles: string[] = [];
  let priorQuestionsAsked = 0;
  let seenUserSincePause = false;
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
      seenUserSincePause = true;
      continue;
    }
    if (m.role !== "assistant") continue;
    const obj = extractJson(m.content);
    if (!obj) continue;
    if (typeof obj.state === "string") prevState = obj.state;
    prevPaused = obj.paused === true;
    if (prevPaused) {
      seenUserSincePause = false;
      priorQuestionsAsked = 0;
      askedBundles = [];
      pendingBundle = "";
      openQuestionsList = [];
      collected = {
        requester_name: personaName?.trim() || "",
        department:
          personaTeam && TEAMS.includes(personaTeam as TeamName)
            ? personaTeam
            : "",
      };
      continue;
    }
    if (seenUserSincePause && obj.state === "asking" && obj.isMetaReply !== true) {
      priorQuestionsAsked += 1;
    }
    if (typeof obj.pendingBundle === "string") {
      pendingBundle = obj.pendingBundle as QuestionBundle | "";
    }
    if (Array.isArray(obj.askedBundles)) {
      askedBundles = obj.askedBundles.map((x) => String(x));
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

  // Merge inline edits passed from the Review card so manual edits are never lost
  if (currentDraft) {
    const normalizedDraft = normalizeSummary(currentDraft, false);
    if (normalizedDraft) {
      collected = { ...collected, ...normalizedDraft };
      openQuestionsList = normalizedDraft.open_questions
        ? normalizedDraft.open_questions
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
    }
  }

  const addOpenQuestion = (q: string) => {
    if (!openQuestionsList.includes(q)) openQuestionsList.push(q);
  };

  const toSummary = (): ChatSummary => {
    const problemText =
      collected.problem_statement?.trim() || synthesizeProblemStatement(collected);
    const raw: ChatSummary = {
      title:
        collected.title?.trim() ||
        deriveShortTitle(problemText || "New feature request"),
      requester_name:
        collected.requester_name?.trim() || personaName?.trim() || "",
      department:
        collected.department?.trim() ||
        (personaTeam && TEAMS.includes(personaTeam as TeamName)
          ? personaTeam
          : ""),
      problem_statement: problemText,
      proposed_solution: collected.proposed_solution?.trim() || "",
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

  // Review-stage targeted refinement: update only the requested field(s)
  if (prevState === "ready_for_review" || currentDraft) {
    const updatedLabels = applyReviewEditInstruction(collected, latestUserText);
    const summary = toSummary();
    const isProduct = personaRole === "product";
    const message =
      updatedLabels.length > 0
        ? isProduct
          ? `Updated ${updatedLabels.join(", ")} in the preview draft below. You can keep refining or use Copy draft brief to share with a department requester.`
          : `Updated ${updatedLabels.join(", ")} in the review card below. Review the changes and click Approve & Submit when ready.`
        : isProduct
          ? "Updated the preview draft below. You can keep refining or use Copy draft brief to share with a department requester."
          : "Updated the draft below. Review the changes and click Approve & Submit when ready.";
    return {
      state: "ready_for_review",
      message,
      covered: computeCoveredFromCollected(summary),
      quickReplies: [],
      questionsAsked: priorQuestionsAsked,
      maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
      askedBundles,
      pendingBundle: "",
      summary,
      collected: summary,
      pendingGap: "",
    };
  }

  const wantsSummaryNow = forceSummary || isFinishNowCommand(latestUserText);
  const hasCollectedRequest = Boolean(
    collected.title?.trim() || collected.problem_statement?.trim()
  );

  // Never turn casual greetings ("Hi", "Hello", "Test") or PM submit questions into a feature request
  if (
    !wantsSummaryNow &&
    !hasCollectedRequest &&
    (isGreetingOrSmallTalk(latestUserText) ||
      (personaRole === "product" && isPmSubmitQuestion(latestUserText)))
  ) {
    const askedAboutSubmit =
      personaRole === "product" && isPmSubmitQuestion(latestUserText);
    return {
      state: "asking",
      message: buildGreetingMetaReply(personaName, personaRole, askedAboutSubmit),
      covered: [],
      quickReplies: [],
      questionsAsked: 0,
      maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
      askedBundles: [],
      pendingBundle: "",
      isMetaReply: true,
      summary: null,
      collected,
      pendingGap: "",
    };
  }

  // Stop immediately on cancel / duplicate-dismissal phrases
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
        "This draft has been paused so no duplicate request is created. Open the existing request above, or start a new request anytime.",
      covered: [],
      quickReplies: ["Start a new request"],
      questionsAsked: 0,
      maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
      askedBundles: [],
      pendingBundle: "",
      isMetaReply: true,
      summary: null,
      collected: cleanCollected,
      pendingGap: "",
      paused: true,
    };
  }

  // Never store bare acknowledgements ("ok", "thanks") into request fields
  if (!wantsSummaryNow && pendingBundle && isShortAcknowledgement(latestUserText)) {
    return {
      state: "asking",
      message: "Would you like to generate the draft with what you've shared so far, or start fresh?",
      covered: computeCoveredFromCollected(collected),
      quickReplies: ["Generate draft now", "Start a new request"],
      questionsAsked: priorQuestionsAsked,
      maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
      askedBundles,
      pendingBundle,
      isMetaReply: true,
      summary: null,
      collected,
      pendingGap: "",
    };
  }

  if (!wantsSummaryNow && !isContinueAfterDuplicate(latestUserText)) {
    const extracted = extractSignalsFromText(latestUserText);
    const cleanReply = stripMarkdownFormatting(latestUserText);

    // Map contextual answers cleanly to the active combined bundle
    if (pendingBundle && !isSkipReply(latestUserText)) {
      if (pendingBundle === "users_scope") {
        if (!collected.intended_users) {
          const looksLikeUsersList =
            cleanReply.length <= 80 &&
            !/\b(to\s+|should\s+|able\s+|allow\s+|approve|track|manage\s+and\s+track|submit)\b/i.test(
              cleanReply
            );
          if (looksLikeUsersList && extracted.intended_users) {
            collected.intended_users = cleanReply.replace(/[.]+$/, "").trim();
          } else if (extracted.intended_users) {
            collected.intended_users = extracted.intended_users;
          } else if (looksLikeUsersList) {
            collected.intended_users = cleanReply.replace(/[.]+$/, "").trim();
          }
        }
        if (extracted.proposed_solution && !collected.proposed_solution) {
          collected.proposed_solution = extracted.proposed_solution;
        }
        if (extracted.desired_outcome && !collected.desired_outcome) {
          collected.desired_outcome = extracted.desired_outcome;
        }
      } else if (pendingBundle === "process_impact") {
        if (!collected.current_workaround) {
          collected.current_workaround = extracted.current_workaround || cleanReply;
        }
        if (extracted.business_impact && !collected.business_impact) {
          collected.business_impact = extracted.business_impact;
        }
        if (!isSubstantialProblem(collected.problem_statement)) {
          collected.problem_statement = synthesizeProblemStatement({
            ...collected,
            current_workaround: collected.current_workaround || cleanReply,
            business_impact: collected.business_impact || extracted.business_impact,
          });
        }
      } else if (pendingBundle === "platform_urgency") {
        if (extracted.platform && !collected.platform) {
          collected.platform = extracted.platform;
        }
        if (extracted.urgency && !collected.urgency) {
          collected.urgency = extracted.urgency;
        }
        if (!extracted.platform && !extracted.urgency && cleanReply.length <= 80) {
          if (!collected.platform) collected.platform = cleanReply.slice(0, 200);
          else if (!collected.urgency) collected.urgency = cleanReply.slice(0, 200);
        }
      }
    }

    // Merge all extracted signals from the message (supports rich multi-field messages at any turn)
    if (!collected.problem_statement) {
      if (!pendingBundle && isShortTopicOnly(latestUserText, extracted)) {
        collected.title = deriveShortTitle(latestUserText);
      } else if (extracted.problem_statement) {
        collected.problem_statement = extracted.problem_statement;
        if (!collected.title) {
          collected.title = extracted.title || deriveShortTitle(cleanedProblemFallback(collected.problem_statement, cleanReply));
        }
      } else if (!pendingBundle) {
        collected.problem_statement = cleanReply;
        if (!collected.title) {
          collected.title = extracted.title || deriveShortTitle(cleanReply);
        }
      }
    } else if (extracted.problem_statement && !isSubstantialProblem(collected.problem_statement)) {
      collected.problem_statement = extracted.problem_statement;
    }

    if (extracted.title && !collected.title) {
      collected.title = extracted.title;
    }
    if (extracted.proposed_solution && !collected.proposed_solution) {
      collected.proposed_solution = extracted.proposed_solution;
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
      collected.constraints = appendUniqueValue(collected.constraints, extracted.constraints, "\n");
    }
    if (extracted.open_questions) {
      extracted.open_questions
        .split("\n")
        .map((q) => q.trim())
        .filter(Boolean)
        .forEach(addOpenQuestion);
    }

    // If the user gave a rich follow-up reply containing workaround/impact, populate problem_statement
    if (
      !isSubstantialProblem(collected.problem_statement) &&
      (collected.current_workaround?.trim() || collected.business_impact?.trim())
    ) {
      collected.problem_statement = synthesizeProblemStatement(collected);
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
  const contextCount = [
    collected.intended_users,
    collected.current_workaround,
    collected.business_impact,
    collected.desired_outcome,
    collected.proposed_solution,
    collected.platform,
    collected.urgency,
  ].filter((v) => Boolean(v?.trim())).length;

  const hasProblem = isSubstantialProblem(collected.problem_statement);
  const hasUsers = Boolean(collected.intended_users?.trim());
  const hasWorkaroundOrImpact = Boolean(
    collected.current_workaround?.trim() || collected.business_impact?.trim()
  );
  const hasOutcomeOrSolution = Boolean(
    collected.desired_outcome?.trim() || collected.proposed_solution?.trim()
  );

  // Pick the next relevant bundle that hasn't been asked and is still genuinely missing
  const bundleOrder: QuestionBundle[] = !hasProblem && askedBundles.includes("users_scope")
    ? ["process_impact", "platform_urgency", "users_scope"]
    : ["users_scope", "process_impact", "platform_urgency"];
  const needsBundle = (b: QuestionBundle): boolean => {
    if (askedBundles.includes(b)) return false;
    if (b === "users_scope") return !hasUsers || !hasOutcomeOrSolution;
    if (b === "process_impact") return !collected.current_workaround?.trim() || !hasProblem;
    return !collected.platform?.trim() || !collected.urgency?.trim();
  };
  const nextBundle = bundleOrder.find(needsBundle);

  // Skip questions immediately only when the problem & enough context are genuinely clear
  const userWordCount = history
    .filter((m) => m.role === "user")
    .map((m) => m.content.trim())
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;

  const enoughInitially =
    hasProblem &&
    userWordCount >= 12 &&
    (hasOutcomeOrSolution || hasUsers || hasWorkaroundOrImpact);
  const enoughAfterFollowUp =
    priorQuestionsAsked >= 1 &&
    hasProblem &&
    (hasOutcomeOrSolution || hasUsers || hasWorkaroundOrImpact);

  const shouldFinalize =
    wantsSummaryNow ||
    priorQuestionsAsked >= MAX_FOLLOW_UP_QUESTIONS ||
    !nextBundle ||
    enoughInitially ||
    enoughAfterFollowUp;

  if (shouldFinalize) {
    const summary = toSummary();
    const isProduct = personaRole === "product";
    const similarNote =
      similarRequests.length > 0
        ? ` Check the ${similarRequests.length} related request${similarRequests.length === 1 ? "" : "s"} below${isProduct ? "." : " before approving."}`
        : "";

    return {
      state: "ready_for_review",
      message: isProduct
        ? `I've drafted a preview for **${summary.title}** below. Product Managers can't submit requests directly — you can edit this preview or copy the brief to share with a department requester.${similarNote}`
        : `I've drafted **${summary.title}** below. Make sure you review the form for accurate data before submitting the request.${similarNote}`,
      covered: computeCoveredFromCollected(summary),
      quickReplies: [],
      similarRequests: similarRequests.length ? similarRequests : undefined,
      questionsAsked: priorQuestionsAsked,
      maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
      askedBundles,
      pendingBundle: "",
      summary,
      collected: summary,
      pendingGap: "",
    };
  }

  let message = buildBundleQuestion(nextBundle, collected);
  const quickReplies: string[] = [];

  if (similarRequests.length > 0) {
    message += `\n\n*I also found ${similarRequests.length} related request${similarRequests.length === 1 ? "" : "s"} below in case this is already tracked.*`;
  }

  return {
    state: "asking",
    message,
    covered,
    quickReplies,
    similarRequests: similarRequests.length ? similarRequests : undefined,
    questionsAsked: Math.min(MAX_FOLLOW_UP_QUESTIONS, priorQuestionsAsked + 1),
    maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
    askedBundles: [...askedBundles, nextBundle],
    pendingBundle: nextBundle,
    summary: null,
    collected,
    pendingGap: "",
  };
}

function cleanedProblemFallback(primary: string, fallback: string): string {
  return primary?.trim() || fallback?.trim() || "New feature request";
}

// ─── Unified Turn Runner ────────────────────────────────────

export async function generateDiscoveryTurn({
  history,
  personaName,
  personaTeam,
  personaRole,
  forceSummary = false,
  similarRequests = [],
  currentDraft = null,
}: {
  history: ChatHistoryMessage[];
  personaName?: string;
  personaTeam?: string;
  personaRole?: string;
  forceSummary?: boolean;
  similarRequests?: SimilarRequestMatch[];
  currentDraft?: Partial<ChatSummary> | null;
}): Promise<DiscoveryTurn> {
  const latestUserText =
    [...history].reverse().find((m) => m.role === "user")?.content.trim() ?? "";
  const priorQuestionsAsked = countFollowUpQuestions(history);
  const isEditingDraft = Boolean(currentDraft);

  // Intercept greetings / small-talk before burning a follow-up question or LLM call
  if (
    !forceSummary &&
    !isEditingDraft &&
    priorQuestionsAsked === 0 &&
    (isGreetingOrSmallTalk(latestUserText) ||
      (personaRole === "product" && isPmSubmitQuestion(latestUserText)))
  ) {
    const askedAboutSubmit =
      personaRole === "product" && isPmSubmitQuestion(latestUserText);
    return {
      state: "asking",
      message: buildGreetingMetaReply(personaName, personaRole, askedAboutSubmit),
      covered: [],
      quickReplies: [],
      questionsAsked: 0,
      maxQuestions: MAX_FOLLOW_UP_QUESTIONS,
      askedBundles: [],
      pendingBundle: "",
      isMetaReply: true,
      summary: null,
      collected: {
        requester_name: personaName?.trim() || "",
        department:
          personaTeam && TEAMS.includes(personaTeam as TeamName)
            ? personaTeam
            : "",
      },
      pendingGap: "",
    };
  }

  if (!isOpenRouterConfigured()) {
    return runLocalGuidedDiscovery({
      history,
      personaName,
      personaTeam,
      personaRole,
      forceSummary,
      similarRequests,
      currentDraft,
    });
  }

  const remaining = Math.max(0, MAX_FOLLOW_UP_QUESTIONS - priorQuestionsAsked);
  const isProduct = personaRole === "product";

  const personaContext =
    personaName || personaTeam
      ? `\n\nCURRENT SIGNED-IN USER CONTEXT\n- Name: ${personaName || "Unknown"}\n- Team: ${personaTeam || "Not stated"}\n- Role: ${isProduct ? "Product Manager (Preview Mode — cannot submit requests, can only preview and copy draft briefs)" : "Department Requester"}\nUse these to pre-fill requester_name and department unless stated otherwise.`
      : "";

  const budgetNote = isEditingDraft
    ? `\n\nREVIEW EDIT MODE\nCURRENT DRAFT JSON (preserve all fields except the ones the user asked to change):\n${JSON.stringify(currentDraft)}\nReturn state="ready_for_review" with the complete updated summary.`
    : `\n\nQUESTION BUDGET\nFollow-up questions asked so far: ${priorQuestionsAsked} / ${MAX_FOLLOW_UP_QUESTIONS}. Remaining: ${remaining}.${
        remaining === 0
          ? "\nYou have reached the 3-question limit. You MUST return state=\"ready_for_review\" now using only stated facts (leave unavailable optional fields empty)."
          : ""
      }`;

  const forceNote = forceSummary
    ? "\n\nThe user asked to generate the structured feature request NOW with what they have already shared. Return state='ready_for_review' immediately."
    : "";

  const reply = await callOpenRouter([
    {
      role: "system",
      content: DISCOVERY_PROMPT + personaContext + budgetNote + forceNote,
    },
    ...history,
  ]);
  const turn = parseTurn(reply.content, reply.finishReason);

  // Server-side hard cap: never exceed 3 follow-up questions
  const shouldForceFinalize =
    !isCancelIntent(latestUserText) &&
    (forceSummary || isEditingDraft || priorQuestionsAsked >= MAX_FOLLOW_UP_QUESTIONS);

  if (shouldForceFinalize && turn.state !== "ready_for_review") {
    turn.state = "ready_for_review";
    turn.summary = await requestSummary(history, currentDraft);
    turn.quickReplies = [];
    turn.message = isProduct
      ? "I've drafted a preview feature request below. Product Managers can't submit requests directly — you can edit this preview or copy the brief to share with a department requester."
      : "I've drafted your feature request form below. Make sure you review the form for accurate data before submitting the request.";
  }

  if (turn.state === "ready_for_review" && !turn.summary) {
    turn.summary = await requestSummary(history, currentDraft);
    if (!turn.covered.length) {
      turn.covered = computeCoveredFromCollected(turn.summary);
    }
  }

  if (turn.state === "ready_for_review" && turn.summary) {
    if (!turn.summary.requester_name && personaName) {
      turn.summary.requester_name = personaName.trim();
    }
    if (!turn.summary.department && personaTeam) {
      turn.summary.department = personaTeam.trim();
    }
    turn.questionsAsked = priorQuestionsAsked;
    turn.maxQuestions = MAX_FOLLOW_UP_QUESTIONS;
    if (!turn.message || isProduct) {
      turn.message = isProduct
        ? `I've drafted a preview for **${turn.summary.title || "this feature"}** below. Product Managers can't submit requests directly — you can edit this preview or copy the brief to share with a department requester.`
        : "I've drafted your feature request form below. Make sure you review the form for accurate data before submitting the request.";
    }
  } else {
    turn.message = stripConversationalFiller(turn.message);
    turn.questionsAsked = turn.paused
      ? 0
      : Math.min(MAX_FOLLOW_UP_QUESTIONS, priorQuestionsAsked + 1);
    turn.maxQuestions = MAX_FOLLOW_UP_QUESTIONS;
  }

  if (similarRequests.length > 0) {
    turn.similarRequests = similarRequests;
  }

  return turn;
}
