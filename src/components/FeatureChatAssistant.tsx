"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { ChatMarkdownMessage } from "@/components/ChatMarkdownMessage";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  Info,
  MessageSquarePlus,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  User,
  X,
  Zap,
} from "lucide-react";
import { formatShortDate } from "@/lib/rules";
import {
  PRIORITIES,
  type Persona,
  type PriorityLevel,
  type RequestRecord,
} from "@/lib/types";

function resolvePriority(urgency: string): PriorityLevel {
  const raw = String(urgency || "").trim();
  if (!raw) return "Not yet assigned";
  const exact = PRIORITIES.find((p) => p.toLowerCase() === raw.toLowerCase());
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

export interface TourChatSnapshot {
  embedded?: boolean;
  phase: "chatting" | "review" | "submitted";
  messages: Array<{
    role: "user" | "assistant";
    text: string;
    similarRequests?: Array<{
      id: string;
      title: string;
      stage: string;
      status: string;
    }>;
  }>;
  questionsAsked?: number;
  draft?: Partial<DraftFields>;
  isEditingReview?: boolean;
  submittedId?: string;
  scrollTop?: number;
}

interface FeatureChatAssistantProps {
  activePersona: Persona;
  onSubmitted: (created: RequestRecord) => void;
  onOpenRequest: (requestId: string, tab?: "overview" | "chat") => void;
  tourSnapshot?: TourChatSnapshot;
}

const NOT_SPECIFIED = "Not specified";
const DEFAULT_MAX_QUESTIONS = 3;

const WORKFLOW_STEPS = [
  { id: 1, label: "Describe" },
  { id: 2, label: "Clarify" },
  { id: 3, label: "Review & Approve" },
  { id: 4, label: "Submitted" },
] as const;

const PM_PREVIEW_WORKFLOW_STEPS = [
  { id: 1, label: "Test intake" },
  { id: 2, label: "Clarify" },
  { id: 3, label: "Preview & Copy Brief" },
] as const;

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
  related_request_id: string;
}

const EMPTY_DRAFT: DraftFields = {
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
  related_request_id: "",
};

const FORM_FIELDS: readonly FieldDef[] = [
  {
    key: "title",
    label: "Feature Request Title",
    max: 200,
    long: false,
    required: true,
  },
  {
    key: "requester_name",
    label: "Requester",
    max: 200,
    long: false,
    required: true,
  },
  {
    key: "department",
    label: "Department",
    max: 200,
    long: false,
    required: true,
  },
  {
    key: "problem_statement",
    label: "Problem Statement",
    max: 8000,
    long: true,
    required: true,
  },
  {
    key: "proposed_solution",
    label: "Proposed Solution",
    max: 8000,
    long: true,
    required: false,
  },
  {
    key: "intended_users",
    label: "Affected Users / Stakeholders",
    max: 8000,
    long: true,
    required: false,
  },
  {
    key: "current_workaround",
    label: "Current Workflow / Workaround",
    max: 8000,
    long: true,
    required: false,
  },
  {
    key: "business_impact",
    label: "Business Impact",
    max: 8000,
    long: true,
    required: false,
  },
  {
    key: "desired_outcome",
    label: "End Goal / Expected Outcome",
    max: 8000,
    long: true,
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
    key: "urgency",
    label: "Priority / Urgency",
    max: 1000,
    long: false,
    required: false,
  },
  {
    key: "target_date",
    label: "Requested Timeline (target date)",
    max: 40,
    long: false,
    required: false,
  },
  {
    key: "constraints",
    label: "Constraints or Additional Notes",
    max: 8000,
    long: true,
    required: false,
  },
];

const REVIEW_SECTIONS: ReadonlyArray<{
  num: number;
  key: keyof DraftFields;
  label: string;
  fullWidth: boolean;
}> = [
  { num: 1, key: "title", label: "Feature Request Title", fullWidth: true },
  { num: 2, key: "problem_statement", label: "Problem Statement", fullWidth: true },
  { num: 3, key: "proposed_solution", label: "Proposed Solution", fullWidth: true },
  { num: 4, key: "intended_users", label: "Affected Users / Stakeholders", fullWidth: false },
  { num: 5, key: "current_workaround", label: "Current Workflow / Workaround", fullWidth: true },
  { num: 6, key: "business_impact", label: "Business Impact", fullWidth: true },
  { num: 7, key: "desired_outcome", label: "End Goal / Expected Outcome", fullWidth: true },
  { num: 8, key: "platform", label: "Platform / System Affected", fullWidth: false },
  { num: 9, key: "urgency", label: "Priority / Urgency", fullWidth: false },
  { num: 10, key: "target_date", label: "Requested Timeline", fullWidth: false },
  { num: 11, key: "constraints", label: "Constraints or Additional Notes", fullWidth: true },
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
  timingSummary?: string;
  latestUpdateSummary?: string;
  pendingFollowUpCount?: number;
  team?: string;
}

