"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  AlertCircle,
  AtSign,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Loader2,
  Paperclip,
  Send,
  Sparkles,
  User,
  Wrench,
  X,
} from "lucide-react";
import { ChatMarkdownMessage } from "@/components/ChatMarkdownMessage";
import {
  ATTACHMENT_ACCEPT_ATTR,
  INLINE_SAFE_MIME_TYPES,
  MAX_ATTACHMENTS_PER_REQUEST,
  MAX_ATTACHMENT_BYTES,
  formatFileSize,
  isAllowedAttachment,
} from "@/lib/attachments";
import { formatShortDate, isOpenStatus } from "@/lib/rules";
import type {
  Persona,
  RequestChatParticipant,
  RequestMessageRecord,
  RequestRecord,
} from "@/lib/types";

interface RequestChatPanelProps {
  request: RequestRecord;
  activePersona: Persona;
  onRequestMutated: (updated: RequestRecord) => void;
}

const AI_MENTION_RE = /@(?:ai|vitara[\s_-]*ai|vitara|assistant)\b/i;
const MENTION_TRIGGER_RE = /(?:^|\s)@([a-zA-Z0-9._-]*)$/;

function toFallbackMentionHandle(name: string): string {
  const cleaned = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  return cleaned.slice(0, 32) || "User";
}

function isSamePersona(
  entryId: string,
  entryLabel: string,
  persona: { id: string; name: string }
): boolean {
  if (entryId === "vitara-ai" || entryId === "team-engineering") return false;
  if (entryId === persona.id) return true;
  if (entryId.replace(/^demo-/, "") === persona.id.replace(/^demo-/, "")) {
    return true;
  }
  const normalizedLabel = entryLabel.trim().toLowerCase();
  const normalizedPersona = persona.name.trim().toLowerCase();
  return Boolean(normalizedLabel && normalizedPersona && normalizedLabel === normalizedPersona);
}

function formatMessageTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return formatShortDate(iso);
  const time = dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return `${formatShortDate(iso)} · ${time}`;
}

