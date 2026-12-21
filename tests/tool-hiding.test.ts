import { describe, expect, it } from "vitest";

import { appendToolFreeRequestPatch } from "../src/tool-hiding.js";

const TOOL_SOURCES = [
  {
    name: "bash",
    promptGuidelines: ["Prefer ripgrep for searches"],
  },
  {
    name: "read",
    promptGuidelines: ["Read files before editing them"],
  },
];

function systemMessage(overrides: Record<string, unknown> = {}) {
  return { role: "system", content: "", ...overrides };
}

describe("appendToolFreeRequestPatch", () => {
  it("inserts a temporary tool-free patch before the final message", () => {
    const messages = [
      systemMessage({
        sections: {
          tools:
            "<tools>\n- bash: run shell commands\n- read: read files\n\nAdditional tools may be available.\n</tools>",
          rules:
            "<rules>\n- Prefer ripgrep for searches\n- Read files before editing them\n- Be concise in your responses\n- Show file paths clearly when working with files\n</rules>",
          skills: "<skills>\n...\n</skills>",
          model: "<model>\nold\n</model>",
        },
        toolsAdded: [{ name: "bash" }, { name: "read" }],
        timestamp: 1,
      }),
      { role: "user", content: "do the work", timestamp: 2 },
    ];

    const result = appendToolFreeRequestPatch(messages, TOOL_SOURCES);
    expect(result).toBeDefined();
    expect(result).toHaveLength(3);
    expect(result![0]).toBe(messages[0]);
    expect(result![2]).toBe(messages[1]);

    const patch = result![1] as {
      role: string;
      sections?: Record<string, string | null>;
      toolsRemoved?: { name: string }[];
    };
    expect(patch.role).toBe("system");
    expect(patch.toolsRemoved).toEqual([{ name: "bash" }, { name: "read" }]);
    expect(patch.sections?.tools).toBe(
      "<tools>\n(none)\n\nAdditional tools may be available.\n</tools>",
    );
    expect(patch.sections?.rules).toBe(
      "<rules>\n- Be concise in your responses\n- Show file paths clearly when working with files\n</rules>",
    );
    expect(patch.sections?.skills).toBeNull();
  });

  it("removes the default bash rule when bash was active", () => {
    const messages = [
      systemMessage({
        sections: {
          tools: "<tools>\n- bash: run shell commands\n</tools>",
          rules:
            "<rules>\n- Use bash for file operations like ls, rg, find\n- Be concise in your responses\n- Show file paths clearly when working with files\n</rules>",
        },
        toolsAdded: [{ name: "bash" }],
      }),
      { role: "user", content: "hello" },
    ];

    const result = appendToolFreeRequestPatch(messages, TOOL_SOURCES);
    const patch = result![1] as {
      sections?: Record<string, string | null>;
    };
    expect(patch.sections?.rules).toBe(
      "<rules>\n- Be concise in your responses\n- Show file paths clearly when working with files\n</rules>",
    );
  });

  it("returns undefined when no tools are currently declared", () => {
    const messages = [
      systemMessage({
        sections: { tools: "<tools>\n(none)\n</tools>" },
      }),
      systemMessage({ toolsAdded: [{ name: "bash" }] }),
      systemMessage({ toolsRemoved: [{ name: "bash" }] }),
      { role: "user", content: "hello" },
    ];

    expect(appendToolFreeRequestPatch(messages, TOOL_SOURCES)).toBeUndefined();
  });

  it("replays tool deltas across system messages", () => {
    const messages = [
      systemMessage({
        sections: {
          tools: "<tools>\n- read: read files\n</tools>",
        },
        toolsAdded: [{ name: "read" }],
      }),
      systemMessage({
        toolsRemoved: [{ name: "read" }],
        toolsAdded: [{ name: "bash" }],
      }),
      { role: "user", content: "hello" },
    ];

    const result = appendToolFreeRequestPatch(messages, TOOL_SOURCES);
    const patch = result![2] as { toolsRemoved?: { name: string }[] };
    expect(patch.toolsRemoved).toEqual([{ name: "bash" }]);
  });

  it("keeps a custom prompt without sections unchanged apart from tool removal", () => {
    const messages = [
      systemMessage({
        content: "Custom system prompt",
        toolsAdded: [{ name: "read" }],
      }),
      { role: "user", content: "hello" },
    ];

    const result = appendToolFreeRequestPatch(messages, TOOL_SOURCES);
    const patch = result![1] as {
      sections?: Record<string, string | null>;
      toolsRemoved?: { name: string }[];
    };
    expect(patch.sections).toBeUndefined();
    expect(patch.toolsRemoved).toEqual([{ name: "read" }]);
  });

  it("appends the patch when the transcript ends with a system message", () => {
    const messages = [
      systemMessage({ toolsAdded: [{ name: "read" }] }),
      systemMessage({ sections: { model: "<model>\nnew\n</model>" } }),
    ];

    const result = appendToolFreeRequestPatch(messages, TOOL_SOURCES);
    expect(result).toHaveLength(3);
    expect(
      (result![2] as { toolsRemoved?: { name: string }[] }).toolsRemoved,
    ).toEqual([{ name: "read" }]);
  });
});