interface ChatMsg {
  role: "user" | "assistant";
  text: string;
  intent?: string;
  clientMessageId?: string;
  quickReplies?: string[];
  similarRequests?: SimilarMatch[];
}

function stageBadgeStyleFor(stage: string): {
  backgroundColor: string;
  borderColor: string;
  color: string;
} {
  if (stage === "Live") {
    return {
      backgroundColor: "var(--committed-bg)",
      borderColor: "var(--committed-border)",
      color: "var(--committed-text)",
    };
  }
  if (stage === "In Development" || stage === "Testing") {
    return {
      backgroundColor: "var(--progress-bg)",
      borderColor: "var(--progress-border)",
      color: "var(--progress-text)",
    };
  }
  if (stage === "Planned") {
    return {
      backgroundColor: "var(--planned-bg)",
      borderColor: "var(--planned-border)",
      color: "var(--planned-text)",
    };
  }
  if (stage === "Under review") {
    return {
      backgroundColor: "var(--amber-bg)",
      borderColor: "var(--amber-border)",
      color: "var(--amber-text)",
    };
  }
  return {
    backgroundColor: "var(--bg-subtle)",
    borderColor: "var(--border-hairline)",
    color: "var(--text-secondary)",
  };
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

function storageKeyFor(personaId: string): string {
  return `cl-feature-chat-v2-${personaId}`;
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
  tourSnapshot,
}: FeatureChatAssistantProps) {
  const [conversationId, setConversationId] = useState("");
  const [submissionToken, setSubmissionToken] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [questionsAsked, setQuestionsAsked] = useState(0);
  const [maxQuestions, setMaxQuestions] = useState(DEFAULT_MAX_QUESTIONS);
  const [phase, setPhase] = useState<Phase>("loading");
  const [outbox, setOutbox] = useState<OutboxItem | null>(null);
  const [draft, setDraft] = useState<DraftFields | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [isEditingReview, setIsEditingReview] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<ChatErrorState | null>(null);
  const [submittedId, setSubmittedId] = useState("");
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [previewBannerDismissed, setPreviewBannerDismissed] = useState(false);
  const [inputText, setInputText] = useState("");
  const isProductPreview = activePersona.role === "product";
  const [aiMode, setAiMode] = useState<"openrouter" | "live_ai" | "local_fallback">(
    "local_fallback"
  );
  const [aiLabel, setAiLabel] = useState("Offline fallback");
  const [aiModel, setAiModel] = useState("Smart Local Assistant");

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const busyRef = useRef(false);
  const personaRef = useRef(activePersona);
  personaRef.current = activePersona;

  const scrollToBottom = useCallback(() => {
    if (tourSnapshot) return;
    requestAnimationFrame(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    });
  }, [tourSnapshot]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, phase, reviewOpen, chatError, submittedId, scrollToBottom]);

  const startNewConversation = useCallback(
    async (persona: Persona) => {
      busyRef.current = true;
      const newToken = generateUid();
      setMessages([]);
      setQuestionsAsked(0);
      setMaxQuestions(DEFAULT_MAX_QUESTIONS);
      setReviewOpen(false);
      setIsEditingReview(false);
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
        setQuestionsAsked(typeof d.questionsAsked === "number" ? d.questionsAsked : 0);
        setMaxQuestions(
          typeof d.maxQuestions === "number" ? d.maxQuestions : DEFAULT_MAX_QUESTIONS
        );
        if (d.aiMode) setAiMode(d.aiMode);
        if (d.aiLabel) setAiLabel(d.aiLabel);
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
            setQuestionsAsked(
              typeof view.questionsAsked === "number" ? view.questionsAsked : 0
            );
            setMaxQuestions(
              typeof view.maxQuestions === "number"
                ? view.maxQuestions
                : DEFAULT_MAX_QUESTIONS
            );
            if (view.aiMode) setAiMode(view.aiMode);
            if (view.aiLabel) setAiLabel(view.aiLabel);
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
              setIsEditingReview(false);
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
    if (tourSnapshot) return;
    void boot(activePersona);
  }, [activePersona.id, activePersona.role, tourSnapshot]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!tourSnapshot) return;
    setMessages(tourSnapshot.messages);
    setPhase(tourSnapshot.phase);
    setQuestionsAsked(tourSnapshot.questionsAsked ?? 0);
    setReviewOpen(tourSnapshot.phase === "review");
    setIsEditingReview(Boolean(tourSnapshot.isEditingReview));
    setDraft(
      tourSnapshot.draft
        ? mergePersonaDefaults(tourSnapshot.draft, activePersona)
        : null
    );
    setSubmittedId(tourSnapshot.submittedId ?? "");
    setChatError(null);
    setFormError(null);
    if (tourSnapshot.scrollTop !== undefined) {
      requestAnimationFrame(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = tourSnapshot.scrollTop ?? 0;
        }
      });
    }
  }, [tourSnapshot, activePersona]);

  const deliverMessage = useCallback(
    async (
      convId: string,
      item: OutboxItem,
      token: string,
      forceSummary = false,
      currentDraft: DraftFields | null = null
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
            currentDraft: currentDraft || undefined,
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
        if (typeof turn.questionsAsked === "number") {
          setQuestionsAsked(turn.questionsAsked);
        }
        if (typeof turn.maxQuestions === "number") {
          setMaxQuestions(turn.maxQuestions);
        }
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: turn.message,
            intent: typeof turn.intent === "string" ? turn.intent : undefined,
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
          setIsEditingReview(false);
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
    // Preserve any inline edits when requesting an AI correction from Review mode
    const draftSnapshot = phase === "review" ? draft : null;
    if (phase === "review") {
      setReviewOpen(false);
      setIsEditingReview(false);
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
      draft: draftSnapshot,
    });
    void deliverMessage(
      conversationId,
      item,
      submissionToken,
      forceSummary,
      draftSnapshot
    );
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
        isProductPreview
          ? "Reset this preview chat? You will start a fresh test conversation."
          : "Start a new request? This draft conversation stays saved in history, but you will begin a fresh discovery chat."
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

  async function handleCopyDraftBrief() {
    if (!draft) return;
    const lines = [
      `Feature Request Draft: ${draft.title || "Untitled"}`,
      `Department: ${draft.department || activePersona.team}`,
      "",
    ];
    for (const field of FORM_FIELDS) {
      const val = draft[field.key]?.trim();
      if (!val || field.key === "title" || field.key === "department") continue;
      lines.push(`${field.label}: ${val}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 1800);
    } catch {
      setCopiedBrief(false);
    }
  }

  async function handleSubmitReview(e: FormEvent) {
    e.preventDefault();
    if (isProductPreview) return;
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
      setIsEditingReview(false);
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
      void deliverMessage(conversationId, outbox, submissionToken, false, draft);
    }
  }

  const hasSubstantiveProgress =
    questionsAsked > 0 ||
    phase === "review" ||
    phase === "submitting" ||
    phase === "submitted" ||
    Boolean(draft);
  const workflowSteps = isProductPreview
    ? PM_PREVIEW_WORKFLOW_STEPS
    : WORKFLOW_STEPS;
  const activeWorkflowStep =
    phase === "submitted" && !isProductPreview
      ? 4
      : phase === "review" || phase === "submitting" || (reviewOpen && Boolean(draft))
        ? 3
        : hasSubstantiveProgress
          ? 2
          : 1;
  const composerOpen = phase === "chatting" || phase === "review";

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] ${
        tourSnapshot?.embedded ? "h-[545px]" : "h-[calc(100dvh-165px)] min-h-[520px]"
      }`}
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      {/* Assistant Header & 4-Step Workflow */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm">
              <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                AI Feature Request Assistant
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor:
                      aiMode !== "local_fallback"
                        ? "var(--committed-text)"
                        : "var(--amber-text)",
                  }}
                />
                <span
                  className="truncate"
                  title={
                    aiMode !== "local_fallback"
                      ? `Connected to live LLM (${aiLabel} · ${aiModel})`
                      : "No AI provider key configured; running offline rule-based fallback. Set NEON_AI_GATEWAY_TOKEN/BASE_URL, GEMINI_API_KEY, OPENROUTER_API_KEY, or OPENAI_API_KEY."
                  }
                >
                  {aiMode !== "local_fallback"
                    ? `Live AI · ${aiLabel} (${aiModel})`
                    : "Offline fallback · Configure an AI API key for full intelligence"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {phase === "chatting" && questionsAsked > 0 && (
              <span className="inline-flex h-7 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                Follow-up {Math.min(questionsAsked, maxQuestions)} of {maxQuestions} max
              </span>
            )}

            {questionsAsked > 0 && phase === "chatting" && (
              <button
                type="button"
                onClick={() =>
                  sendTextDirect(
                    "Generate the feature request now with what I've shared so far.",
                    true
                  )
                }
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">
                  {isProductPreview ? "Preview draft now" : "Generate draft now"}
                </span>
                <span className="md:hidden">Draft</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNewRequestClick}
              disabled={phase === "loading" || phase === "sending"}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              {isProductPreview ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Reset preview</span>
                </>
              ) : (
                <>
                  <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">New request</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Workflow Indicator */}
        <ol
          aria-label="Feature request workflow"
          className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1.5 sm:flex-nowrap sm:gap-2"
        >
          {workflowSteps.map((step, idx) => {
            const done = activeWorkflowStep > step.id;
            const current = activeWorkflowStep === step.id;
            return (
              <li
                key={step.id}
                className="flex items-center gap-1.5 sm:flex-1 sm:last:flex-none"
              >
                <span
                  aria-current={current ? "step" : undefined}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    done
                      ? "border-[var(--committed-border)] bg-[var(--committed-bg)] text-[var(--committed-text)]"
                      : current
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                  }`}
                >
                  {done ? (
                    <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <span className="font-mono text-[10px]">{step.id}</span>
                  )}
                  <span>{step.label}</span>
                </span>
                {idx < workflowSteps.length - 1 && (
                  <span
                    className={`hidden h-px flex-1 sm:block ${
                      done ? "bg-[var(--committed-border)]" : "bg-[var(--border-hairline)]"
                    }`}
                    aria-hidden="true"
                  />
                )}
              </li>
            );
          })}
        </ol>

        {isProductPreview && !previewBannerDismissed && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs leading-[18px]">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 text-[var(--text-primary)]">
              <span className="font-semibold text-[var(--accent-text)]">
                Department Intake Tool — Preview Mode:
              </span>{" "}
              Ops, Logistics, Finance, BD, and HR use this assistant to turn
              ideas into structured feature requests. Product Managers triage
              requests rather than submitting them — use this sandbox to test
              the intake experience or copy a draft brief to hand off to a
              department requester.
            </div>
            <button
              type="button"
              onClick={() => setPreviewBannerDismissed(true)}
              aria-label="Close preview notice"
              title="Close notice"
              className="-mr-1 -mt-0.5 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--accent-text)]/80 transition-colors hover:bg-[var(--accent-border)]/30 hover:text-[var(--accent-text)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Chat Stream */}
      <div
        ref={chatScrollRef}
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
                  <ChatMarkdownMessage
                    text={msg.text}
                    variant={isUser ? "user" : "ai"}
                    highlightMentions={false}
                  />
                </div>
                {isUser && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                )}
              </div>

              {/* Related / Similar Existing Requests & Status Cards */}
              {!isUser &&
                msg.similarRequests &&
                msg.similarRequests.length > 0 && (() => {
                  const isStatusList = msg.intent === "status_update";
                  const isAllTeams =
                    activePersona.role === "product" ||
                    activePersona.role === "stakeholder";
                  const headerTitle = isStatusList
                    ? isAllTeams
                      ? "Requests in Vitara"
                      : activePersona.team && activePersona.team !== "Not stated"
                        ? `${activePersona.team} requests in Vitara`
                        : "Your requests in Vitara"
                    : "Related requests already in Vitara";
                  const countLabel = isStatusList
                    ? `${msg.similarRequests.length} request${msg.similarRequests.length === 1 ? "" : "s"}`
                    : `${msg.similarRequests.length} match${msg.similarRequests.length === 1 ? "" : "es"}`;

                  return (
                    <div className="pl-9">
                      <div className="max-w-2xl overflow-hidden rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/50">
                        <div className="flex items-center justify-between border-b border-[var(--accent-border)]/60 px-3.5 py-2 text-[11px] font-semibold text-[var(--accent-text)]">
                          <span>{headerTitle}</span>
                          <span className="font-mono text-[10px] opacity-80">
                            {countLabel}
                          </span>
                        </div>
                        <div className="divide-y divide-[var(--border-hairline)] bg-[var(--bg-surface)]">
                          {msg.similarRequests.map((match) => (
                            <div
                              key={match.id}
                              className="flex flex-wrap items-start justify-between gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-row-hover)] sm:flex-nowrap sm:items-center"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-[11px] font-semibold text-[var(--accent-text)]">
                                    {match.id}
                                  </span>
                                  <span
                                    className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                                    style={stageBadgeStyleFor(match.stage)}
                                  >
                                    {match.stage}
                                  </span>
                                  {match.timingSummary && (
                                    <span className="text-[10.5px] text-[var(--text-muted)]">
                                      {match.timingSummary}
                                    </span>
                                  )}
                                  {(match.pendingFollowUpCount ?? 0) > 0 && (
                                    <span
                                      className="rounded-full border px-1.5 py-0.5 text-[10px] font-semibold"
                                      style={{
                                        backgroundColor: "var(--amber-bg)",
                                        borderColor: "var(--amber-border)",
                                        color: "var(--amber-text)",
                                      }}
                                    >
                                      Follow-up needed
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                                  {match.title}
                                </div>
                                {match.latestUpdateSummary && (
                                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-[16px] text-[var(--text-secondary)]">
                                    {match.latestUpdateSummary}
                                  </p>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenRequest(match.id, "overview")}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
                                >
                                  <span>Details</span>
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenRequest(match.id, "chat")}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 text-[11px] font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
                                >
                                  <span>Open Chat</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* Quick reply chips (comparison decisions, restart, and starter prompts) */}
              {isLatestAssistant &&
                msg.quickReplies &&
                msg.quickReplies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-9">
                    {msg.quickReplies.map((reply) => {
                      const isRestart = reply === "Start a new request";
                      return (
                        <button
                          key={reply}
                          type="button"
                          onClick={() =>
                            isRestart
                              ? void startNewConversation(activePersona)
                              : sendTextDirect(reply)
                          }
                          className="inline-flex h-8 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] shadow-xs transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
                        >
                          {reply}
                        </button>
                      );
                    })}
                  </div>
                )}

              {/* Starter chips on fresh greeting */}
              {isLatestAssistant &&
                i === 0 &&
                messages.length === 1 &&
                (!msg.quickReplies || msg.quickReplies.length === 0) &&
                !isProductPreview && (
                  <div className="flex flex-wrap gap-1.5 pl-9">
                    {[
                      "Check updates on my requests",
                      "What open requests need attention?",
                      "Request a new feature",
                    ].map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() =>
                          starter === "Request a new feature"
                            ? textareaRef.current?.focus()
                            : sendTextDirect(starter)
                        }
                        className="inline-flex h-8 cursor-pointer items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] shadow-xs transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
                      >
                        {starter}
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
                  Your conversation is saved. Contact your Vitara admin if
                  this keeps happening.
                </p>
              )}
              {chatError.retryable && (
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
              )}
            </div>
          </div>
        )}

        {/* Structured Review & Approval Card */}
        {reviewOpen && draft && phase !== "submitted" && (
          <div className="flex items-start gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <form
              onSubmit={handleSubmitReview}
              noValidate
              className="w-full max-w-4xl rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:p-5"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3.5">
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    {isProductPreview
                      ? isEditingReview
                        ? "Edit Preview Draft"
                        : "Preview Feature Request Draft"
                      : isEditingReview
                        ? "Edit Feature Request"
                        : "Review & Approve Feature Request"}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {isProductPreview
                      ? "Preview only — Product Managers cannot submit feature requests. Edit or copy this brief to share with a department requester."
                      : isEditingReview
                        ? "Update any section below, then make sure you review the form for accurate data before submitting the request."
                        : "This request has not been submitted yet. Make sure you review the form for accurate data before submitting the request."}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-medium">
                      Requester:{" "}
                      <span className="text-[var(--text-primary)]">
                        {draft.requester_name || activePersona.name}
                      </span>
                    </span>
                    <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-medium">
                      Department:{" "}
                      <span className="text-[var(--text-primary)]">
                        {activePersona.role !== "product" &&
                        activePersona.team !== "Product"
                          ? activePersona.team
                          : draft.department || activePersona.team}
                      </span>
                    </span>
                    {draft.related_request_id?.trim() && (
                      <span className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono font-semibold text-[var(--accent-text)]">
                        Connected to {draft.related_request_id.trim()}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className="shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                  style={
                    isProductPreview
                      ? {
                          backgroundColor: "var(--accent-soft)",
                          borderColor: "var(--accent-border)",
                          color: "var(--accent-text)",
                        }
                      : {
                          backgroundColor: "var(--amber-bg)",
                          borderColor: "var(--amber-border)",
                          color: "var(--amber-text)",
                        }
                  }
                >
                  {isProductPreview ? "Preview draft (PM)" : "Pending your approval"}
                </span>
              </div>

              {!isEditingReview ? (
                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(() => {
                      const visibleSections = REVIEW_SECTIONS.filter((section) => {
                        if (
                          section.key === "title" ||
                          section.key === "problem_statement"
                        ) {
                          return true;
                        }
                        const rawVal = draft[section.key]?.trim() ?? "";
                        if (section.key === "urgency") {
                          return (
                            resolvePriority(rawVal) !== "Not yet assigned" ||
                            rawVal.length > 0
                          );
                        }
                        return rawVal.length > 0;
                      });
                      const hiddenCount =
                        REVIEW_SECTIONS.length - visibleSections.length;

                      return (
                        <>
                          {visibleSections.map((section, idx) => {
                            const rawVal = draft[section.key]?.trim() ?? "";
                            const isUrgency = section.key === "urgency";
                            const isTargetDate = section.key === "target_date";
                            const resolvedPriority = isUrgency
                              ? resolvePriority(rawVal)
                              : "Not yet assigned";
                            const displayVal = isUrgency
                              ? resolvedPriority !== "Not yet assigned"
                                ? resolvedPriority
                                : rawVal || NOT_SPECIFIED
                              : isTargetDate &&
                                  /^\d{4}-\d{2}-\d{2}$/.test(rawVal)
                                ? formatShortDate(rawVal)
                                : rawVal || NOT_SPECIFIED;
                            const hasVal = rawVal.length > 0 || (isUrgency && resolvedPriority !== "Not yet assigned");
                            const urgencyNote =
                              isUrgency &&
                              rawVal &&
                              rawVal.toLowerCase() !==
                                resolvedPriority.toLowerCase()
                                ? rawVal
                                : "";
                            return (
                              <div
                                key={section.key}
                                className={`rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 p-3 ${
                                  section.fullWidth ? "sm:col-span-2" : ""
                                }`}
                              >
                                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                                  <span className="font-mono text-[10px] opacity-80">
                                    {idx + 1}.
                                  </span>
                                  <span>{section.label}</span>
                                </div>
                                <div
                                  className={`mt-1 whitespace-pre-line break-words text-xs leading-[19px] ${
                                    section.key === "title" && hasVal
                                      ? "font-display text-sm font-semibold text-[var(--text-primary)]"
                                      : hasVal
                                        ? "text-[var(--text-primary)]"
                                        : "italic text-[var(--text-muted)]"
                                  }`}
                                >
                                  {displayVal}
                                </div>
                                {urgencyNote && (
                                  <p className="mt-1 text-[11px] leading-[16px] text-[var(--text-secondary)]">
                                    {urgencyNote}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                          {hiddenCount > 0 && (
                            <p className="text-[11px] text-[var(--text-muted)] sm:col-span-2">
                              {hiddenCount} optional field
                              {hiddenCount === 1 ? "" : "s"} left blank (priority, target timeline, platform, notes, etc.) — click{" "}
                              <strong className="font-semibold text-[var(--text-secondary)]">
                                Edit Request
                              </strong>{" "}
                              below to fill any in.
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  {draft.open_questions?.trim() && (
                    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                        Open Questions
                      </div>
                      <div className="mt-1 whitespace-pre-line break-words text-xs leading-[19px] text-[var(--text-secondary)]">
                        {draft.open_questions.trim()}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {FORM_FIELDS.map((field) => {
                    const fullWidth =
                      field.long ||
                      field.key === "title" ||
                      field.key === "platform";
                    const isLockedTeam =
                      field.key === "department" &&
                      activePersona.role !== "product" &&
                      activePersona.team !== "Product";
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
                        {field.key === "urgency" ? (
                          <div className="space-y-1">
                            <select
                              id={`chat-rv-${field.key}`}
                              value={resolvePriority(draft.urgency)}
                              disabled={phase === "submitting"}
                              onChange={(e) => {
                                const selected = e.target.value as PriorityLevel;
                                handleDraftChange(
                                  "urgency",
                                  selected === "Not yet assigned" ? "" : selected
                                );
                              }}
                              className="h-9 w-full cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] disabled:opacity-60"
                            >
                              {PRIORITIES.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                            {draft.urgency.trim() &&
                              draft.urgency.trim().toLowerCase() !==
                                resolvePriority(draft.urgency).toLowerCase() && (
                                <p className="text-[11px] leading-[16px] text-[var(--text-muted)]">
                                  Requester note: {draft.urgency.trim()}
                                </p>
                              )}
                          </div>
                        ) : field.long ? (
                          <textarea
                            id={`chat-rv-${field.key}`}
                            rows={
                              field.key === "problem_statement" ||
                              field.key === "proposed_solution"
                                ? 3
                                : 2
                            }
                            maxLength={field.max}
                            placeholder={field.required ? "" : NOT_SPECIFIED}
                            value={draft[field.key]}
                            disabled={phase === "submitting"}
                            onChange={(e) =>
                              handleDraftChange(field.key, e.target.value)
                            }
                            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs leading-[18px] text-[var(--text-primary)] placeholder:italic placeholder:text-[var(--text-muted)] outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] disabled:opacity-60"
                          />
                        ) : (
                          <input
                            id={`chat-rv-${field.key}`}
                            type={field.key === "target_date" ? "date" : "text"}
                            maxLength={field.max}
                            placeholder={field.required ? "" : NOT_SPECIFIED}
                            value={isLockedTeam ? activePersona.team : draft[field.key]}
                            readOnly={isLockedTeam}
                            disabled={phase === "submitting"}
                            onChange={(e) =>
                              handleDraftChange(field.key, e.target.value)
                            }
                            className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--text-primary)] placeholder:italic placeholder:text-[var(--text-muted)] outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] read-only:cursor-not-allowed read-only:opacity-80 disabled:opacity-60"
                          />
                        )}
                        {isLockedTeam && (
                          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                            Scoped to your department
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
              )}

              {formError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-bg)] px-3.5 py-2.5 text-xs text-[var(--rose-text)]"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              {isProductPreview ? (
                <div
                  className="mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    borderColor: "var(--accent-border)",
                    color: "var(--accent-text)",
                  }}
                >
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Preview mode — submission is restricted to department requesters. Use Copy draft brief below to share this draft with a team member.
                  </span>
                </div>
              ) : (
                <div
                  className="mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--amber-bg)",
                    borderColor: "var(--amber-border)",
                    color: "var(--amber-text)",
                  }}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Make sure you review the form for accurate data before submitting the request.
                  </span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[var(--border-hairline)] pt-4">
                {isProductPreview ? (
                  <button
                    type="button"
                    onClick={() => void handleCopyDraftBrief()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    {copiedBrief ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Brief copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy draft brief</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={phase === "submitting"}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] shadow-sm transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {phase === "submitting"
                        ? "Submitting..."
                        : formError
                          ? "Retry Approve & Submit"
                          : "Approve & Submit"}
                    </span>
                  </button>
                )}
                {!isEditingReview ? (
                  <button
                    type="button"
                    disabled={phase === "submitting"}
                    onClick={() => {
                      setIsEditingReview(true);
                      setFormError(null);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-60"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Request</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={phase === "submitting"}
                    onClick={() => setIsEditingReview(false)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-60"
                  >
                    <span>Done editing</span>
                  </button>
                )}
              </div>

              {!isEditingReview && (
                <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
                  {isProductPreview
                    ? "Submission is restricted to department requesters — copy or edit this draft to preview the intake experience."
                    : "Want the AI to adjust something? Type your correction in the chat box below (e.g., “Change urgency to High and add Finance team to affected users”)."}
                </p>
              )}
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
                    ? isProductPreview
                      ? "Ask the AI to adjust any section, or copy the draft brief above..."
                      : "Ask the AI to adjust any section, or approve above..."
                    : phase === "loading"
                      ? "Loading..."
                      : isProductPreview
                        ? questionsAsked > 0
                          ? "Answer the follow-up as a department requester would to see how the draft builds..."
                          : "Try a sample department request to preview the intake flow (e.g., 'Ops needs bulk CSV export')..."
                        : questionsAsked > 0
                          ? "Explain in your own words — include who needs it, the problem today, and expected outcome..."
                          : "Describe what you need, who it's for, and what problem it solves..."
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
