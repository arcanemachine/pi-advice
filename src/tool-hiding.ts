/**
 * Request-scoped tool hiding for tool-free reconsideration turns.
 *
 * Pi records `setActiveTools()` changes in the session transcript as system
 * message tool deltas. Those deltas survive branch navigation and reloads, so
 * using them to hide tools for one review turn can permanently drop the user's
 * active tools if the review is aborted or revisited.
 *
 * Instead, this module appends a temporary tool-removal system patch to the
 * per-request transcript via `context_with_system`. The persisted session is
 * untouched, so the next request sees the original tools and prompt again.
 */

/** Tool metadata needed to remove tool-specific prompt guidelines. */
export interface ToolGuidelineSource {
  name: string;
  promptGuidelines?: readonly string[];
}

interface SystemMessageShape {
  role: "system";
  content?: unknown;
  sections?: Record<string, string | null>;
  toolsAdded?: readonly { name: string }[];
  toolsRemoved?: readonly { name: string }[];
  timestamp?: number;
}

interface SystemToolFreePatch {
  role: "system";
  content: "";
  sections?: Record<string, string | null>;
  toolsRemoved: { name: string }[];
  timestamp: number;
}

const NO_TOOLS_SECTION =
  "<tools>\n(none)\n\nAdditional tools may be available.\n</tools>";

const DEFAULT_TOOL_RULES = [
  "Use bash for file operations like ls, rg, find",
  "Use PowerShell for file operations like ls, rg, find",
  "Use bash or PowerShell for file operations like listing, searching, and finding files",
] as const;

function isSystemMessage(message: unknown): message is SystemMessageShape {
  return (
    typeof message === "object" &&
    message !== null &&
    (message as { role?: unknown }).role === "system"
  );
}

function replaySystemState(messages: readonly unknown[]): {
  sections: Map<string, string>;
  activeTools: Set<string>;
} {
  const sections = new Map<string, string>();
  const activeTools = new Set<string>();

  for (const message of messages) {
    if (!isSystemMessage(message)) continue;

    for (const [name, value] of Object.entries(message.sections ?? {})) {
      if (value === null) sections.delete(name);
      else sections.set(name, value);
    }
    for (const tool of message.toolsRemoved ?? []) {
      activeTools.delete(tool.name);
    }
    for (const tool of message.toolsAdded ?? []) {
      activeTools.add(tool.name);
    }
  }

  return { sections, activeTools };
}

function rulesForRemoval(
  activeTools: ReadonlySet<string>,
  toolSources: readonly ToolGuidelineSource[],
): Set<string> {
  const removal = new Set<string>(DEFAULT_TOOL_RULES);
  const byName = new Map(toolSources.map((tool) => [tool.name, tool]));
  for (const name of activeTools) {
    for (const guideline of byName.get(name)?.promptGuidelines ?? []) {
      const normalized = guideline.trim();
      if (normalized) removal.add(normalized);
    }
  }
  return removal;
}

function stripToolRules(
  rulesSection: string,
  removedGuidelines: ReadonlySet<string>,
): string {
  const body = rulesSection
    .replace(/^<rules>\n/, "")
    .replace(/\n<\/rules>$/, "");
  const kept = body.split("\n").filter((line) => {
    if (!line.startsWith("- ")) return true;
    return !removedGuidelines.has(line.slice(2).trim());
  });
  return `<rules>\n${kept.join("\n")}\n</rules>`;
}

/**
 * Build a per-request transcript that removes all currently declared tools.
 *
 * The patch is inserted immediately before the final non-system message so
 * providers see the tool change before the message being answered, matching
 * Pi's own prompt-patch placement. Returns `undefined` when no tools are
 * declared, leaving the request unchanged.
 */
export function appendToolFreeRequestPatch<M>(
  messages: readonly M[],
  toolSources: readonly ToolGuidelineSource[],
): M[] | undefined {
  const { sections, activeTools } = replaySystemState(messages);
  if (activeTools.size === 0) return undefined;

  const sectionPatch: Record<string, string | null> = {};
  if (sections.has("tools")) {
    sectionPatch.tools = NO_TOOLS_SECTION;
  }
  if (sections.has("rules")) {
    const current = sections.get("rules")!;
    const updated = stripToolRules(
      current,
      rulesForRemoval(activeTools, toolSources),
    );
    if (updated !== current) sectionPatch.rules = updated;
  }
  if (sections.has("skills")) {
    sectionPatch.skills = null;
  }

  const patch: SystemToolFreePatch = {
    role: "system",
    content: "",
    ...(Object.keys(sectionPatch).length > 0 ? { sections: sectionPatch } : {}),
    toolsRemoved: [...activeTools].map((name) => ({ name })),
    timestamp: Date.now(),
  };

  const lastIndex = messages.length - 1;
  if (lastIndex >= 0 && !isSystemMessage(messages[lastIndex])) {
    return [...messages.slice(0, lastIndex), patch as M, messages[lastIndex]!];
  }
  return [...messages, patch as M];
}
