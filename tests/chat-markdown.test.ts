import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseChatMarkdownBlocks,
  parseInlineTokens,
} from "../src/lib/chatMarkdown.ts";

describe("Chat Markdown parser", () => {
  it("parses Gemini L14 structured status bullets into kv_list and callout without stray asterisks", () => {
    const sample = [
      "Hello Rashida,",
      "",
      "Here is the current status for **L14 (Auto-match weekly stock counts with finance spreadsheets)**:",
      "",
      "* **Stage / Status:** Planned (Planned)",
      "* **Priority:** High",
      "* **Timing:** Estimate: 18 Jan 2027 – 29 Jan 2027",
      "* **Latest Update:** Moved from late November to late January so the urgent daily delivery alert (O6) could ship first.",
      "* **Documents & Follow-ups:** There are no open follow-ups or pending documents at this time.",
      "",
      "**Next concrete step:** The request remains scheduled in the planned queue ahead of its target timing window. No further action is needed from your side right now.",
    ].join("\n");

    const blocks = parseChatMarkdownBlocks(sample);
    assert.equal(blocks[0]?.type, "paragraph");
    assert.equal(blocks[1]?.type, "paragraph");
    assert.equal(blocks[2]?.type, "kv_list");
    if (blocks[2]?.type === "kv_list") {
      assert.equal(blocks[2].items.length, 5);
      assert.deepEqual(blocks[2].items[0], {
        label: "Stage / Status",
        value: "Planned (Planned)",
      });
      assert.deepEqual(blocks[2].items[1], {
        label: "Priority",
        value: "High",
      });
      assert.ok(blocks[2].items.every((item) => !item.label.includes("*") && !item.value.includes("*")));
    }

    assert.equal(blocks[3]?.type, "callout");
    if (blocks[3]?.type === "callout") {
      assert.equal(blocks[3].label, "Next concrete step");
      assert.ok(blocks[3].text.startsWith("The request remains scheduled"));
    }
  });

  it("parses regular unordered and ordered lists cleanly", () => {
    const blocks = parseChatMarkdownBlocks(
      "* First note\n* Second note\n\n1. Step one\n2. Step two"
    );
    assert.equal(blocks.length, 2);
    assert.deepEqual(blocks[0], {
      type: "ul",
      items: ["First note", "Second note"],
    });
    assert.deepEqual(blocks[1], {
      type: "ol",
      items: ["Step one", "Step two"],
    });
  });

  it("parses @mentions and ignores stray asterisks in inline text", () => {
    const tokens = parseInlineTokens(
      "Ping @VitaraAI and @Engineering for 5 * 3 = 15 with `Stage / Status:*` *ok*."
    );
    const mentions = tokens.filter((t) => t.type === "mention");
    assert.deepEqual(mentions, [
      { type: "mention", text: "@VitaraAI", isAi: true },
      { type: "mention", text: "@Engineering", isAi: false },
    ]);
    assert.ok(tokens.some((t) => t.type === "code" && t.text === "Stage / Status:*"));
    assert.ok(tokens.some((t) => t.type === "italic" && t.text === "ok"));
    assert.ok(!tokens.some((t) => t.type === "italic" && t.text.includes("3 = 15")));

    const stray = parseInlineTokens("Stage / Status:* Planned");
    assert.ok(!stray.some((t) => t.type === "italic"));
  });
});
