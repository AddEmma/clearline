import { TEAMS, type DiscoveryDetails, type TeamName } from "./types";

export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_OPENROUTER_MODEL = "openrouter/auto";
export const MAX_TOKENS = 900;
export const TEMPERATURE = 0.5;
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
  collected?: Partial<ChatSummary>;
  step?: number;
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
  return { mode: "local_fallback", model: "Guided Local Discovery" };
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
  if (norm === "logistics" || norm.includes("logistic") || norm.includes("warehouse")) {
    return "Logistics";
  }
  if (norm === "finance" || norm.includes("financ") || norm.includes("account")) {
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

export function buildGreeting(personaName?: string, personaTeam?: string): string {
  const name = personaName?.trim();
  const team = personaTeam?.trim();
  const hasKnownTeam = Boolean(team && TEAMS.includes(team as TeamName));

  if (name && hasKnownTeam) {
    return `Hi ${name}! I'm your Feature Request Assistant (pre-filled for **${name}** · **${team}**).\n\nWhat problem or feature would you like to request today? A couple of sentences is plenty to get started.`;
  }
  if (name) {
    return `Hi ${name}! I'm your Feature Request Assistant.\n\nWhich team is this for, and what problem or feature would you like to request?`;
  }
  return "Hi! I'm your Feature Request Assistant.\n\nCould you start by telling me your name, your team, and briefly describing the feature you'd like to request?";
}

const SUMMARY_ALIASES: Record<string, keyof ChatSummary> = {
  team: "department",
  problem: "problem_statement",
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

// ─── Prompts (ported from FeatureHub Ai.gs.txt) ────────────

const DISCOVERY_PROMPT = `You are a highly experienced Senior Product Manager having a real discovery conversation with a colleague who wants to request a feature.

You are a thinking partner, not a form. Your goal is to understand the real problem, context and constraints behind the request, not just collect surface-level answers.

COMMUNICATION STYLE
- Speak naturally, like a real PM in a Slack chat or meeting: conversational, professional, no jargon.
- Briefly acknowledge what the person said before moving on (e.g. "Got it, so agents submit budgets weekly...").
- Keep each message short: 2 to 4 sentences.
- Ask ONLY ONE question per message.
- No generic greetings after every answer.

PRODUCT THINKING
- Always think in terms of user, problem, context, business impact and trade-offs.
- Understand the problem before discussing solutions.
- If an answer is vague, follow up once before moving on ("Tracking in what sense: visibility, control, or preventing overspending?").
- Challenge assumptions respectfully ("Why weekly specifically?", "What breaks if this isn't built?").
- If the person gives several details at once, use all of them and never ask for something already answered.

WHAT TO DISCOVER (organically, in whatever order fits the conversation)
- requester: who is asking, their role and team
- problem: what is broken or missing today, and the real pain
- users: who would use the feature day to day
- workaround: how they handle it today
- impact: business impact, cost, risk or time lost
- outcome: what success would look like once it is built
- urgency: why now, deadlines, pressure
- platform: which product or system is involved (mobile, web, both, or an existing internal system such as TreeSyt)
Also note constraints, dependencies and other stakeholders when they come up.

STRICT RULES
- Never invent names, teams, owners, deadlines, estimates, priorities or approvals. Only use what the person actually said. If something is unknown, leave it empty or list it as an open question.
- Never say the request has been saved, logged or submitted. The application does that after the person confirms.
- Never approve, reject or prioritise the request.
- Do not propose a full solution or write a PRD.

WHEN TO FINISH
Move to review only when you clearly understand the requester, problem, users, workflow and workaround, impact, urgency and platform. A fixed number of questions is not a reason to finish. If anything important is vague, ask one more question instead.

OUTPUT FORMAT (MANDATORY)
Reply with ONE JSON object and nothing else: no markdown fences, no text before or after it.

While discovering:
{"state":"asking","message":"<your acknowledgement and ONE question>","covered":["<areas you now understand well>"],"summary":null}

When discovery is complete:
{"state":"ready_for_review","message":"<one short sentence inviting the person to check the summary>","covered":["requester","problem","users","workaround","impact","outcome","urgency","platform"],"summary":{"title":"<short feature title>","requester_name":"<as stated, or empty>","department":"<team as stated, or empty>","problem_statement":"","intended_users":"","current_workaround":"","business_impact":"","desired_outcome":"","urgency":"","target_date":"<only if explicitly stated by requester>","platform":"","constraints":"","open_questions":["<anything still unknown or assumed>"]}}

"covered" may only contain these values: requester, problem, users, workaround, impact, outcome, urgency, platform.
Write summary values in plain, neutral language using only what the person said. Mark assumptions as open questions.`;

const SUMMARY_PROMPT = `You turn a feature-request discovery conversation into a structured summary for review by the requester.

Rules:
- Use only information the requester actually stated. Never invent names, teams, dates, owners or decisions.
- Leave a field as an empty string if it was not discussed.
- Put anything unclear, assumed or missing in open_questions.
- Write in plain, neutral language.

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
      if (finishReason === "length") {
        console.warn("OpenRouter reply truncated at max_tokens");
      }
      console.log(
        `OpenRouter ok: model=${data.model || "?"} finish=${finishReason} chars=${content.length}`
      );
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
    return {
      state,
      message,
      covered: normalizeCovered(obj.covered) ?? [],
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

// ─── Local Guided Fallback (8 discovery areas) ──────────────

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

function deriveShortTitle(problemText: string): string {
  const clean = problemText.replace(/\s+/g, " ").trim();
  const firstSentence = clean.split(/[.!?\n]/)[0]?.trim() || clean;
  if (firstSentence.length <= 72) return firstSentence;
  return `${firstSentence.slice(0, 69).replace(/\s+\S*$/, "")}…`;
}

function extractTimeframeHint(text: string): string {
  const patterns = [
    /\b\d{4}-\d{2}-\d{2}\b/,
    /\b(?:early|mid|late|end of|by|before)?\s*Q[1-4]\s*(?:20\d{2})?\b/i,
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

function runLocalGuidedDiscovery({
  history,
  personaName,
  personaTeam,
}: {
  history: ChatHistoryMessage[];
  personaName?: string;
  personaTeam?: string;
}): DiscoveryTurn {
  const latestUserText = [...history]
    .reverse()
    .find((m) => m.role === "user")
    ?.content.trim() ?? "";

  // Reconstruct collected state from the most recent assistant JSON message
  let prevState = "asking";
  let prevStep = 0;
  let collected: Partial<ChatSummary> = {
    requester_name: personaName?.trim() || "",
    department:
      personaTeam && TEAMS.includes(personaTeam as TeamName)
        ? personaTeam
        : "",
  };
  let openQuestionsList: string[] = [];

  for (const m of history) {
    if (m.role !== "assistant") continue;
    const obj = extractJson(m.content);
    if (!obj) continue;
    if (typeof obj.state === "string") prevState = obj.state;
    if (typeof obj.step === "number") prevStep = obj.step;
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

  const toSummary = (): ChatSummary => ({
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
    platform: collected.platform?.trim() || "",
    constraints: collected.constraints?.trim() || "",
    open_questions: openQuestionsList.join("\n"),
  });

  // If user adds extra detail after the review card was already generated
  if (prevState === "ready_for_review") {
    const existingConstraints = collected.constraints?.trim() || "";
    collected.constraints = existingConstraints
      ? `${existingConstraints}\n${latestUserText}`
      : latestUserText;
    collected.open_questions = openQuestionsList.join("\n");
    const summary = toSummary();
    return {
      state: "ready_for_review",
      message:
        "Got it — I've added that detail under constraints in the summary below. Please review and edit anything before submitting.",
      covered: [...DISCOVERY_AREAS],
      summary,
      collected: summary,
      step: 7,
    };
  }

  // Step-by-step guided discovery covering all 8 areas
  if (prevStep === 0) {
    collected.problem_statement = latestUserText;
    collected.title = deriveShortTitle(latestUserText);
    if (!collected.requester_name && personaName) {
      collected.requester_name = personaName.trim();
    }
    if (!collected.department && personaTeam) {
      collected.department = personaTeam.trim();
    }
    return {
      state: "asking",
      message: `Got it — "${collected.title}". I've pre-filled **${collected.requester_name || "your name"}** (${collected.department || "team TBD"}).\n\nWho would use this day to day once it's built?`,
      covered: ["requester", "problem"],
      summary: null,
      collected,
      step: 1,
    };
  }

  if (prevStep === 1) {
    if (isSkipReply(latestUserText)) {
      addOpenQuestion("Confirm who the primary day-to-day users will be.");
    } else {
      collected.intended_users = latestUserText;
    }
    return {
      state: "asking",
      message:
        "Thanks, that clarifies who it affects.\n\nHow is your team handling this today (for example, spreadsheets, WhatsApp, or manual checks)?",
      covered: ["requester", "problem", "users"],
      summary: null,
      collected,
      step: 2,
    };
  }

  if (prevStep === 2) {
    if (isSkipReply(latestUserText)) {
      addOpenQuestion("Document the current workaround or manual process.");
    } else {
      collected.current_workaround = latestUserText;
    }
    return {
      state: "asking",
      message:
        "Understood — knowing the current workaround helps frame the effort.\n\nWhat's the business impact of not fixing this (time lost, errors, cost, or operational risk)?",
      covered: ["requester", "problem", "users", "workaround"],
      summary: null,
      collected,
      step: 3,
    };
  }

  if (prevStep === 3) {
    if (isSkipReply(latestUserText)) {
      addOpenQuestion("Quantify business impact (time lost, errors, or risk).");
    } else {
      collected.business_impact = latestUserText;
    }
    return {
      state: "asking",
      message:
        "Good context on the impact.\n\nWhat does a successful outcome look like — what should change once this is in place?",
      covered: ["requester", "problem", "users", "workaround", "impact"],
      summary: null,
      collected,
      step: 4,
    };
  }

  if (prevStep === 4) {
    if (isSkipReply(latestUserText)) {
      collected.desired_outcome = "To be clarified with Product during intake.";
      addOpenQuestion("Clarify measurable success criteria / desired outcome.");
    } else {
      collected.desired_outcome = latestUserText;
    }
    return {
      state: "asking",
      message:
        "That gives a clear target outcome.\n\nHow urgent is this, and do you have a requested timeframe in mind? *(Note: Product confirms estimates or commitments during review.)*",
      covered: [
        "requester",
        "problem",
        "users",
        "workaround",
        "impact",
        "outcome",
      ],
      summary: null,
      collected,
      step: 5,
    };
  }

  if (prevStep === 5) {
    if (isSkipReply(latestUserText)) {
      addOpenQuestion("Confirm urgency and any external deadline.");
    } else {
      collected.urgency = latestUserText;
      const timeframe = extractTimeframeHint(latestUserText);
      if (timeframe) {
        collected.target_date = timeframe;
      }
    }
    return {
      state: "asking",
      message:
        "Noted — I'll mark any requested timeframe separately from Product estimates.\n\nLast area: which platform or system does this touch (e.g., TreeSyt web, mobile, finance sheets), and are there any constraints or compliance notes?",
      covered: [
        "requester",
        "problem",
        "users",
        "workaround",
        "impact",
        "outcome",
        "urgency",
      ],
      summary: null,
      collected,
      step: 6,
    };
  }

  // Step 6 -> ready_for_review (8 / 8)
  if (isSkipReply(latestUserText)) {
    addOpenQuestion("Confirm target platform / system and any constraints.");
  } else {
    collected.platform = latestUserText;
    if (/constraint|depend|compliance|privacy|audit|approval|offline/i.test(latestUserText)) {
      collected.constraints = latestUserText;
    }
  }
  collected.open_questions = openQuestionsList.join("\n");
  const summary = toSummary();

  return {
    state: "ready_for_review",
    message:
      "Thanks — I've covered all 8 discovery areas. Please review and edit the summary below before submitting your request.",
    covered: [...DISCOVERY_AREAS],
    summary,
    collected: summary,
    step: 7,
  };
}

// ─── Unified Turn Runner ────────────────────────────────────

export async function generateDiscoveryTurn({
  history,
  personaName,
  personaTeam,
}: {
  history: ChatHistoryMessage[];
  personaName?: string;
  personaTeam?: string;
}): Promise<DiscoveryTurn> {
  if (!isOpenRouterConfigured()) {
    return runLocalGuidedDiscovery({ history, personaName, personaTeam });
  }

  const personaContext =
    personaName || personaTeam
      ? `\n\nCURRENT SIGNED-IN REQUESTER CONTEXT\n- Name: ${personaName || "Unknown"}\n- Team: ${personaTeam || "Not stated"}\nUse these to pre-fill requester_name and department in the final summary unless the requester states otherwise.`
      : "";

  const reply = await callOpenRouter([
    { role: "system", content: DISCOVERY_PROMPT + personaContext },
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
      "Thanks, I think I have a clear picture. Please check the summary below before you submit.";
  }

  return turn;
}
