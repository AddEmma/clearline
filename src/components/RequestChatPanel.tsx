"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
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
  RequestMessageRecord,
  RequestRecord,
} from "@/lib/types";

interface RequestChatPanelProps {
  request: RequestRecord;
  activePersona: Persona;
  onRequestMutated: (updated: RequestRecord) => void;
}

function renderMessageMarkdown(text: string): ReactNode[] {
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  lines.forEach((line, li) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    tokens.forEach((tok, ti) => {
      if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
        out.push(
          <strong key={`${li}-${ti}`} className="font-semibold">
            {tok.slice(2, -2)}
          </strong>
        );
      } else if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
        out.push(
          <em key={`${li}-${ti}`} className="italic opacity-90">
            {tok.slice(1, -1)}
          </em>
        );
      } else if (tok) {
        out.push(tok);
      }
    });
    if (li < lines.length - 1) out.push(<br key={`br-${li}`} />);
  });
  return out;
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiLabel, setAiLabel] = useState("Offline fallback");

  const [draftBody, setDraftBody] = useState("");
  const [actionRequired, setActionRequired] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [askingAi, setAskingAi] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const lastCountRef = useRef(0);

  const isProduct = activePersona.role === "product";
  const isReadOnly = activePersona.role === "stakeholder";
  const canUploadFiles = isOpenStatus(request.status) && !isReadOnly;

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
    if (messages.length > lastCountRef.current) {
      requestAnimationFrame(() => {
        scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      });
    }
    lastCountRef.current = messages.length;
  }, [messages.length]);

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
    if (isReadOnly || sending || askingAi) return;
    const trimmed = draftBody.trim();
    if (!trimmed && pendingFiles.length === 0 && !invokeAi) return;

    setError(null);
    if (invokeAi && !trimmed && pendingFiles.length === 0) {
      setAskingAi(true);
    } else {
      setSending(true);
    }

    try {
      let res: Response;
      if (pendingFiles.length > 0) {
        const fd = new FormData();
        fd.append("body", trimmed);
        fd.append("actionRequired", String(isProduct && actionRequired));
        fd.append("invokeAi", String(invokeAi));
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
              invokeAi,
            }),
          }
        );
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setError(data?.error || "Failed to send message.");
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
    } finally {
      setSending(false);
      setAskingAi(false);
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
              Use this group chat to ask follow-ups, share supporting documents, or mention{" "}
              <code className="rounded bg-[var(--bg-subtle)] px-1 font-mono text-[11px] text-[var(--accent-text)]">
                @ai
              </code>{" "}
              for an instant status summary.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isAi = msg.senderRole === "ai";
            const isEng = msg.senderRole === "engineering";
            const isMine = msg.senderId === activePersona.id;
            const bubbleStyle = isAi
              ? {
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent-border)",
                }
              : isEng
                ? {
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                  }
                : {
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-hairline)",
                  };

            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isMine && !isAi ? "flex-row-reverse" : ""}`}
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                    isAi
                      ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : isEng
                        ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                  }`}
                >
                  {isAi ? (
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : isEng ? (
                    <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </div>

                <div
                  className={`max-w-[85%] rounded-xl border px-3.5 py-2.5 text-xs leading-[18px] shadow-[var(--shadow-card)]`}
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

                  <p className="mt-1.5 whitespace-pre-line text-[var(--text-primary)]">
                    {renderMessageMarkdown(msg.body)}
                  </p>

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

          <textarea
            rows={2}
            maxLength={4000}
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending || askingAi}
            placeholder={
              isProduct
                ? "Reply to requester, request a document, or mention @ai..."
                : "Reply to follow-up, attach requested documents, or mention @ai..."
            }
            aria-label="Message in request group chat"
            className="w-full resize-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs leading-[18px] text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] disabled:opacity-60"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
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
                    disabled={sending || askingAi}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50"
                  >
                    <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Attach doc</span>
                  </button>
                </>
              )}

              {isProduct && (
                <button
                  type="button"
                  aria-pressed={actionRequired}
                  onClick={() => setActionRequired((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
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
              <button
                type="button"
                disabled={sending || askingAi}
                onClick={() => void handleSend(true)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] disabled:opacity-50"
              >
                {askingAi ? (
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
                  askingAi ||
                  (!draftBody.trim() && pendingFiles.length === 0)
                }
                onClick={() => void handleSend(false)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-[11px] font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45"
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
      )}
    </div>
  );
}