export function RequestChatPanel({
  request,
  activePersona,
  onRequestMutated,
}: RequestChatPanelProps) {
  const [messages, setMessages] = useState<RequestMessageRecord[]>([]);
  const [participants, setParticipants] = useState<RequestChatParticipant[]>(() =>
    [
      {
        id: "vitara-ai",
        mention: "VitaraAI",
        label: "Vitara AI",
        subtitle: "AI Assistant · instant reply",
        role: "ai" as const,
      },
      {
        id: "team-engineering",
        mention: "Engineering",
        label: "Engineering / Product",
        subtitle: "Product & Engineering team",
        role: "engineering" as const,
      },
      {
        id: request.requesterId,
        mention: toFallbackMentionHandle(request.requesterName),
        label: request.requesterName,
        subtitle: `${request.team} Requester`,
        role: "requester" as const,
      },
    ].filter((p) => !isSamePersona(p.id, p.label, activePersona))
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiLabel, setAiLabel] = useState("Offline fallback");

  const [draftBody, setDraftBody] = useState("");
  const [actionRequired, setActionRequired] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [mentionQuery, setMentionQuery] = useState<{
    start: number;
    end: number;
    query: string;
  } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const lastCountRef = useRef(0);

  const isProduct = activePersona.role === "product";
  const isReadOnly = activePersona.role === "stakeholder";
  const canUploadFiles = isOpenStatus(request.status) && !isReadOnly;

  const filteredParticipants = useMemo(() => {
    if (!mentionQuery) return [];
    const available = participants.filter(
      (p) => !isSamePersona(p.id, p.label, activePersona)
    );
    const q = mentionQuery.query.trim().toLowerCase();
    if (!q) return available;
    return available.filter((p) => {
      if (p.role === "ai" && "ai".startsWith(q)) return true;
      return (
        p.mention.toLowerCase().includes(q) ||
        p.label.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
      );
    });
  }, [mentionQuery, participants, activePersona]);

  const mentionOpen = mentionQuery !== null && filteredParticipants.length > 0;

  const updateMentionState = useCallback(
    (value: string, cursorPos: number | null | undefined) => {
      if (typeof cursorPos !== "number" || cursorPos < 0) {
        setMentionQuery(null);
        return;
      }
      const before = value.slice(0, cursorPos);
      const match = MENTION_TRIGGER_RE.exec(before);
      if (!match) {
        setMentionQuery(null);
        return;
      }
      const query = match[1] ?? "";
      const start = cursorPos - query.length - 1;
      setMentionQuery((prev) => {
        if (!prev || prev.query !== query || prev.start !== start) {
          setMentionIndex(0);
        }
        return { start, end: cursorPos, query };
      });
    },
    []
  );

  const insertMention = useCallback(
    (participant: RequestChatParticipant) => {
      if (!mentionQuery) return;
      const replacement = `@${participant.mention} `;
      const nextValue =
        draftBody.slice(0, mentionQuery.start) +
        replacement +
        draftBody.slice(mentionQuery.end);
      const nextCursor = mentionQuery.start + replacement.length;
      setDraftBody(nextValue);
      setMentionQuery(null);
      setMentionIndex(0);
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      });
    },
    [draftBody, mentionQuery]
  );

  const handleCopyMessage = useCallback(async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      window.setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msgId ? null : prev));
      }, 1800);
    } catch {
      // ignore clipboard errors in restricted browsers
    }
  }, []);

  const handleInsertAtTag = useCallback(() => {
    const el = textareaRef.current;
    const cursor = el?.selectionStart ?? draftBody.length;
    const before = draftBody.slice(0, cursor);
    const after = draftBody.slice(cursor);
    const needsSpace = before.length > 0 && !/\s$/.test(before);
    const insert = `${needsSpace ? " " : ""}@`;
    const nextValue = before + insert + after;
    const nextCursor = cursor + insert.length;
    setDraftBody(nextValue);
    updateMentionState(nextValue, nextCursor);
    requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(nextCursor, nextCursor);
    });
  }, [draftBody, updateMentionState]);

  const loadMessages = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch(
          `/api/requests/${encodeURIComponent(request.id)}/messages`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) {
          if (!silent) setError(data?.error || "Could not load group chat.");
          return;
        }
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        if (Array.isArray(data.participants) && data.participants.length > 0) {
          setParticipants(data.participants as RequestChatParticipant[]);
        }
        setAiConfigured(Boolean(data.aiConfigured));
        if (data.aiLabel) setAiLabel(String(data.aiLabel));
        if (!silent) setError(null);
      } catch {
        if (!silent) setError("Network error while loading group chat.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [request.id]
  );

  useEffect(() => {
    void loadMessages(false);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadMessages(true);
      }
    }, 8000);
    return () => window.clearInterval(interval);
  }, [loadMessages]);

  useEffect(() => {
    if (messages.length > lastCountRef.current || aiThinking) {
      requestAnimationFrame(() => {
        scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      });
    }
    lastCountRef.current = messages.length;
  }, [messages.length, aiThinking]);

  const handleFilePick = (fileList: FileList | null) => {
    if (!fileList) return;
    setError(null);
    const next = [...pendingFiles];
    for (const file of Array.from(fileList)) {
      if (request.attachments.length + next.length >= MAX_ATTACHMENTS_PER_REQUEST) {
        setError(`Maximum ${MAX_ATTACHMENTS_PER_REQUEST} files allowed per request.`);
        break;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setError(`"${file.name}" exceeds the 5 MB limit.`);
        continue;
      }
      if (!isAllowedAttachment(file.name, file.type)) {
        setError(
          `File type not allowed for "${file.name}". Allowed: PNG, JPG, WebP, PDF, Excel, CSV, Word, or TXT.`
        );
        continue;
      }
      next.push(file);
    }
    setPendingFiles(next);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSend = async (invokeAi = false) => {
    if (isReadOnly || sending || aiThinking) return;
    const trimmed = draftBody.trim();
    const hasUserPayload = Boolean(trimmed || pendingFiles.length > 0);
    if (!hasUserPayload && !invokeAi) return;

    const wantsAi = invokeAi || AI_MENTION_RE.test(trimmed);
    setError(null);
    setMentionQuery(null);

    // Step 1: Save & render the user's own message immediately (skipAi: true)
    if (hasUserPayload) {
      setSending(true);
      try {
        let res: Response;
        if (pendingFiles.length > 0) {
          const fd = new FormData();
          fd.append("body", trimmed);
          fd.append("actionRequired", String(isProduct && actionRequired));
          fd.append("invokeAi", "false");
          fd.append("skipAi", "true");
          for (const f of pendingFiles) {
            fd.append("files", f);
          }
          res = await fetch(
            `/api/requests/${encodeURIComponent(request.id)}/messages`,
            { method: "POST", body: fd }
          );
        } else {
          res = await fetch(
            `/api/requests/${encodeURIComponent(request.id)}/messages`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                body: trimmed,
                actionRequired: isProduct && actionRequired,
                invokeAi: false,
                skipAi: true,
              }),
            }
          );
        }

        const data = await res.json().catch(() => null);
        if (!res.ok || !data) {
          setError(data?.error || "Failed to send message.");
          setSending(false);
          return;
        }

        setMessages(Array.isArray(data.messages) ? data.messages : []);
        setDraftBody("");
        setPendingFiles([]);
        setActionRequired(false);
        if (data.request) {
          onRequestMutated(data.request as RequestRecord);
        }
      } catch {
        setError("Network error while sending message.");
        setSending(false);
        return;
      } finally {
        setSending(false);
      }
    }

    // Step 2: If Vitara AI was tagged or "Ask AI" clicked, generate AI reply non-blockingly
    if (wantsAi) {
      setAiThinking(true);
      try {
        const aiRes = await fetch(
          `/api/requests/${encodeURIComponent(request.id)}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              body: "",
              invokeAi: true,
              triggerMessage: trimmed,
            }),
          }
        );
        const aiData = await aiRes.json().catch(() => null);
        if (!aiRes.ok || !aiData) {
          setError(aiData?.error || "Vitara AI could not reply right now.");
          return;
        }
        setMessages(Array.isArray(aiData.messages) ? aiData.messages : []);
        if (aiData.request) {
          onRequestMutated(aiData.request as RequestRecord);
        }
      } catch {
        setError("Network error while waiting for Vitara AI.");
      } finally {
        setAiThinking(false);
      }
    }
  };

  const handleToggleResolve = async (msg: RequestMessageRecord) => {
    if (!isProduct) return;
    setError(null);
    try {
      const res = await fetch(
        `/api/requests/${encodeURIComponent(request.id)}/messages`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messageId: msg.id,
            resolved: !msg.resolvedAt,
          }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setError(data?.error || "Could not update follow-up status.");
        return;
      }
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      if (data.request) {
        onRequestMutated(data.request as RequestRecord);
      }
    } catch {
      setError("Network error while updating follow-up status.");
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionIndex((idx) => (idx + 1) % filteredParticipants.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionIndex(
          (idx) =>
            (idx - 1 + filteredParticipants.length) %
            filteredParticipants.length
        );
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const selected =
          filteredParticipants[mentionIndex] ?? filteredParticipants[0];
        if (selected) insertMention(selected);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMentionQuery(null);
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend(false);
    }
  };

  const openFollowUps = messages.filter((m) => m.actionRequired && !m.resolvedAt);

  return (
    <div className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
      {/* Tripartite Participants Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-semibold text-[var(--text-primary)]">
            Group Chat
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-secondary)]">
            <User className="h-3 w-3" aria-hidden="true" />
            <span>{request.requesterName}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
            <Wrench className="h-3 w-3" aria-hidden="true" />
            <span>Engineering / Product</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent-text)]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Vitara AI</span>
          </span>
        </div>
        <span
          className="text-[10.5px] text-[var(--text-muted)]"
          title={
            aiConfigured
              ? `Live AI via ${aiLabel}`
              : "Offline fallback — configure an AI provider key for full conversational replies"
          }
        >
          {aiConfigured ? `AI: ${aiLabel}` : "AI: Offline fallback"}
        </span>
      </div>

      {/* Pending Follow-Up Banner */}
      {openFollowUps.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-xs"
          style={{
            backgroundColor: "var(--amber-bg)",
            borderColor: "var(--amber-border)",
            color: "var(--amber-text)",
          }}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            <strong>
              {openFollowUps.length}{" "}
              {openFollowUps.length === 1 ? "follow-up" : "follow-ups"} awaiting
              requester response
            </strong>{" "}
            — reply below with details or attach required documents to resolve.
          </span>
        </div>
      )}

      {/* Messages Stream */}
      <div className="max-h-[420px] min-h-[220px] space-y-3 overflow-y-auto overscroll-contain p-4">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Loading group chat...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center text-xs leading-[18px] text-[var(--text-muted)]">
            <p className="font-medium text-[var(--text-secondary)]">
              No messages on {request.id} yet.
            </p>
            <p className="mt-1">
              Use this group chat to ask follow-ups, share supporting documents, or type{" "}
              <code className="rounded bg-[var(--bg-subtle)] px-1 font-mono text-[11px] text-[var(--accent-text)]">
                @
              </code>{" "}
              to tag Vitara AI or a teammate.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isAi = msg.senderRole === "ai";
            const isEng = msg.senderRole === "engineering";
            const isMine = msg.senderId === activePersona.id;
            const bubbleStyle = isEng
              ? {
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-strong)",
                }
              : {
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-hairline)",
                };

            if (isAi) {
              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>

                  <div className="w-full max-w-[92%] overflow-hidden rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/55 shadow-[var(--shadow-card)]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--accent-border)]/60 bg-[var(--accent-soft)] px-3.5 py-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {msg.senderName}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--bg-surface)]/80 px-2 py-0.5 text-[10px] font-medium text-[var(--accent-text)]">
                          AI Assistant
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(msg.id, msg.body)}
                          aria-label="Copy AI reply"
                          title={copiedMsgId === msg.id ? "Copied" : "Copy reply"}
                          className="inline-flex h-6 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--bg-surface)]/80 px-2 text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="px-3.5 py-3 text-[12.5px] leading-[19.5px] text-[var(--text-primary)]">
                      <ChatMarkdownMessage
                        text={msg.body}
                        variant="ai"
                        highlightMentions
                      />
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isMine ? "flex-row-reverse" : ""}`}
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                    isEng
                      ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                  }`}
                >
                  {isEng ? (
                    <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </div>

                <div
                  className="max-w-[85%] rounded-xl border px-3.5 py-2.5 text-xs leading-[18px] shadow-[var(--shadow-card)]"
                  style={bubbleStyle}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {msg.senderName}
                    </span>
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">
                      {msg.senderLabel}
                    </span>
                    {msg.actionRequired && !msg.resolvedAt && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: "var(--amber-bg)",
                          borderColor: "var(--amber-border)",
                          color: "var(--amber-text)",
                        }}
                      >
                        Follow-up requested
                      </span>
                    )}
                    {msg.actionRequired && msg.resolvedAt && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--committed-bg)",
                          borderColor: "var(--committed-border)",
                          color: "var(--committed-text)",
                        }}
                      >
                        <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                        Resolved
                      </span>
                    )}
                    {msg.messageType === "follow_up_response" && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--committed-bg)",
                          borderColor: "var(--committed-border)",
                          color: "var(--committed-text)",
                        }}
                      >
                        Follow-up response
                      </span>
                    )}
                    <span className="ml-auto text-[10px] tabular-nums text-[var(--text-muted)]">
                      {formatMessageTime(msg.createdAt)}
                    </span>
                  </div>

                  <div className="mt-1.5 text-[var(--text-primary)]">
                    <ChatMarkdownMessage
                      text={msg.body}
                      variant="default"
                      highlightMentions
                    />
                  </div>

                  {msg.attachments && msg.attachments.length > 0 && (
                    <ul className="mt-2.5 space-y-1.5">
                      {msg.attachments.map((att) => {
                        const baseHref = `/api/requests/${encodeURIComponent(request.id)}/attachments/${encodeURIComponent(att.id)}`;
                        const isImage = INLINE_SAFE_MIME_TYPES.has(
                          (att.mimeType || "").toLowerCase()
                        );
                        return (
                          <li
                            key={att.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              {isImage ? (
                                <a
                                  href={`${baseHref}?inline=1`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-7 w-7 shrink-0 overflow-hidden rounded border border-[var(--border-hairline)]"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={`${baseHref}?inline=1`}
                                    alt={att.fileName}
                                    className="h-full w-full object-cover"
                                  />
                                </a>
                              ) : (
                                <FileText
                                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                                  {att.fileName}
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)]">
                                  {formatFileSize(att.sizeBytes)}
                                </div>
                              </div>
                            </div>
                            <a
                              href={baseHref}
                              download={att.fileName}
                              className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[10.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                            >
                              <Download className="h-3 w-3" aria-hidden="true" />
                              <span>Download</span>
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {isProduct && msg.actionRequired && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleResolve(msg)}
                        className="text-[10.5px] font-semibold text-[var(--accent-text)] hover:underline"
                      >
                        {msg.resolvedAt ? "Reopen follow-up" : "Mark resolved"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        {aiThinking && (
          <div className="flex items-start gap-2.5" aria-live="polite">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div
              className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs text-[var(--text-secondary)] shadow-[var(--shadow-card)]"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent-border)",
              }}
            >
              <Loader2
                className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]"
                aria-hidden="true"
              />
              <span>Vitara AI is reviewing the thread and drafting a reply...</span>
            </div>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      {isReadOnly ? (
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-center text-[11px] text-[var(--text-muted)]">
          Read-only Stakeholder view — you can monitor the full conversation between Requester, Engineering, and Vitara AI.
        </div>
      ) : (
        <div className="space-y-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
          {error && (
            <div
              role="alert"
              className="rounded-lg border px-3 py-1.5 text-[11px]"
              style={{
                backgroundColor: "var(--rose-bg)",
                borderColor: "var(--rose-border)",
                color: "var(--rose-text)",
              }}
            >
              {error}
            </div>
          )}

          {pendingFiles.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {pendingFiles.map((f, idx) => (
                <span
                  key={`${f.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                >
                  <Paperclip className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                  <span className="max-w-[160px] truncate">{f.name}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {formatFileSize(f.size)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() =>
                      setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-[var(--text-muted)] hover:text-[var(--rose-text)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="relative">
            {mentionOpen && (
              <div
                role="listbox"
                aria-label="Mention a participant or Vitara AI"
                className="absolute bottom-full left-0 z-30 mb-1.5 max-h-56 w-full max-w-sm overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-lg"
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Tag someone or Vitara AI
                </div>
                {filteredParticipants.map((p, idx) => {
                  const active = idx === mentionIndex;
                  const isAi = p.role === "ai";
                  const isEng = p.role === "engineering";
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        insertMention(p);
                      }}
                      onMouseEnter={() => setMentionIndex(idx)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--text-primary)]"
                          : "hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                          isAi
                            ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                            : isEng
                              ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                              : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {isAi ? (
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                        ) : isEng ? (
                          <Wrench className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <User className="h-3 w-3" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[11.5px] font-semibold text-[var(--text-primary)]">
                            {p.label}
                          </span>
                          <span className="shrink-0 rounded bg-[var(--bg-subtle)] px-1 font-mono text-[10px] text-[var(--text-muted)]">
                            @{p.mention}
                          </span>
                        </div>
                        <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                          {p.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 transition-all focus-within:border-[var(--accent)] focus-within:bg-[var(--bg-surface)] focus-within:ring-2 focus-within:ring-[var(--accent-soft)]">
              <textarea
                ref={textareaRef}
                rows={2}
                maxLength={4000}
                value={draftBody}
                onChange={(e) => {
                  setDraftBody(e.target.value);
                  updateMentionState(e.target.value, e.target.selectionStart);
                }}
                onClick={(e) => {
                  updateMentionState(
                    e.currentTarget.value,
                    e.currentTarget.selectionStart
                  );
                }}
                onKeyUp={(e) => {
                  if (
                    e.key === "ArrowUp" ||
                    e.key === "ArrowDown" ||
                    e.key === "Enter" ||
                    e.key === "Tab" ||
                    e.key === "Escape"
                  ) {
                    return;
                  }
                  updateMentionState(
                    e.currentTarget.value,
                    e.currentTarget.selectionStart
                  );
                }}
                onKeyDown={handleKeyDown}
                disabled={sending}
                placeholder={
                  isProduct
                    ? "Reply, request a document, or type @ to tag Vitara AI or a person..."
                    : "Reply, attach docs, or type @ to tag Vitara AI or a teammate..."
                }
                aria-label="Message in request group chat"
                aria-expanded={mentionOpen}
                aria-haspopup="listbox"
                className="w-full resize-none bg-transparent px-3.5 pt-2.5 pb-1.5 text-[12.5px] leading-[19px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] disabled:opacity-60"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)]/70 px-2.5 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {canUploadFiles && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept={ATTACHMENT_ACCEPT_ATTR}
                        onChange={(e) => handleFilePick(e.target.files)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
                      >
                        <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Attach doc</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={sending}
                    onClick={handleInsertAtTag}
                    title="Tag Vitara AI or a teammate"
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
                  >
                    <AtSign className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tag</span>
                  </button>

                  {isProduct && (
                    <button
                      type="button"
                      aria-pressed={actionRequired}
                      onClick={() => setActionRequired((v) => !v)}
                      className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                        actionRequired
                          ? "border-[var(--amber-border)] bg-[var(--amber-bg)] font-semibold text-[var(--amber-text)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Request follow-up / doc</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {AI_MENTION_RE.test(draftBody) && (
                    <span className="hidden items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-text)] sm:inline-flex">
                      <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>Vitara AI tagged</span>
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={sending || aiThinking}
                    onClick={() => void handleSend(true)}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] disabled:opacity-50"
                  >
                    {aiThinking ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{draftBody.trim() ? "Send & Ask AI" : "Ask AI"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={
                      sending ||
                      aiThinking ||
                      (!draftBody.trim() && pendingFiles.length === 0)
                    }
                    onClick={() => void handleSend(false)}
                    className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-[11px] font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45"
                  >
                    {sending ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>Send</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
