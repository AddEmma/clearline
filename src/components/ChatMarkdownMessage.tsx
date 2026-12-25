"use client";

import type { ReactNode } from "react";
import {
  parseChatMarkdownBlocks,
  parseInlineTokens,
} from "@/lib/chatMarkdown";

interface ChatMarkdownMessageProps {
  text: string;
  variant?: "ai" | "user" | "default";
  highlightMentions?: boolean;
  className?: string;
}

function renderInline(
  text: string,
  variant: "ai" | "user" | "default",
  highlightMentions: boolean,
  keyPrefix: string
): ReactNode[] {
  const lines = text.split("\n");
  const out: ReactNode[] = [];

  lines.forEach((line, lineIdx) => {
    const tokens = parseInlineTokens(line, {
      allowMentions: highlightMentions,
    });

    tokens.forEach((tok, tokIdx) => {
      const key = `${keyPrefix}-${lineIdx}-${tokIdx}`;
      if (tok.type === "code") {
        out.push(
          <code
            key={key}
            className={
              variant === "user"
                ? "rounded bg-white/15 px-1 py-0.5 font-mono text-[0.9em]"
                : "rounded bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[0.9em] text-[var(--accent-text)]"
            }
          >
            {tok.text}
          </code>
        );
      } else if (tok.type === "bold") {
        out.push(
          <strong
            key={key}
            className={
              variant === "user"
                ? "font-semibold text-inherit"
                : "font-semibold text-[var(--text-primary)]"
            }
          >
            {renderInline(tok.text, variant, highlightMentions, `${key}-b`)}
          </strong>
        );
      } else if (tok.type === "italic") {
        out.push(
          <em key={key} className="italic opacity-90">
            {renderInline(tok.text, variant, highlightMentions, `${key}-i`)}
          </em>
        );
      } else if (tok.type === "mention") {
        out.push(
          <span
            key={key}
            className={
              variant === "user"
                ? "rounded bg-white/20 px-1 py-0.5 font-semibold"
                : tok.isAi
                  ? "rounded bg-[var(--accent-soft)] px-1 py-0.5 font-semibold text-[var(--accent-text)]"
                  : "rounded bg-indigo-500/10 px-1 py-0.5 font-semibold text-indigo-700 dark:text-indigo-300"
            }
          >
            {tok.text}
          </span>
        );
      } else if (tok.text) {
        out.push(tok.text);
      }
    });

    if (lineIdx < lines.length - 1) {
      out.push(<br key={`${keyPrefix}-br-${lineIdx}`} />);
    }
  });

  return out;
}

export function ChatMarkdownMessage({
  text,
  variant = "default",
  highlightMentions = true,
  className = "",
}: ChatMarkdownMessageProps) {
  const blocks = parseChatMarkdownBlocks(text);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-2 ${className}`}>
      {blocks.map((block, idx) => {
        const key = `blk-${idx}`;
        if (block.type === "heading") {
          return (
            <h4
              key={key}
              className={`font-semibold ${
                variant === "user"
                  ? "text-inherit"
                  : "text-[var(--text-primary)]"
              } ${block.level === 1 ? "text-[13.5px]" : "text-[12.5px]"}`}
            >
              {renderInline(block.text, variant, highlightMentions, key)}
            </h4>
          );
        }

        if (block.type === "kv_list") {
          return (
            <div
              key={key}
              className={
                variant === "user"
                  ? "my-1.5 divide-y divide-white/15 overflow-hidden rounded-lg border border-white/20 bg-white/10"
                  : "my-1.5 divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95"
              }
            >
              {block.items.map((item, rowIdx) => (
                <div
                  key={`${key}-kv-${rowIdx}`}
                  className="grid grid-cols-1 gap-0.5 px-3 py-1.5 sm:grid-cols-[138px_1fr] sm:gap-3"
                >
                  <div
                    className={
                      variant === "user"
                        ? "text-[11px] font-semibold text-white/85"
                        : "text-[11px] font-semibold text-[var(--text-muted)]"
                    }
                  >
                    {item.label}
                  </div>
                  <div
                    className={
                      variant === "user"
                        ? "text-[12px] leading-[18px] text-white"
                        : "text-[12px] leading-[18px] text-[var(--text-primary)]"
                    }
                  >
                    {renderInline(
                      item.value,
                      variant,
                      highlightMentions,
                      `${key}-kv-${rowIdx}`
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={key} className="space-y-1 pl-0.5">
              {block.items.map((item, itemIdx) => (
                <li key={`${key}-ul-${itemIdx}`} className="flex items-start gap-2">
                  <span
                    className={
                      variant === "user"
                        ? "mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-white/80"
                        : "mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                    }
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    {renderInline(
                      item,
                      variant,
                      highlightMentions,
                      `${key}-ul-${itemIdx}`
                    )}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol key={key} className="space-y-1 pl-0.5">
              {block.items.map((item, itemIdx) => (
                <li key={`${key}-ol-${itemIdx}`} className="flex items-start gap-2">
                  <span
                    className={
                      variant === "user"
                        ? "min-w-[16px] shrink-0 text-[11px] font-semibold tabular-nums text-white/85"
                        : "min-w-[16px] shrink-0 text-[11px] font-semibold tabular-nums text-[var(--accent-text)]"
                    }
                  >
                    {itemIdx + 1}.
                  </span>
                  <span className="min-w-0 flex-1">
                    {renderInline(
                      item,
                      variant,
                      highlightMentions,
                      `${key}-ol-${itemIdx}`
                    )}
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === "callout") {
          return (
            <div
              key={key}
              className={
                variant === "user"
                  ? "my-1.5 rounded-lg border border-white/25 border-l-[3px] border-l-white bg-white/10 px-3 py-2"
                  : "my-1.5 rounded-lg border border-[var(--accent-border)] border-l-[3px] border-l-[var(--accent)] bg-[var(--bg-surface)]/95 px-3 py-2"
              }
            >
              <span
                className={
                  variant === "user"
                    ? "font-semibold text-white"
                    : "font-semibold text-[var(--accent-text)]"
                }
              >
                {block.label}:{" "}
              </span>
              <span>
                {renderInline(
                  block.text,
                  variant,
                  highlightMentions,
                  `${key}-co`
                )}
              </span>
            </div>
          );
        }

        return (
          <p key={key} className="break-words">
            {renderInline(block.text, variant, highlightMentions, key)}
          </p>
        );
      })}
    </div>
  );
}
