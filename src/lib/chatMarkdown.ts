export type ChatMarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "kv_list"; items: Array<{ label: string; value: string }> }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "callout"; label: string; text: string }
  | { type: "paragraph"; text: string };

export type ChatInlineToken =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "code"; text: string }
  | { type: "mention"; text: string; isAi: boolean };

const HEADING_RE = /^(#{1,3})\s+(.+?)\s*$/;
const UL_RE = /^\s*(?:[-*•])\s+(.+?)\s*$/;
const OL_RE = /^\s*\d+\.\s+(.+?)\s*$/;
const KV_BULLET_RE = /^\*\*([^*]+?)\*\*\s*:?\s+(.+)$/;
const KV_BULLET_COLON_INSIDE_RE = /^\*\*([^*]+?):\*\*\s*(.+)$/;
const CALLOUT_RE =
  /^\*\*(Next(?:\s+concrete|\s+recommended)?\s+step|Action\s+(?:needed|required)|Recommendation|Summary):?\*\*\s*:?\s*(.+)$/i;
const AI_TAG_RE = /^@(?:ai|vitara[\s_-]*ai|vitara|assistant)$/i;

function parseKvBullet(content: string): { label: string; value: string } | null {
  const insideMatch = KV_BULLET_COLON_INSIDE_RE.exec(content.trim());
  if (insideMatch) {
    const label = insideMatch[1].trim().replace(/:$/, "").trim();
    const value = insideMatch[2].trim();
    if (label && value) return { label, value };
  }
  const outerMatch = KV_BULLET_RE.exec(content.trim());
  if (outerMatch) {
    const label = outerMatch[1].trim().replace(/:$/, "").trim();
    const value = outerMatch[2].trim().replace(/^:\s*/, "").trim();
    if (label && value) return { label, value };
  }
  return null;
}

export function parseChatMarkdownBlocks(rawText: string): ChatMarkdownBlock[] {
  const text = String(rawText || "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const blocks: ChatMarkdownBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Headings
    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: Math.min(3, Math.max(1, headingMatch[1].length)) as 1 | 2 | 3,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // Unordered bullets (promotes 2+ consecutive **Key:** Value rows into a structured kv_list)
    if (UL_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = UL_RE.exec(lines[i]);
        if (!m) break;
        items.push(m[1].trim());
        i++;
      }

      const kvItems = items.map(parseKvBullet);
      if (kvItems.length >= 2 && kvItems.every((x) => x !== null)) {
        blocks.push({
          type: "kv_list",
          items: kvItems as Array<{ label: string; value: string }>,
        });
      } else {
        blocks.push({ type: "ul", items });
      }
      continue;
    }

    // Ordered list
    if (OL_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = OL_RE.exec(lines[i]);
        if (!m) break;
        items.push(m[1].trim());
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (may span consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i];
      const currentTrimmed = current.trim();
      if (
        !currentTrimmed ||
        HEADING_RE.test(currentTrimmed) ||
        UL_RE.test(current) ||
        OL_RE.test(current)
      ) {
        break;
      }
      paraLines.push(currentTrimmed);
      i++;
    }

    const combined = paraLines.join("\n").trim();
    if (!combined) continue;

    const calloutMatch = CALLOUT_RE.exec(combined);
    if (calloutMatch) {
      blocks.push({
        type: "callout",
        label: calloutMatch[1].trim().replace(/:$/, ""),
        text: calloutMatch[2].trim(),
      });
    } else {
      blocks.push({ type: "paragraph", text: combined });
    }
  }

  return blocks;
}

const INLINE_COMBINED_RE =
  /`([^`\n]+)`|\*\*([^*\n]+?)\*\*|(^|[\s(\[{"'])\*([^\s*\n](?:[^*\n]*?[^\s*\n])?)\*(?=$|[\s.,;:!?)\]}"'])|(@[a-zA-Z0-9._-]+)/g;

export function parseInlineTokens(
  text: string,
  options?: { allowMentions?: boolean }
): ChatInlineToken[] {
  const allowMentions = options?.allowMentions ?? true;
  const tokens: ChatInlineToken[] = [];
  let lastIndex = 0;

  INLINE_COMBINED_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = INLINE_COMBINED_RE.exec(text)) !== null) {
    const [full, codeContent, boldContent, italicLead, italicContent, mention] =
      match;
    const matchStart = match.index;

    if (matchStart > lastIndex) {
      tokens.push({ type: "text", text: text.slice(lastIndex, matchStart) });
    }

    if (codeContent !== undefined) {
      tokens.push({ type: "code", text: codeContent });
    } else if (boldContent !== undefined) {
      tokens.push({ type: "bold", text: boldContent });
    } else if (italicContent !== undefined) {
      if (italicLead) {
        tokens.push({ type: "text", text: italicLead });
      }
      tokens.push({ type: "italic", text: italicContent });
    } else if (mention !== undefined) {
      if (allowMentions && mention.length > 1) {
        tokens.push({
          type: "mention",
          text: mention,
          isAi: AI_TAG_RE.test(mention),
        });
      } else {
        tokens.push({ type: "text", text: mention });
      }
    } else {
      tokens.push({ type: "text", text: full });
    }

    lastIndex = matchStart + full.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: "text", text: text.slice(lastIndex) });
  }

  return tokens;
}
