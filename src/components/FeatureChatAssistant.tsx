"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Lock,
  MessageSquarePlus,
  RotateCcw,
  Send,
  Sparkles,
  User,
  Zap,
} from "lucide-react";
import type { Persona, RequestRecord } from "@/lib/types";

interface FeatureChatAssistantProps {
  activePersona: Persona;
  onSubmitted: (created: RequestRecord) => void;
  onOpenRequest: (requestId: string) => void;
}

const DISCOVERY_AREAS = [
  "requester",
  "problem",
  "users",
  "workaround",
  "impact",
  "outcome",
  "urgency",
  "platform",
] as const;

type DiscoveryArea = (typeof DISCOVERY_AREAS)[number];

const AREA_LABELS: Record<DiscoveryArea, string> = {
  requester: "Requester",
  problem: "Problem",
  users: "Users",
  workaround: "Workaround",
  impact: "Impact",
  outcome: "Outcome",
  urgency: "Urgency",
  platform: "Platform",
};

interface FieldDef {
  key: keyof DraftFields;
  label: string;
  max: number;
  long: boolean;
  required: boolean;
  hint?: string;
}

interface DraftFields {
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

const EMPTY_DRAFT: DraftFields = {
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

const FORM_FIELDS: readonly FieldDef[] = [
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
    max: 8000,
    long: true,
    required: true,
  },
  {
    key: "intended_users",
    label: "Intended users",
    max: 8000,
    long: true,
    required: false,
  },
  {
    key: "current_workaround",
    label: "Current workaround",
    max: 8000,
    long: true,
    required: false,
  },
  {
    key: "business_impact",
    label: "Business impact",
    max: 8000,
    long: true,
    required: false,
  },
  {
    key: "desired_outcome",
    label: "Desired outcome",
    max: 8000,
    long: true,
    required: true,
  },
  { key: "urgency", label: "Urgency", max: 1000, long: false, required: false },
  {
    key: "target_date",
    label: "Requester's requested timeframe",
    max: 100,
    long: false,
    required: false,
    hint: "Requester preference only — never treated as a Product estimate or committed date.",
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
    max: 8000,
    long: true,
    required: false,
  },
  {
    key: "open_questions",
    label: "Open questions",
    max: 8000,
    long: true,
    required: false,
  },
];

const REQUIRED_KEYS: ReadonlyArray<keyof DraftFields> = FORM_FIELDS.filter(
  (f) => f.required
).map((f) => f.key);

interface SimilarMatch {
  id: string;
  title: string;
  stage: string;
  status: string;
  releasedAt?: string | null;
}

interface ChatMsg {
  role: "user" | "assistant";
  text: string;
  clientMessageId?: string;
  quickReplies?: string[];
  similarRequests?: SimilarMatch[];
}

interface OutboxItem {
  id: string;
  text: string;
}

interface PersistedChatState {
  conversationId: string;
  submissionToken: string;
  outbox: OutboxItem | null;
  draft: DraftFields | null;
}

interface ChatErrorState {
  title: string;
  message: string;
  retryable: boolean;
  onRetry: "boot" | "start" | "send";
}

type Phase =
  | "loading"
  | "chatting"
  | "sending"
  | "failed"
  | "review"
  | "submitting"
  | "submitted";

function generateUid(): string {
  try {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}00000000`.slice(
      0,
      24
    );
  }
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const lines = text.split("\n");
  const output: ReactNode[] = [];

  lines.forEach((line, lineIdx) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    tokens.forEach((tok, tokIdx) => {
      if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
        output.push(
          <strong key={`${lineIdx}-${tokIdx}`} className="font-semibold">
            {tok.slice(2, -2)}
          </strong>
        );
      } else if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
        output.push(
          <em key={`${lineIdx}-${tokIdx}`} className="italic opacity-90">
            {tok.slice(1, -1)}
          </em>
        );
      } else if (tok) {
        output.push(tok);
      }
    });
    if (lineIdx < lines.length - 1) {
      output.push(<br key={`br-${lineIdx}`} />);
    }
  });

  return output;
}

function storageKeyFor(personaId: string): string {
  return `cl-feature-chat-v1-${personaId}`;
}

function readStored(personaId: string): PersistedChatState | null {
  try {
    const raw = localStorage.getItem(storageKeyFor(personaId));
    if (!raw) return null;
    return JSON.parse(raw) as PersistedChatState;
  } catch {
    return null;
  }
}

function writeStored(personaId: string, state: PersistedChatState): void {
  try {
    localStorage.setItem(storageKeyFor(personaId), JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function clearStored(personaId: string): void {
  try {
    localStorage.removeItem(storageKeyFor(personaId));
  } catch {
    // ignore storage errors
  }
}

function isRestartCommand(text: string): boolean {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:'"’]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 60) return false;
  return /^(?:let\s*s\s+|lets\s+|please\s+|can\s+we\s+|i\s+want\s+to\s+)?(?:start\s+(?:a\s+)?new(?:\s+(?:one|request|chat|draft))?|start\s+fresh|start\s+over|new\s+request|reset(?:\s+(?:chat|draft|conversation))?|clear\s+chat)$/.test(
    cleaned
  );
}

function mergePersonaDefaults(
  raw: Partial<DraftFields> | null | undefined,
  persona: Persona
): DraftFields {
  const merged: DraftFields = {
    ...EMPTY_DRAFT,
    ...(raw ?? {}),
    requester_name: (raw?.requester_name ?? "").trim() || persona.name,
    department:
      (raw?.department ?? "").trim() ||
      (persona.team === "Product" ? "Ops" : persona.team),
  };
  for (const field of FORM_FIELDS) {
    if (merged[field.key].length > field.max) {
      merged[field.key] = merged[field.key].slice(0, field.max);
    }
  }
  return merged;
}

export function FeatureChatAssistant({
  activePersona,
  onSubmitted,
  onOpenRequest,
}: FeatureChatAssistantProps) {
  const [conversationId, setConversationId] = useState("");
  const [submissionToken, setSubmissionToken] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [covered, setCovered] = useState<DiscoveryArea[]>([]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [outbox, setOutbox] = useState<OutboxItem | null>(null);
  const [draft, setDraft] = useState<DraftFields | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<ChatErrorState | null>(null);
  const [submittedId, setSubmittedId] = useState("");
  const [inputText, setInputText] = useState("");
  const [aiMode, setAiMode] = useState<"openrouter" | "local_fallback">(
    "local_fallback"
  );
  const [aiModel, setAiModel] = useState("Guided Local Discovery");

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const busyRef = useRef(false);
  const personaRef = useRef(activePersona);
  personaRef.current = activePersona;

  const isStakeholder = activePersona.role === "stakeholder";

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, phase, reviewOpen, chatError, submittedId, scrollToBottom]);

  const startNewConversation = useCallback(
    async (persona: Persona) => {
      busyRef.current = true;
      const newToken = generateUid();
      setMessages([]);
      setCovered([]);
      setReviewOpen(false);
      setDraft(null);
      setOutbox(null);
      setChatError(null);
      setFormError(null);
      setSubmittedId("");
      setSubmissionToken(newToken);
      setConversationId("");
      setPhase("loading");

      try {
        const res = await fetch("/api/chat/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            personaId: persona.id,
            personaName: persona.name,
            personaTeam: persona.team,
            personaRole: persona.role,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json?.ok) {
          setChatError({
            title: "Could not start a conversation",
            message:
              json?.error?.message || "Unexpected error starting assistant.",
            retryable: json?.error?.retryable !== false,
            onRetry: "start",
          });
          setPhase("failed");
          return;
        }
        const d = json.data;
        setConversationId(d.conversationId);
        setMessages(d.messages || []);
        setCovered(d.covered || []);
        if (d.aiMode) setAiMode(d.aiMode);
        if (d.aiModel) setAiModel(d.aiModel);
        writeStored(persona.id, {
          conversationId: d.conversationId,
          submissionToken: newToken,
          outbox: null,
          draft: null,
        });
        setPhase("chatting");
        textareaRef.current?.focus();
      } catch {
        setChatError({
          title: "Could not start a conversation",
          message: "Connection problem while reaching the server. Please retry.",
          retryable: true,
          onRetry: "start",
        });
        setPhase("failed");
      } finally {
        busyRef.current = false;
      }
    },
    []
  );

  const boot = useCallback(
    async (persona: Persona) => {
      if (persona.role === "stakeholder") {
        setPhase("chatting");
        return;
      }

      const saved = readStored(persona.id);
      if (saved && saved.conversationId) {
        setPhase("loading");
        setChatError(null);
        setConversationId(saved.conversationId);
        setSubmissionToken(saved.submissionToken || generateUid());
        try {
          const res = await fetch(
            `/api/chat/${encodeURIComponent(saved.conversationId)}?personaId=${encodeURIComponent(
              persona.id
            )}&personaRole=${encodeURIComponent(persona.role)}`,
            { cache: "no-store" }
          );
          const json = await res.json();
          if (res.ok && json?.ok) {
            const view = json.data;
            const restoredMessages: ChatMsg[] = view.messages || [];
            setMessages(restoredMessages);
            setCovered(view.covered || []);
            if (view.aiMode) setAiMode(view.aiMode);
            if (view.aiModel) setAiModel(view.aiModel);

            if (view.requestId) {
              setSubmittedId(view.requestId);
              setReviewOpen(false);
              clearStored(persona.id);
              setPhase("submitted");
              return;
            }

            let activeOutbox = saved.outbox;
            if (
              activeOutbox &&
              restoredMessages.some(
                (m) => m.clientMessageId && m.clientMessageId === activeOutbox?.id
              ) &&
              view.state !== "awaiting_reply"
            ) {
              activeOutbox = null;
              writeStored(persona.id, { ...saved, outbox: null });
            }

            if (view.state === "awaiting_reply") {
              const pending: OutboxItem = {
                id: view.pendingClientMessageId,
                text: view.pendingText,
              };
              setOutbox(pending);
              writeStored(persona.id, { ...saved, outbox: pending });
              setChatError({
                title: "The assistant's reply didn't arrive",
                message: "Your last message is saved. Press Retry to continue.",
                retryable: true,
                onRetry: "send",
              });
              setPhase("failed");
              return;
            }

            if (activeOutbox) {
              setMessages([
                ...restoredMessages,
                {
                  role: "user",
                  text: activeOutbox.text,
                  clientMessageId: activeOutbox.id,
                },
              ]);
              setOutbox(activeOutbox);
              setChatError({
                title: "Your last message wasn't delivered",
                message: "Press Retry to send it again.",
                retryable: true,
                onRetry: "send",
              });
              setPhase("failed");
              return;
            }

            if (view.state === "ready_for_review" && view.summary) {
              setDraft(mergePersonaDefaults(saved.draft || view.summary, persona));
              setReviewOpen(true);
              setPhase("review");
              return;
            }

            setPhase("chatting");
            return;
          }

          if (
            json?.error?.code !== "NOT_FOUND" &&
            json?.error?.code !== "FORBIDDEN" &&
            json?.error?.code !== "INVALID_INPUT"
          ) {
            setChatError({
              title: "Could not load your conversation",
              message: json?.error?.message || "Please retry.",
              retryable: true,
              onRetry: "boot",
            });
            setPhase("failed");
            return;
          }
        } catch {
          setChatError({
            title: "Could not load your conversation",
            message: "Network error reaching the server. Please retry.",
            retryable: true,
            onRetry: "boot",
          });
          setPhase("failed");
          return;
        }
      }

      await startNewConversation(persona);
    },
    [startNewConversation]
  );

  useEffect(() => {
    void boot(activePersona);
  }, [activePersona.id, activePersona.role]); // eslint-disable-line react-hooks/exhaustive-deps

  const deliverMessage = useCallback(
    async (
      convId: string,
      item: OutboxItem,
      token: string,
      forceSummary = false
    ) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setPhase("sending");
      setChatError(null);
      const persona = personaRef.current;

      try {
        const res = await fetch("/api/chat/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: convId,
            clientMessageId: item.id,
            text: item.text,
            personaId: persona.id,
            personaName: persona.name,
            personaTeam: persona.team,
            personaRole: persona.role,
            forceSummary: forceSummary || undefined,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json?.ok) {
          setChatError({
            title: "The assistant's reply didn't arrive",
            message:
              json?.error?.message || "Something went wrong. Please retry.",
            retryable: json?.error?.retryable !== false,
            onRetry: "send",
          });
          setPhase(
            json?.error?.code === "ALREADY_SUBMITTED" ? "submitted" : "failed"
          );
          return;
        }

        const turn = json.data;
        setOutbox(null);
        if (Array.isArray(turn.covered) && turn.covered.length > 0) {
          setCovered(turn.covered);
        }
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: turn.message,
            quickReplies: Array.isArray(turn.quickReplies)
              ? turn.quickReplies
              : [],
            similarRequests: Array.isArray(turn.similarRequests)
              ? turn.similarRequests
              : [],
          },
        ]);

        if (turn.state === "ready_for_review" && turn.summary) {
          const merged = mergePersonaDefaults(turn.summary, persona);
          setDraft(merged);
          setReviewOpen(true);
          setFormError(null);
          writeStored(persona.id, {
            conversationId: convId,
            submissionToken: token,
            outbox: null,
            draft: merged,
          });
          setPhase("review");
        } else {
          writeStored(persona.id, {
            conversationId: convId,
            submissionToken: token,
            outbox: null,
            draft: null,
          });
          setPhase("chatting");
          requestAnimationFrame(() => textareaRef.current?.focus());
        }
      } catch {
        setChatError({
          title: "The assistant's reply didn't arrive",
          message:
            "Connection problem while sending your message. Press Retry to continue.",
          retryable: true,
          onRetry: "send",
        });
        setPhase("failed");
      } finally {
        busyRef.current = false;
      }
    },
    []
  );

  function sendTextDirect(rawText: string, forceSummary = false) {
    const text = rawText.trim();
    if (!text || busyRef.current || (phase !== "chatting" && phase !== "review")) {
      return;
    }
    if (!forceSummary && isRestartCommand(text)) {
      setInputText("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
      void startNewConversation(activePersona);
      return;
    }
    if (phase === "review") {
      setReviewOpen(false);
      setDraft(null);
    }
    const item: OutboxItem = { id: generateUid(), text };
    setOutbox(item);
    setMessages((prev) => [
      ...prev,
      { role: "user", text, clientMessageId: item.id },
    ]);
    setInputText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    writeStored(activePersona.id, {
      conversationId,
      submissionToken,
      outbox: item,
      draft: null,
    });
    void deliverMessage(conversationId, item, submissionToken, forceSummary);
  }

  function handleSend() {
    sendTextDirect(inputText, false);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function handleNewRequestClick() {
    const hasUserMessage = messages.some((m) => m.role === "user");
    if (phase !== "submitted" && hasUserMessage) {
      const ok = window.confirm(
        "Start a new request? This draft conversation stays saved in history, but you will begin a fresh discovery chat."
      );
      if (!ok) return;
    }
    void startNewConversation(activePersona);
  }

  function handleDraftChange(key: keyof DraftFields, value: string) {
    setDraft((prev) => {
      const base = prev ?? mergePersonaDefaults(null, activePersona);
      const next = { ...base, [key]: value };
      writeStored(activePersona.id, {
        conversationId,
        submissionToken,
        outbox: null,
        draft: next,
      });
      return next;
    });
    setFormError(null);
  }

  async function handleSubmitReview(e: FormEvent) {
    e.preventDefault();
    if (busyRef.current || !draft) return;

    const missing = REQUIRED_KEYS.filter((k) => !draft[k].trim());
    if (missing.length > 0) {
      const labels = missing.map(
        (k) => FORM_FIELDS.find((f) => f.key === k)?.label ?? k
      );
      setFormError(`Please fill in: ${labels.join(", ")}.`);
      return;
    }

    busyRef.current = true;
    setFormError(null);
    setPhase("submitting");
    writeStored(activePersona.id, {
      conversationId,
      submissionToken,
      outbox: null,
      draft,
    });

    try {
      const res = await fetch("/api/chat/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          submissionToken,
          personaId: activePersona.id,
          personaName: activePersona.name,
          personaTeam: activePersona.team,
          personaRole: activePersona.role,
          personaRoleLabel: activePersona.roleLabel,
          fields: draft,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setFormError(
          `Your request was NOT submitted. ${json?.error?.message || "Please retry."}`
        );
        setPhase("review");
        return;
      }

      const newId: string = json.data.requestId;
      const created: RequestRecord | undefined = json.data.request;
      setSubmittedId(newId);
      setCovered([...DISCOVERY_AREAS]);
      clearStored(activePersona.id);
      setPhase("submitted");
      if (created) {
        onSubmitted(created);
      }
    } catch {
      setFormError(
        "Your request was NOT submitted. Network error — your draft is safe, please retry."
      );
      setPhase("review");
    } finally {
      busyRef.current = false;
    }
  }

  function handleRetry() {
    if (!chatError) return;
    if (chatError.onRetry === "boot") {
      void boot(activePersona);
    } else if (chatError.onRetry === "start") {
      void startNewConversation(activePersona);
    } else if (chatError.onRetry === "send" && outbox) {
      void deliverMessage(conversationId, outbox, submissionToken);
    }
  }

  const coveredCount = Math.min(covered.length, DISCOVERY_AREAS.length);
  const progressPct = Math.round((coveredCount / DISCOVERY_AREAS.length) * 100);
  const composerOpen = phase === "chatting" || phase === "review";

  if (isStakeholder) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-14 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-display text-base font-semibold text-[var(--text-primary)]">
          Read-only persona active
        </h2>
        <p className="mt-1.5 max-w-md text-xs leading-[19px] text-[var(--text-secondary)]">
          Switch to a Requester or Product Team persona in the bottom-left
          switcher to start a guided AI discovery session and submit requests.
        </p>
      </div>
    );
  }

  return (
    <div
      className="flex h-[calc(100dvh-165px)] min-h-[520px] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      {/* Assistant Header & 8-Area Progress */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm">
              <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                Feature Request Assistant
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor:
                      aiMode === "openrouter"
                        ? "var(--committed-text)"
                        : "var(--accent)",
                  }}
                />
                <span className="truncate">
                  {aiMode === "openrouter"
                    ? `OpenRouter · ${aiModel}`
                    : "Smart Local Assistant · fast extraction & duplicate check"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-44 sm:w-52">
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                <span className="whitespace-nowrap font-medium text-[var(--text-secondary)]">
                  Discovery progress
                </span>
                <span className="whitespace-nowrap font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {coveredCount} / {DISCOVERY_AREAS.length} areas
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Discovery progress"
                aria-valuemin={0}
                aria-valuemax={DISCOVERY_AREAS.length}
                aria-valuenow={coveredCount}
                className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
              >
                <div
                  className="h-full rounded-full transition-all duration-300 ease-out"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor:
                      coveredCount === DISCOVERY_AREAS.length
                        ? "var(--committed-text)"
                        : "var(--accent)",
                  }}
                />
              </div>
            </div>

            {covered.includes("problem") && phase === "chatting" && (
              <button
                type="button"
                onClick={() =>
                  sendTextDirect(
                    "Generate the summary now with what I've shared so far.",
                    true
                  )
                }
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Generate summary now</span>
                <span className="md:hidden">Summary</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNewRequestClick}
              disabled={phase === "loading" || phase === "sending"}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">New request</span>
            </button>
          </div>
        </div>

        {/* Area Pills */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {DISCOVERY_AREAS.map((area) => {
            const done = covered.includes(area);
            return (
              <span
                key={area}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  done
                    ? "border-[var(--committed-border)] bg-[var(--committed-bg)] text-[var(--committed-text)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                }`}
              >
                {done && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
                <span>{AREA_LABELS[area]}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Chat Stream */}
      <div
        className="flex-1 space-y-4 overflow-y-auto overscroll-contain bg-[var(--bg-canvas)] px-4 py-5 sm:px-6"
        aria-live="polite"
      >
        {messages.map((msg, i) => {
          const isUser = msg.role === "user";
          const isLatestAssistant =
            !isUser && i === messages.length - 1 && phase === "chatting";
          return (
            <div key={`${msg.clientMessageId || i}-${msg.role}`} className="space-y-2">
              <div
                className={`flex items-start gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                )}
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-[21px] sm:max-w-[72%] ${
                    isUser
                      ? "rounded-tr-sm bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm"
                      : "rounded-tl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                  }`}
                >
                  {renderInlineMarkdown(msg.text)}
                </div>
                {isUser && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                )}
              </div>

              {/* Related / Similar Existing Requests Card */}
              {!isUser &&
                msg.similarRequests &&
                msg.similarRequests.length > 0 && (
                  <div className="pl-9">
                    <div className="max-w-xl overflow-hidden rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/50">
                      <div className="flex items-center justify-between border-b border-[var(--accent-border)]/60 px-3.5 py-2 text-[11px] font-semibold text-[var(--accent-text)]">
                        <span>Related requests already in Clearline</span>
                        <span className="font-mono text-[10px] opacity-80">
                          {msg.similarRequests.length} match
                          {msg.similarRequests.length === 1 ? "" : "es"}
                        </span>
                      </div>
                      <div className="divide-y divide-[var(--border-hairline)] bg-[var(--bg-surface)]">
                        {msg.similarRequests.map((match) => (
                          <button
                            key={match.id}
                            type="button"
                            onClick={() => onOpenRequest(match.id)}
                            className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-row-hover)]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] font-semibold text-[var(--accent-text)]">
                                  {match.id}
                                </span>
                                <span
                                  className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                                  style={
                                    match.stage === "Live / Production"
                                      ? {
                                          backgroundColor: "var(--committed-bg)",
                                          borderColor: "var(--committed-border)",
                                          color: "var(--committed-text)",
                                        }
                                      : {
                                          backgroundColor: "var(--bg-subtle)",
                                          borderColor: "var(--border-hairline)",
                                          color: "var(--text-secondary)",
                                        }
                                  }
                                >
                                  {match.stage}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-xs font-medium text-[var(--text-primary)]">
                                {match.title}
                              </div>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--accent-text)]">
                              <span>View</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

              {/* 1-Click Quick-Reply Chips on the latest active assistant question */}
              {isLatestAssistant &&
                msg.quickReplies &&
                msg.quickReplies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-9">
                    {msg.quickReplies.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => {
                          if (chip === "Start a new request") {
                            void startNewConversation(activePersona);
                          } else if (chip === "Generate summary now") {
                            sendTextDirect(
                              "Generate the summary now with what I've shared so far.",
                              true
                            );
                          } else {
                            sendTextDirect(chip, false);
                          }
                        }}
                        className="inline-flex h-8 items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] shadow-xs transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}
            </div>
          );
        })}

