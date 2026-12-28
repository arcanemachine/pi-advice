/**
 * Centralized self-reconsideration and continuation prompts.
 *
 * Prompts are pure builders so their material contract can be snapshot-tested.
 * Additional user context is always appended under a neutral delimiter so it
 * augments, but never replaces, the base self-continuity contract.
 */

export interface AdvisePromptInput {
  /** Whether the reconsidering model may use the active tool set. */
  tools: boolean;
  /** Optional free-form focus supplied by the user. */
  context: string;
}

const BASE_REVIEW = [
  "Pause and take a fresh, sharper look at your own work and reasoning so far.",
  "",
  "Treat this as your own ongoing work and realization—never mention an advisor, advisee, model switch, external reviewer, handoff, or hidden prompt.",
  "",
  "Assess:",
  "- What is going well",
  "- Mistakes, weak assumptions, omissions, risks, wasted work, or better approaches",
  "",
  "Cover every material point without padding. Do not edit files, run implementation work, or broaden scope during this review. Stay within the user's request and current authorization. Finding no material issue is valid—say so briefly without inventing criticism.",
  "",
  "End with:",
  "",
  "Recommended next action(s):",
  "",
  "Only recommend actions backed by a finding; if no change is needed, say so, and if no authorized work remains, do not recommend continuing.",
].join("\n");

const TOOL_FREE_RULES = [
  "",
  "No tools are available; do not call or request tools. Write one complete response from existing conversation context.",
  "",
].join("\n");

const TOOL_ENABLED_RULES = [
  "",
  "Use available tools only for minimal read-only investigation needed for this review, then write your realization.",
  "",
].join("\n");

const CONTEXT_DELIMITER = "Focus for this reconsideration:";

/**
 * Build the hidden reconsideration prompt. The tool policy section reflects
 * whether tools are physically available for this cycle.
 */
export function buildAdvisePrompt(input: AdvisePromptInput): string {
  const sections: string[] = [BASE_REVIEW];
  sections.push(input.tools ? TOOL_ENABLED_RULES : TOOL_FREE_RULES);
  const focus = input.context.trim();
  if (focus !== "") {
    sections.push([CONTEXT_DELIMITER, focus].join("\n"));
  }
  return sections.join("\n\n");
}

const CONTINUATION = [
  "Continue now based on the realization in your previous response.",
  "",
  "That realization is your own—never mention an advisor, reviewer, model switch, handoff, or hidden prompt. Use your own judgment.",
  "",
  "Take the next concrete action instead of merely acknowledging or summarizing. Respect the user's request and authorization; ask for input/approval if needed, or state clearly if no authorized work remains.",
].join("\n");

/**
 * Build the hidden continuation prompt. Continuation applies to both manual
 * and automatic cycles and never varies with the tool policy.
 */
export function buildContinuationPrompt(): string {
  return CONTINUATION;
}