        {/* Typing / Loading Indicator */}
        {(phase === "loading" || phase === "sending") && (
          <div className="flex items-start gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--text-muted)] [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--text-muted)] [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--text-muted)]" />
            </div>
          </div>
        )}

        {/* Retry Banner */}
        {chatError && (
          <div className="flex items-start gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--amber-border)] bg-[var(--amber-bg)] text-[var(--amber-text)]">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="max-w-lg rounded-xl border border-[var(--amber-border)] bg-[var(--amber-bg)] px-4 py-3 text-xs leading-[18px]">
              <div className="font-semibold text-[var(--amber-text)]">
                {chatError.title}
              </div>
              <p className="mt-1 text-[var(--text-primary)]">
                {chatError.message}
              </p>
              {!chatError.retryable && (
                <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                  Your conversation is saved. Contact your Clearline admin if
                  this keeps happening.
                </p>
              )}
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Editable Review Card */}
        {reviewOpen && draft && phase !== "submitted" && (
          <div className="flex items-start gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <form
              onSubmit={handleSubmitReview}
              noValidate
              className="w-full max-w-2xl rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Review your request
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Check and edit any field below before submitting. It will
                    enter <strong>Submitted</strong> with timing set to{" "}
                    <strong>Not estimated</strong>.
                  </p>
                </div>
                <span className="rounded-full border border-[var(--committed-border)] bg-[var(--committed-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--committed-text)]">
                  Ready for review
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {FORM_FIELDS.map((field) => {
                  const fullWidth =
                    field.long ||
                    field.key === "title" ||
                    field.key === "platform";
                  return (
                    <div
                      key={field.key}
                      className={fullWidth ? "sm:col-span-2" : ""}
                    >
                      <label
                        htmlFor={`chat-rv-${field.key}`}
                        className="mb-1 flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-secondary)]"
                      >
                        <span>
                          {field.label}
                          {!field.required && (
                            <span className="ml-1 font-normal text-[var(--text-muted)]">
                              (optional)
                            </span>
                          )}
                        </span>
                        {draft[field.key].length >= field.max * 0.75 && (
                          <span
                            className="font-mono text-[10px] tabular-nums"
                            style={{
                              color:
                                draft[field.key].length >= field.max
                                  ? "var(--rose-text)"
                                  : "var(--amber-text)",
                            }}
                          >
                            {draft[field.key].length}/{field.max}
                          </span>
                        )}
                      </label>
                      {field.long ? (
                        <textarea
                          id={`chat-rv-${field.key}`}
                          rows={field.key === "problem_statement" ? 3 : 2}
                          maxLength={field.max}
                          value={draft[field.key]}
                          disabled={phase === "submitting"}
                          onChange={(e) =>
                            handleDraftChange(field.key, e.target.value)
                          }
                          className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs leading-[18px] text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] disabled:opacity-60"
                        />
                      ) : (
                        <input
                          id={`chat-rv-${field.key}`}
                          type="text"
                          maxLength={field.max}
                          value={
                            field.key === "department" &&
                            activePersona.role !== "product" &&
                            activePersona.team !== "Product"
                              ? activePersona.team
                              : draft[field.key]
                          }
                          readOnly={
                            field.key === "department" &&
                            activePersona.role !== "product" &&
                            activePersona.team !== "Product"
                          }
                          disabled={phase === "submitting"}
                          onChange={(e) =>
                            handleDraftChange(field.key, e.target.value)
                          }
                          className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] read-only:cursor-not-allowed read-only:opacity-80 disabled:opacity-60"
                        />
                      )}
                      {field.key === "department" &&
                        activePersona.role !== "product" &&
                        activePersona.team !== "Product" && (
                          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                            Scoped to your team
                          </p>
                        )}
                      {field.hint && (
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          {field.hint}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {formError && (
                <div className="mt-4 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-bg)] px-3.5 py-2 text-xs text-[var(--rose-text)]">
                  {formError}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-4">
                <button
                  type="submit"
                  disabled={phase === "submitting"}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {phase === "submitting" ? "Saving..." : "Submit request"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={phase === "submitting"}
                  onClick={() => {
                    setReviewOpen(false);
                    setPhase("chatting");
                    setMessages((prev) => [
                      ...prev,
                      {
                        role: "assistant",
                        text: "No problem. Add or correct anything below, and I'll update the summary.",
                      },
                    ]);
                    requestAnimationFrame(() => textareaRef.current?.focus());
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-60"
                >
                  <span>Add more detail in chat</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Success Card */}
        {phase === "submitted" && submittedId && (
          <div className="flex items-start gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--committed-border)] bg-[var(--committed-bg)] text-[var(--committed-text)]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="w-full max-w-lg rounded-2xl border border-[var(--committed-border)] bg-[var(--committed-bg)] p-5">
              <h3 className="font-display text-sm font-semibold text-[var(--committed-text)]">
                Request submitted
              </h3>
              <p className="mt-1 text-xs leading-[19px] text-[var(--text-primary)]">
                Your request has been logged with status{" "}
                <strong>Submitted</strong> and queued for the next weekly
                Product Team review.
              </p>
              <div className="mt-3 inline-flex items-center rounded-lg border border-[var(--committed-border)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-sm font-bold text-[var(--text-primary)]">
                {submittedId}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenRequest(submittedId)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm transition-colors hover:bg-[var(--accent-hover)]"
                >
                  <span>View request</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void startNewConversation(activePersona)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Start another request</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-4 py-3 sm:px-5">
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={4000}
            value={inputText}
            disabled={!composerOpen}
            onChange={(e) => {
              setInputText(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 112)}px`;
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              phase === "submitted"
                ? 'Request submitted. Use "Start another request" above.'
                : phase === "failed"
                  ? "Press Retry above to continue..."
                  : phase === "review"
                    ? "Submit above, or type to add more detail..."
                    : phase === "loading"
                      ? "Loading..."
                      : "Type your message..."
            }
            aria-label="Your message to the Feature Request Assistant"
            className="min-h-[40px] flex-1 resize-none rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm leading-[20px] text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] disabled:opacity-60"
          />
          <button
            type="button"
            disabled={!composerOpen || !inputText.trim()}
            onClick={handleSend}
            aria-label="Send message"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-40"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
          Press <kbd className="font-mono">Enter</kbd> to send ·{" "}
          <kbd className="font-mono">Shift+Enter</kbd> for a new line
        </div>
      </div>
    </div>
  );
}
